import { ESTILOS, type Frente } from "./map3d/frentes";
// Esquema y validador del perfil visual de circuito (`data/visuales/<id>.json`).
// Módulo puro (sin DOM ni APIs de Node) para validar tanto al cargar en el juego/tests
// como al guardar desde el editor en el servidor de desarrollo de Vite.

export type BiomeId = "alpino" | "bosque" | "tropical" | "seco" | "mediterraneo" | "dunas" | "desierto";
export type RunoffMode = "grava" | "asfalto";
export type UrbanStyle = "mediterraneo" | "bahia" | "neones" | "piedra";
export type KerbStyle = "flat" | "sawtooth" | "high" | "none";
export type BarrierType = "concrete" | "armco" | "tecpro" | "tyres";
export type GradasStyle = "moderna" | "clasica" | "temporal";
export type BoxesStyle = "moderna" | "clasica";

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

/** Los túneles de un circuito, tenga uno, varios o ninguno. */
export const tuneles = (vis: { tunnel?: TrackTunnel | TrackTunnel[] }): TrackTunnel[] =>
  !vis.tunnel ? [] : Array.isArray(vis.tunnel) ? vis.tunnel : [vis.tunnel];

export interface TrackTunnel {
  /** Inicio y fin del túnel en metros a lo largo de la vuelta (s). */
  s0: number;
  s1: number;
  /** Altura libre interior en metros (por defecto 6,4). */
  height?: number;
  /** Lado con pilares abiertos al exterior/mar (-1 izquierda, +1 derecha, 0 ambos cerrados). */
  openSide?: -1 | 0 | 1;
  /** Tinte de las paredes, 0xRRGGBB (las de Mónaco se ven amarillas con sus luces). */
  color?: number;
}

export interface TrackPitTunnel {
  /** Inicio del portal de entrada (m) tras el final de los garajes, donde el carril desciende bajo tierra. */
  s0: number;
  /** Fin del portal de salida (m), donde el carril vuelve a la cota de pista. */
  s1: number;
  /** Distancia s (m) en la que el carril de salida termina de reincorporarse a la pista. */
  sMerge: number;
  /** Desde qué metro, hasta cuál y cuánto se abre el carril tras el túnel (m). */
  apertura?: [number, number, number];
  /** Entre qué metros pasa por debajo de la pista, de los boxes al lado contrario. Sin él, el carril no cambia de lado. */
  cruce?: [number, number];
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
  /** Metros del eje a cada pilar, a lo largo del tablero, medidos sobre la foto. Van los dos o ninguno. Con ellos vale en curva y en boxes. */
  right?: number;
  left?: number;
  /** Grados que se adelanta el lado derecho del tablero respecto a la perpendicular (pasarelas oblicuas). */
  angle?: number;
  /** Lado que acaba en voladizo, sin pilar: 1 derecha, -1 izquierda. */
  cantilever?: -1 | 1;
  /** El voladizo sin la reconstrucción, si el pilar del otro lado no cabe en las vistas en las que la pista se ensancha. */
  cantileverNormal?: -1 | 1;
  /** Puente de carretera: metros de fondo de la calzada, a lo largo de la pista. Se dibuja sin rótulos. */
  width?: number;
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

/** Grada recta, colocada sobre la foto. El motor la trata como las de OSM. */
export interface TrackStraightStand {
  /** Metro de la vuelta frente al centro de la grada, y su lado: 1 derecha, -1 izquierda. */
  s: number;
  side: -1 | 1;
  /** Metros del borde del asfalto al frente de la grada. */
  offset: number;
  length: number;
  depth: number;
  /** Grados que se adelanta la grada respecto a la perpendicular a la pista en `s`. */
  angle?: number;
}

export interface TrackGrandstandSpec {
  /** Inicio y fin de la grada en metros a lo largo de la vuelta (puede ser negativo para cruzar meta). */
  s0: number;
  s1: number;
  /** Lado de la pista: -1 izquierda, +1 derecha (en sentido de marcha). */
  side: -1 | 1;
  /** Distancia opcional en metros desde el borde exterior del asfalto hasta el frente de la grada. */
  offset?: number;
  /** Profundidad y altura en metros (por defecto 16 y 12, o 22 y 15 si es principal). */
  depth?: number;
  height?: number;
  /** Índice de color de asientos (0..5). */
  colorIdx?: number;
  /** Marca esta tribuna como grada principal (estilo «principal» en permanentes). */
  main?: boolean;
}

export interface TrackVisualGeoref {
  /** Latitud del centro del circuito (grados decimales). */
  lat: number;
  /** Longitud del centro del circuito (grados decimales). */
  lon: number;
  /** Giro del fondo de referencia en grados. */
  rot?: number;
  /** Factor de escala aplicado al fondo de referencia. */
  scale?: number;
  /** Desplazamiento longitudinal/horizontal del fondo en metros. */
  dx?: number;
  /** Desplazamiento vertical del fondo en metros. */
  dy?: number;
}

/**
 * Lo que solo vale para el circuito sin reconstruir (`sin tramos`), medido sobre los tramos: césped hasta la defensa,
 * sin escapatorias de asfalto, y la grava con su forma. Las distancias van en metros desde el borde de la calzada y
 * entre puntos se interpola. Con esto puesto, sin tramos `runoffZones`, `gravelZones` y `wallMargins` solo cuentan
 * donde difieren de `base`: lo que se toque en el editor se ve, y el resto conserva las formas medidas.
 */
export interface TrackSinTramos {
  /** Distancia a la defensa. side -1 o 1. */
  muro: readonly { s: number; side: -1 | 1; d: number }[];
  /** Trampas de grava: cada una, con su borde de dentro y de fuera a lo largo de la vuelta. */
  grava: readonly { side: -1 | 1; puntos: readonly { s: number; desde: number; hasta: number }[] }[];
  /**
   * Las capas del perfil tal como estaban al medir; se actualizan solo si se vuelve a medir. Van como objetos con s0 y
   * s1 para que se muevan con ellas al trasladar la meta.
   */
  base: {
    runoff: { mode: RunoffMode; color?: number };
    runoffZones?: readonly { s0: number; s1: number; side: -1 | 0 | 1; w: number }[];
    gravelZones?: TrackVisualProfile["gravelZones"];
    wallMargins?: TrackVisualProfile["wallMargins"];
  };
}

export interface TrackVisualProfile {
  sinTramos?: TrackSinTramos;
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
  gradas?: GradasStyle;
  /** Estilo del edificio de boxes de Blender (PLAN-BLENDER.md, bloque 2): por defecto «moderna» donde las gradas lo son y «clasica» en el resto. */
  boxes?: BoxesStyle;
  /** Torres de focos alrededor del trazado (carreras nocturnas o al atardecer). */
  floodlights?: boolean;
  /** Yates amarrados en puerto deportivo junto al trazado (Mónaco, Singapur, Yas Marina). */
  yachts?: boolean;
  /** Túnel cubierto sobre el trazado (Mónaco), o varios (los dos pasos bajo la M-11 de Madrid). */
  tunnel?: TrackTunnel | TrackTunnel[];
  /** Túnel subterráneo de salida de boxes bajo la curva 1 (p. ej. Yas Marina). */
  pitTunnel?: TrackPitTunnel;
  /** Puente de cruce en «8» sobre la propia pista (p. ej. Suzuka). */
  overpass?: TrackOverpass;
  /** Bóveda/arco arquitectónico sobre el trazado (p. ej. Hotel W en Yas Marina). */
  overArch?: TrackOverArch;
  /** Muralla histórica almenada pegada a la calzada (p. ej. curva del castillo en Bakú). */
  castleWall?: TrackCastleWall;
  /** Pórticos/pasarelas icónicas en puntos concretos del trazado (además de los automáticos en rectas). */
  bridges?: readonly TrackBridge[];
  /** Pórtico de los semáforos donde está en la foto (por defecto, 6 m después de la salida, con los apoyos donde quepan).
   * `right` y `left` son los metros del eje a cada apoyo y solo se usan en el circuito reconstruido. */
  porticoSalida?: { s: number; right?: number; left?: number };
  /** El suelo real sube por encima de las superficies de los tramos: el terreno se hunde bajo ellas (Nürburgring). */
  terrenoBajoTramos?: boolean;
  /** Tramos [s0, s1] donde forzar barreras Tecpro bicolores en circuitos urbanos (p. ej. Piscina, Tabac y Rascasse en Mónaco). */
  tecproZones?: readonly (readonly [number, number])[];
  /** Tramos [s0, s1] con corredor denso de arbolado junto a la valla (p. ej. Kemmel, Les Combes y Blanchimont en Spa). */
  forestCorridors?: readonly (readonly [number, number])[];
  /** Zonas despejadas de árboles [s0, s1, lado, metros desde el eje]: lado 1 derecha, -1 izquierda y 0 los dos. Mandan sobre la máscara de bosque. */
  noTreeZones?: readonly (readonly [number, number, -1 | 0 | 1, number])[];
  /** Curvas con peralte transversal visible (p. ej. Zandvoort y Madrid). */
  bankings?: readonly TrackBank[];
  /** En los circuitos reconstruidos, defensas lisas forradas de publicidad (Miami) en vez de guardarraíl con carteles encima. */
  adWalls?: boolean;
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
  /** Ajuste de la incorporación respecto de boxes.salida, negativo si se adelanta (solo 3D, sin tocar la simulación). */
  pitExitExtend?: number;
  pitInterior?: import("./salidaBoxes").SalidaInterior;
  /** Distancias desde los extremos de la fila de garajes hasta las líneas de limitación. */
  pitLimites?: readonly [number, number];
  /** Activa la polilínea real de boxes (OSM) incluso en circuitos urbanos si está limpia. */
  useOsmPit?: boolean;
  /** Gradas declarativas reales en metros (complementan a OSM o sustituyen a las genéricas). */
  grandstands?: readonly TrackGrandstandSpec[];
  /** Gradas rectas medidas en la foto, además de las de OSM. */
  straightStands?: readonly TrackStraightStand[];
  /** Tramos [s0, s1, lado] donde sobran las gradas de OSM: se quitan las que tienen ahí su centro. */
  noStandZones?: readonly (readonly [number, number, -1 | 0 | 1])[];
  /** Calles sin casas [s0, s1, lado]: plazas y jardines pegados a la pista. No se pone la casa cuyo centro cae ahí. */
  sinCasas?: readonly (readonly [number, number, -1 | 0 | 1])[];
  /** Edificios (estilo y plantas) o muros (altura) pegados a la calle donde el terreno sube de golpe. side 1 es la derecha. */
  frentes?: readonly Frente[];
  /** Ignora las gradas de OSM cuando el fichero contenga ruido externo. */
  ignoreOsmGradas?: boolean;
  /** Tramo [sStart, sEnd] en metros (puede cruzar meta) donde se ubica el edificio de boxes en la recta principal. */
  pitBoxRange?: readonly [number, number];
  /** Fila dibujada cuando la posición real difiere de los tiempos de la simulación. */
  pitBoxVisual?: readonly [number, number];
  /** Longitud en metros de las rampas de apertura y cierre de la calle de boxes (por defecto 72 y 80 m). */
  pitRampIn?: number;
  pitRampOut?: number;
  /** Georreferencia y alineación del fondo 2D para el editor de circuitos. */
  georef?: TrackVisualGeoref;
}

export interface ResultadoValidacionVisual {
  ok: boolean;
  errores: string[];
}

const BIOMAS = new Set<string>(["alpino", "bosque", "tropical", "seco", "mediterraneo", "dunas", "desierto"]);
const RUNOFF_MODES = new Set<string>(["grava", "asfalto"]);
const URBAN_STYLES = new Set<string>(["mediterraneo", "bahia", "neones", "piedra"]);
const KERB_STYLES = new Set<string>(["flat", "sawtooth", "high", "none"]);
const BARRIER_TYPES = new Set<string>(["concrete", "armco", "tecpro", "tyres"]);
const GRADAS_STYLES = new Set<string>(["moderna", "clasica", "temporal"]);
const BOXES_STYLES = new Set<string>(["moderna", "clasica"]);

const CLAVES_PERFIL = new Set<string>([
  "biome", "kerbs", "runoff", "asphaltColor", "adBrands", "barrier",
  "urban", "gradas", "boxes", "floodlights", "yachts", "tunnel",
  "pitTunnel", "overpass", "overArch", "castleWall", "bridges", "porticoSalida",
  "terrenoBajoTramos", "tecproZones", "forestCorridors", "noTreeZones", "bankings", "gravelZones",
  "gravelStrips", "paintZones", "runoffZones", "kerbWidth",
  "kerbAstroturf", "kerbZones", "sausageKerbs", "shoulderBase",
  "wallMargins", "barrierZones", "pitEntryLead", "pitExitExtend",
  "sinTramos", "useOsmPit", "grandstands", "straightStands", "noStandZones", "sinCasas", "frentes", "adWalls", "ignoreOsmGradas", "pitBoxRange", "pitBoxVisual",
  "pitRampIn", "pitRampOut", "pitInterior", "pitLimites", "georef",
]);

const esObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const esNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const esColor = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 0xffffff;
const esSide3 = (v: unknown): boolean => v === -1 || v === 0 || v === 1;
const esSide2 = (v: unknown): boolean => v === -1 || v === 1;
const esPattern = (v: unknown): boolean => v === 0 || v === 1 || v === 2;

function compruebaClaves(obj: Record<string, unknown>, permitidas: Set<string>, ruta: string, errores: string[]): void {
  for (const k of Object.keys(obj)) {
    if (!permitidas.has(k)) errores.push(`${ruta}: clave desconocida «${k}».`);
  }
}

function validaParColores(v: unknown, ruta: string, errores: string[]): void {
  if (!Array.isArray(v) || v.length !== 2 || !esColor(v[0]) || !esColor(v[1])) {
    errores.push(`${ruta} debe ser una tupla de 2 colores hex válidos (0..0xffffff).`);
  }
}

function validaPaletaPiano(v: unknown, ruta: string, errores: string[]): void {
  if (!Array.isArray(v) || (v.length !== 2 && v.length !== 3) || !v.every(esColor)) {
    errores.push(`${ruta} debe tener 2 o 3 colores hex válidos (0..0xffffff).`);
  }
}

function validaRango2(v: unknown, ruta: string, errores: string[]): void {
  if (!Array.isArray(v) || v.length !== 2 || !esNum(v[0]) || !esNum(v[1])) {
    errores.push(`${ruta} debe ser una tupla numérica [s0, s1].`);
  }
}

/** Valida un objeto JSON candidato a `TrackVisualProfile`. */
export function validarTrackVisualProfile(raw: unknown, id?: string): ResultadoValidacionVisual {
  const errores: string[] = [];
  const pref = id ? `[${id}] ` : "";

  if (!esObj(raw)) {
    return { ok: false, errores: [`${pref}El perfil visual debe ser un objeto JSON.`] };
  }

  compruebaClaves(raw, CLAVES_PERFIL, `${pref}perfil`, errores);

  if (typeof raw.biome !== "string" || !BIOMAS.has(raw.biome)) {
    errores.push(`${pref}biome inválido (${String(raw.biome)}).`);
  }

  validaPaletaPiano(raw.kerbs, `${pref}kerbs`, errores);

  if (!esObj(raw.runoff)) {
    errores.push(`${pref}runoff debe ser un objeto.`);
  } else {
    compruebaClaves(raw.runoff, new Set(["mode", "color", "accent", "pattern"]), `${pref}runoff`, errores);
    if (typeof raw.runoff.mode !== "string" || !RUNOFF_MODES.has(raw.runoff.mode)) {
      errores.push(`${pref}runoff.mode debe ser "grava" o "asfalto".`);
    }
    if (!esColor(raw.runoff.color)) {
      errores.push(`${pref}runoff.color debe ser un color hex válido.`);
    }
    if (raw.runoff.accent !== undefined && !esColor(raw.runoff.accent)) {
      errores.push(`${pref}runoff.accent debe ser un color hex válido.`);
    }
    if (raw.runoff.pattern !== undefined && !esPattern(raw.runoff.pattern)) {
      errores.push(`${pref}runoff.pattern debe ser 0, 1 o 2.`);
    }
  }

  if (raw.asphaltColor !== undefined && !esColor(raw.asphaltColor)) {
    errores.push(`${pref}asphaltColor debe ser un color hex válido.`);
  }
  if (raw.adBrands !== undefined) {
    if (!Array.isArray(raw.adBrands) || !raw.adBrands.every((x) => Number.isInteger(x) && x >= 0 && x <= 15)) {
      errores.push(`${pref}adBrands debe ser una lista de enteros entre 0 y 15.`);
    }
  }
  if (raw.barrier !== undefined) {
    validaParColores(raw.barrier, `${pref}barrier`, errores);
  }
  if (raw.urban !== undefined && (typeof raw.urban !== "string" || !URBAN_STYLES.has(raw.urban))) {
    errores.push(`${pref}urban inválido.`);
  }
  if (raw.gradas !== undefined && (typeof raw.gradas !== "string" || !GRADAS_STYLES.has(raw.gradas))) {
    errores.push(`${pref}gradas debe ser "moderna", "clasica" o "temporal".`);
  }
  if (raw.boxes !== undefined && (typeof raw.boxes !== "string" || !BOXES_STYLES.has(raw.boxes))) {
    errores.push(`${pref}boxes debe ser "moderna" o "clasica".`);
  }
  if (raw.floodlights !== undefined && typeof raw.floodlights !== "boolean") {
    errores.push(`${pref}floodlights debe ser boolean.`);
  }
  if (raw.yachts !== undefined && typeof raw.yachts !== "boolean") {
    errores.push(`${pref}yachts debe ser boolean.`);
  }

  if (raw.tunnel !== undefined) {
    for (const tun of Array.isArray(raw.tunnel) ? raw.tunnel : [raw.tunnel]) {
      if (!esObj(tun)) { errores.push(`${pref}tunnel debe ser un objeto o una lista de objetos.`); continue; }
      compruebaClaves(tun, new Set(["s0", "s1", "height", "openSide", "color"]), `${pref}tunnel`, errores);
      if (!esNum(tun.s0) || !esNum(tun.s1)) errores.push(`${pref}tunnel requiere s0 y s1 numéricos.`);
      if (tun.height !== undefined && (!esNum(tun.height) || tun.height <= 0)) errores.push(`${pref}tunnel.height debe ser > 0.`);
      if (tun.openSide !== undefined && !esSide3(tun.openSide)) errores.push(`${pref}tunnel.openSide debe ser -1, 0 o 1.`);
      if (tun.color !== undefined && (!Number.isInteger(tun.color) || (tun.color as number) < 0 || (tun.color as number) > 0xffffff)) errores.push(`${pref}tunnel.color debe ser 0..0xffffff.`);
    }
  }

  if (raw.pitTunnel !== undefined) {
    if (!esObj(raw.pitTunnel)) errores.push(`${pref}pitTunnel debe ser un objeto.`);
    else {
      compruebaClaves(raw.pitTunnel, new Set(["s0", "s1", "sMerge", "cruce", "depth", "apertura"]), `${pref}pitTunnel`, errores);
      if (!esNum(raw.pitTunnel.s0) || !esNum(raw.pitTunnel.s1) || !esNum(raw.pitTunnel.sMerge)) {
        errores.push(`${pref}pitTunnel requiere s0, s1 y sMerge numéricos.`);
      }
      const { cruce } = raw.pitTunnel, s0 = raw.pitTunnel.s0 as number, s1 = raw.pitTunnel.s1 as number;
      const apertura = raw.pitTunnel.apertura;
      if (apertura !== undefined && !(Array.isArray(apertura) && apertura.length === 3 && apertura.every(esNum)
        && s1 <= apertura[0] && apertura[0] < apertura[1] && apertura[1] < (raw.pitTunnel.sMerge as number) && apertura[2] > 0)) {
        errores.push(`${pref}pitTunnel.apertura requiere [inicio, fin, metros] entre el túnel y la incorporación.`);
      }
      if (cruce !== undefined && !(Array.isArray(cruce) && cruce.length === 2 && cruce.every(esNum) && s0 < cruce[0] && cruce[0] < cruce[1] && cruce[1] < s1)) {
        errores.push(`${pref}pitTunnel.cruce debe ser [desde, hasta], entre s0 y s1.`);
      }
      if (raw.pitTunnel.depth !== undefined && (!esNum(raw.pitTunnel.depth) || raw.pitTunnel.depth <= 0)) {
        errores.push(`${pref}pitTunnel.depth debe ser > 0.`);
      }
    }
  }

  if (raw.overpass !== undefined) {
    if (!esObj(raw.overpass)) errores.push(`${pref}overpass debe ser un objeto.`);
    else {
      compruebaClaves(raw.overpass, new Set(["sOver", "sUnder", "halfSpan", "liftOver", "dipUnder"]), `${pref}overpass`, errores);
      if (!esNum(raw.overpass.sOver) || !esNum(raw.overpass.sUnder)) errores.push(`${pref}overpass requiere sOver y sUnder numéricos.`);
      for (const k of ["halfSpan", "liftOver", "dipUnder"] as const) {
        if (raw.overpass[k] !== undefined && !esNum(raw.overpass[k])) errores.push(`${pref}overpass.${k} debe ser numérico.`);
      }
    }
  }

  if (raw.overArch !== undefined) {
    if (!esObj(raw.overArch)) errores.push(`${pref}overArch debe ser un objeto.`);
    else {
      compruebaClaves(raw.overArch, new Set(["s0", "s1", "height", "color", "glow"]), `${pref}overArch`, errores);
      if (!esNum(raw.overArch.s0) || !esNum(raw.overArch.s1)) errores.push(`${pref}overArch requiere s0 y s1 numéricos.`);
      if (raw.overArch.height !== undefined && (!esNum(raw.overArch.height) || raw.overArch.height <= 0)) errores.push(`${pref}overArch.height debe ser > 0.`);
      if (raw.overArch.color !== undefined && !esColor(raw.overArch.color)) errores.push(`${pref}overArch.color inválido.`);
      if (raw.overArch.glow !== undefined && !esColor(raw.overArch.glow)) errores.push(`${pref}overArch.glow inválido.`);
    }
  }

  if (raw.castleWall !== undefined) {
    if (!esObj(raw.castleWall)) errores.push(`${pref}castleWall debe ser un objeto.`);
    else {
      compruebaClaves(raw.castleWall, new Set(["s0", "s1", "side"]), `${pref}castleWall`, errores);
      if (!esNum(raw.castleWall.s0) || !esNum(raw.castleWall.s1)) errores.push(`${pref}castleWall requiere s0 y s1 numéricos.`);
      if (raw.castleWall.side !== undefined && !esSide3(raw.castleWall.side)) errores.push(`${pref}castleWall.side debe ser -1, 0 o 1.`);
    }
  }

  if (raw.porticoSalida !== undefined) {
    const p = raw.porticoSalida;
    if (!esObj(p)) errores.push(`${pref}porticoSalida debe ser un objeto.`);
    else {
      compruebaClaves(p, new Set(["s", "right", "left"]), `${pref}porticoSalida`, errores);
      if (!esNum(p.s)) errores.push(`${pref}porticoSalida.s debe ser numérico.`);
      if ((p.right === undefined) !== (p.left === undefined)) errores.push(`${pref}porticoSalida lleva right y left, o ninguno.`);
      for (const k of ["right", "left"]) if (p[k] !== undefined && (!esNum(p[k]) || (p[k] as number) <= 0)) errores.push(`${pref}porticoSalida.${k} debe ser > 0.`);
    }
  }
  if (raw.bridges !== undefined) {
    if (!Array.isArray(raw.bridges)) errores.push(`${pref}bridges debe ser un array.`);
    else {
      raw.bridges.forEach((b, i) => {
        if (!esObj(b)) { errores.push(`${pref}bridges[${i}] debe ser un objeto.`); return; }
        compruebaClaves(b, new Set(["s", "brand", "right", "left", "angle", "cantilever", "cantileverNormal", "width"]), `${pref}bridges[${i}]`, errores);
        if (!esNum(b.s)) errores.push(`${pref}bridges[${i}].s debe ser numérico.`);
        if (b.brand !== undefined && (!Number.isInteger(b.brand) || (b.brand as number) < 0 || (b.brand as number) > 15)) {
          errores.push(`${pref}bridges[${i}].brand debe ser entero 0..15.`);
        }
        if ((b.right === undefined) !== (b.left === undefined)) errores.push(`${pref}bridges[${i}] lleva right y left, o ninguno.`);
        for (const k of ["right", "left"]) if (b[k] !== undefined && (!esNum(b[k]) || (b[k] as number) <= 0)) errores.push(`${pref}bridges[${i}].${k} debe ser > 0.`);
        if (b.angle !== undefined && (!esNum(b.angle) || Math.abs(b.angle as number) > 60)) errores.push(`${pref}bridges[${i}].angle debe estar entre -60 y 60.`);
        if (b.cantilever !== undefined && b.cantilever !== 1 && b.cantilever !== -1) errores.push(`${pref}bridges[${i}].cantilever debe ser -1 o 1.`);
        if (b.cantileverNormal !== undefined && b.cantileverNormal !== 1 && b.cantileverNormal !== -1) errores.push(`${pref}bridges[${i}].cantileverNormal debe ser -1 o 1.`);
        if (b.width !== undefined && (!esNum(b.width) || (b.width as number) < 2 || (b.width as number) > 60)) errores.push(`${pref}bridges[${i}].width debe estar entre 2 y 60 m.`);
        if ((b.angle !== undefined || b.cantilever !== undefined || b.cantileverNormal !== undefined || b.width !== undefined) && b.right === undefined) errores.push(`${pref}bridges[${i}]: angle, cantilever, cantileverNormal y width necesitan right y left.`);
      });
    }
  }

  if (raw.tecproZones !== undefined) {
    if (!Array.isArray(raw.tecproZones)) errores.push(`${pref}tecproZones debe ser un array.`);
    else raw.tecproZones.forEach((z, i) => validaRango2(z, `${pref}tecproZones[${i}]`, errores));
  }

  if (raw.forestCorridors !== undefined) {
    if (!Array.isArray(raw.forestCorridors)) errores.push(`${pref}forestCorridors debe ser un array.`);
    else raw.forestCorridors.forEach((z, i) => validaRango2(z, `${pref}forestCorridors[${i}]`, errores));
  }

  if (raw.bankings !== undefined) {
    if (!Array.isArray(raw.bankings)) errores.push(`${pref}bankings debe ser un array.`);
    else {
      raw.bankings.forEach((b, i) => {
        if (!esObj(b)) { errores.push(`${pref}bankings[${i}] debe ser un objeto.`); return; }
        compruebaClaves(b, new Set(["s0", "s1", "angle", "ramp"]), `${pref}bankings[${i}]`, errores);
        if (!esNum(b.s0) || !esNum(b.s1) || !esNum(b.angle)) errores.push(`${pref}bankings[${i}] requiere s0, s1 y angle numéricos.`);
        if (b.ramp !== undefined && (!esNum(b.ramp) || b.ramp < 0)) errores.push(`${pref}bankings[${i}].ramp debe ser >= 0.`);
      });
    }
  }

  if (raw.gravelZones !== undefined) {
    if (!Array.isArray(raw.gravelZones)) errores.push(`${pref}gravelZones debe ser un array.`);
    else {
      raw.gravelZones.forEach((z, i) => {
        if (Array.isArray(z)) {
          validaRango2(z, `${pref}gravelZones[${i}]`, errores);
        } else if (esObj(z)) {
          compruebaClaves(z, new Set(["s0", "s1", "side", "startOffset", "color"]), `${pref}gravelZones[${i}]`, errores);
          if (!esNum(z.s0) || !esNum(z.s1)) errores.push(`${pref}gravelZones[${i}] requiere s0 y s1 numéricos.`);
          if (z.side !== undefined && !esSide3(z.side)) errores.push(`${pref}gravelZones[${i}].side debe ser -1, 0 o 1.`);
          if (z.startOffset !== undefined && (!esNum(z.startOffset) || z.startOffset < 0)) errores.push(`${pref}gravelZones[${i}].startOffset debe ser >= 0.`);
          if (z.color !== undefined && !esColor(z.color)) errores.push(`${pref}gravelZones[${i}].color inválido.`);
        } else {
          errores.push(`${pref}gravelZones[${i}] debe ser tupla [s0, s1] u objeto.`);
        }
      });
    }
  }

  if (raw.gravelStrips !== undefined) {
    if (!Array.isArray(raw.gravelStrips)) errores.push(`${pref}gravelStrips debe ser un array.`);
    else {
      raw.gravelStrips.forEach((z, i) => {
        if (Array.isArray(z)) {
          validaRango2(z, `${pref}gravelStrips[${i}]`, errores);
        } else if (esObj(z)) {
          compruebaClaves(z, new Set(["s0", "s1", "side", "width"]), `${pref}gravelStrips[${i}]`, errores);
          if (!esNum(z.s0) || !esNum(z.s1)) errores.push(`${pref}gravelStrips[${i}] requiere s0 y s1 numéricos.`);
          if (z.side !== undefined && !esSide3(z.side)) errores.push(`${pref}gravelStrips[${i}].side debe ser -1, 0 o 1.`);
          if (z.width !== undefined && (!esNum(z.width) || z.width <= 0)) errores.push(`${pref}gravelStrips[${i}].width debe ser > 0.`);
        } else {
          errores.push(`${pref}gravelStrips[${i}] debe ser tupla [s0, s1] u objeto.`);
        }
      });
    }
  }

  if (raw.paintZones !== undefined) {
    if (!Array.isArray(raw.paintZones)) errores.push(`${pref}paintZones debe ser un array.`);
    else {
      raw.paintZones.forEach((z, i) => {
        if (!esObj(z)) { errores.push(`${pref}paintZones[${i}] debe ser un objeto.`); return; }
        compruebaClaves(z, new Set(["s0", "s1", "side", "color", "accent", "pattern"]), `${pref}paintZones[${i}]`, errores);
        if (!esNum(z.s0) || !esNum(z.s1)) errores.push(`${pref}paintZones[${i}] requiere s0 y s1 numéricos.`);
        if (!esSide3(z.side)) errores.push(`${pref}paintZones[${i}].side debe ser -1, 0 o 1.`);
        if (!esColor(z.color)) errores.push(`${pref}paintZones[${i}].color inválido.`);
        if (z.accent !== undefined && !esColor(z.accent)) errores.push(`${pref}paintZones[${i}].accent inválido.`);
        if (z.pattern !== undefined && !esPattern(z.pattern)) errores.push(`${pref}paintZones[${i}].pattern debe ser 0, 1 o 2.`);
      });
    }
  }

  if (raw.sinTramos !== undefined) {
    const z = raw.sinTramos as { muro?: unknown; grava?: unknown; base?: unknown };
    const punto = (p: unknown, claves: string[]) => esObj(p) && claves.every((k) => esNum(p[k]) && (p[k] as number) >= 0);
    const muroOk = esObj(z) && Array.isArray(z.muro) && z.muro.every((p) => punto(p, ["s", "d"]) && esSide2(p.side));
    const gravaOk = esObj(z) && Array.isArray(z.grava) && z.grava.every((g) => esObj(g) && esSide2(g.side) && Array.isArray(g.puntos) &&
      g.puntos.length >= 2 && g.puntos.every((p) => punto(p, ["s", "desde", "hasta"]) && (p as { hasta: number; desde: number }).hasta >= (p as { desde: number }).desde));
    if (!muroOk) errores.push(`${pref}sinTramos.muro debe ser una lista de { s, side: -1 o 1, d >= 0 }.`);
    if (!gravaOk) errores.push(`${pref}sinTramos.grava debe ser una lista de { side, puntos: [{ s, desde, hasta >= desde }] }.`);
    const base = esObj(z) ? z.base : undefined;
    const zonas = (l: unknown) => l === undefined || (Array.isArray(l) && l.every((p) => esObj(p) ? esNum(p.s0) && esNum(p.s1) : Array.isArray(p)));
    if (!esObj(base) || !esObj(base.runoff) || !["runoffZones", "gravelZones", "wallMargins"].every((k) => zonas(base[k]))) {
      errores.push(`${pref}sinTramos.base debe llevar runoff y las zonas que había al medir.`);
    }
  }

  for (const clave of ["runoffZones", "noTreeZones"]) {
    const zonas = raw[clave];
    if (zonas === undefined) continue;
    if (!Array.isArray(zonas)) errores.push(`${pref}${clave} debe ser un array.`);
    else {
      zonas.forEach((z, i) => {
        if (!Array.isArray(z) || z.length !== 4 || !esNum(z[0]) || !esNum(z[1]) || !esSide3(z[2]) || !esNum(z[3]) || z[3] < 0) {
          errores.push(`${pref}${clave}[${i}] debe ser [s0, s1, side, width >= 0].`);
        }
      });
    }
  }

  if (raw.kerbWidth !== undefined && (!esNum(raw.kerbWidth) || raw.kerbWidth <= 0)) {
    errores.push(`${pref}kerbWidth debe ser > 0.`);
  }
  if (raw.kerbAstroturf !== undefined && typeof raw.kerbAstroturf !== "boolean") {
    errores.push(`${pref}kerbAstroturf debe ser boolean.`);
  }

  if (raw.kerbZones !== undefined) {
    if (!Array.isArray(raw.kerbZones)) errores.push(`${pref}kerbZones debe ser un array.`);
    else {
      raw.kerbZones.forEach((z, i) => {
        if (!esObj(z)) { errores.push(`${pref}kerbZones[${i}] debe ser un objeto.`); return; }
        compruebaClaves(z, new Set(["s0", "s1", "side", "style", "width", "colors", "astroturf", "blockLen"]), `${pref}kerbZones[${i}]`, errores);
        if (!esNum(z.s0) || !esNum(z.s1)) errores.push(`${pref}kerbZones[${i}] requiere s0 y s1 numéricos.`);
        if (!esSide3(z.side)) errores.push(`${pref}kerbZones[${i}].side debe ser -1, 0 o 1.`);
        if (z.style !== undefined && (typeof z.style !== "string" || !KERB_STYLES.has(z.style))) {
          errores.push(`${pref}kerbZones[${i}].style inválido.`);
        }
        if (z.width !== undefined && (!esNum(z.width) || z.width <= 0)) errores.push(`${pref}kerbZones[${i}].width debe ser > 0.`);
        if (z.colors !== undefined) validaPaletaPiano(z.colors, `${pref}kerbZones[${i}].colors`, errores);
        if (z.astroturf !== undefined && typeof z.astroturf !== "boolean" && (!esNum(z.astroturf) || z.astroturf < 0)) {
          errores.push(`${pref}kerbZones[${i}].astroturf debe ser boolean o número >= 0.`);
        }
        if (z.blockLen !== undefined && (!esNum(z.blockLen) || z.blockLen <= 0)) errores.push(`${pref}kerbZones[${i}].blockLen debe ser > 0.`);
      });
    }
  }

  if (raw.sausageKerbs !== undefined) {
    if (!Array.isArray(raw.sausageKerbs)) errores.push(`${pref}sausageKerbs debe ser un array.`);
    else {
      raw.sausageKerbs.forEach((z, i) => {
        if (!esObj(z)) { errores.push(`${pref}sausageKerbs[${i}] debe ser un objeto.`); return; }
        compruebaClaves(z, new Set(["s", "side", "offset", "length", "width", "height", "color", "bollard"]), `${pref}sausageKerbs[${i}]`, errores);
        if (!esNum(z.s)) errores.push(`${pref}sausageKerbs[${i}].s debe ser numérico.`);
        if (!esSide2(z.side)) errores.push(`${pref}sausageKerbs[${i}].side debe ser -1 o 1.`);
        if (z.offset !== undefined && !esNum(z.offset)) errores.push(`${pref}sausageKerbs[${i}].offset debe ser numérico.`);
        if (z.length !== undefined && (!esNum(z.length) || z.length <= 0)) errores.push(`${pref}sausageKerbs[${i}].length debe ser > 0.`);
        if (z.width !== undefined && (!esNum(z.width) || z.width <= 0)) errores.push(`${pref}sausageKerbs[${i}].width debe ser > 0.`);
        if (z.height !== undefined && (!esNum(z.height) || z.height <= 0)) errores.push(`${pref}sausageKerbs[${i}].height debe ser > 0.`);
        if (z.color !== undefined && !esColor(z.color)) errores.push(`${pref}sausageKerbs[${i}].color inválido.`);
        if (z.bollard !== undefined && typeof z.bollard !== "boolean") errores.push(`${pref}sausageKerbs[${i}].bollard debe ser boolean.`);
      });
    }
  }

  if (raw.shoulderBase !== undefined && (!esNum(raw.shoulderBase) || raw.shoulderBase <= 0)) {
    errores.push(`${pref}shoulderBase debe ser > 0.`);
  }

  if (raw.wallMargins !== undefined) {
    if (!Array.isArray(raw.wallMargins)) errores.push(`${pref}wallMargins debe ser un array.`);
    else {
      raw.wallMargins.forEach((z, i) => {
        if (!esObj(z)) { errores.push(`${pref}wallMargins[${i}] debe ser un objeto.`); return; }
        compruebaClaves(z, new Set(["s0", "s1", "side", "margin"]), `${pref}wallMargins[${i}]`, errores);
        if (!esNum(z.s0) || !esNum(z.s1) || !esNum(z.margin)) errores.push(`${pref}wallMargins[${i}] requiere s0, s1 y margin numéricos.`);
        if (!esSide3(z.side)) errores.push(`${pref}wallMargins[${i}].side debe ser -1, 0 o 1.`);
      });
    }
  }

  if (raw.barrierZones !== undefined) {
    if (!Array.isArray(raw.barrierZones)) errores.push(`${pref}barrierZones debe ser un array.`);
    else {
      raw.barrierZones.forEach((z, i) => {
        if (!esObj(z)) { errores.push(`${pref}barrierZones[${i}] debe ser un objeto.`); return; }
        compruebaClaves(z, new Set(["s0", "s1", "side", "type", "colors"]), `${pref}barrierZones[${i}]`, errores);
        if (!esNum(z.s0) || !esNum(z.s1)) errores.push(`${pref}barrierZones[${i}] requiere s0 y s1 numéricos.`);
        if (!esSide3(z.side)) errores.push(`${pref}barrierZones[${i}].side debe ser -1, 0 o 1.`);
        if (typeof z.type !== "string" || !BARRIER_TYPES.has(z.type)) errores.push(`${pref}barrierZones[${i}].type inválido.`);
        if (z.colors !== undefined) validaParColores(z.colors, `${pref}barrierZones[${i}].colors`, errores);
      });
    }
  }

  if (raw.pitEntryLead !== undefined && (!esNum(raw.pitEntryLead) || raw.pitEntryLead < -80)) {
    errores.push(`${pref}pitEntryLead debe ser >= -80.`);
  }
  if (raw.pitExitExtend !== undefined && !esNum(raw.pitExitExtend)) {
    errores.push(`${pref}pitExitExtend debe ser numérico.`);
  }
  if (raw.useOsmPit !== undefined && typeof raw.useOsmPit !== "boolean") {
    errores.push(`${pref}useOsmPit debe ser boolean.`);
  }

  if (raw.adWalls !== undefined && typeof raw.adWalls !== "boolean") errores.push(`${pref}adWalls debe ser boolean.`);
  if (raw.straightStands !== undefined) {
    if (!Array.isArray(raw.straightStands)) errores.push(`${pref}straightStands debe ser un array.`);
    else raw.straightStands.forEach((z, i) => {
      const n = `${pref}straightStands[${i}]`;
      if (!esObj(z)) { errores.push(`${n} debe ser un objeto.`); return; }
      compruebaClaves(z, new Set(["s", "side", "offset", "length", "depth", "angle"]), n, errores);
      if (!esNum(z.s)) errores.push(`${n}.s debe ser numérico.`);
      if (!esSide2(z.side)) errores.push(`${n}.side debe ser -1 o 1.`);
      if (!esNum(z.offset) || z.offset < 0 || z.offset > 150) errores.push(`${n}.offset debe estar entre 0 y 150 m.`);
      for (const k of ["length", "depth"]) if (!esNum(z[k]) || (z[k] as number) <= 0) errores.push(`${n}.${k} debe ser > 0.`);
      if (z.angle !== undefined && (!esNum(z.angle) || Math.abs(z.angle) > 80)) errores.push(`${n}.angle debe estar entre -80 y 80.`);
    });
  }
  if (raw.noStandZones !== undefined) {
    if (!Array.isArray(raw.noStandZones)) errores.push(`${pref}noStandZones debe ser un array.`);
    else raw.noStandZones.forEach((z, i) => {
      if (!Array.isArray(z) || z.length !== 3 || !esNum(z[0]) || !esNum(z[1]) || !esSide3(z[2])) errores.push(`${pref}noStandZones[${i}] debe ser [s0, s1, side].`);
    });
  }

  if (raw.sinCasas !== undefined) {
    if (!Array.isArray(raw.sinCasas)) errores.push(`${pref}sinCasas debe ser un array.`);
    else raw.sinCasas.forEach((z, i) => {
      if (!Array.isArray(z) || z.length !== 3 || !esNum(z[0]) || !esNum(z[1]) || !esSide3(z[2])) errores.push(`${pref}sinCasas[${i}] debe ser [s0, s1, side].`);
    });
  }

  if (raw.frentes !== undefined) {
    if (!Array.isArray(raw.frentes)) errores.push(`${pref}frentes debe ser un array.`);
    else raw.frentes.forEach((z, i) => {
      const f = `${pref}frentes[${i}]`;
      if (!esObj(z)) { errores.push(`${f} debe ser un objeto.`); return; }
      compruebaClaves(z, new Set(["s0", "s1", "side", "muro", "edificio", "plantas", "recto", "jardin"]), f, errores);
      if (!esNum(z.s0) || !esNum(z.s1) || !esSide2(z.side)) errores.push(`${f} requiere s0, s1 y side (-1 o 1).`);
      if ((z.muro === undefined) === (z.edificio === undefined)) errores.push(`${f} lleva muro o edificio, uno de los dos.`);
      if (z.muro !== undefined && !esNum(z.muro)) errores.push(`${f}.muro debe ser la altura en metros.`);
      if (z.edificio !== undefined && !(ESTILOS as readonly unknown[]).includes(z.edificio) || z.edificio === "hotel") errores.push(`${f}.edificio debe ser ${ESTILOS.join(", ")}.`);
      if (z.recto !== undefined && !(Array.isArray(z.recto) && z.recto.length === 2 && z.recto.every(esNum))) errores.push(`${f}.recto debe ser [desde, hasta], de 0 a 1.`);
      if (z.jardin !== undefined && !esNum(z.jardin)) errores.push(`${f}.jardin debe ser el fondo en metros.`);
      if (z.plantas !== undefined && !esNum(z.plantas)) errores.push(`${f}.plantas debe ser un número.`);
    });
  }

  if (raw.grandstands !== undefined) {
    if (!Array.isArray(raw.grandstands)) errores.push(`${pref}grandstands debe ser un array.`);
    else {
      raw.grandstands.forEach((z, i) => {
        if (!esObj(z)) { errores.push(`${pref}grandstands[${i}] debe ser un objeto.`); return; }
        compruebaClaves(z, new Set(["s0", "s1", "side", "offset", "depth", "height", "colorIdx", "main"]), `${pref}grandstands[${i}]`, errores);
        if (!esNum(z.s0) || !esNum(z.s1)) errores.push(`${pref}grandstands[${i}] requiere s0 y s1 numéricos.`);
        if (!esSide2(z.side)) errores.push(`${pref}grandstands[${i}].side debe ser -1 o 1.`);
        if (z.offset !== undefined && (!esNum(z.offset) || z.offset < 0 || z.offset > 150)) {
          errores.push(`${pref}grandstands[${i}].offset debe estar entre 0 y 150 m.`);
        }
        if (z.depth !== undefined && (!esNum(z.depth) || z.depth <= 0)) errores.push(`${pref}grandstands[${i}].depth debe ser > 0.`);
        if (z.height !== undefined && (!esNum(z.height) || z.height <= 0)) errores.push(`${pref}grandstands[${i}].height debe ser > 0.`);
        if (z.colorIdx !== undefined && (!Number.isInteger(z.colorIdx) || (z.colorIdx as number) < 0 || (z.colorIdx as number) > 5)) {
          errores.push(`${pref}grandstands[${i}].colorIdx debe ser entero 0..5.`);
        }
        if (z.main !== undefined && typeof z.main !== "boolean") errores.push(`${pref}grandstands[${i}].main debe ser boolean.`);
      });
    }
  }

  if (raw.ignoreOsmGradas !== undefined && typeof raw.ignoreOsmGradas !== "boolean") {
    errores.push(`${pref}ignoreOsmGradas debe ser boolean.`);
  }
  for (const [clave, n] of [["pitInterior", 3], ["pitLimites", 2]] as const) {
    const v = raw[clave];
    if (v !== undefined && (!Array.isArray(v) || v.length !== n || !v.every(x => esNum(x) && x > 0))) {
      errores.push(`${pref}${clave} requiere ${n} distancias positivas.`);
    }
  }
  if (raw.pitBoxVisual !== undefined) validaRango2(raw.pitBoxVisual, `${pref}pitBoxVisual`, errores);
  if (raw.pitBoxRange !== undefined) {
    validaRango2(raw.pitBoxRange, `${pref}pitBoxRange`, errores);
  }
  if (raw.pitRampIn !== undefined && (!esNum(raw.pitRampIn) || raw.pitRampIn <= 0)) {
    errores.push(`${pref}pitRampIn debe ser > 0.`);
  }
  if (raw.pitRampOut !== undefined && (!esNum(raw.pitRampOut) || raw.pitRampOut <= 0)) {
    errores.push(`${pref}pitRampOut debe ser > 0.`);
  }

  if (raw.georef !== undefined) {
    if (!esObj(raw.georef)) errores.push(`${pref}georef debe ser un objeto.`);
    else {
      compruebaClaves(raw.georef, new Set(["lat", "lon", "rot", "scale", "dx", "dy"]), `${pref}georef`, errores);
      if (!esNum(raw.georef.lat) || raw.georef.lat < -90 || raw.georef.lat > 90) errores.push(`${pref}georef.lat inválida.`);
      if (!esNum(raw.georef.lon) || raw.georef.lon < -180 || raw.georef.lon > 180) errores.push(`${pref}georef.lon inválida.`);
      if (raw.georef.rot !== undefined && !esNum(raw.georef.rot)) errores.push(`${pref}georef.rot debe ser numérico.`);
      if (raw.georef.scale !== undefined && (!esNum(raw.georef.scale) || raw.georef.scale <= 0)) errores.push(`${pref}georef.scale debe ser > 0.`);
      if (raw.georef.dx !== undefined && !esNum(raw.georef.dx)) errores.push(`${pref}georef.dx debe ser numérico.`);
      if (raw.georef.dy !== undefined && !esNum(raw.georef.dy)) errores.push(`${pref}georef.dy debe ser numérico.`);
    }
  }

  return { ok: errores.length === 0, errores };
}

/** Valida y devuelve el perfil tipado o lanza un error descriptivo. */
export function assertTrackVisualProfile(raw: unknown, id: string): TrackVisualProfile {
  const res = validarTrackVisualProfile(raw, id);
  if (!res.ok) {
    throw new Error(`Perfil visual inválido (${id}):\n- ${res.errores.join("\n- ")}`);
  }
  return raw as TrackVisualProfile;
}
