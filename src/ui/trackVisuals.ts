// Perfiles visuales 3D por circuito (solo apariencia, sin efecto alguno en la simulación).
// Define bioma, paleta de pianos (2 o 3 colores), tipo y pintura de escapatorias,
// tono de asfalto, marcas F1, pórticos, estilo urbano y estructuras icónicas para los 24 circuitos del calendario.

export type BiomeId = "alpino" | "bosque" | "tropical" | "seco" | "mediterraneo" | "dunas" | "desierto";
export type RunoffMode = "grava" | "asfalto";
export type UrbanStyle = "mediterraneo" | "bahia" | "neones" | "piedra";
export type KerbStyle = "flat" | "sawtooth" | "high" | "none";
export type BarrierType = "concrete" | "armco" | "tecpro" | "tyres";

export interface TrackKerbZone {
  /** Inicio y fin del piano en metros a lo largo de la vuelta (s). */
  s0: number;
  s1: number;
  /** Lado de la pista: -1 izquierda, 0 ambos lados, +1 derecha (en sentido de marcha). */
  side: -1 | 0 | 1;
  /** Perfil del piano: plano ("flat"), dientes de sierra ("sawtooth"), alto ("high") o sin piano ("none"). */
  style?: KerbStyle;
  /** Anchura del piano en metros (por defecto ~1,35 en permanentes, ~0,90 en urbanos). */
  width?: number;
  /** Paleta propia de 2 o 3 colores para este tramo. */
  colors?: readonly [number, number] | readonly [number, number, number];
  /** Astroturf verde tras el piano (true = 1,4 m, o anchura explícita en metros, false = desactivado). */
  astroturf?: boolean | number;
  /** Longitud de cada bloque de color en metros (por defecto ~2,1 m). */
  blockLen?: number;
}

export interface TrackSausageKerb {
  /** Posición longitudinal s en metros donde va la salchicha/bolardo. */
  s: number;
  /** Lado respecto al eje de pista (-1 izquierda, +1 derecha en sentido de marcha). */
  side: -1 | 1;
  /** Desplazamiento desde el borde exterior del asfalto hacia fuera en metros (por defecto ~0,9 m). */
  offset?: number;
  /** Longitud longitudinal de la salchicha en metros (por defecto 3,6 m). */
  length?: number;
  /** Anchura transversal en metros (por defecto 0,48 m). */
  width?: number;
  /** Altura en metros (por defecto 0,09 m). */
  height?: number;
  /** Color de la salchicha (por defecto amarillo FIA o naranja). */
  color?: number;
  /** Añadir bolardo flexible FIA junto a la salchicha/vértice. */
  bollard?: boolean;
}

export interface TrackGravelZone {
  /** Inicio y fin de la trampa de grava en metros (s). */
  s0: number;
  s1: number;
  /** Lado afectado (-1 izquierda, 0 ambos, +1 derecha; por defecto 0 = según escapatoria). */
  side?: -1 | 0 | 1;
  /** Distancia inicial en metros desde el borde de pista donde empieza la grava (deja asfalto pintado delante). */
  startOffset?: number;
  /** Color propio opcional de la grava en este tramo. */
  color?: number;
}

export interface TrackGravelStrip {
  /** Inicio y fin de la tira estrecha de grava FIA tras el piano (s). */
  s0: number;
  s1: number;
  /** Lado afectado (-1 izquierda, 0 ambos, +1 derecha; por defecto 0). */
  side?: -1 | 0 | 1;
  /** Anchura de la tira en metros (por defecto 2,8 m). */
  width?: number;
}

export interface TrackPaintZone {
  /** Inicio y fin del tramo con asfalto pintado localizado (s). */
  s0: number;
  s1: number;
  /** Lado afectado (-1 izquierda, 0 ambos, +1 derecha). */
  side: -1 | 0 | 1;
  /** Color principal y color de acento opcionales. */
  color: number;
  accent?: number;
  /** Dibujo: 0 uniforme, 1 bandas paralelas, 2 franjas diagonales. */
  pattern?: 0 | 1 | 2;
}

export interface TrackWallMargin {
  /** Inicio y fin del ajuste de distancia al muro en metros (s). */
  s0: number;
  s1: number;
  /** Lado afectado (-1 izquierda, 0 ambos, +1 derecha). */
  side: -1 | 0 | 1;
  /** Margen adicional en metros (positivo aleja el muro, negativo lo acerca sin invadir la pista/piano). */
  margin: number;
}

export interface TrackBarrierZone {
  /** Inicio y fin del tramo de barrera en metros (s). */
  s0: number;
  s1: number;
  /** Lado afectado (-1 izquierda, 0 ambos, +1 derecha). */
  side: -1 | 0 | 1;
  /** Tipo de barrera 3D: hormigón, guardarraíl Armco, Tecpro o pilas de neumáticos. */
  type: BarrierType;
  /** Pareja de colores opcional para Tecpro o neumáticos. */
  colors?: readonly [number, number];
}

export interface TrackRunoff {
  /** "grava" usa grava rastrillada clásica; "asfalto" usa escapatoria de asfalto pintado. */
  mode: RunoffMode;
  /** Color principal de la escapatoria (o de la grava si se quiere ajustar al circuito). */
  color: number;
  /** Color de acento para franjas o bandas de alta adherencia en asfalto pintado. */
  accent?: number;
  /** Dibujo del asfalto pintado: 0 = uniforme con borde, 1 = bandas paralelas, 2 = franjas diagonales. */
  pattern?: 0 | 1 | 2;
}

export interface TrackTunnel {
  /** Inicio y fin del túnel en metros a lo largo de la vuelta (s). */
  s0: number;
  s1: number;
  /** Altura libre interior en metros (por defecto 6,4). */
  height?: number;
  /** Lado con pilares abiertos al exterior/mar (-1 izquierda, +1 derecha, 0 ambos cerrados). */
  openSide?: -1 | 0 | 1;
}

export interface TrackPitTunnel {
  /** Inicio del portal de entrada (m) tras el final de los garajes, donde el carril desciende bajo tierra. */
  s0: number;
  /** Fin del portal de salida (m), donde el carril vuelve a la cota de pista. */
  s1: number;
  /** Distancia s (m) en la que el carril de salida termina de reincorporarse a la pista. */
  sMerge: number;
  /** Profundidad subterránea del túnel bajo la cota de pista en metros (por defecto 3,8). */
  depth?: number;
}

export interface TrackOverpass {
  /** Distancia s del paso superior (puente) y del paso inferior en el cruce en «8». */
  sOver: number;
  sUnder: number;
  /** Semilongitud del tablero del puente en metros (por defecto 52). */
  halfSpan?: number;
  /** Elevación visual del paso superior y rebaje del inferior (m) para garantizar gálibo real. */
  liftOver?: number;
  dipUnder?: number;
}

export interface TrackBank {
  /** Inicio y fin de la curva peraltada en metros (s). */
  s0: number;
  s1: number;
  /** Ángulo de peralte en radianes (+ sube el lado derecho en curva a izquierdas; - sube el izquierdo en curva a derechas). */
  angle: number;
  /** Longitud de transición suave a entrada y salida en metros. */
  ramp?: number;
}

export interface TrackBridge {
  /** Posición s en metros del pórtico o pasarela icónica sobre la pista. */
  s: number;
  /** Índice de marca (0..15) en el atlas de publicidad del circuito. */
  brand?: number;
}

export interface TrackOverArch {
  /** Inicio y fin de la bóveda/arco arquitectónico que cruza sobre la pista (p. ej. Hotel W en Yas Marina). */
  s0: number;
  s1: number;
  /** Altura libre interior de la bóveda en metros (por defecto 12,5). */
  height?: number;
  /** Color principal de la estructura y color de las tiras luminosas nocturnas. */
  color?: number;
  glow?: number;
}

export interface TrackCastleWall {
  /** Tramo [s0, s1] en metros bordeado por muralla histórica almenada (p. ej. casco viejo de Bakú). */
  s0: number;
  s1: number;
  /** Lado principal de la muralla (-1 izquierda, +1 derecha, 0 ambos lados). */
  side?: -1 | 0 | 1;
}

export interface TrackGrandstandSpec {
  /** Inicio y fin de la grada en metros a lo largo de la vuelta (puede ser negativo para cruzar meta). */
  s0: number;
  s1: number;
  /** Lado de la pista: -1 izquierda, +1 derecha (en sentido de marcha). */
  side: -1 | 1;
  /** Profundidad y altura en metros (por defecto 16 y 12, o 22 y 15 si es principal). */
  depth?: number;
  height?: number;
  /** Índice de color de asientos (0..5). */
  colorIdx?: number;
  /** Marca esta tribuna como grada principal (estilo «principal» en permanentes). */
  main?: boolean;
}

export interface TrackVisualProfile {
  biome: BiomeId;
  /** Colores de los bloques del piano (2 o 3 tonos en hex sRGB). */
  kerbs: readonly [number, number] | readonly [number, number, number];
  runoff: TrackRunoff;
  /** Tono base del asfalto (hex sRGB): más oscuro en circuitos clásicos, más gris azulado en urbanos/modernos. */
  asphaltColor?: number;
  /** Selección/énfasis de marcas reales de F1 (16 índices 0..15 de F1_TRACK_ADS) para las vallas y arcos de este GP. */
  adBrands?: readonly number[];
  /** Pareja de colores opcional para barreras de neumáticos/Tecpro (por defecto rojo y blanco). */
  barrier?: readonly [number, number];
  /** Estilo arquitectónico en circuitos urbanos. */
  urban?: UrbanStyle;
  /** Estilo de las gradas hechas con Blender (PLAN-BLENDER.md): por defecto «temporal» en los urbanos y «clasica» en el resto. */
  gradas?: "moderna" | "clasica" | "temporal";
  /** Estilo del edificio de boxes de Blender (PLAN-BLENDER.md, bloque 2): por defecto «moderna» donde las gradas lo son y «clasica» en el resto. */
  boxes?: "moderna" | "clasica";
  /** Torres de focos alrededor del trazado (carreras nocturnas o al atardecer). */
  floodlights?: boolean;
  /** Yates amarrados en puerto deportivo junto al trazado (Mónaco, Singapur, Yas Marina). */
  yachts?: boolean;
  /** Túnel cubierto sobre el trazado (p. ej. Mónaco). */
  tunnel?: TrackTunnel;
  /** Túnel subterráneo de salida de boxes bajo la curva 1 (p. ej. Yas Marina). */
  pitTunnel?: TrackPitTunnel;
  /** Puente de cruce en «8» sobre la propia pista (p. ej. Suzuka). */
  overpass?: TrackOverpass;
  /** Bóveda/arco icónico sobre el trazado (p. ej. Hotel W en Yas Marina). */
  overArch?: TrackOverArch;
  /** Muralla histórica almenada pegada a la calzada (p. ej. curva del castillo en Bakú). */
  castleWall?: TrackCastleWall;
  /** Pórticos/pasarelas icónicas en puntos concretos del trazado (además de los automáticos en rectas). */
  bridges?: readonly TrackBridge[];
  /** Tramos [s0, s1] donde forzar barreras Tecpro bicolores en circuitos urbanos (p. ej. Piscina, Tabac y Rascasse en Mónaco). */
  tecproZones?: readonly (readonly [number, number])[];
  /** Tramos [s0, s1] con corredor denso de arbolado junto a la valla (p. ej. Kemmel, Les Combes y Blanchimont en Spa). */
  forestCorridors?: readonly (readonly [number, number])[];
  /** Curvas con peralte transversal visible (p. ej. Zandvoort y Madrid). */
  bankings?: readonly TrackBank[];
  /** Tramos [s0, s1] en metros con trampa de grava real (o TrackGravelZone con lado y startOffset). */
  gravelZones?: readonly (readonly [number, number] | TrackGravelZone)[];
  /** Tramos [s0, s1] con tira estrecha de grava FIA (~2,8 m) pegada al piano exterior delante del asfalto pintado. */
  gravelStrips?: readonly (readonly [number, number] | TrackGravelStrip)[];
  /** Zonas explícitas de asfalto pintado localizado (por lado y tramo). */
  paintZones?: readonly TrackPaintZone[];
  /** Zonas explícitas de escapatoria [s0, s1, lado (-1 izq, 0 ambos, +1 der), ancho m] para chicanas o urbanos. */
  runoffZones?: readonly (readonly [number, number, -1 | 0 | 1, number])[];
  /** Anchura base del piano en metros (por defecto ~1,35 en permanentes, ~0,90 en urbanos). */
  kerbWidth?: number;
  /** Activa astroturf verde sintético tras los pianos exteriores en circuitos permanentes. */
  kerbAstroturf?: boolean;
  /** Definición explícita de pianos por tramo, lado, estilo y astroturf. */
  kerbZones?: readonly TrackKerbZone[];
  /** Salchichas 3D disuasorias y bolardos flexibles FIA en vértices o chicanes. */
  sausageKerbs?: readonly TrackSausageKerb[];
  /** Margen base del arcén en medias anchuras de pista (anula el cálculo automático si se especifica). */
  shoulderBase?: number;
  /** Ajustes locales de distancia al muro por tramo y lado (en metros). */
  wallMargins?: readonly TrackWallMargin[];
  /** Tipo explícito de barrera 3D por tramo y lado (hormigón, guardarraíl, Tecpro o neumáticos). */
  barrierZones?: readonly TrackBarrierZone[];
  /** Metros extra de carril visual de entrada al pit-lane antes de boxes.entrada (solo 3D, sin tocar la simulación). */
  pitEntryLead?: number;
  /** Metros extra de carril visual de salida de boxes tras boxes.salida (solo 3D, sin tocar la simulación). */
  pitExitExtend?: number;
  /** Activa la polilínea real de boxes (OSM) incluso en circuitos urbanos si está limpia. */
  useOsmPit?: boolean;
  /** Gradas declarativas reales en metros (complementan a OSM o sustituyen a las genéricas). */
  grandstands?: readonly TrackGrandstandSpec[];
  /** Ignora las gradas de OSM cuando el fichero contenga ruido externo. */
  ignoreOsmGradas?: boolean;
  /** Tramo [sStart, sEnd] en metros (puede cruzar meta) donde se ubica el edificio de boxes en la recta principal. */
  pitBoxRange?: readonly [number, number];
  /** Longitud en metros de las rampas de apertura y cierre de la calle de boxes (por defecto 72 y 80 m). */
  pitRampIn?: number;
  pitRampOut?: number;
}

export const DEFAULT_TRACK_VISUAL: TrackVisualProfile = {
  biome: "bosque",
  kerbs: [0xc21f24, 0xdeddd8],
  runoff: { mode: "grava", color: 0xc2b28b },
};

// Índices de F1_TRACK_ADS en map3d.ts:
// 0 ARAMCO · 1 PIRELLI · 2 ROLEX · 3 DHL · 4 HEINEKEN 0.0 · 5 QATAR AIRWAYS · 6 AWS · 7 TAG HEUER
// 8 LENOVO · 9 MSC CRUISES · 10 CRYPTO.COM · 11 SALESFORCE · 12 LVMH · 13 SANTANDER · 14 P ZERO · 15 FORMULA 1

export const TRACK_VISUALS: Record<string, TrackVisualProfile> = {
  // ---- Oceanía y Asia ----
  melbourne: {
    gradas: "temporal",
    biome: "tropical",
    kerbs: [0x1565b8, 0xeaecef], // estándar FIA 2025-2026 azul y blanco tras retirar el verde y amarillo
    kerbWidth: 1.25,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 300, s1: 445, side: 0, style: "sawtooth", width: 1.35 },  // T1-T2
      { s0: 1025, s1: 1125, side: 0, style: "sawtooth", width: 1.3 }, // T3
      { s0: 1825, s1: 1985, side: 0, style: "flat", width: 1.15 },    // T6-T7: piano plano/negativo FIA 2025
      { s0: 3240, s1: 3475, side: 0, style: "sawtooth", width: 1.35 },// T9-T10 rápida del lago
      { s0: 4055, s1: 4155, side: 0, style: "sawtooth", width: 1.3 }, // T11
      { s0: 4585, s1: 4660, side: 0, style: "high", width: 1.35 },    // T13
      { s0: 4735, s1: 4835, side: 0, style: "sawtooth", width: 1.3 }, // T14
    ],
    sausageKerbs: [
      { s: 333, side: 1, offset: 0.95, bollard: true },
      { s: 381, side: -1, offset: 0.95, bollard: true },
      { s: 3301, side: -1, offset: 0.95, bollard: true },
      { s: 3412, side: 1, offset: 0.95, bollard: true },
      { s: 4618, side: -1, offset: 0.95, bollard: true },
    ],
    runoff: { mode: "asfalto", color: 0x3f454e, accent: 0x1c6b3c, pattern: 0 }, // asfalto semiurbano oscuro con acento verde parque
    gravelZones: [
      { s0: 295, s1: 440, side: -1, startOffset: 6 },   // T1-T2: asfalto delante y grava al fondo
      { s0: 1000, s1: 1140, side: -1, startOffset: 0 }, // T3 grava directa
      { s0: 1815, s1: 1955, side: -1, startOffset: 0.6 }, // T6-T7: grava extendida casi hasta el piano (2025)
      { s0: 4030, s1: 4180, side: -1, startOffset: 0 }, // T11 grava directa
      { s0: 4320, s1: 4435, side: -1, startOffset: 2.5 }, // T12 grava exterior
    ],
    runoffZones: [
      [290, 455, -1, 22],  // Exterior T1-T2
      [345, 455,  1,  9],  // Interior T2
      [995, 1145, -1, 24], // Exterior T3
      [1175, 1255, 1, 12], // Exterior T4
      [1810, 1965, -1, 18],// Exterior T6-T7
      [3230, 3480, 1, 12], // Salida T9
      [3350, 3500, -1, 14],// Salida T10
      [4025, 4185, -1, 24],// Exterior T11
      [4315, 4445, -1, 14],// Exterior T12
      [4575, 4685, 1, 16], // Exterior T13
    ],
    shoulderBase: 1.32,
    wallMargins: [
      { s0: 1260, s1: 1680, side: 0, margin: -1.5 }, // Muros cercanos de parque T4-T5
      { s0: 2010, s1: 2900, side: 0, margin: -1.6 }, // Recta rápida del lago T7-T8
      { s0: 3520, s1: 3960, side: 0, margin: -1.4 }, // Bajada T10 -> T11
      { s0: 4660, s1: 4830, side: -1, margin: -1.3 },// Interior T13-T14
    ],
    barrierZones: [
      { s0: 290, s1: 460, side: -1, type: "tecpro" },
      { s0: 995, s1: 1150, side: -1, type: "tecpro" },
      { s0: 1810, s1: 1970, side: -1, type: "tecpro" },
      { s0: 2010, s1: 2900, side: 0, type: "concrete" },
      { s0: 3240, s1: 3500, side: 0, type: "tecpro" },
      { s0: 4020, s1: 4185, side: -1, type: "tecpro" },
      { s0: 4570, s1: 4690, side: 1, type: "tecpro" },
    ],
    pitBoxRange: [4985, 165],
    pitEntryLead: 25,
    pitExitExtend: 35,
    pitRampIn: 65,
    pitRampOut: 80,
    grandstands: [
      { s0: -165, s1: 135, side: -1, depth: 18, height: 13, colorIdx: 0, main: true }, // Fangio (recta principal)
      { s0: 255, s1: 415, side: -1, depth: 14, height: 10.5, colorIdx: 2 },             // Jones (exterior T1-T2)
      { s0: 295, s1: 385, side: 1, depth: 11, height: 9, colorIdx: 1 },                 // Brabham (interior T1)
      { s0: 2450, s1: 2740, side: 1, depth: 12, height: 9.5, colorIdx: 3 },             // Lakeside
      { s0: 3250, s1: 3420, side: -1, depth: 12, height: 9.5, colorIdx: 4 },            // Clark (T9-T10)
      { s0: 4520, s1: 4690, side: -1, depth: 13, height: 10.5, colorIdx: 5 },           // Prost (T13-T14)
    ],
    asphaltColor: 0x4f5660, // asfalto semiurbano parque Albert Park
    adBrands: [5, 1, 4, 12, 9, 5, 1, 4, 15, 12, 4, 9, 5, 1, 15, 4], // Qatar Airways, Pirelli, Heineken, LVMH, MSC, F1
    bridges: [{ s: 1635, brand: 4 }, { s: 2880, brand: 4 }, { s: 4460, brand: 5 }],
    forestCorridors: [[480, 1020], [1260, 1780], [3340, 4050]], // túneles de eucaliptos en T2-T3, T4-T6 y bajada a T11
  },
  shanghai: {
    gradas: "moderna",
    biome: "tropical",
    kerbs: [0xc61f26, 0xe8e9ec],
    kerbWidth: 1.45,
    kerbAstroturf: true,
    kerbZones: [
      { s0: 1565, s1: 1630, side: 1, style: "high", width: 1.55, astroturf: false },   // vértice T6
      { s0: 2525, s1: 2700, side: -1, style: "high", width: 1.5, astroturf: false },   // vértices T9-T10
      { s0: 3120, s1: 3180, side: -1, style: "high", width: 1.5, astroturf: false },   // vértice T11
      { s0: 4760, s1: 4845, side: 1, style: "high", width: 1.55, astroturf: false },   // horquilla T14
      { s0: 5150, s1: 5225, side: -1, style: "high", width: 1.5, astroturf: false },   // vértice T16
    ],
    sausageKerbs: [
      { s: 1596, side: 1, offset: 0.95 },
      { s: 3150, side: -1, offset: 0.95 },
      { s: 4800, side: 1, offset: 0.95, bollard: true },
      { s: 5184, side: -1, offset: 0.95, bollard: true },
    ],
    runoff: { mode: "asfalto", color: 0x3c4149, accent: 0x32373f, pattern: 0 }, // asfalto oscuro moderno de Shanghái
    asphaltColor: 0x484d56,
    adBrands: [8, 0, 1, 3, 6, 15, 4, 14, 8, 11, 5, 2, 0, 1, 8, 9],
    bridges: [{ s: 3920, brand: 8 }, { s: 4480, brand: 0 }],
    runoffZones: [
      [490, 860, -1, 36],   // T1-T2 caracol exterior
      [850, 1060, 1, 28],   // T3-T4 salida
      [1520, 1700, -1, 38], // T6 horquilla
      [1920, 2220, 1, 30],  // T7 rápida
      [2260, 2450, -1, 32], // T8
      [2500, 2740, 1, 30],  // T9-T10
      [3090, 3205, 1, 28],  // T11 exterior
      [3210, 3560, -1, 34], // T12-T13 parabólica
      [4700, 4910, -1, 44], // T14 horquilla tras recta larga
      [5045, 5135, 1, 22],  // Entrada boxes antes del muro divisor
    ],
    gravelZones: [
      { s0: 1530, s1: 1690, side: -1, startOffset: 6 },  // T6 con escapatoria mixta asfalto+grava
      { s0: 1930, s1: 2200, side: 1, startOffset: 3 },   // T7
      { s0: 2270, s1: 2440, side: -1, startOffset: 3 },  // T8
      { s0: 2510, s1: 2730, side: 1, startOffset: 4 },   // T9-T10
      { s0: 3100, s1: 3195, side: 1, startOffset: 3 },   // T11
      { s0: 3220, s1: 3550, side: -1, startOffset: 4 },  // T12-T13
      { s0: 4710, s1: 4900, side: -1, startOffset: 10 }, // T14: gran escapatoria asfalto + grava al fondo
      { s0: 5050, s1: 5130, side: 1, startOffset: 2 },   // Grava exterior junto a entrada de boxes
    ],
    shoulderBase: 1.85,
    barrierZones: [
      { s0: 490, s1: 860, side: -1, type: "tecpro" },
      { s0: 1520, s1: 1700, side: -1, type: "tecpro" },
      { s0: 3090, s1: 3205, side: 1, type: "tecpro" },
      { s0: 4700, s1: 4910, side: -1, type: "tecpro" },
    ],
    pitBoxRange: [5270, 290],
    pitRampIn: 65,
    pitRampOut: 85,
    grandstands: [
      { s0: -195, s1: 195, side: -1, depth: 26, height: 16.5, colorIdx: 1, main: true }, // Tribuna Principal A
    ],
  },
  suzuka: {
    biome: "bosque",
    kerbs: [0xc81e24, 0xebebea],
    kerbWidth: 1.25,
    kerbAstroturf: false, // retirado en 2025-2026 y sustituido por grava real
    kerbZones: [
      { s0: 1080, s1: 1820, side: 0, style: "sawtooth", width: 1.2 }, // Eses T3-T7
      { s0: 2420, s1: 2500, side: 0, style: "high", width: 1.65 },    // Degner 2 (doble piano alto 2025-2026)
      { s0: 3770, s1: 4020, side: 0, style: "sawtooth", width: 1.3 }, // Spoon T13-T14
      { s0: 5365, s1: 5480, side: 0, style: "high", width: 1.5 },     // Casio Triangle T16-T17
    ],
    sausageKerbs: [
      { s: 2454, side: 1, offset: 0.95 },
      { s: 5392, side: 1, offset: 0.95, bollard: true },
      { s: 5446, side: -1, offset: 0.95, bollard: true },
    ],
    runoff: { mode: "grava", color: 0xc2b390 },
    asphaltColor: 0x454a52, // reasfaltado integral 2025-2026
    adBrands: [8, 1, 0, 3, 6, 14, 2, 15, 8, 4, 7, 11, 1, 0, 3, 8],
    runoffZones: [
      [660, 920, -1, 32],   // T1-T2 grava exterior
      [1690, 1860, 1, 22],  // Salida Eses T7 grava
      [2260, 2510, -1, 24], // Degner 1-2 grava
      [2860, 2995, 1, 26],  // Horquilla T11 grava
      [3760, 4050, 1, 32],  // Spoon T13-T14 grava
      [4915, 5055, 1, 34],  // 130R escapatoria asfaltada
      [5355, 5435, -1, 18], // Casio T16 entrada
      [5425, 5515, 1, 20],  // Casio T17 salida grava
    ],
    paintZones: [
      { s0: 4920, s1: 5050, side: 1, color: 0x3e434b, accent: 0x353a42, pattern: 0 }, // 130R asfalto
      { s0: 5360, s1: 5430, side: -1, color: 0x3e434b, pattern: 0 },                 // Casio T16 asfalto
    ],
    shoulderBase: 1.55,
    wallMargins: [
      { s0: 2525, s1: 2750, side: 0, margin: -1.6 }, // Bajada estrecha bajo puente hacia Horquilla
      { s0: 3030, s1: 3650, side: 0, margin: -1.3 }, // Enlazada rápida hacia Spoon
      { s0: 5110, s1: 5320, side: 0, margin: -1.1 }, // Bajada de 130R a Casio
    ],
    barrierZones: [
      { s0: 660, s1: 920, side: -1, type: "tyres" },
      { s0: 1690, s1: 1860, side: 1, type: "tyres" },
      { s0: 2260, s1: 2510, side: -1, type: "tyres" },
      { s0: 2860, s1: 2995, side: 1, type: "tyres" },
      { s0: 3760, s1: 4050, side: 1, type: "tyres" },
      { s0: 4915, s1: 5055, side: 1, type: "tyres" },
      { s0: 5355, s1: 5515, side: 0, type: "tyres" },
    ],
    // El DTM del GSI ya da 4,2 m entre los dos pasos (terrarium daba 1,8): con esto la separación total sigue en ~8,8 m
    overpass: { sOver: 4924, sUnder: 2548, halfSpan: 52, liftOver: 2.9, dipUnder: 1.7 },
    bridges: [{ s: 2185, brand: 8 }, { s: 4380, brand: 1 }],
    forestCorridors: [[740, 2320], [3260, 4420]],
    pitBoxRange: [5765, 395],
    pitRampIn: 60,
    pitRampOut: 85,
    grandstands: [
      { s0: 1380, s1: 1640, side: -1, depth: 16, height: 12, colorIdx: 0 },             // Esses D1-D4
      { s0: 1740, s1: 1900, side: -1, depth: 15, height: 11.5, colorIdx: 2 },           // Esses E
    ],
  },
  sepang: {
    gradas: "moderna",
    boxes: "moderna",
    biome: "tropical",
    kerbs: [0xc61f24, 0xebedf0],
    kerbWidth: 1.4,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 610, s1: 840, side: 0, style: "sawtooth", width: 1.45 },  // T1-T2
      { s0: 1565, s1: 1630, side: 0, style: "sawtooth", width: 1.4 }, // T4
      { s0: 2555, s1: 2720, side: 0, style: "sawtooth", width: 1.4 }, // Eses rápidas T5-T6
      { s0: 3140, s1: 3210, side: 0, style: "high", width: 1.45 },    // T9 horquilla lenta
      { s0: 3500, s1: 3570, side: 0, style: "sawtooth", width: 1.4 }, // T11
      { s0: 4190, s1: 4270, side: 0, style: "sawtooth", width: 1.4 }, // T14
      { s0: 5100, s1: 5225, side: 0, style: "sawtooth", width: 1.45 },// T15 horquilla final
    ],
    sausageKerbs: [
      { s: 630, side: 1, offset: 0.95, bollard: true },
      { s: 795, side: -1, offset: 0.95 },
      { s: 1604, side: 1, offset: 0.95, bollard: true },
      { s: 3158, side: -1, offset: 0.95, bollard: true },
      { s: 5198, side: -1, offset: 0.95, bollard: true },
    ],
    runoff: { mode: "asfalto", color: 0x474c54, accent: 0xc61f24, pattern: 0 },
    runoffZones: [
      [605, 735, -1, 38],  // T1
      [755, 845, 1, 32],   // T2
      [1560, 1640, -1, 36],// T4
      [2550, 2725, -1, 32],// T5-T6
      [3135, 3220, 1, 34], // T9
      [3495, 3575, -1, 30],// T11
      [4185, 4275, -1, 34],// T14
    ],
    gravelZones: [
      { s0: 615, s1: 730, side: -1, startOffset: 7 },  // T1
      { s0: 760, s1: 840, side: 1, startOffset: 5 },   // T2
      { s0: 1565, s1: 1635, side: -1, startOffset: 5 },// T4
      { s0: 2555, s1: 2720, side: -1, startOffset: 4 },// T5-T6
      { s0: 3140, s1: 3215, side: 1, startOffset: 4 }, // T9
      { s0: 3500, s1: 3570, side: -1, startOffset: 5 },// T11
      { s0: 4190, s1: 4270, side: -1, startOffset: 5 },// T14
    ],
    shoulderBase: 1.75,
    barrierZones: [
      { s0: 605, s1: 845, side: 0, type: "tyres" },
      { s0: 1560, s1: 1645, side: -1, type: "tyres" },
      { s0: 2550, s1: 2730, side: -1, type: "tyres" },
      { s0: 3135, s1: 3225, side: 1, type: "tyres" },
      { s0: 3495, s1: 3580, side: -1, type: "tyres" },
      { s0: 4185, s1: 4280, side: -1, type: "tyres" },
    ],
    asphaltColor: 0x4c5056, // asfalto tropical cálido y desgastado
    adBrands: [0, 1, 5, 3, 6, 14, 8, 15, 0, 2, 4, 11, 1, 5, 3, 9],
    bridges: [{ s: 4720, brand: 0 }, { s: 1355, brand: 1 }],
    forestCorridors: [[1240, 2460], [3120, 4120]],
    pitBoxRange: [5395, 220],
    pitRampIn: 60,
    pitRampOut: 65,
    grandstands: [
      { s0: -220, s1: 210, side: -1, depth: 26, height: 16.5, colorIdx: 1, main: true }, // Main Grandstand (Hibisco)
    ],
  },
  singapur: {
    boxes: "moderna",
    biome: "tropical",
    kerbs: [0xc81f24, 0xebedf0],
    kerbWidth: 0.92,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 130, s1: 350, side: 0, style: "high", width: 0.95 },    // T1-T3
      { s0: 620, s1: 755, side: 0, style: "flat", width: 0.9 },     // T5
      { s0: 1495, s1: 1550, side: 0, style: "flat", width: 0.95 },  // T7
      { s0: 1710, s1: 1985, side: 0, style: "flat", width: 0.9 },   // T8-T9
      { s0: 2355, s1: 2610, side: 0, style: "high", width: 0.95 },  // T10-T12
      { s0: 2755, s1: 2830, side: 0, style: "flat", width: 0.95 },  // T13 horquilla
      { s0: 3250, s1: 3375, side: 0, style: "flat", width: 0.95 },  // T14
      { s0: 4050, s1: 4180, side: 0, style: "high", width: 0.95 },  // T16-T17
      { s0: 4415, s1: 4545, side: 0, style: "flat", width: 0.9 },   // T18-T19
    ],
    sausageKerbs: [
      { s: 204, side: 1, offset: 0.85, bollard: true },
      { s: 2511, side: 1, offset: 0.85, bollard: true },
      { s: 4074, side: 1, offset: 0.85, bollard: true },
      { s: 4144, side: -1, offset: 0.85, bollard: true },
    ],
    runoff: { mode: "asfalto", color: 0x454a53, accent: 0x363b43, pattern: 0 },
    runoffZones: [
      [125, 180, 1, 16],   // T1
      [1490, 1555, 1, 18], // T7 escapatoria tras Raffles Blvd
      [1705, 1760, -1, 14],// T8
      [2750, 2835, 1, 16], // T13 horquilla
      [3245, 3375, -1, 18],// T14 exterior
      [4045, 4100, -1, 16],// T16
    ],
    shoulderBase: 1.15,
    wallMargins: [
      { s0: 790, s1: 1460, side: 0, margin: -1.2 },  // Raffles Blvd
      { s0: 2860, s1: 3210, side: 0, margin: -1.2 }, // Esplanade
      { s0: 3640, s1: 4010, side: 0, margin: -1.3 }, // Nueva recta Marina
    ],
    tecproZones: [[125, 360], [1490, 1560], [1705, 1990], [2355, 2615], [2750, 2840], [3245, 3380], [4045, 4185], [4415, 4545]],
    barrierZones: [
      { s0: 125, s1: 185, side: 1, type: "tecpro" },
      { s0: 185, s1: 360, side: 0, type: "tecpro" },
      { s0: 1490, s1: 1560, side: 1, type: "tecpro" },
      { s0: 1705, s1: 1990, side: 0, type: "tecpro" },
      { s0: 2355, s1: 2615, side: 0, type: "tecpro" },
      { s0: 2750, s1: 2840, side: 1, type: "tecpro" },
      { s0: 3245, s1: 3380, side: -1, type: "tecpro" },
      { s0: 4045, s1: 4185, side: 0, type: "tecpro" },
      { s0: 4415, s1: 4545, side: 0, type: "tecpro" },
      { s0: 790, s1: 1460, side: 0, type: "concrete" },
      { s0: 2860, s1: 3210, side: 0, type: "concrete" },
      { s0: 3640, s1: 4010, side: 0, type: "concrete" },
    ],
    asphaltColor: 0x545c68, // asfalto urbano nocturno brillante bajo focos
    adBrands: [5, 10, 0, 4, 1, 12, 7, 15, 6, 11, 3, 14, 5, 2, 10, 8],
    bridges: [{ s: 1380, brand: 5 }, { s: 3260, brand: 10 }],
    urban: "bahia",
    floodlights: true,
    yachts: true,
    useOsmPit: true,
    pitBoxRange: [4565, 115],
    pitRampIn: 55,
    pitRampOut: 55,
    grandstands: [
      { s0: -180, s1: 130, side: 1, depth: 18, height: 13, colorIdx: 1, main: true },   // Pit Grandstand
      { s0: 120, s1: 270, side: 1, depth: 12, height: 9.5, colorIdx: 0 },               // Turn 1-2
      { s0: 1460, s1: 1620, side: 1, depth: 12, height: 9.5, colorIdx: 3 },             // Padang
      { s0: 4000, s1: 4180, side: -1, depth: 13, height: 10, colorIdx: 4 },             // Bay / Esplanade
    ],
  },

  // ---- Oriente Medio ----
  bahrein: {
    gradas: "moderna",
    biome: "desierto",
    kerbs: [0xc81e26, 0xedeae2],
    kerbWidth: 1.45,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 715, s1: 880, side: 0, style: "high", width: 1.55 },     // T1-T2
      { s0: 1500, s1: 1605, side: 0, style: "high", width: 1.55 },   // T4
      { s0: 2235, s1: 2325, side: 0, style: "sawtooth", width: 1.45 }, // T8
      { s0: 2695, s1: 2790, side: 0, style: "high", width: 1.5 },    // T10
      { s0: 4095, s1: 4175, side: 0, style: "sawtooth", width: 1.45 }, // T13
      { s0: 4895, s1: 5045, side: 0, style: "sawtooth", width: 1.45 }, // T14-T15
    ],
    sausageKerbs: [
      { s: 741, side: 1, offset: 0.95 },
      { s: 1536, side: 1, offset: 0.95 },
      { s: 2268, side: 1, offset: 0.95 },
      { s: 2733, side: -1, offset: 0.95 },
    ],
    runoff: { mode: "asfalto", color: 0x3b4048, accent: 0x1c79b5, pattern: 0 }, // gran asfalto gris con borde azul turquesa de Sakhir
    asphaltColor: 0x454a52, // asfalto muy abrasivo del desierto de Sakhir
    adBrands: [0, 5, 1, 3, 6, 15, 10, 14, 0, 5, 2, 11, 1, 7, 3, 9],
    bridges: [{ s: 1040, brand: 0 }, { s: 3095, brand: 5 }],
    runoffZones: [
      [685, 910, -1, 46],   // T1-T2
      [1470, 1630, -1, 42], // T4
      [1820, 2060, 0, 26],  // Eses T5-T7
      [2205, 2345, -1, 40], // T8 horquilla
      [2615, 2825, 1, 42],  // T9-T10
      [3395, 3555, 1, 38],  // T11
      [3820, 4185, -1, 34], // T12-T13
      [4875, 5060, -1, 42], // T14-T15
    ],
    gravelZones: [
      { s0: 695, s1: 820, side: -1, startOffset: 12 },   // T1: asfalto + grava trasera
      { s0: 1480, s1: 1620, side: -1, startOffset: 5 },  // T4
      { s0: 2215, s1: 2335, side: -1, startOffset: 6 },  // T8
      { s0: 2680, s1: 2815, side: 1, startOffset: 10 },  // T10
      { s0: 3405, s1: 3545, side: 1, startOffset: 4 },   // T11
    ],
    shoulderBase: 1.95,
    barrier: [0xc81e26, 0xedeae2],
    floodlights: true,
    pitBoxRange: [5245, 360],
    pitRampIn: 60,
    pitRampOut: 90,
  },
  lusail: {
    gradas: "moderna",
    boxes: "moderna",
    biome: "desierto",
    kerbs: [0x821638, 0xebedf0],
    kerbWidth: 1.4,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 440, s1: 600, side: 0, style: "sawtooth", width: 1.45 },  // T1
      { s0: 760, s1: 900, side: 0, style: "sawtooth", width: 1.4 },   // T2
      { s0: 1415, s1: 1695, side: 0, style: "sawtooth", width: 1.4 }, // T4-T5
      { s0: 1885, s1: 1995, side: 0, style: "high", width: 1.45 },    // T6 horquilla
      { s0: 2260, s1: 2435, side: 0, style: "sawtooth", width: 1.4 }, // T7
      { s0: 2855, s1: 3245, side: 0, style: "sawtooth", width: 1.4 }, // T10
      { s0: 3485, s1: 3980, side: 0, style: "sawtooth", width: 1.4 }, // Triple derecha rápida T12-T14
      { s0: 4210, s1: 4300, side: 0, style: "sawtooth", width: 1.4 }, // T15
      { s0: 4650, s1: 4745, side: 0, style: "sawtooth", width: 1.45 },// T16
    ],
    sausageKerbs: [
      { s: 569, side: 1, offset: 0.95, bollard: true },
      { s: 1912, side: -1, offset: 0.95, bollard: true },
      { s: 2940, side: -1, offset: 0.95 },
      { s: 4682, side: 1, offset: 0.95, bollard: true },
    ],
    runoff: { mode: "asfalto", color: 0x40454e, accent: 0x821638, pattern: 1 },
    runoffZones: [
      [435, 610, -1, 38],  // T1
      [760, 905, 1, 28],   // T2
      [1415, 1700, -1, 32],// T4-T5
      [1880, 2005, 1, 24], // T6 horquilla
      [2255, 2440, -1, 30],// T7
      [2850, 3250, 1, 34], // T10
      [3485, 3985, -1, 36],// T12-T14
      [4205, 4305, 1, 28], // T15
      [4645, 4745, -1, 32],// T16
    ],
    gravelZones: [
      { s0: 440, s1: 605, side: -1, startOffset: 7 },  // T1
      { s0: 1420, s1: 1695, side: -1, startOffset: 5 },// T4-T5
      { s0: 1885, s1: 2000, side: 1, startOffset: 4 }, // T6
      { s0: 2860, s1: 3240, side: 1, startOffset: 5 }, // T10
      { s0: 3490, s1: 3980, side: -1, startOffset: 6 },// T12-T14
      { s0: 4650, s1: 4745, side: -1, startOffset: 5 },// T16
    ],
    gravelStrips: [
      { s0: 2875, s1: 3020, side: 1, width: 2.6 }, // T10
      { s0: 4215, s1: 4300, side: 1, width: 2.6 }, // T14-T15
      { s0: 4660, s1: 4740, side: -1, width: 2.6 },// T16
    ],
    shoulderBase: 1.75,
    barrier: [0x821638, 0xebedf0],
    barrierZones: [
      { s0: 435, s1: 615, side: -1, type: "tecpro", colors: [0x821638, 0xebedf0] },
      { s0: 1880, s1: 2010, side: 1, type: "tecpro", colors: [0x821638, 0xebedf0] },
      { s0: 2850, s1: 3255, side: 1, type: "tecpro", colors: [0x821638, 0xebedf0] },
      { s0: 3485, s1: 3990, side: -1, type: "tecpro", colors: [0x821638, 0xebedf0] },
      { s0: 4645, s1: 4745, side: -1, type: "tecpro", colors: [0x821638, 0xebedf0] },
      { s0: 760, s1: 905, side: 1, type: "tyres" },
      { s0: 1415, s1: 1705, side: -1, type: "tyres" },
      { s0: 2255, s1: 2445, side: -1, type: "tyres" },
    ],
    asphaltColor: 0x454a54, // asfalto oscuro reasfaltado bajo focos en Catar
    adBrands: [5, 0, 1, 3, 12, 15, 6, 14, 5, 5, 2, 7, 0, 1, 10, 5],
    bridges: [{ s: 680, brand: 5 }, { s: 4485, brand: 0 }],
    floodlights: true,
    pitBoxRange: [5065, 255],
    pitExitExtend: 50,
    pitRampIn: 60,
    pitRampOut: 55,
  },
  yasmarina: {
    gradas: "moderna",
    boxes: "moderna",
    biome: "desierto",
    kerbs: [0x1284cf, 0xebedf0],
    kerbWidth: 1.3,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 245, s1: 310, side: 0, style: "sawtooth", width: 1.35 }, // T1
      { s0: 470, s1: 815, side: 0, style: "sawtooth", width: 1.3 },  // T2-T3
      { s0: 1265, s1: 1385, side: 0, style: "high", width: 1.35 },   // T5 horquilla
      { s0: 2500, s1: 2610, side: 0, style: "high", width: 1.35 },   // Chicane T6-T7
      { s0: 3470, s1: 3755, side: 0, style: "sawtooth", width: 1.35 },// T9 peraltada norte
      { s0: 3950, s1: 4265, side: 0, style: "flat", width: 1.2 },    // Zona Hotel W T11-T14
      { s0: 4325, s1: 4540, side: 0, style: "sawtooth", width: 1.3 },// Marina T15
      { s0: 4715, s1: 5000, side: 0, style: "sawtooth", width: 1.35 },// T16 final
    ],
    sausageKerbs: [
      { s: 255, side: -1, offset: 0.9, bollard: true },
      { s: 1343, side: -1, offset: 0.9, bollard: true },
      { s: 2525, side: -1, offset: 0.9, bollard: true },
      { s: 2589, side: 1, offset: 0.9, bollard: true },
      { s: 4237, side: 1, offset: 0.9, bollard: true },
      { s: 4997, side: 1, offset: 0.9 },
    ],
    runoff: { mode: "asfalto", color: 0x0e84d1, accent: 0x0b4c8a, pattern: 1 },
    runoffZones: [
      [245, 320, 1, 32],   // T1 exterior (sin lado -1 para no interferir con pitTunnel)
      [470, 560, 1, 24],   // T2
      [1260, 1390, 1, 36], // T5 horquilla
      [2495, 2560, 1, 34], // T6
      [2565, 2620, -1, 22],// T7
      [3465, 3760, 1, 36], // T9 norte
      [4220, 4270, -1, 22],// T14
      [4325, 4540, 1, 26], // Marina T15
      [4915, 5000, -1, 26],// T16
    ],
    shoulderBase: 1.5,
    wallMargins: [
      { s0: 3900, s1: 4220, side: 0, margin: -1.1 }, // Paso urbano bajo el Hotel W
    ],
    barrier: [0x1284cf, 0xebedf0],
    barrierZones: [
      { s0: 245, s1: 325, side: 1, type: "tecpro", colors: [0x1284cf, 0xebedf0] },
      { s0: 1260, s1: 1395, side: 1, type: "tecpro", colors: [0x1284cf, 0xebedf0] },
      { s0: 2495, s1: 2625, side: 0, type: "tecpro", colors: [0x1284cf, 0xebedf0] },
      { s0: 3465, s1: 3765, side: 1, type: "tecpro", colors: [0x1284cf, 0xebedf0] },
      { s0: 3920, s1: 4545, side: 0, type: "tecpro", colors: [0x1284cf, 0xebedf0] },
      { s0: 4915, s1: 5005, side: -1, type: "tecpro", colors: [0x1284cf, 0xebedf0] },
    ],
    asphaltColor: 0x4b515c, // asfalto moderno azulado de Yas Marina
    adBrands: [0, 9, 1, 5, 10, 12, 6, 15, 0, 4, 2, 14, 9, 7, 3, 11],
    // Arco luminoso del Hotel W Abu Dhabi cruzando sobre el trazado en la zona del puerto
    overArch: { s0: 3920, s1: 4070, height: 12.2, color: 0x2084cc, glow: 0x6c5cff },
    // Túnel subterráneo de salida de boxes bajo T1 y reincorporación por el lado izquierdo antes de T2
    pitTunnel: { s0: 230, s1: 355, sMerge: 445, depth: 3.8 },
    bridges: [{ s: 1920, brand: 0 }, { s: 3120, brand: 9 }],
    floodlights: true,
    yachts: true,
    pitBoxRange: [5065, 195],
    pitRampIn: 55,
    pitRampOut: 40,
    grandstands: [
      { s0: -190, s1: 170, side: 1, depth: 24, height: 16, colorIdx: 0, main: true },   // Main Grandstand
      { s0: 1260, s1: 1430, side: 1, depth: 20, height: 14, colorIdx: 2 },             // North Hairpin T5
      { s0: 2450, s1: 2640, side: 1, depth: 18, height: 13, colorIdx: 3 },             // West T6-T7
    ],
  },

  // ---- Europa y Cáucaso ----
  monaco: {
    biome: "mediterraneo",
    kerbs: [0xc61f24, 0xebedf0],
    kerbWidth: 0.78,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 215, s1: 275, side: 0, style: "flat", width: 0.8 },     // Ste Dévote
      { s0: 785, s1: 955, side: 0, style: "flat", width: 0.75 },    // Massenet-Casino
      { s0: 1135, s1: 1500, side: 0, style: "flat", width: 0.75 },  // Mirabeau-Portier
      { s0: 2100, s1: 2215, side: 0, style: "high", width: 0.95 },  // Nouvelle Chicane
      { s0: 2390, s1: 2440, side: 0, style: "flat", width: 0.78 },  // Tabac
      { s0: 2540, s1: 2795, side: 0, style: "high", width: 0.95 },  // Piscina
      { s0: 2925, s1: 3070, side: 0, style: "flat", width: 0.8 },   // Rascasse-Anthony Noghes
    ],
    sausageKerbs: [
      { s: 2124, side: -1, offset: 0.65, bollard: true },
      { s: 2157, side: 1, offset: 0.65 },
      { s: 2565, side: -1, offset: 0.65 },
      { s: 2604, side: 1, offset: 0.65 },
      { s: 2733, side: 1, offset: 0.65 },
      { s: 2763, side: -1, offset: 0.65, bollard: true },
    ],
    runoff: { mode: "asfalto", color: 0x4c5159, pattern: 0 },
    runoffZones: [
      [215, 275, -1, 11],   // Escapatoria Ste Dévote
      [1135, 1185, -1, 9],  // Escapatoria Mirabeau
      [2100, 2170, 1, 13],  // Escapatoria Nouvelle Chicane
      [2930, 2980, -1, 8],  // Escapatoria Rascasse
    ],
    shoulderBase: 1.18,
    wallMargins: [
      { s0: 300, s1: 760, side: 0, margin: -0.6 },   // Subida Beau Rivage
      { s0: 1520, s1: 2050, side: 0, margin: -0.6 }, // Túnel y bajada hacia chicane
      { s0: 2230, s1: 2520, side: 0, margin: -0.5 }, // Recta del puerto y Tabac
    ],
    asphaltColor: 0x626a76, // asfalto urbano gris-azulado más claro y pulido
    // Identidad Mónaco GP: TAG Heuer, Rolex, LVMH, Aramco, Pirelli/P Zero, Heineken 0.0 y MSC Cruises
    adBrands: [7, 2, 12, 0, 1, 7, 2, 14, 4, 9, 15, 7, 2, 12, 0, 1],
    barrier: [0xc81e24, 0xebedf0],
    urban: "mediterraneo",
    yachts: true,
    tunnel: { s0: 1560, s1: 1900, height: 6.4, openSide: -1 },
    // Barreras Tecpro bicolores en curvas reales: Ste Dévote, Casino, Mirabeau, Nouvelle Chicane, Tabac, Piscina y Rascasse
    tecproZones: [[185, 290], [850, 960], [1125, 1200], [2070, 2225], [2375, 2465], [2530, 2810], [2920, 3075]],
    barrierZones: [
      { s0: 185, s1: 290, side: 0, type: "tecpro", colors: [0xc81e24, 0xebedf0] },
      { s0: 850, s1: 960, side: 0, type: "tecpro", colors: [0xc81e24, 0xebedf0] },
      { s0: 1125, s1: 1200, side: -1, type: "tecpro", colors: [0xc81e24, 0xebedf0] },
      { s0: 2070, s1: 2225, side: 0, type: "tecpro", colors: [0xc81e24, 0xebedf0] },
      { s0: 2375, s1: 2465, side: 1, type: "tecpro", colors: [0xc81e24, 0xebedf0] },
      { s0: 2530, s1: 2810, side: 0, type: "tecpro", colors: [0xc81e24, 0xebedf0] },
      { s0: 2920, s1: 3075, side: 0, type: "tecpro", colors: [0xc81e24, 0xebedf0] },
    ],
    pitBoxRange: [3165, 115],
    pitEntryLead: 55,
    pitExitExtend: 135,
    pitRampIn: 48,
    pitRampOut: 40,
    grandstands: [
      { s0: -110, s1: 60, side: -1, depth: 10, height: 8.5, colorIdx: 1, main: true },  // Recta principal X1-X2
      { s0: 185, s1: 285, side: -1, depth: 11, height: 9, colorIdx: 0 },                // Sainte Dévote A1
      { s0: 880, s1: 970, side: -1, depth: 10, height: 8.5, colorIdx: 3 },              // Casino B
      { s0: 2380, s1: 2710, side: 1, depth: 11, height: 9, colorIdx: 2 },               // Piscina K/L/M/N/O/P
      { s0: 2820, s1: 2975, side: 1, depth: 11, height: 9.5, colorIdx: 1 },             // Tribune T (frente a boxes/Rascasse)
    ],
  },
  barcelona: {
    biome: "seco",
    kerbs: [0xc61e24, 0xebedf0],
    kerbWidth: 1.35,
    kerbAstroturf: true,
    kerbZones: [
      { s0: 680, s1: 865, side: 0, style: "sawtooth", width: 1.4 },                     // T1-T2
      { s0: 920, s1: 1185, side: 0, style: "sawtooth", width: 1.35, astroturf: true },  // T3 Renault
      { s0: 1540, s1: 1710, side: 0, style: "sawtooth", width: 1.4 },                   // T4 Repsol
      { s0: 1995, s1: 2075, side: 0, style: "high", width: 1.45 },                      // T5
      { s0: 2395, s1: 2540, side: 0, style: "high", width: 1.4 },                       // T7-T8
      { s0: 2715, s1: 2865, side: 0, style: "sawtooth", width: 1.4, astroturf: true },  // T9 Campsa
      { s0: 3335, s1: 3420, side: 0, style: "high", width: 1.45 },                      // T10 La Caixa
      { s0: 3590, s1: 3775, side: 0, style: "sawtooth", width: 1.4 },                   // T12
      { s0: 3895, s1: 4305, side: 0, style: "sawtooth", width: 1.4, astroturf: false }, // T13-T14 New Holland
    ],
    sausageKerbs: [
      { s: 714, side: 1, offset: 0.95, bollard: true },
      { s: 815, side: -1, offset: 0.95, bollard: true },
      { s: 2029, side: -1, offset: 0.95, bollard: true },
      { s: 2428, side: -1, offset: 0.95 },
      { s: 3370, side: -1, offset: 0.95, bollard: true },
    ],
    runoff: { mode: "asfalto", color: 0x454b53, accent: 0xc9961e, pattern: 1 },
    asphaltColor: 0x52565e, // asfalto mediterráneo soleado y gris medio
    adBrands: [0, 13, 1, 4, 3, 9, 6, 15, 0, 13, 2, 14, 1, 8, 11, 4],
    bridges: [{ s: 3020, brand: 0 }, { s: 410, brand: 13 }],
    runoffZones: [
      [655, 860, -1, 36],   // T1-T2
      [920, 1200, -1, 32],  // T3
      [1505, 1740, -1, 38], // T4 Repsol
      [1965, 2120, 1, 30],  // T5
      [2375, 2520, 1, 28],  // T7-T8
      [2695, 2900, -1, 34], // T9 Campsa
      [3295, 3470, 1, 38],  // T10 La Caixa
      [3570, 3820, -1, 34], // T12
      [3875, 4305, -1, 34], // T13-T14 New Holland
    ],
    // Trampas de grava reales del trazado 2023-2026 (sin chicane final) por lado y con startOffset
    gravelZones: [
      { s0: 665, s1: 775, side: -1, startOffset: 5 },    // T1: asfalto + grava trasera
      { s0: 930, s1: 1190, side: -1, startOffset: 6 },   // T3
      { s0: 1510, s1: 1730, side: -1, startOffset: 0 },  // T4 Repsol grava directa
      { s0: 1975, s1: 2110, side: 1, startOffset: 0 },   // T5 grava directa
      { s0: 2380, s1: 2495, side: 1, startOffset: 1.5 }, // T7
      { s0: 2700, s1: 2890, side: -1, startOffset: 3 },  // T9 Campsa
      { s0: 3305, s1: 3460, side: 1, startOffset: 5 },   // T10 La Caixa
      { s0: 3580, s1: 3810, side: -1, startOffset: 0 },  // T12 grava directa
      { s0: 3880, s1: 4295, side: -1, startOffset: 2 },  // T13-T14 grava extendida 2024-2026
    ],
    shoulderBase: 1.65,
    barrierZones: [
      { s0: 655, s1: 860, side: -1, type: "tyres" },
      { s0: 920, s1: 1200, side: -1, type: "tyres" },
      { s0: 1505, s1: 1740, side: -1, type: "tyres" },
      { s0: 1965, s1: 2120, side: 1, type: "tyres" },
      { s0: 2375, s1: 2520, side: 1, type: "tyres" },
      { s0: 2695, s1: 2900, side: -1, type: "tyres" },
      { s0: 3295, s1: 3470, side: 1, type: "tyres" },
      { s0: 3570, s1: 3820, side: -1, type: "tyres" },
      { s0: 3875, s1: 4305, side: -1, type: "tyres" },
    ],
    pitBoxRange: [4355, 225],
    pitEntryLead: 30,
    pitExitExtend: 40,
    pitRampIn: 75,
    pitRampOut: 85,
  },
  spielberg: {
    gradas: "moderna",
    boxes: "moderna",
    biome: "alpino",
    kerbs: [0xc81e1e, 0xebedf0],
    kerbWidth: 1.3,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 420, s1: 520, side: 0, style: "sawtooth", width: 1.3 },     // T1 Castrol
      { s0: 1355, s1: 1445, side: 0, style: "sawtooth", width: 1.3 },   // T3 Remus
      { s0: 2170, s1: 2265, side: 0, style: "sawtooth", width: 1.3 },   // T4 Rauch
      { s0: 2700, s1: 3145, side: 0, style: "sawtooth", width: 1.3 },   // T6-T7
      { s0: 3755, s1: 3845, side: 0, style: "flat", width: 1.25 },      // T9 rápida
      { s0: 3955, s1: 4055, side: 0, style: "flat", width: 1.25 },      // T10 final
    ],
    sausageKerbs: [
      { s: 453, side: 1, offset: 0.9, color: 0xe6b81c, bollard: true },
      { s: 1389, side: 1, offset: 0.9, color: 0xe6b81c },
      { s: 2204, side: 1, offset: 0.9, color: 0xe6b81c },
      { s: 2741, side: -1, offset: 0.9, color: 0xe6b81c },
      { s: 3791, side: 1, offset: 0.9, color: 0xe6b81c },
      { s: 3992, side: 1, offset: 0.9, color: 0xe6b81c, bollard: true },
    ],
    runoff: { mode: "asfalto", color: 0x454b54, accent: 0xc02424, pattern: 1 },
    asphaltColor: 0x4c5159, // asfalto alpino nítido de Estiria
    adBrands: [9, 1, 0, 3, 6, 4, 2, 15, 9, 14, 8, 11, 0, 1, 3, 7],
    bridges: [{ s: 940, brand: 9 }, { s: 1860, brand: 1 }],
    forestCorridors: [[1560, 2140], [2420, 3240]],
    runoffZones: [
      [415, 550, -1, 30],   // T1
      [1330, 1495, -1, 36], // T3 frenada y salida
      [2135, 2310, -1, 36], // T4
      [2675, 3180, 1, 32],  // T6-T7 exterior
      [3735, 4095, -1, 28], // T9-T10 gran asfalto pintado
    ],
    // Trampas de grava reales FIA 2024-2026: salida T3 con asfalto delante, T4 y T6+T7 directas
    gravelZones: [
      { s0: 1350, s1: 1485, side: -1, startOffset: 6 },
      { s0: 2145, s1: 2305, side: -1, startOffset: 0 },
      { s0: 2680, s1: 3175, side: 1, startOffset: 0 },
    ],
    // Tira estrecha de grava FIA 2024-2026 de 2,6 m tras el piano exterior en T9 y T10
    gravelStrips: [{ s0: 3745, s1: 4085, side: -1, width: 2.6 }],
    shoulderBase: 1.55,
    barrierZones: [
      { s0: 415, s1: 550, side: -1, type: "tecpro" },
      { s0: 1330, s1: 1495, side: -1, type: "tecpro" },
      { s0: 2135, s1: 2310, side: -1, type: "tecpro" },
      { s0: 2675, s1: 3180, side: 1, type: "tyres" },
      { s0: 3735, s1: 4095, side: -1, type: "tecpro" },
    ],
    pitBoxRange: [4140, 175],
    pitRampIn: 60,
    pitRampOut: 55,
  },
  silverstone: {
    boxes: "moderna",
    biome: "bosque",
    kerbs: [0x22252b, 0xebedf0], // icónicos pianos negro y blanco
    kerbWidth: 1.35,
    kerbAstroturf: true,
    kerbZones: [
      { s0: 365, s1: 685, side: 0, style: "flat", width: 1.3 },        // Abbey-Farm
      { s0: 865, s1: 1280, side: 0, style: "sawtooth", width: 1.35 },  // Village-Loop-Aintree
      { s0: 1895, s1: 2300, side: 0, style: "flat", width: 1.3 },      // Brooklands-Luffield
      { s0: 2995, s1: 3175, side: 0, style: "flat", width: 1.3 },      // Copse
      { s0: 3680, s1: 4225, side: 0, style: "sawtooth", width: 1.4 },  // Maggotts-Becketts-Chapel
      { s0: 4970, s1: 5140, side: 0, style: "sawtooth", width: 1.35 }, // Stowe
      { s0: 5490, s1: 5805, side: 0, style: "high", width: 1.4 },      // Vale-Club
    ],
    sausageKerbs: [
      { s: 897, side: 1, offset: 0.95, bollard: true },
      { s: 1041, side: -1, offset: 0.95 },
      { s: 3895, side: -1, offset: 0.95, bollard: true },
      { s: 4024, side: 1, offset: 0.95, bollard: true },
      { s: 5524, side: -1, offset: 0.95, bollard: true },
    ],
    runoff: { mode: "asfalto", color: 0x454a52, accent: 0x353a42, pattern: 0 },
    asphaltColor: 0x4e535b, // asfalto británico clásico gris oscuro
    adBrands: [5, 0, 1, 2, 6, 3, 4, 15, 5, 14, 11, 7, 0, 1, 8, 12],
    bridges: [{ s: 1580, brand: 5 }, { s: 2820, brand: 1 }, { s: 3400, brand: 2 }, { s: 4560, brand: 0 }],
    forestCorridors: [[2950, 3850], [4500, 5150]],
    runoffZones: [
      [355, 490, -1, 34],   // Abbey
      [850, 955, -1, 28],   // Village
      [1885, 2065, 1, 32],  // Brooklands
      [2130, 2315, -1, 28], // Luffield
      [2985, 3205, -1, 40], // Copse
      [3675, 4130, 0, 32],  // Maggotts-Becketts
      [4960, 5175, -1, 42], // Stowe
      [5555, 5810, -1, 34], // Club
    ],
    gravelZones: [
      { s0: 360, s1: 480, side: -1, startOffset: 4 },   // Abbey
      { s0: 855, s1: 945, side: -1, startOffset: 5 },   // Village
      { s0: 1890, s1: 2060, side: 1, startOffset: 3 },  // Brooklands
      { s0: 2135, s1: 2310, side: -1, startOffset: 4 }, // Luffield
      { s0: 2990, s1: 3195, side: -1, startOffset: 5 }, // Copse
      { s0: 3680, s1: 3840, side: -1, startOffset: 4 }, // Maggotts
      { s0: 3850, s1: 4115, side: 1, startOffset: 4 },  // Becketts
      { s0: 4965, s1: 5165, side: -1, startOffset: 2 }, // Stowe
      { s0: 5560, s1: 5800, side: -1, startOffset: 4 }, // Club
    ],
    shoulderBase: 1.75,
    barrierZones: [
      { s0: 355, s1: 490, side: -1, type: "tyres" },
      { s0: 1885, s1: 2065, side: 1, type: "tyres" },
      { s0: 2130, s1: 2315, side: -1, type: "tyres" },
      { s0: 2985, s1: 3205, side: -1, type: "tyres" },
      { s0: 3675, s1: 4130, side: 0, type: "tyres" },
      { s0: 4960, s1: 5175, side: -1, type: "tyres" },
      { s0: 5555, s1: 5810, side: -1, type: "tyres" },
    ],
    pitBoxRange: [5880, 218],
    pitRampIn: 65,
    pitRampOut: 50,
  },
  spa: {
    biome: "alpino",
    kerbs: [0xc81e1e, 0xe8bc1c], // rojo y amarillo clásicos de Valonia
    kerbWidth: 1.35,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 355, s1: 440, side: 0, style: "sawtooth", width: 1.35 },  // La Source
      { s0: 1055, s1: 1225, side: 0, style: "sawtooth", width: 1.4 }, // Eau Rouge-Raidillon
      { s0: 2395, s1: 2705, side: 0, style: "high", width: 1.4 },     // Les Combes-Malmedy
      { s0: 2980, s1: 3340, side: 0, style: "sawtooth", width: 1.35 },// Bruxelles-T9
      { s0: 3800, s1: 3930, side: 0, style: "sawtooth", width: 1.35 },// Pouhon
      { s0: 4500, s1: 4720, side: 0, style: "high", width: 1.35 },    // Fagnes
      { s0: 4915, s1: 5255, side: 0, style: "sawtooth", width: 1.35 },// Stavelot
      { s0: 6165, s1: 6280, side: 0, style: "sawtooth", width: 1.35 },// Blanchimont
      { s0: 6720, s1: 6850, side: 0, style: "high", width: 1.45 },    // Bus Stop
    ],
    sausageKerbs: [
      { s: 2433, side: 1, offset: 0.95, bollard: true },
      { s: 2505, side: -1, offset: 0.95 },
      { s: 4537, side: 1, offset: 0.95 },
      { s: 4660, side: -1, offset: 0.95 },
      { s: 6754, side: 1, offset: 0.95, bollard: true },
      { s: 6808, side: -1, offset: 0.95, bollard: true },
    ],
    runoff: { mode: "grava", color: 0xbba986 },
    paintZones: [
      { s0: 340, s1: 465, side: -1, color: 0x3b4048, accent: 0xc81e1e, pattern: 0 },  // La Source asfalto
      { s0: 980, s1: 1285, side: 0, color: 0x383d45, accent: 0xe2b41a, pattern: 0 },  // Eau Rouge-Raidillon asfalto belga
      { s0: 6700, s1: 6865, side: 0, color: 0x3b4048, accent: 0xc81e1e, pattern: 0 }, // Bus Stop asfalto
    ],
    runoffZones: [
      [340, 470, -1, 24],   // La Source
      [1020, 1280, -1, 28], // Raidillon exterior ampliado
      [1080, 1260, 1, 18],  // Raidillon interior
      [2380, 2720, -1, 32], // Les Combes grava
      [2965, 3165, -1, 34], // Bruxelles grava
      [3770, 3960, 1, 36],  // Pouhon grava
      [4490, 4740, 0, 28],  // Fagnes grava
      [4900, 5265, -1, 32], // Stavelot grava
      [6145, 6295, 1, 30],  // Blanchimont grava
      [6700, 6865, 0, 22],  // Bus Stop
    ],
    shoulderBase: 1.55,
    wallMargins: [
      { s0: 520, s1: 920, side: 0, margin: -1.3 },   // Bajada a Eau Rouge
      { s0: 1350, s1: 2280, side: 0, margin: -1.4 }, // Recta Kemmel entre guardarraíles
      { s0: 5350, s1: 6080, side: 0, margin: -1.2 }, // Aproximación rápida a Blanchimont
    ],
    barrierZones: [
      { s0: 1020, s1: 1290, side: 0, type: "tecpro" },
      { s0: 340, s1: 470, side: -1, type: "tyres" },
      { s0: 2380, s1: 2720, side: -1, type: "tyres" },
      { s0: 2965, s1: 3165, side: -1, type: "tyres" },
      { s0: 3770, s1: 3960, side: 1, type: "tyres" },
      { s0: 4490, s1: 4740, side: 0, type: "tyres" },
      { s0: 4900, s1: 5265, side: -1, type: "tyres" },
      { s0: 6145, s1: 6295, side: 1, type: "tyres" },
    ],
    asphaltColor: 0x4b5058, // asfalto clásico oscuro y gastado de las Ardenas
    // Identidad GP de Bélgica: Aramco, Pirelli, DHL, Heineken 0.0, AWS, Lenovo, P Zero, Qatar Airways
    adBrands: [0, 1, 3, 4, 6, 8, 14, 15, 0, 1, 2, 5, 3, 4, 6, 11],
    barrier: [0xc81e1e, 0xe8e8e6],
    // Pórticos icónicos: entrada de Eau Rouge, recta de Kemmel, Malmedy, Paul Frère y aproximación a Blanchimont
    bridges: [{ s: 820, brand: 0 }, { s: 1620, brand: 1 }, { s: 2120, brand: 4 }, { s: 4305, brand: 6 }, { s: 6080, brand: 3 }],
    // Corredores cerrados de coníferas pegados a la valla en Kemmel, Les Combes y Blanchimont
    forestCorridors: [[1260, 2240], [2340, 3060], [4980, 6280]],
    pitBoxRange: [6925, 315],
    pitRampIn: 60,
    pitRampOut: 85,
  },
  hungaroring: {
    gradas: "moderna",
    boxes: "moderna", // nuevo complejo de boxes y grada principal 2025-2026
    biome: "seco",
    kerbs: [0xc41e24, 0xebedf0, 0x1c7a3c], // tricolor húngaro
    kerbWidth: 1.3,
    kerbAstroturf: true,
    kerbZones: [
      { s0: 600, s1: 690, side: 0, style: "sawtooth", width: 1.35 },  // T1
      { s0: 1085, s1: 1185, side: 0, style: "sawtooth", width: 1.3 }, // T2
      { s0: 1785, s1: 1870, side: 0, style: "sawtooth", width: 1.3 }, // T4 Mansell
      { s0: 2005, s1: 2150, side: 0, style: "sawtooth", width: 1.3 }, // T5
      { s0: 2365, s1: 2470, side: 0, style: "high", width: 1.4 },     // Chicane T6-T7
      { s0: 2580, s1: 3155, side: 0, style: "sawtooth", width: 1.3 }, // T8-T11
      { s0: 3510, s1: 3850, side: 0, style: "high", width: 1.4 },     // T12-T13
      { s0: 3995, s1: 4165, side: 0, style: "sawtooth", width: 1.35 },// T14
    ],
    sausageKerbs: [
      { s: 636, side: 1, offset: 0.9, bollard: true },
      { s: 2391, side: 1, offset: 0.9, bollard: true },
      { s: 2436, side: -1, offset: 0.9, bollard: true },
      { s: 3540, side: 1, offset: 0.9 },
      { s: 3790, side: -1, offset: 0.9, bollard: true },
    ],
    runoff: { mode: "asfalto", color: 0x454b53, accent: 0x227038, pattern: 1 },
    asphaltColor: 0x4c515a, // reasfaltado de recta principal 2025-2026
    adBrands: [8, 1, 0, 4, 3, 6, 14, 15, 8, 2, 9, 11, 0, 1, 4, 13],
    bridges: [{ s: 1575, brand: 8 }, { s: 2820, brand: 1 }],
    runoffZones: [
      [585, 715, -1, 36],   // T1
      [1070, 1210, 1, 28],  // T2
      [1765, 1905, 1, 28],  // T4 Mansell
      [1990, 2170, -1, 30], // T5
      [3050, 3195, -1, 28], // T11
      [3485, 3625, -1, 30], // T12
      [3735, 3875, 1, 28],  // T13
      [3985, 4185, -1, 28], // T14
    ],
    // Trampas de grava reales en Hungaroring por lado y con startOffset
    gravelZones: [
      { s0: 595, s1: 705, side: -1, startOffset: 8 },  // T1
      { s0: 1775, s1: 1895, side: 1, startOffset: 2 }, // T4 Mansell
      { s0: 1995, s1: 2165, side: -1, startOffset: 0 },// T5 grava directa
      { s0: 3060, s1: 3185, side: -1, startOffset: 3 },// T11
      { s0: 3495, s1: 3615, side: -1, startOffset: 2 },// T12
    ],
    shoulderBase: 1.5,
    barrierZones: [
      { s0: 585, s1: 715, side: -1, type: "tyres" },
      { s0: 1765, s1: 1905, side: 1, type: "tyres" },
      { s0: 1990, s1: 2170, side: -1, type: "tyres" },
      { s0: 3050, s1: 3195, side: -1, type: "tyres" },
      { s0: 3485, s1: 3625, side: -1, type: "tyres" },
      { s0: 3735, s1: 4185, side: 0, type: "tecpro" },
    ],
    pitBoxRange: [4235, 200],
    pitRampIn: 65,
    pitRampOut: 55,
  },
  zandvoort: {
    biome: "dunas",
    kerbs: [0xe86a12, 0xebedf0], // icónicos pianos naranja y blanco del GP de Países Bajos
    kerbWidth: 1.3,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 375, s1: 530, side: 0, style: "sawtooth", width: 1.3 },    // Tarzanbocht T1
      { s0: 725, s1: 815, side: 0, style: "flat", width: 1.25 },       // Gerlachbocht T2
      { s0: 845, s1: 960, side: 0, style: "flat", width: 1.25 },       // Hugenholtzbocht T3 peraltada
      { s0: 1670, s1: 1885, side: 0, style: "flat", width: 1.3 },      // Hunserug–Scheivlak T7
      { s0: 2065, s1: 2635, side: 0, style: "sawtooth", width: 1.35 }, // Masters–T9–T10
      { s0: 3140, s1: 3295, side: 0, style: "high", width: 1.4 },      // Chicane Hans Ernst T11–T12
      { s0: 3535, s1: 3910, side: 0, style: "flat", width: 1.25 },     // Kumho–Arie Luyendykbocht T13–T14
    ],
    sausageKerbs: [
      { s: 445, side: 1, offset: 0.9, bollard: true },
      { s: 3174, side: 1, offset: 0.95, bollard: true },
      { s: 3230, side: -1, offset: 0.95, bollard: true },
    ],
    runoff: { mode: "grava", color: 0xd8c89e },
    runoffZones: [
      [365, 545, -1, 34],   // Tarzanbocht grava
      [720, 815, -1, 20],   // Gerlachbocht grava
      [1670, 1890, -1, 28], // Scheivlak grava
      [2055, 2165, -1, 28], // Masters T8
      [2285, 2425, -1, 26], // T9
      [2525, 2645, 1, 26],  // T10 Vodafone
      [3130, 3295, 0, 22],  // Hans Ernst
      [3525, 3665, -1, 24], // Kumho T13
    ],
    shoulderBase: 1.45,
    wallMargins: [
      { s0: 825, s1: 975, side: 1, margin: -1.4 },   // Muro exterior del peralte en Hugenholtz
      { s0: 1030, s1: 1620, side: 0, margin: -1.0 }, // Bajada rápida entre dunas hacia Scheivlak
      { s0: 2680, s1: 3100, side: 0, margin: -1.1 }, // Enlace rápido hacia Hans Ernst
      { s0: 3680, s1: 3960, side: -1, margin: -1.6 },// Muro exterior peraltado de Arie Luyendyk
    ],
    barrierZones: [
      { s0: 365, s1: 545, side: -1, type: "tyres" },
      { s0: 815, s1: 985, side: 1, type: "tecpro" },
      { s0: 1670, s1: 1890, side: -1, type: "tyres" },
      { s0: 2055, s1: 2425, side: -1, type: "tyres" },
      { s0: 2525, s1: 2645, side: 1, type: "tyres" },
      { s0: 3130, s1: 3295, side: 0, type: "tyres" },
      { s0: 3540, s1: 3965, side: -1, type: "tecpro" },
    ],
    asphaltColor: 0x525760, // asfalto costero con arena fina de las dunas
    adBrands: [4, 1, 0, 3, 6, 14, 15, 2, 4, 4, 8, 9, 0, 1, 11, 4],
    bridges: [{ s: 1460, brand: 4 }, { s: 2905, brand: 1 }],
    bankings: [
      { s0: 805, s1: 995, angle: 0.34, ramp: 35 },   // Hugenholtzbocht (Curva 3, ~19°)
      { s0: 3715, s1: 4020, angle: -0.32, ramp: 55 }, // Arie Luyendykbocht (Curva 14, ~18°)
    ],
    pitBoxRange: [4025, 165],
    pitEntryLead: 40,
    pitExitExtend: 85,
    pitRampIn: 55,
    pitRampOut: 55,
    grandstands: [
      { s0: -190, s1: 150, side: -1, depth: 20, height: 14, colorIdx: 5, main: true }, // Main / Ben Pon
      { s0: 360, s1: 520, side: -1, depth: 16, height: 12, colorIdx: 5 },               // Tarzan-In
      { s0: 3120, s1: 3260, side: -1, depth: 14, height: 10.5, colorIdx: 0 },           // Arena
    ],
  },
  monza: {
    boxes: "moderna",
    gradas: "clasica",
    biome: "bosque",
    kerbs: [0x197d3a, 0xebedf0, 0xc21f24], // tricolor italiano verde, blanco y rojo
    kerbWidth: 1.35,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 895, s1: 1020, side: 0, style: "flat", width: 1.4 },     // Rettifilo T1–T2 (pianos planos 2024–2026)
      { s0: 2115, s1: 2235, side: 0, style: "flat", width: 1.4 },    // Variante della Roggia T4–T5
      { s0: 2495, s1: 2635, side: 0, style: "sawtooth", width: 1.3 },// Curva di Lesmo 1
      { s0: 2845, s1: 2945, side: 0, style: "sawtooth", width: 1.3 },// Curva di Lesmo 2
      { s0: 3925, s1: 4195, side: 0, style: "flat", width: 1.4 },    // Variante Ascari T8–T10 (sin escalón interior)
      { s0: 5100, s1: 5325, side: 0, style: "sawtooth", width: 1.35 },// Curva Alboreto (Parabolica)
    ],
    sausageKerbs: [
      { s: 932, side: 1, offset: 0.9, bollard: true },
      { s: 972, side: -1, offset: 0.9, bollard: true },
      { s: 2148, side: -1, offset: 0.9, bollard: true },
      { s: 2188, side: 1, offset: 0.9, bollard: true },
      { s: 3960, side: -1, offset: 0.9, bollard: true },
    ],
    runoff: { mode: "grava", color: 0xc2b28b },
    asphaltColor: 0x3f444c, // reasfaltado negro oscuro integral 2024–2026 del Parco di Monza
    adBrands: [1, 14, 4, 0, 9, 8, 13, 15, 1, 3, 2, 6, 14, 4, 1, 7],
    // Puentes/pórticos clásicos en recta principal, Curva Grande, Serraglio, Ascari y aproximación a Parabolica
    bridges: [{ s: 680, brand: 0 }, { s: 1740, brand: 1 }, { s: 3080, brand: 13 }, { s: 3420, brand: 14 }, { s: 4720, brand: 4 }],
    // Arboleda densa del Parco di Monza flanqueando las largas rectas
    forestCorridors: [[1120, 2360], [2680, 4860]],
    paintZones: [
      { s0: 885, s1: 975, side: -1, color: 0x3c4149, accent: 0x2a6638, pattern: 0 },  // Escapatoria recta de Rettifilo
      { s0: 2105, s1: 2195, side: 1, color: 0x3c4149, accent: 0x2a6638, pattern: 0 }, // Escapatoria recta della Roggia
      { s0: 5125, s1: 5285, side: 1, color: 0x3c4149, accent: 0x3c4149, pattern: 0 }, // Franja asfáltica Parabolica
    ],
    runoffZones: [
      [872, 934, -1, 28],  // Rettifilo, exterior de la primera derecha
      [940, 1020, 1, 21],  // salida de la segunda curva
      [2105, 2245, 0, 28],  // Della Roggia T4–T5
      [2490, 2645, -1, 26], // Lesmo 1 grava
      [2840, 2955, -1, 28], // Lesmo 2 grava
      [3920, 4215, 0, 32],  // Ascari
      [5095, 5330, -1, 38], // Alboreto / Parabolica grava exterior
    ],
    gravelStrips: [
      { s0: 970, s1: 1055, side: 1, width: 2.6 },   // Tira de grava salida de T2
      { s0: 2185, s1: 2270, side: -1, width: 2.6 }, // Tira de grava salida de T5
      { s0: 4135, s1: 4240, side: 1, width: 2.8 },  // Tira de grava salida de Ascari
    ],
    shoulderBase: 1.55,
    wallMargins: [
      { s0: 1180, s1: 2040, side: 0, margin: -1.1 }, // Curva Grande–Serraglio
      { s0: 3040, s1: 3860, side: 0, margin: -1.3 }, // Serraglio hacia Ascari
      { s0: 4270, s1: 5020, side: 0, margin: -1.2 }, // Recta hacia Parabolica
    ],
    barrierZones: [
      { s0: 880, s1: 1035, side: 0, type: "tecpro" },
      { s0: 2100, s1: 2250, side: 0, type: "tecpro" },
      { s0: 2490, s1: 2645, side: -1, type: "tyres" },
      { s0: 2840, s1: 2955, side: -1, type: "tyres" },
      { s0: 3920, s1: 4220, side: 0, type: "tecpro" },
      { s0: 5090, s1: 5335, side: -1, type: "tecpro" },
    ],
    pitBoxRange: [5685, 250],
    pitRampIn: 65,
    pitRampOut: 50,
  },
  madrid: {
    gradas: "moderna",
    boxes: "moderna", // nuevo edificio modular IFEMA de 3 plantas y terraces Paddock Club
    biome: "seco",
    kerbs: [0xc41e26, 0xebedf0], // rojo y blanco FIA
    kerbWidth: 1.25,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 175, s1: 430, side: 0, style: "sawtooth", width: 1.25 },  // T1–T3 IFEMA
      { s0: 1275, s1: 1890, side: 0, style: "sawtooth", width: 1.25 }, // T5–T9 Subida de las Cárcavas
      { s0: 2270, s1: 2770, side: 0, style: "flat", width: 1.3 },      // T12 La Monumental peraltada
      { s0: 3060, s1: 3340, side: 0, style: "sawtooth", width: 1.25 }, // T13–T15
      { s0: 3710, s1: 3840, side: 0, style: "high", width: 1.35 },     // Chicane T17–T18
      { s0: 4570, s1: 5090, side: 0, style: "sawtooth", width: 1.25 }, // Sector final IFEMA T20–T22
    ],
    sausageKerbs: [
      { s: 204, side: -1, offset: 0.9, bollard: true },
      { s: 252, side: 1, offset: 0.9, bollard: true },
      { s: 1305, side: -1, offset: 0.9, bollard: true },
      { s: 3093, side: -1, offset: 0.9, bollard: true },
      { s: 3799, side: 1, offset: 0.9, bollard: true },
      { s: 4600, side: -1, offset: 0.9, bollard: true },
      { s: 5059, side: 1, offset: 0.9, bollard: true },
    ],
    runoff: { mode: "asfalto", color: 0x444952, accent: 0xb62a24, pattern: 2 },
    runoffZones: [
      [175, 232, 1, 18],    // T1 exterior (IFEMA curva 1)
      [238, 295, -1, 22],   // T2 exterior escapatoria roja/gris
      [1265, 1332, 1, 26],  // Frenada T5 tras recta Hortaleza (sin invadir T6)
      [1990, 2080, -1, 18], // T10–T11
      [2260, 2815, -1, 30], // Exterior de La Monumental
      [3055, 3150, 1, 24],  // T13
      [3745, 3850, -1, 22], // T18
      [4570, 4675, 1, 20],  // T20
    ],
    gravelZones: [
      { s0: 1270, s1: 1328, side: 1, startOffset: 5 },  // T5 exterior (sin solapar con T6)
      { s0: 2260, s1: 2810, side: -1, startOffset: 3 }, // Trampa de grava exterior en La Monumental (T12)
      { s0: 3060, s1: 3145, side: 1, startOffset: 4 },  // T13
      { s0: 3760, s1: 3845, side: -1, startOffset: 4 }, // T18
    ],
    shoulderBase: 1.28,
    wallMargins: [
      { s0: 460, s1: 1240, side: 0, margin: -1.1 },  // Recta larga hacia Hortaleza T5
      { s0: 2790, s1: 3040, side: 0, margin: -1.0 }, // Enlace rápido tras La Monumental
      { s0: 3860, s1: 4540, side: 0, margin: -1.2 }, // Corredor estrecho junto a pabellones IFEMA
    ],
    barrierZones: [
      { s0: 175, s1: 295, side: 0, type: "tecpro" },
      { s0: 460, s1: 1240, side: 0, type: "concrete" },
      { s0: 1270, s1: 1415, side: 1, type: "tecpro" },
      { s0: 2260, s1: 2815, side: -1, type: "tecpro" },
      { s0: 3055, s1: 3150, side: 1, type: "tecpro" },
      { s0: 3745, s1: 3850, side: -1, type: "tecpro" },
      { s0: 3860, s1: 4540, side: 0, type: "concrete" },
    ],
    asphaltColor: 0x565c66, // asfalto semiurbano nuevo de IFEMA/Valdebebas
    adBrands: [13, 0, 1, 4, 12, 6, 15, 14, 13, 3, 7, 11, 0, 13, 8, 9],
    bridges: [{ s: 1220, brand: 13 }, { s: 3915, brand: 0 }],
    bankings: [
      { s0: 2285, s1: 2750, angle: -Math.atan(.24), ramp: 65 }, // La Monumental (Curva 12, peralte real 24% ≈ 13,5°)
    ],
    pitBoxRange: [5170, 120],
    pitEntryLead: 40,
    pitExitExtend: 120,
    pitRampIn: 55,
    pitRampOut: 65,
    grandstands: [
      { s0: -180, s1: 150, side: -1, depth: 20, height: 14, colorIdx: 1, main: true }, // Recta principal 1A/1/2
      { s0: 195, s1: 310, side: -1, depth: 14, height: 11, colorIdx: 0 },               // Turn 1
      { s0: 2980, s1: 3160, side: 1, depth: 16, height: 12, colorIdx: 5 },              // La Monumental
    ],
  },
  baku: {
    boxes: "moderna",
    biome: "seco",
    kerbs: [0xc82026, 0xebedf0], // rojo y blanco FIA urbanos
    kerbWidth: 1.05,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 155, s1: 210, side: -1, style: "flat", width: 0.95 }, // T1 solo vértice interior (salida pintada desde 2025)
      { s0: 155, s1: 215, side: 1, style: "none" },               // T1 sin piano exterior (evita piano automático en salida T1)
      { s0: 495, s1: 555, side: 0, style: "flat", width: 0.95 },  // T2
      { s0: 1370, s1: 1425, side: 0, style: "flat", width: 0.9 },  // T3
      { s0: 1605, s1: 1660, side: 0, style: "flat", width: 0.9 },  // T4
      { s0: 1935, s1: 2045, side: 0, style: "flat", width: 0.9 },  // T5–T6
      { s0: 2590, s1: 2810, side: 0, style: "flat", width: 0.85 }, // Subida estrecha del Castillo T8–T10
      { s0: 3610, s1: 3670, side: 0, style: "flat", width: 0.95 }, // T15
      { s0: 3965, s1: 4025, side: 0, style: "flat", width: 0.95 }, // T16 acceso recta costera
    ],
    runoff: { mode: "asfalto", color: 0x4e5259, accent: 0x3b3f47, pattern: 0 },
    runoffZones: [
      [155, 225, 1, 22],   // Vía de escape T1
      [495, 565, 1, 20],   // Vía de escape T2
      [1360, 1440, 1, 24], // Vía de escape T3
      [1595, 1675, -1, 18],// Vía de escape T4
      [2375, 2455, -1, 22],// Vía de escape T7
      [3605, 3685, 1, 22], // Vía de escape T15
      [3960, 4040, 1, 18], // Salida T16
    ],
    shoulderBase: 1.18,
    wallMargins: [
      { s0: 600, s1: 1330, side: 0, margin: -1.1 },  // Avenida Rashid Behbudov
      { s0: 2560, s1: 3120, side: 0, margin: -1.4 }, // Cuello estrecho de la muralla T8–T10
      { s0: 4060, s1: 5680, side: 0, margin: -1.1 }, // Recta costera a fondo de Neftchilar
    ],
    asphaltColor: 0x5f6672, // asfalto urbano claro del bulevar y casco viejo de Bakú
    adBrands: [5, 0, 1, 3, 4, 6, 15, 14, 5, 9, 10, 2, 0, 1, 8, 11],
    // Muralla medieval almenada del castillo en la estrecha subida del casco histórico (T8–T10)
    castleWall: { s0: 2560, s1: 3120, side: 1 },
    bridges: [{ s: 1180, brand: 5 }, { s: 5280, brand: 0 }],
    tecproZones: [[155, 230], [495, 570], [1360, 1450], [1595, 1680], [2375, 2460], [2540, 3140], [3605, 3690], [3960, 4045]],
    barrierZones: [
      { s0: 155, s1: 230, side: 1, type: "tecpro" },
      { s0: 495, s1: 570, side: 1, type: "tecpro" },
      { s0: 1360, s1: 1450, side: 1, type: "tecpro" },
      { s0: 1595, s1: 1680, side: -1, type: "tecpro" },
      { s0: 2375, s1: 2460, side: -1, type: "tecpro" },
      { s0: 2540, s1: 3140, side: 0, type: "tecpro" },
      { s0: 3605, s1: 3690, side: 1, type: "tecpro" },
      { s0: 3960, s1: 4045, side: 1, type: "tecpro" },
    ],
    pitBoxRange: [5765, 115],
    pitEntryLead: 110,
    pitRampIn: 50,
    pitRampOut: 55,
    grandstands: [
      { s0: -190, s1: 155, side: 1, depth: 16, height: 12, colorIdx: 0, main: true },   // Absheron Main
      { s0: 165, s1: 245, side: 1, depth: 12, height: 9.5, colorIdx: 1 },               // Turn 1
      { s0: 3900, s1: 4040, side: 1, depth: 12, height: 9.5, colorIdx: 3 },             // Azneft T16
    ],
    urban: "piedra",
  },

  // ---- América ----
  miami: {
    boxes: "moderna",
    biome: "tropical",
    kerbs: [0xc82026, 0xebedf0], // rojo y blanco FIA sobre escapatorias azul agua
    kerbWidth: 1.2,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 210, s1: 490, side: 0, style: "sawtooth", width: 1.25 },    // T1-T3
      { s0: 945, s1: 1625, side: 0, style: "sawtooth", width: 1.25 },   // T4-T8 Marina
      { s0: 2970, s1: 3270, side: 0, style: "sawtooth", width: 1.25 },  // T11-T13
      { s0: 3305, s1: 3485, side: 0, style: "high", width: 1.35 },      // T14-T15 chicane bajo autopista
      { s0: 4735, s1: 4830, side: 0, style: "high", width: 1.3 },       // T17 horquilla
    ],
    sausageKerbs: [
      { s: 252, side: 1, offset: 0.9, bollard: true },
      { s: 1533, side: -1, offset: 0.9 },
      { s: 3004, side: -1, offset: 0.9, bollard: true },
      { s: 3331, side: -1, offset: 0.9, bollard: true },
      { s: 3361, side: 1, offset: 0.9, bollard: true },
      { s: 4777, side: -1, offset: 0.9, bollard: true },
    ],
    runoff: { mode: "asfalto", color: 0x1eb0d4, accent: 0x146e98, pattern: 2 },
    runoffZones: [
      [205, 315, -1, 24],   // T1 exterior
      [320, 395, 1, 14],    // T2-T3
      [1470, 1615, 1, 22],  // T7-T8 Marina exterior
      [2960, 3055, 1, 26],  // T11 exterior
      [3295, 3490, 0, 10],  // T14-T15 chicane
      [4710, 4845, 1, 30],  // T17 horquilla exterior
    ],
    shoulderBase: 1.24,
    wallMargins: [
      { s0: 520, s1: 920, side: 0, margin: -1.1 },   // Curvón rápido tras T3
      { s0: 1650, s1: 2900, side: 0, margin: -1.2 }, // Recta trasera hacia T11
      { s0: 3160, s1: 3510, side: 0, margin: -1.2 }, // Sección estrecha bajo puente
      { s0: 3550, s1: 4680, side: 0, margin: -1.3 }, // Recta larga hacia T17
    ],
    asphaltColor: 0x545b66, // asfalto moderno de campus Hard Rock Stadium
    adBrands: [10, 11, 6, 0, 1, 4, 15, 14, 10, 12, 7, 3, 10, 11, 9, 8],
    bridges: [{ s: 2920, brand: 10 }, { s: 4520, brand: 11 }],
    barrierZones: [
      { s0: 520, s1: 920, side: 0, type: "concrete" },
      { s0: 1650, s1: 2920, side: 0, type: "concrete" },
      { s0: 3240, s1: 3520, side: 0, type: "concrete" },
      { s0: 3540, s1: 4690, side: 0, type: "concrete" },
      { s0: 200, s1: 330, side: -1, type: "tecpro", colors: [0x1a7cc8, 0xebedf0] },
      { s0: 1470, s1: 1620, side: 1, type: "tecpro", colors: [0x1a7cc8, 0xebedf0] },
      { s0: 2955, s1: 3060, side: 1, type: "tecpro", colors: [0x1a7cc8, 0xebedf0] },
      { s0: 3300, s1: 3495, side: 0, type: "tecpro", colors: [0x1a7cc8, 0xebedf0] },
      { s0: 4705, s1: 4850, side: 1, type: "tecpro", colors: [0x1a7cc8, 0xebedf0] },
    ],
    barrier: [0x1a7cc8, 0xebedf0],
    pitBoxRange: [5245, 145],
    pitEntryLead: 60,
    pitExitExtend: 105,
    pitRampIn: 65,
    pitRampOut: 75,
    grandstands: [
      { s0: -190, s1: 150, side: -1, depth: 20, height: 14, colorIdx: 0, main: true }, // Start/Finish Main
      { s0: 200, s1: 340, side: -1, depth: 14, height: 11, colorIdx: 3 },               // Turn 1 North
      { s0: 1180, s1: 1460, side: -1, depth: 13, height: 10, colorIdx: 2 },             // Marina T6-T8
      { s0: 3000, s1: 3260, side: 1, depth: 13, height: 10, colorIdx: 4 },              // Beach T11-T13
      { s0: 4720, s1: 4900, side: 1, depth: 14, height: 11, colorIdx: 1 },              // Turn 18
    ],
  },
  montreal: {
    biome: "bosque",
    kerbs: [0xc41e24, 0xebedf0],
    kerbWidth: 1.22,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 225, s1: 405, side: 0, style: "sawtooth", width: 1.25 },  // S de Senna T1-T2
      { s0: 700, s1: 825, side: 0, style: "high", width: 1.35 },      // T3-T4
      { s0: 1230, s1: 1365, side: 0, style: "high", width: 1.35 },    // T6-T7
      { s0: 1980, s1: 2105, side: 0, style: "high", width: 1.35 },    // T8-T9
      { s0: 2670, s1: 2755, side: 0, style: "sawtooth", width: 1.25 },// Horquilla T10
      { s0: 3865, s1: 3985, side: 0, style: "high", width: 1.4 },     // Chicane T13-T14 Muro de los Campeones
    ],
    sausageKerbs: [
      { s: 351, side: 1, offset: 0.9, bollard: true },
      { s: 732, side: 1, offset: 0.9, bollard: true },
      { s: 786, side: -1, offset: 0.9, bollard: true },
      { s: 1263, side: -1, offset: 0.9, bollard: true },
      { s: 2012, side: 1, offset: 0.9, bollard: true },
      { s: 2066, side: -1, offset: 0.9, bollard: true },
      { s: 3899, side: 1, offset: 0.9, bollard: true },
      { s: 3944, side: -1, offset: 0.9, bollard: true },
    ],
    runoff: { mode: "asfalto", color: 0x40464e, accent: 0x266436, pattern: 0 },
    asphaltColor: 0x474c54, // reasfaltado integral 2024-2026 de la Île Notre-Dame
    adBrands: [1, 0, 6, 4, 11, 3, 15, 14, 1, 2, 7, 10, 0, 8, 9, 1],
    bridges: [{ s: 1960, brand: 1 }, { s: 3320, brand: 6 }],
    forestCorridors: [[720, 1860], [2180, 2980]],
    runoffZones: [
      [220, 310, 1, 22],   // T1
      [295, 425, -1, 24],  // T2 exterior Senna
      [1220, 1310, 1, 14], // T6 exterior
      [1970, 2055, -1, 16],// T8 exterior
      [2635, 2785, -1, 34],// Horquilla T10
      [3875, 3960, -1, 12],// T13-T14 escapatoria izquierda
    ],
    // Trampas de grava reales en Montreal: S de Senna (T2) y Horquilla (T10) tras el asfalto
    gravelZones: [
      { s0: 295, s1: 420, side: -1, startOffset: 5 },  // T2 Senna
      { s0: 2640, s1: 2780, side: -1, startOffset: 9 },// Horquilla T10
    ],
    shoulderBase: 1.32,
    wallMargins: [
      { s0: 450, s1: 690, side: 0, margin: -1.3 },   // Muros cercanos tras T2
      { s0: 840, s1: 1200, side: 0, margin: -1.4 },  // Recta hasta T6
      { s0: 1380, s1: 1950, side: 0, margin: -1.3 }, // Subida hacia T8
      { s0: 2800, s1: 3840, side: 0, margin: -1.4 }, // Recta del Casino hacia T13
      { s0: 3945, s1: 4050, side: 1, margin: -1.8 }, // Muro de los Campeones pegado a la salida de T14
    ],
    barrierZones: [
      { s0: 450, s1: 690, side: 0, type: "concrete" },
      { s0: 840, s1: 1200, side: 0, type: "concrete" },
      { s0: 1380, s1: 1950, side: 0, type: "concrete" },
      { s0: 2800, s1: 3840, side: 0, type: "concrete" },
      { s0: 3940, s1: 4100, side: 1, type: "concrete" }, // Muro de los Campeones
      { s0: 220, s1: 310, side: 1, type: "tecpro" },
      { s0: 295, s1: 425, side: -1, type: "tecpro" },
      { s0: 1220, s1: 1315, side: 1, type: "tecpro" },
      { s0: 1970, s1: 2060, side: -1, type: "tecpro" },
      { s0: 2635, s1: 2790, side: -1, type: "tecpro" },
    ],
    pitBoxRange: [4015, 145],
    pitRampIn: 55,
    pitRampOut: 75,
    grandstands: [
      { s0: -170, s1: 130, side: 1, depth: 18, height: 13, colorIdx: 1, main: true },   // Grandstand 1 Main
      { s0: 210, s1: 360, side: 1, depth: 14, height: 10.5, colorIdx: 0 },              // Turn 1-2 (11/12)
      { s0: 3780, s1: 3920, side: 1, depth: 13, height: 10, colorIdx: 3 },             // Wall of Champions
    ],
  },
  austin: {
    gradas: "moderna",
    boxes: "moderna",
    biome: "seco",
    kerbs: [0xc21e26, 0xebedf0, 0x1b4ca0],
    kerbWidth: 1.35,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 620, s1: 710, side: 0, style: "sawtooth", width: 1.4 },    // T1
      { s0: 1245, s1: 2020, side: 0, style: "sawtooth", width: 1.35 }, // Eses T2-T6
      { s0: 2155, s1: 2225, side: 0, style: "sawtooth", width: 1.3 },  // T8-T9
      { s0: 2545, s1: 2635, side: 0, style: "high", width: 1.4 },      // T11
      { s0: 3745, s1: 3835, side: 0, style: "sawtooth", width: 1.4 },  // T12
      { s0: 3975, s1: 4335, side: 0, style: "high", width: 1.4 },      // Estadio T13-T15
      { s0: 4580, s1: 4780, side: 0, style: "sawtooth", width: 1.35 }, // T16-T18
      { s0: 5020, s1: 5095, side: 0, style: "sawtooth", width: 1.35 }, // T19
      { s0: 5315, s1: 5395, side: 0, style: "sawtooth", width: 1.4 },  // T20
    ],
    sausageKerbs: [
      { s: 665, side: -1, offset: 0.95, bollard: true },
      { s: 2594, side: -1, offset: 0.95, bollard: true },
      { s: 3779, side: -1, offset: 0.95, bollard: true },
      { s: 4019, side: 1, offset: 0.95 },
      { s: 4298, side: -1, offset: 0.95, bollard: true },
      { s: 5363, side: -1, offset: 0.95, bollard: true },
    ],
    runoff: { mode: "asfalto", color: 0x1c4f99, accent: 0xc22026, pattern: 2 },
    runoffZones: [
      [620, 725, 1, 36],   // T1
      [1255, 2020, 0, 26], // Eses T2-T6
      [2545, 2655, 1, 34], // T11
      [3740, 3850, 1, 38], // T12
      [3970, 4145, -1, 30],// Estadio T13-T14
      [4225, 4345, 1, 32], // T15
      [4580, 4790, -1, 28],// T16-T18
      [5010, 5115, 1, 30], // T19
      [5310, 5405, 1, 28], // T20
    ],
    gravelZones: [
      { s0: 3745, s1: 3840, side: 1, startOffset: 9 }, // T12 exterior
      { s0: 5015, s1: 5110, side: 1, startOffset: 6 }, // T19 exterior
    ],
    gravelStrips: [
      { s0: 1700, s1: 1790, side: 1, width: 2.6 }, // T6 exterior
      { s0: 2560, s1: 2645, side: 1, width: 2.6 }, // T11 salida
    ],
    shoulderBase: 1.7,
    barrier: [0x1b4ca0, 0xebedf0],
    barrierZones: [
      { s0: 620, s1: 730, side: 1, type: "tecpro", colors: [0x1b4ca0, 0xebedf0] },
      { s0: 2545, s1: 2660, side: 1, type: "tecpro", colors: [0x1b4ca0, 0xebedf0] },
      { s0: 3740, s1: 3855, side: 1, type: "tecpro", colors: [0x1b4ca0, 0xebedf0] },
      { s0: 3970, s1: 4350, side: 0, type: "tecpro", colors: [0x1b4ca0, 0xebedf0] },
      { s0: 5010, s1: 5120, side: 1, type: "tecpro", colors: [0x1b4ca0, 0xebedf0] },
      { s0: 5310, s1: 5405, side: 1, type: "tecpro", colors: [0x1b4ca0, 0xebedf0] },
      { s0: 1255, s1: 2020, side: 0, type: "tyres" },
    ],
    asphaltColor: 0x4c525c, // asfalto tejano oscuro con contraste de escapatorias tricolor
    adBrands: [1, 6, 11, 10, 0, 3, 15, 14, 6, 11, 4, 8, 1, 0, 10, 7],
    bridges: [{ s: 2860, brand: 6 }, { s: 4415, brand: 1 }],
    pitBoxRange: [5410, 290],
    pitRampIn: 55,
    pitRampOut: 65,
  },
  mexico: {
    gradas: "moderna",
    boxes: "moderna",
    biome: "seco",
    kerbs: [0x197d3a, 0xebedf0, 0xc21f24],
    kerbWidth: 1.3,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 955, s1: 1155, side: 0, style: "high", width: 1.35 },     // T1-T3
      { s0: 1795, s1: 2090, side: 0, style: "high", width: 1.35 },    // T4-T6
      { s0: 2350, s1: 2810, side: 0, style: "sawtooth", width: 1.3 }, // Eses T7-T11
      { s0: 3400, s1: 3465, side: 0, style: "high", width: 1.35 },    // T12
      { s0: 3580, s1: 3725, side: 0, style: "flat", width: 1.2 },     // Foro Sol T13-T15
      { s0: 3765, s1: 3830, side: 0, style: "sawtooth", width: 1.3 }, // Peraltada T17
    ],
    sausageKerbs: [
      { s: 985, side: 1, offset: 0.9, bollard: true },
      { s: 1080, side: -1, offset: 0.9, bollard: true },
      { s: 1125, side: 1, offset: 0.9, bollard: true },
      { s: 1825, side: -1, offset: 0.9, bollard: true },
      { s: 1899, side: 1, offset: 0.9, bollard: true },
      { s: 3424, side: 1, offset: 0.9, bollard: true },
      { s: 3603, side: -1, offset: 0.9 },
    ],
    runoff: { mode: "asfalto", color: 0x1e763c, accent: 0x145028, pattern: 1 },
    runoffZones: [
      [950, 1040, -1, 36],  // T1
      [1050, 1155, 1, 22],  // T2-T3
      [1790, 1875, 1, 34],  // T4
      [1880, 2090, -1, 28], // T5-T6
      [2350, 2815, 0, 24],  // Eses T7-T11
      [3395, 3475, -1, 32], // T12
      [3765, 3835, -1, 24], // Peraltada T17
    ],
    shoulderBase: 1.55,
    wallMargins: [
      { s0: 2900, s1: 3360, side: 0, margin: -1.0 }, // Recta hacia Foro Sol
      { s0: 3560, s1: 3735, side: 0, margin: -1.1 }, // Foro Sol
    ],
    barrierZones: [
      { s0: 950, s1: 1155, side: 0, type: "tecpro", colors: [0x197d3a, 0xebedf0] },
      { s0: 1790, s1: 2090, side: 0, type: "tecpro", colors: [0x197d3a, 0xebedf0] },
      { s0: 3395, s1: 3480, side: -1, type: "tecpro", colors: [0x197d3a, 0xebedf0] },
      { s0: 3565, s1: 3730, side: 0, type: "tecpro", colors: [0x197d3a, 0xebedf0] },
      { s0: 3765, s1: 3840, side: -1, type: "tecpro", colors: [0x197d3a, 0xebedf0] },
      { s0: 2350, s1: 2815, side: 0, type: "tyres" },
    ],
    asphaltColor: 0x525760, // asfalto pulido de altitud del Autódromo Hermanos Rodríguez
    adBrands: [4, 13, 1, 0, 3, 6, 15, 14, 4, 9, 11, 8, 13, 1, 2, 4],
    bridges: [{ s: 580, brand: 4 }, { s: 1620, brand: 13 }],
    forestCorridors: [[1820, 2780]],
    pitBoxRange: [3985, 175],
    pitRampIn: 55,
    pitRampOut: 70,
  },
  interlagos: {
    boxes: "moderna",
    gradas: "clasica",
    biome: "tropical",
    kerbs: [0x198038, 0xe8be1a, 0xebedf0],
    kerbWidth: 1.3,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 320, s1: 495, side: 0, style: "sawtooth", width: 1.35 },  // S do Senna T1-T2
      { s0: 710, s1: 890, side: 0, style: "flat", width: 1.25 },      // Curva do Sol T3
      { s0: 1395, s1: 1475, side: 0, style: "sawtooth", width: 1.35 },// Descida do Lago T4
      { s0: 2010, s1: 2080, side: 0, style: "sawtooth", width: 1.3 }, // Ferradura T6-T7
      { s0: 2305, s1: 2540, side: 0, style: "high", width: 1.35 },    // Laranjinha-Pinheirinho T8-T9
      { s0: 2715, s1: 2810, side: 0, style: "high", width: 1.35 },    // Bico de Pato T10
      { s0: 3225, s1: 3305, side: 0, style: "sawtooth", width: 1.35 },// Junção T12
    ],
    sausageKerbs: [
      { s: 375, side: -1, offset: 0.9, bollard: true },
      { s: 469, side: 1, offset: 0.9 },
      { s: 1419, side: -1, offset: 0.9, bollard: true },
      { s: 2323, side: 1, offset: 0.9 },
      { s: 2781, side: 1, offset: 0.9, bollard: true },
      { s: 3271, side: -1, offset: 0.9, bollard: true },
    ],
    runoff: { mode: "asfalto", color: 0x444952, accent: 0x198038, pattern: 0 },
    runoffZones: [
      [315, 420, 1, 32],   // T1 S do Senna exterior (sin tocar lado -1 por pit-exit interior)
      [680, 910, 1, 22],   // Curva do Sol exterior
      [1385, 1485, 1, 34], // Descida do Lago T4
      [2005, 2100, -1, 28],// Ferradura T6-T7
      [2300, 2395, -1, 24],// Laranjinha T8
      [2420, 2540, 1, 24], // Pinheirinho T9
      [2710, 2820, -1, 30],// Bico de Pato T10
      [3220, 3315, 1, 32], // Junção T12
    ],
    gravelZones: [
      { s0: 325, s1: 415, side: 1, startOffset: 8 },   // T1 S do Senna tras asfalto
      { s0: 1390, s1: 1480, side: 1, startOffset: 4 }, // T4 Descida do Lago
      { s0: 2010, s1: 2090, side: -1, startOffset: 5 },// T6-T7 Ferradura
      { s0: 2715, s1: 2815, side: -1, startOffset: 5 },// T10 Bico de Pato
      { s0: 3225, s1: 3310, side: 1, startOffset: 5 }, // T12 Junção
    ],
    shoulderBase: 1.55,
    wallMargins: [
      { s0: 3420, s1: 3920, side: 0, margin: -1.2 }, // Subida dos Boxes
    ],
    barrierZones: [
      { s0: 315, s1: 425, side: 1, type: "tecpro", colors: [0x198038, 0xe8be1a] },
      { s0: 1385, s1: 1490, side: 1, type: "tecpro", colors: [0x198038, 0xe8be1a] },
      { s0: 3220, s1: 3320, side: 1, type: "tecpro", colors: [0x198038, 0xe8be1a] },
      { s0: 3420, s1: 3920, side: 1, type: "tecpro", colors: [0x198038, 0xe8be1a] },
      { s0: 680, s1: 910, side: 1, type: "tyres" },
      { s0: 2005, s1: 2825, side: 0, type: "tyres" },
    ],
    asphaltColor: 0x41464e, // reasfaltado integral 2024-2026 de São Paulo
    adBrands: [8, 4, 1, 0, 3, 13, 15, 14, 8, 6, 9, 2, 1, 4, 11, 0],
    bridges: [{ s: 1020, brand: 8 }, { s: 3520, brand: 4 }],
    forestCorridors: [[620, 1460], [2420, 3160]],
    pitBoxRange: [4205, 250],
    pitRampIn: 60,
    pitRampOut: 65,
  },
  lasvegas: {
    boxes: "moderna",
    biome: "desierto",
    kerbs: [0xc81f26, 0xebedf0],
    kerbWidth: 0.95,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 95, s1: 300, side: 0, style: "flat", width: 0.95 },    // T1 horquilla
      { s0: 335, s1: 555, side: 0, style: "flat", width: 0.9 },     // T2-T4
      { s0: 1395, s1: 1445, side: 0, style: "flat", width: 0.95 },  // T5
      { s0: 1655, s1: 2160, side: 0, style: "high", width: 0.95 },  // Zona Sphere T6-T9
      { s0: 2525, s1: 2635, side: 0, style: "flat", width: 0.9 },   // T10-T11
      { s0: 2820, s1: 3095, side: 0, style: "flat", width: 0.95 },  // T12 acceso al Strip
      { s0: 5010, s1: 5190, side: 0, style: "high", width: 1.0 },   // Chicane T14-T16 final del Strip
    ],
    sausageKerbs: [
      { s: 133, side: -1, offset: 0.85, bollard: true },
      { s: 1936, side: 1, offset: 0.85, bollard: true },
      { s: 5029, side: -1, offset: 0.85, bollard: true },
      { s: 5056, side: 1, offset: 0.85, bollard: true },
    ],
    runoff: { mode: "asfalto", color: 0x3b4048, accent: 0xc81f26, pattern: 0 },
    runoffZones: [
      [95, 195, 1, 20],    // T1
      [1390, 1455, -1, 18],// T5
      [2815, 3095, 1, 18], // T12
      [5005, 5075, 1, 22], // T14 tras recta del Strip
    ],
    shoulderBase: 1.15,
    wallMargins: [
      { s0: 600, s1: 1360, side: 0, margin: -1.2 },  // Koval Lane
      { s0: 3140, s1: 4960, side: 0, margin: -1.3 }, // The Strip
      { s0: 5220, s1: 5580, side: 0, margin: -1.2 }, // Harmon Ave
    ],
    tecproZones: [[95, 310], [1390, 1460], [1655, 2165], [2815, 3100], [5005, 5195]],
    barrierZones: [
      { s0: 95, s1: 200, side: 1, type: "tecpro" },
      { s0: 1390, s1: 1460, side: -1, type: "tecpro" },
      { s0: 1655, s1: 2165, side: 0, type: "tecpro" },
      { s0: 2815, s1: 3100, side: 1, type: "tecpro" },
      { s0: 5005, s1: 5195, side: 0, type: "tecpro" },
      { s0: 600, s1: 1360, side: 0, type: "concrete" },
      { s0: 3140, s1: 4960, side: 0, type: "concrete" },
      { s0: 5220, s1: 5580, side: 0, type: "concrete" },
    ],
    asphaltColor: 0x424852, // asfalto nocturno recién asfaltado del Strip de Las Vegas
    adBrands: [4, 10, 12, 11, 1, 0, 15, 7, 4, 10, 6, 14, 12, 3, 9, 4],
    bridges: [{ s: 4480, brand: 4 }, { s: 5505, brand: 10 }],
    urban: "neones",
    floodlights: true,
    pitBoxRange: [5985, 78],
    pitRampIn: 55,
    pitRampOut: 55,
    grandstands: [
      { s0: -190, s1: 105, side: 1, depth: 18, height: 13, colorIdx: 1, main: true },   // Heineken Silver Main
      { s0: 340, s1: 470, side: -1, depth: 13, height: 10, colorIdx: 0 },               // Turn 3/4
      { s0: 1640, s1: 1920, side: 1, depth: 13, height: 10, colorIdx: 5 },             // Sphere T7
      { s0: 4980, s1: 5120, side: 1, depth: 13, height: 10, colorIdx: 2 },             // T14
    ],
  },
  // ---- Circuitos futuros (2027+) ----
  jeddah: {
    boxes: "moderna",
    biome: "desierto",
    kerbs: [0x148244, 0xebedf0],
    kerbWidth: 0.98,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 415, s1: 550, side: 0, style: "flat", width: 1.0 },   // T1-T2 chicane
      { s0: 930, s1: 1715, side: 0, style: "flat", width: 0.95 }, // Eses rápidas T4-T10
      { s0: 2305, s1: 2570, side: 0, style: "flat", width: 1.0 }, // T13 peraltada 12°
      { s0: 3015, s1: 3190, side: 0, style: "flat", width: 0.95 },// T16-T17
      { s0: 4225, s1: 4520, side: 0, style: "flat", width: 0.95 },// T22-T24
      { s0: 5475, s1: 5585, side: 0, style: "flat", width: 1.0 }, // T27 horquilla final
    ],
    sausageKerbs: [
      { s: 444, side: -1, offset: 0.85, bollard: true },
      { s: 495, side: 1, offset: 0.85, bollard: true },
      { s: 960, side: -1, offset: 0.85 },
      { s: 3039, side: 1, offset: 0.85 },
      { s: 5552, side: -1, offset: 0.85, bollard: true },
    ],
    runoff: { mode: "asfalto", color: 0x3b414b, accent: 0x148244, pattern: 0 },
    runoffZones: [
      [415, 475, 1, 20],   // T1
      [930, 990, 1, 16],   // T4
      [2300, 2575, 1, 20], // T13 peraltada
      [5470, 5590, 1, 24], // T27 horquilla
    ],
    shoulderBase: 1.15,
    wallMargins: [
      { s0: 570, s1: 910, side: 0, margin: -1.2 },
      { s0: 1740, s1: 2260, side: 0, margin: -1.2 },
      { s0: 3220, s1: 4180, side: 0, margin: -1.3 },
      { s0: 4560, s1: 5430, side: 0, margin: -1.3 },
    ],
    tecproZones: [[415, 550], [930, 990], [1380, 1720], [2300, 2575], [3010, 3195], [4220, 4520], [5470, 5595]],
    barrier: [0x148244, 0xebedf0],
    barrierZones: [
      { s0: 415, s1: 550, side: 0, type: "tecpro", colors: [0x148244, 0xebedf0] },
      { s0: 930, s1: 990, side: 1, type: "tecpro", colors: [0x148244, 0xebedf0] },
      { s0: 1380, s1: 1720, side: 0, type: "tecpro", colors: [0x148244, 0xebedf0] },
      { s0: 2300, s1: 2575, side: 1, type: "tecpro", colors: [0x148244, 0xebedf0] },
      { s0: 3010, s1: 3195, side: 0, type: "tecpro", colors: [0x148244, 0xebedf0] },
      { s0: 4220, s1: 4520, side: 0, type: "tecpro", colors: [0x148244, 0xebedf0] },
      { s0: 5470, s1: 5595, side: 1, type: "tecpro", colors: [0x148244, 0xebedf0] },
      { s0: 570, s1: 910, side: 0, type: "concrete" },
      { s0: 1740, s1: 2260, side: 0, type: "concrete" },
      { s0: 3220, s1: 4180, side: 0, type: "concrete" },
      { s0: 4560, s1: 5430, side: 0, type: "concrete" },
    ],
    asphaltColor: 0x4b515c,
    adBrands: [0, 5, 1, 3, 6, 15, 10, 14, 0, 8, 2, 11, 1, 7, 3, 9],
    bridges: [{ s: 2120, brand: 0 }, { s: 3455, brand: 5 }, { s: 5190, brand: 1 }],
    bankings: [
      { s0: 2310, s1: 2560, angle: 0.21, ramp: 40 }, // Curva 13 peraltada (12°, horquilla a izquierdas)
    ],
    urban: "bahia",
    floodlights: true,
    yachts: true,
    pitBoxRange: [5890, 150],
    pitEntryLead: 50,
    pitExitExtend: 65,
    pitRampIn: 55,
    pitRampOut: 65,
    grandstands: [
      { s0: -170, s1: 190, side: 1, depth: 18, height: 13, colorIdx: 4, main: true },   // Main A & B
      { s0: 400, s1: 530, side: 1, depth: 13, height: 10, colorIdx: 0 },                // Turn 1-2
      { s0: 3000, s1: 3140, side: -1, depth: 13, height: 10, colorIdx: 3 },             // T13
      { s0: 5490, s1: 5640, side: 1, depth: 13, height: 10, colorIdx: 1 },              // T27
    ],
  },
  portimao: {
    gradas: "moderna",
    boxes: "moderna",
    biome: "seco",
    kerbs: [0xc61f24, 0xebedf0],
    kerbWidth: 1.35,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 375, s1: 445, side: 0, style: "flat", width: 1.35 },     // T1
      { s0: 535, s1: 775, side: 0, style: "sawtooth", width: 1.35 }, // T2-T3
      { s0: 825, s1: 920, side: 0, style: "flat", width: 1.3 },      // T4
      { s0: 1415, s1: 1505, side: 0, style: "sawtooth", width: 1.4 },// T5 horquilla bajada
      { s0: 1890, s1: 2135, side: 0, style: "sawtooth", width: 1.35 },// T7-T8
      { s0: 2645, s1: 2810, side: 0, style: "flat", width: 1.35 },   // T10-T11 ciega
      { s0: 3155, s1: 3580, side: 0, style: "sawtooth", width: 1.35 },// T13-T14
      { s0: 3745, s1: 4065, side: 0, style: "flat", width: 1.35 },   // T15 Galp
    ],
    sausageKerbs: [
      { s: 408, side: 1, offset: 0.9, bollard: true },
      { s: 732, side: 1, offset: 0.9, bollard: true },
      { s: 1455, side: -1, offset: 0.9, bollard: true },
      { s: 2097, side: 1, offset: 0.9 },
      { s: 3216, side: -1, offset: 0.9, bollard: true },
    ],
    runoff: { mode: "asfalto", color: 0x464b54, accent: 0xc22026, pattern: 1 },
    runoffZones: [
      [375, 455, -1, 36],   // T1
      [690, 785, -1, 36],   // T3
      [825, 925, 1, 28],    // T4
      [1415, 1515, 1, 38],  // T5 horquilla
      [1890, 2140, -1, 32], // T7-T8
      [2645, 2815, -1, 32], // T10-T11
      [3150, 3270, 1, 30],  // T13
      [3370, 3585, -1, 32], // T14
      [3740, 4070, -1, 30], // T15 Galp
    ],
    gravelZones: [
      { s0: 380, s1: 450, side: -1, startOffset: 7 },  // T1
      { s0: 695, s1: 780, side: -1, startOffset: 5 },  // T3
      { s0: 1420, s1: 1510, side: 1, startOffset: 6 }, // T5
      { s0: 2030, s1: 2135, side: -1, startOffset: 5 },// T8
      { s0: 2650, s1: 2810, side: -1, startOffset: 5 },// T10-T11
      { s0: 3155, s1: 3265, side: 1, startOffset: 5 }, // T13
      { s0: 3375, s1: 3580, side: -1, startOffset: 5 },// T14
    ],
    shoulderBase: 1.7,
    barrierZones: [
      { s0: 375, s1: 460, side: -1, type: "tecpro" },
      { s0: 690, s1: 790, side: -1, type: "tecpro" },
      { s0: 1415, s1: 1520, side: 1, type: "tecpro" },
      { s0: 3740, s1: 4075, side: -1, type: "tecpro" },
      { s0: 1890, s1: 2145, side: -1, type: "tyres" },
      { s0: 2645, s1: 2820, side: -1, type: "tyres" },
      { s0: 3150, s1: 3590, side: 0, type: "tyres" },
    ],
    asphaltColor: 0x4f545e,
    adBrands: [0, 1, 4, 3, 6, 15, 14, 2, 8, 11, 9, 13, 0, 1, 4, 7],
    bridges: [{ s: 1165, brand: 0 }, { s: 2580, brand: 1 }, { s: 3680, brand: 4 }],
    pitBoxRange: [4355, 195],
    pitEntryLead: 40,
    pitExitExtend: 60,
    pitRampIn: 55,
    pitRampOut: 55,
    grandstands: [
      { s0: -210, s1: 170, side: -1, depth: 24, height: 15.5, colorIdx: 0, main: true }, // Main Grandstand
      { s0: 340, s1: 480, side: -1, depth: 16, height: 12, colorIdx: 1 },                // Portimão / MEO T1
      { s0: 700, s1: 840, side: -1, depth: 14, height: 10.5, colorIdx: 2 },              // Solverde T3
    ],
  },
  estambul: {
    gradas: "moderna",
    boxes: "moderna",
    biome: "seco",
    kerbs: [0xc61f24, 0xebedf0],
    kerbWidth: 1.38,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 225, s1: 295, side: 0, style: "sawtooth", width: 1.4 },  // T1
      { s0: 1110, s1: 1435, side: 0, style: "sawtooth", width: 1.35 },// T3-T5
      { s0: 1840, s1: 2035, side: 0, style: "sawtooth", width: 1.35 },// T7
      { s0: 2280, s1: 2740, side: 0, style: "flat", width: 1.4 },   // Curva 8 cuádruple ápice
      { s0: 3250, s1: 3410, side: 0, style: "high", width: 1.4 },   // T9-T10
      { s0: 4630, s1: 4930, side: 0, style: "high", width: 1.4 },   // T12-T14 complejo final
    ],
    sausageKerbs: [
      { s: 261, side: -1, offset: 0.95, bollard: true },
      { s: 1152, side: 1, offset: 0.95 },
      { s: 3300, side: -1, offset: 0.95, bollard: true },
      { s: 4661, side: -1, offset: 0.95, bollard: true },
      { s: 4781, side: 1, offset: 0.95, bollard: true },
      { s: 4898, side: -1, offset: 0.95, bollard: true },
    ],
    runoff: { mode: "asfalto", color: 0x444952, accent: 0xb62424, pattern: 1 },
    runoffZones: [
      [220, 300, 1, 34],   // T1
      [1105, 1195, -1, 30],// T4
      [1255, 1435, 1, 30], // T5
      [1840, 2040, -1, 34],// T7
      [2275, 2750, 1, 38], // T8
      [3245, 3345, 1, 32], // T9
      [4625, 4745, 1, 36], // T12
      [4745, 4820, -1, 24],// T13
    ],
    gravelZones: [
      { s0: 225, s1: 295, side: 1, startOffset: 6 },  // T1
      { s0: 1110, s1: 1190, side: -1, startOffset: 5 },// T4
      { s0: 1845, s1: 2035, side: -1, startOffset: 5 },// T7
      { s0: 2285, s1: 2740, side: 1, startOffset: 8 }, // T8
      { s0: 3250, s1: 3340, side: 1, startOffset: 5 }, // T9
      { s0: 4630, s1: 4740, side: 1, startOffset: 8 }, // T12
    ],
    shoulderBase: 1.7,
    barrierZones: [
      { s0: 220, s1: 305, side: 1, type: "tecpro" },
      { s0: 2275, s1: 2755, side: 1, type: "tecpro" },
      { s0: 4625, s1: 4930, side: 0, type: "tecpro" },
      { s0: 1105, s1: 1440, side: 0, type: "tyres" },
      { s0: 1840, s1: 2045, side: -1, type: "tyres" },
      { s0: 3245, s1: 3410, side: 0, type: "tyres" },
    ],
    asphaltColor: 0x4b5059,
    adBrands: [0, 1, 5, 3, 6, 15, 14, 8, 4, 2, 11, 9, 0, 1, 5, 3],
    bridges: [{ s: 1640, brand: 0 }, { s: 3000, brand: 5 }, { s: 4020, brand: 1 }],
    pitBoxRange: [5045, 165],
    pitExitExtend: 75,
    pitRampIn: 60,
    pitRampOut: 65,
  },
  imola: {
    boxes: "moderna",
    gradas: "clasica",
    biome: "bosque",
    kerbs: [0x197d3a, 0xebedf0, 0xc21f24],
    kerbWidth: 1.35,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 660, s1: 915, side: 0, style: "high", width: 1.4 },      // Tamburello
      { s0: 1305, s1: 1450, side: 0, style: "high", width: 1.4 },    // Villeneuve
      { s0: 1660, s1: 1770, side: 0, style: "sawtooth", width: 1.35 },// Tosa
      { s0: 2290, s1: 2390, side: 0, style: "sawtooth", width: 1.35 },// Piratella
      { s0: 2715, s1: 2935, side: 0, style: "sawtooth", width: 1.35 },// Acque Minerali
      { s0: 3335, s1: 3425, side: 0, style: "high", width: 1.45 },   // Variante Alta
      { s0: 4110, s1: 4315, side: 0, style: "sawtooth", width: 1.35 },// Rivazza 1-2
    ],
    sausageKerbs: [
      { s: 696, side: -1, offset: 0.9, bollard: true },
      { s: 753, side: 1, offset: 0.9, bollard: true },
      { s: 1332, side: -1, offset: 0.9, bollard: true },
      { s: 1416, side: 1, offset: 0.9, bollard: true },
      { s: 3360, side: 1, offset: 0.9, bollard: true },
      { s: 3393, side: -1, offset: 0.9, bollard: true },
    ],
    runoff: { mode: "grava", color: 0xc0b08a },
    paintZones: [
      { s0: 665, s1: 785, side: -1, color: 0x3f444c, accent: 0x197d3a, pattern: 0 },  // Vía de escape interior Tamburello
      { s0: 3335, s1: 3420, side: -1, color: 0x3f444c, accent: 0x197d3a, pattern: 0 },// Variante Alta
    ],
    runoffZones: [
      [660, 920, 0, 30],   // Tamburello
      [1305, 1455, 0, 28], // Villeneuve
      [1655, 1775, 1, 34], // Tosa
      [2290, 2395, 1, 32], // Piratella 2024-2025
      [2710, 2895, -1, 36],// Acque Minerali
      [3335, 3372, -1, 14],// Variante Alta entrada
      [3382, 3428, 1, 14], // Variante Alta salida
      [4105, 4325, 1, 38], // Rivazza
    ],
    shoulderBase: 1.55,
    wallMargins: [
      { s0: 960, s1: 1270, side: 0, margin: -1.1 },
      { s0: 1820, s1: 2250, side: 0, margin: -1.1 },
      { s0: 3480, s1: 4050, side: 0, margin: -1.1 },
    ],
    barrierZones: [
      { s0: 660, s1: 925, side: 0, type: "tecpro" },
      { s0: 1305, s1: 1460, side: 0, type: "tecpro" },
      { s0: 2710, s1: 2900, side: -1, type: "tecpro" },
      { s0: 3335, s1: 3435, side: 0, type: "tecpro" },
      { s0: 1655, s1: 1780, side: 1, type: "tyres" },
      { s0: 2290, s1: 2400, side: 1, type: "tyres" },
      { s0: 4105, s1: 4330, side: 1, type: "tyres" },
    ],
    asphaltColor: 0x4b5058,
    adBrands: [1, 14, 4, 0, 9, 8, 13, 15, 1, 3, 2, 6, 14, 4, 1, 7],
    bridges: [{ s: 2035, brand: 1 }, { s: 3130, brand: 14 }, { s: 3855, brand: 4 }],
    forestCorridors: [[1200, 2100], [2600, 3450]],
    pitBoxRange: [4665, 200],
    pitEntryLead: 110,
    pitExitExtend: 80,
    pitRampIn: 60,
    pitRampOut: 60,
    grandstands: [
      { s0: -180, s1: 160, side: 1, depth: 20, height: 14, colorIdx: 1, main: true },   // Partenza 1-4
    ],
  },
  nurburgring: {
    boxes: "moderna",
    gradas: "clasica",
    biome: "alpino",
    kerbs: [0xc61f24, 0xebedf0],
    kerbWidth: 1.35,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 355, s1: 450, side: 0, style: "sawtooth", width: 1.4 },    // T1 Yokohama-S
      { s0: 520, s1: 1010, side: 0, style: "sawtooth", width: 1.35 },  // Mercedes Arena (T2-T4)
      { s0: 1395, s1: 1695, side: 0, style: "sawtooth", width: 1.35 }, // Ford-Kurve (T5-T6)
      { s0: 2155, s1: 2330, side: 0, style: "sawtooth", width: 1.4 },  // Dunlop-Kehre (T7)
      { s0: 2575, s1: 2790, side: 0, style: "sawtooth", width: 1.35 }, // Michael-Schumacher-S (T8-T9)
      { s0: 3145, s1: 3475, side: 0, style: "sawtooth", width: 1.35 }, // Bit / Warsteiner (T10-T11)
      { s0: 4285, s1: 4420, side: 0, style: "high", width: 1.45 },     // Chicane NGK (T13-T14)
      { s0: 4545, s1: 4700, side: 0, style: "sawtooth", width: 1.4 },  // Coca-Cola-Kurve (T15)
    ],
    sausageKerbs: [
      { s: 402, side: 1, offset: 0.9, bollard: true },  // T1 interior
      { s: 846, side: -1, offset: 0.9 },                // T3
      { s: 960, side: 1, offset: 0.9 },                 // T4
      { s: 2199, side: 1, offset: 0.9, bollard: true }, // Dunlop interior
      { s: 4322, side: -1, offset: 0.9, bollard: true }, // NGK 1
      { s: 4379, side: 1, offset: 0.9, bollard: true },  // NGK 2
    ],
    runoff: { mode: "grava", color: 0xb9a882 },
    paintZones: [
      { s0: 355, s1: 455, side: -1, color: 0x424750, accent: 0xc61f24, pattern: 0 },   // T1 asfalto frontal
      { s0: 4285, s1: 4425, side: 1, color: 0x424750, accent: 0xc61f24, pattern: 0 },  // NGK chicane
    ],
    runoffZones: [
      [355, 455, -1, 36],   // T1 exterior
      [770, 915, 1, 28],    // T3
      [925, 1015, -1, 28],  // T4
      [1565, 1695, -1, 30], // T6
      [2150, 2335, -1, 36], // Dunlop T7
      [2570, 2690, 1, 26],  // Schumacher-S entrada
      [3140, 3240, 1, 32],  // Bit-Kurve T10
      [3330, 3475, -1, 30], // Warsteiner T11
      [4285, 4345, 1, 22],  // NGK entrada (separada por lado para no cruzar vallas)
      [4355, 4420, -1, 18], // NGK salida
      [4545, 4700, -1, 32], // Coca-Cola T15
    ],
    shoulderBase: 1.6,
    barrierZones: [
      { s0: 355, s1: 460, side: -1, type: "tecpro" },
      { s0: 770, s1: 1020, side: 0, type: "tyres" },
      { s0: 1565, s1: 1700, side: -1, type: "tyres" },
      { s0: 2150, s1: 2340, side: -1, type: "tecpro" },
      { s0: 2570, s1: 2695, side: 1, type: "tyres" },
      { s0: 3140, s1: 3480, side: 0, type: "tyres" },
      { s0: 4285, s1: 4425, side: 0, type: "tecpro" },
      { s0: 4545, s1: 4705, side: -1, type: "tecpro" },
    ],
    asphaltColor: 0x4b5058,
    adBrands: [0, 1, 3, 4, 6, 8, 14, 15, 0, 1, 2, 5, 3, 4, 6, 11],
    bridges: [{ s: 2450, brand: 0 }, { s: 3000, brand: 1 }, { s: 4095, brand: 3 }],
    forestCorridors: [[1600, 2600], [3100, 4100]],
    pitBoxRange: [4830, 175],
    pitRampIn: 55,
    pitRampOut: 60,
  },
  mugello: {
    boxes: "moderna",
    gradas: "clasica",
    biome: "bosque",
    kerbs: [0x197d3a, 0xebedf0, 0xc21f24], // tricolore italiano verde-blanco-rojo
    kerbWidth: 1.35,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 655, s1: 825, side: 0, style: "sawtooth", width: 1.4 },    // San Donato T1
      { s0: 940, s1: 1165, side: 0, style: "sawtooth", width: 1.35 },  // Luco-Poggio Secco
      { s0: 1475, s1: 1660, side: 0, style: "sawtooth", width: 1.35 }, // Materassi-Borgo San Lorenzo
      { s0: 1925, s1: 2190, side: 0, style: "sawtooth", width: 1.35 }, // Casanova-Savelli
      { s0: 2335, s1: 2745, side: 0, style: "flat", width: 1.35 },     // Arrabbiata 1-2
      { s0: 3015, s1: 3230, side: 0, style: "sawtooth", width: 1.35 }, // Scarperia-Palagio
      { s0: 3530, s1: 3775, side: 0, style: "sawtooth", width: 1.35 }, // Correntaio
      { s0: 3870, s1: 4025, side: 0, style: "sawtooth", width: 1.35 }, // Biondetti 1-2
      { s0: 4395, s1: 4685, side: 0, style: "sawtooth", width: 1.4 },  // Bucine
    ],
    sausageKerbs: [
      { s: 714, side: 1, offset: 0.9, bollard: true },  // San Donato interior
      { s: 969, side: -1, offset: 0.9 },                // Luco
      { s: 1506, side: -1, offset: 0.9 },               // Materassi
      { s: 3042, side: 1, offset: 0.9 },                // Scarperia
      { s: 4553, side: -1, offset: 0.9, bollard: true }, // Bucine interior
    ],
    runoff: { mode: "grava", color: 0xc4b38c },
    runoffZones: [
      [655, 830, -1, 38],   // San Donato T1
      [935, 1015, 1, 26],   // Luco
      [1050, 1170, -1, 28], // Poggio Secco
      [1475, 1555, 1, 28],  // Materassi
      [1575, 1665, -1, 28], // Borgo San Lorenzo
      [1925, 2005, -1, 28], // Casanova
      [2065, 2195, 1, 28],  // Savelli
      [2335, 2750, -1, 36], // Arrabbiata 1-2
      [3010, 3100, -1, 30], // Scarperia
      [3135, 3235, 1, 28],  // Palagio
      [3525, 3780, -1, 34], // Correntaio
      [3870, 3935, 1, 24],  // Biondetti 1
      [3970, 4030, -1, 22], // Biondetti 2
      [4390, 4690, 1, 38],  // Bucine
    ],
    shoulderBase: 1.6,
    barrierZones: [
      { s0: 655, s1: 835, side: -1, type: "tecpro" },
      { s0: 935, s1: 1175, side: 0, type: "tyres" },
      { s0: 1475, s1: 1670, side: 0, type: "tyres" },
      { s0: 1925, s1: 2200, side: 0, type: "tyres" },
      { s0: 2335, s1: 2755, side: -1, type: "tecpro" },
      { s0: 3010, s1: 3240, side: 0, type: "tyres" },
      { s0: 3525, s1: 3785, side: -1, type: "tyres" },
      { s0: 4390, s1: 4695, side: 1, type: "tecpro" },
    ],
    asphaltColor: 0x4e535b,
    adBrands: [1, 14, 4, 0, 9, 8, 13, 15, 1, 3, 2, 6, 14, 4, 1, 7],
    bridges: [{ s: 1325, brand: 1 }, { s: 2880, brand: 14 }, { s: 4230, brand: 4 }],
    forestCorridors: [[900, 2100], [2700, 3800]],
    pitBoxRange: [5125, 210], // empieza tras el tramo más cercano a Biondetti en s=5079
    pitExitExtend: 60,
    pitRampIn: 60,
    pitRampOut: 50,
  },
  fuji: {
    gradas: "moderna",
    boxes: "moderna",
    biome: "alpino",
    kerbs: [0xc61f24, 0xebedf0],
    kerbWidth: 1.4,
    kerbAstroturf: false,
    kerbZones: [
      { s0: 810, s1: 920, side: 0, style: "sawtooth", width: 1.45 },   // TGR Corner (T1)
      { s0: 1380, s1: 1460, side: 0, style: "sawtooth", width: 1.4 },  // Coca-Cola Corner
      { s0: 1690, s1: 1945, side: 0, style: "flat", width: 1.4 },      // 100R
      { s0: 2070, s1: 2220, side: 0, style: "sawtooth", width: 1.4 },  // Advan Hairpin
      { s0: 2905, s1: 3120, side: 0, style: "high", width: 1.4 },      // Dunlop Chicane
      { s0: 3195, s1: 3580, side: 0, style: "sawtooth", width: 1.35 }, // Sector técnico 300R-T13
      { s0: 3685, s1: 3875, side: 0, style: "sawtooth", width: 1.4 },  // Panasonic final
    ],
    sausageKerbs: [
      { s: 858, side: 1, offset: 0.95, bollard: true },  // T1 interior
      { s: 1419, side: -1, offset: 0.95 },               // Coca-Cola interior
      { s: 2115, side: -1, offset: 0.95, bollard: true }, // Advan interior
      { s: 2946, side: 1, offset: 0.95, bollard: true },  // Dunlop 1
      { s: 3012, side: -1, offset: 0.95, bollard: true }, // Dunlop 2
      { s: 3819, side: 1, offset: 0.95 },                 // Panasonic interior
    ],
    runoff: { mode: "asfalto", color: 0x454b55, accent: 0x1e5ca8, pattern: 1 },
    runoffZones: [
      [805, 930, -1, 38],   // TGR Corner T1
      [1375, 1470, 1, 34],  // Coca-Cola
      [1690, 1950, -1, 32], // 100R
      [2065, 2225, 1, 36],  // Advan
      [2905, 2975, -1, 26], // Dunlop entrada
      [2985, 3055, 1, 20],  // Dunlop salida
      [3345, 3585, 1, 28],  // T13
      [3685, 3880, -1, 32], // Panasonic
    ],
    gravelZones: [
      { s0: 815, s1: 920, side: -1, startOffset: 3 },   // TGR T1: grava directa 2024-2025
      { s0: 1380, s1: 1465, side: 1, startOffset: 5 },  // Coca-Cola
      { s0: 1700, s1: 1940, side: -1, startOffset: 6 }, // 100R
      { s0: 2070, s1: 2220, side: 1, startOffset: 5 },  // Advan
      { s0: 2910, s1: 2970, side: -1, startOffset: 5 }, // Dunlop
      { s0: 3690, s1: 3875, side: -1, startOffset: 6 }, // Panasonic
    ],
    shoulderBase: 1.7,
    barrierZones: [
      { s0: 805, s1: 935, side: -1, type: "tecpro" },
      { s0: 1375, s1: 1475, side: 1, type: "tyres" },
      { s0: 1690, s1: 1955, side: -1, type: "tyres" },
      { s0: 2065, s1: 2230, side: 1, type: "tecpro" },
      { s0: 2905, s1: 3060, side: 0, type: "tecpro" },
      { s0: 3345, s1: 3590, side: 1, type: "tyres" },
      { s0: 3685, s1: 3885, side: -1, type: "tecpro" },
    ],
    asphaltColor: 0x4b5058,
    adBrands: [8, 1, 0, 3, 6, 14, 2, 15, 8, 4, 7, 11, 1, 0, 3, 8],
    bridges: [{ s: 560, brand: 8 }, { s: 1235, brand: 1 }, { s: 2815, brand: 0 }],
    forestCorridors: [[1400, 2400]],
    pitBoxRange: [4225, 220],
    pitRampIn: 60,
    pitRampOut: 60,
  },
};

/** Circuitos con rejilla de entorno 3D bajo demanda en public/assets/env-tracks/<id>.json. */
export const ENV_TRACK_IDS = new Set<string>([
  "melbourne", "shanghai", "suzuka", "sepang", "singapur",
  "bahrein", "lusail", "yasmarina",
  "monaco", "barcelona", "spielberg", "silverstone", "spa", "hungaroring", "zandvoort", "monza", "madrid", "baku",
  "miami", "montreal", "austin", "mexico", "interlagos", "lasvegas",
  "jeddah", "portimao", "estambul", "imola", "nurburgring", "mugello", "fuji",
]);

/** Devuelve el perfil visual del circuito (o el estándar si el id no está registrado). */
export function getTrackVisual(id: string): TrackVisualProfile {
  return TRACK_VISUALS[id] ?? DEFAULT_TRACK_VISUAL;
}
