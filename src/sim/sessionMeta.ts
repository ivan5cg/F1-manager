// Tipos, constantes y helpers ligeros de sesión (sin arrastrar el motor Session,
// strategy, track ni weather en el paquete inicial).
import type { Compound, TyreSet } from "./tyres";
import type { PuElemKey, PuState } from "./powerunit";
import type { TeamKnowledge } from "./knowledge";
import type { Stint } from "./strategy";

export interface Era {
  ayuda: "mo" | "drs" | "ninguna";
  ers: number;
  vsc: boolean;
  activeAero: boolean;
  /** Reparto ICE / eléctrico (MGU-K) en potencia: 0,53/0,47 en 2026; 0,58/0,42 en 2027. */
  iceShare?: number;
  ersShare?: number;
  /** Tope de cosecha eléctrica en frenada (kW): 350 en 2026, 375 en 2027. */
  harvestKw?: number;
  /** Multiplicador del salto de Modo Adelantamiento: 1 en 2026, 1,18 en 2027 (300→350 kW). */
  moBonus?: number;
  /** En lluvia/baja visibilidad (2027): se desactiva Modo Adelantamiento y se restringe Boost. */
  wetNoMo?: boolean;
  /** Distancia estándar de GP (km): 305 hasta 2026, 290 en 2027. */
  raceKm?: number;
  /** Multiplicador de flujo de combustible (+5 % en 2027 por ICE 400→420 kW). */
  fuelFlowK?: number;
  /** Alivio del recorte eléctrico en carrera (`energia`) al subir cosecha a 375 kW y bajar despliegue normal a 300 kW. */
  trimRelief?: number;
}
export const ERA_2026: Era = { ayuda: "mo", ers: 1, vsc: true, activeAero: true, iceShare: 0.53, ersShare: 0.47, harvestKw: 350, moBonus: 1, wetNoMo: false, raceKm: 305, fuelFlowK: 1, trimRelief: 1 };
/** Reglamento técnico y deportivo de 2027: 58/42 ICE/ERS (420/300 kW), cosecha 375 kW, MO 350 kW, 290 km y restricción en mojado. */
export const ERA_2027: Era = { ayuda: "mo", ers: 0.89, vsc: true, activeAero: true, iceShare: 0.58, ersShare: 0.42, harvestKw: 375, moBonus: 1.18, wetNoMo: true, raceKm: 290, fuelFlowK: 1.05, trimRelief: 0.88 };
/** Reglamento de una temporada (de 2010 en adelante). */
export function eraOf(year: number): Era {
  if (year >= 2027) return ERA_2027;
  if (year >= 2026) return ERA_2026;
  if (year >= 2014) return { ayuda: "drs", ers: 0.45, vsc: year >= 2015, activeAero: false };
  if (year >= 2011) return { ayuda: "drs", ers: 0.12, vsc: false, activeAero: false };
  return { ayuda: "ninguna", ers: 0, vsc: false, activeAero: false };
}

export type SessionKind = "TEST" | "FP1" | "FP2" | "FP3" | "SQ" | "Q" | "SPRINT" | "RACE";
export const SESSION_NAMES: Record<SessionKind, string> = {
  TEST: "Test de pretemporada", FP1: "Libres 1", FP2: "Libres 2", FP3: "Libres 3", SQ: "Clasificación sprint", Q: "Clasificación", SPRINT: "Sprint", RACE: "Carrera",
};
export const isRaceKind = (k: SessionKind) => k === "RACE" || k === "SPRINT";
export const isQualiKind = (k: SessionKind) => k === "Q" || k === "SQ";
export const isPracticeKind = (k: SessionKind) => k === "TEST" || k.startsWith("FP");

export interface QPart { name: string; minutes: number; advance: number | null; compound?: Compound }

export interface Librea { estilo: string; color2: string; marcas: number[] }
export interface DriverDef {
  nombre: string; abrev: string; numero: number;
  ritmo: number; regularidad: number; neumaticos: number; lluvia: number;
  ataque: number; defensa: number; agresividad: number; salida: number;
  /** Año de nacimiento y de su primera carrera de F1 (sin él, nunca ha corrido un gran premio: novato). */
  nacimiento?: number; debut?: number;
  /** Categoría en la que corre si no está en la F1 (p. ej. «F2»). */
  serie?: string;
  /** Techo de desarrollo estimado del piloto (55–99). Si no existe (partidas antiguas), se deduce por edad y nivel. */
  potencial?: number;
  /** Id de la escudería cuya academia representa (p. ej. «redbull», «ferrari», «mercedes»). */
  academia?: string;
}

/** El nombre sin el año de las leyendas («Fernando Alonso 2012»): casco, cara, bandera y carácter son los suyos. */
export const sinAno = (nombre: string) => nombre.replace(/ 20\d\d$/, "");

export interface TeamDef {
  id: string; nombre: string; motor: string; color: string;
  agarre: number; potencia: number; resistencia: number; desgaste: number;
  /** Potencia/eficiencia eléctrica (MGU-K + despliegue) en las mismas unidades % que `potencia` (ICE). Sin ella, igual a `potencia`. */
  potenciaErs?: number;
  /** Lo que gana (+) o pierde (−) el coche sobre su agarre en curva lenta, media y rápida (mismas unidades). */
  curvas?: [number, number, number];
  /**
   * Eficiencia energética y de refrigeración en carrera / tandas largas (1 = referencia; < 1 despliega mejor la
   * energía ERS y necesita menos recorte en zonas a fondo; > 1 sufre más clipping/refrigeración respecto a Q).
   */
  energia?: number;
  /** Sensibilidad aerodinámica en aire sucio (< 1 sigue mejor en estela y sobrecalienta menos las delanteras; 1 = ref). */
  aireSucio?: number;
  /** @deprecated Solo compatibilidad con partidas guardadas antiguas (se traduce a `energia` si falta). */
  ritmoCarrera?: number;
  boxes: number; fiabilidad: number; estrategia: number; meteo: number;
  pilotos: DriverDef[];
  /** Consumo de combustible frente al de referencia (1); lo baja el desarrollo del motor (development.ts). */
  consumo?: number;
  /** Decoración del coche (solo dibujo, equipo propio): dibujo, segundo color y tres patrocinadores (índices de marca). */
  librea?: Librea;
}

/** Lo que dura todo el fin de semana: juegos de neumáticos y lo que sabe el equipo. */
export interface Entrant {
  id: number;
  d: DriverDef;
  team: TeamDef;
  player: boolean;
  sets: TyreSet[];
  knowledge: TeamKnowledge;
  /** Modo «crear equipo»: kilómetros que lleva la unidad de potencia montada al empezar la sesión (y por elemento en 2027+). */
  pu?: { km0: number; elems?: Record<PuElemKey, number> };
  /** Forma del piloto este fin de semana (fracción de agarre, ver FORM en weekend.ts); sin ella, 0. */
  form?: number;
}

export type Loc = "garage" | "lane_out" | "track" | "lane_in" | "pit" | "out" | "fin";
export type RunPhase = "out" | "push" | "cool" | "in" | "long";
/** Las preguntas de los libres (bloque 9 de PLAN-REALISMO-EN-PISTA.md). */
export type Pregunta = "medio" | "duro" | "trafico";
/** Una vuelta lanzada de libres: tiempo y lo que la puede estropear para medir el neumático. */
export interface LapInfo { t: number; traffic: boolean; error: boolean; wet: boolean; fuel: number; rubber: number; tBulk: number }
/** La respuesta de una tanda (bloque 9): con datos (`ok`) o sin ellos, y por qué. */
export interface Respuesta { carId: number; kind: SessionKind; pregunta?: Pregunta; c: Compound; ok: boolean; text: string; n: number; valid: number; life?: number; lo?: number; hi?: number; deg?: number }

export interface Run {
  kind: "inst" | "qsim" | "long" | "quali" | "test"; // test: prueba de piezas (vueltas a ritmo constante, sin datos de neumáticos)
  setId: string;
  pushLaps: number; // vueltas lanzadas (qsim/quali) o de tanda (long)
  fuel: number; // kg
  at?: number; // segundos de sesión a los que sale (programa)
  /** Clasificación elegida a mano: en seco, siempre una vuelta de enfriamiento entre lanzadas. */
  cool?: boolean;
}

export type FlagState = "green" | "vsc" | "sc" | "sc_in" | "red";

/** Sucesos con código (ver RaceEvent.code). */
export type EventCode = "fondo" | "limites" | "abandono" | "pinchazo" | "tarde" | "amarilla" | "meta" | "gomas" | "estratega"
  | "agua" | "aguaPregunta" | "vuelta" | "eliminado" | "trompo" | "salida" | "plano" | "toque" | "alerón" | "trafico" | "adelanta"
  | "parada" | "cola" | "sale" | "pole"
  // dirección de carrera y meteo (para Lobato)
  | "vsc" | "sc" | "roja" | "verde" | "cuadros" | "empieza" | "eliminados" | "sancion" | "sinSancion" | "blancaNegra"
  | "desdoblar" | "liderAcelera" | "salidaParada" | "banderaAmarilla" | "descalificado" | "anulada" | "lluvia" | "seca" | "boxes"
  // el piloto no obedece al muro (n: 0 no deja pasar, 1 retrasa la parada)
  | "desobedece"
  // un doblado no hace caso a las banderas azules (other: el que le dobla)
  | "azules"
  // posición lateral (plan lateral, fase 6): dos coches rueda con rueda (carId el que ataca, other el otro, n la
  // posición en juego) y el de delante que tapa el interior (carId el que defiende, other el que ataca)
  | "paralelo" | "cierra"
  // se mueve otra vez en la frenada (carId el que defiende, other el que ataca)
  | "frenada"
  // tu piloto no llega a la bandera con la gasolina que le queda
  | "gasolina"
  // el estratega propone (o hace) pasar al plan B de la reunión de estrategia
  | "planB"
  // un toque en la vuelta 1 arrastra a un tercer coche pegado, o un coche pincha al pisar restos en pista
  | "carambola" | "pinchazoRestos"
  // bandera negra y naranja por alerón muy dañado, y aviso de restos en pista para el muro
  | "negraNaranja" | "restosAviso";

/** Qué hace saltar el plan B de la reunión de estrategia. */
export type DisparadorPlanB = "desgaste" | "coche_seguridad" | "posiciones";
/** Reglas entre tus pilotos que se fijan en la reunión: libres, sin riesgos entre ellos o posiciones congeladas. */
export type ReglaEquipo = "libres" | "sin_riesgo" | "congeladas";
export interface PlanBCoche { stints: Stint[]; stops: number; disparador: DisparadorPlanB; estado: "armado" | "ofrecido" | "activo" | "descartado"; motivo?: string }
/**
 * Órdenes condicionales de un piloto: parar si sale el coche de seguridad (o el virtual) y aún le queda una parada, cubrir
 * al de detrás si para para hacerle el undercut, y entrar en las vueltas del plan sin preguntar.
 */
export interface Ordenes { sc?: boolean; cubrir?: boolean; plan?: boolean }
export const ORDENES: Record<keyof Ordenes, { nombre: string; detalle: string }> = {
  sc: { nombre: "Parar con coche de seguridad", detalle: "También con el virtual, si le queda una parada y lleva 8 vueltas con las gomas." },
  cubrir: { nombre: "Cubrir el undercut", detalle: "Si para el que le sigue a menos de 4 s y su parada tocaba en 10 vueltas o menos." },
  plan: { nombre: "Parar en la vuelta del plan", detalle: "Entra en la vuelta prevista sin preguntarte." },
};
export interface ReunionSesion {
  cars: Record<number, { compromiso: number; ordenes?: Ordenes; planB?: { stints: Stint[]; stops: number; disparador: DisparadorPlanB } }>;
  regla?: ReglaEquipo;
  prioridad?: number;
}

/** Una tanda larga de libres, resumida: ritmo medio sin combustible y caída por vuelta. */
export interface LongRun { id: number; c: Compound; n: number; avg: number; deg: number; wet: boolean }

export interface ResultRow {
  id: number;
  pos: number;
  best: number;
  time: number; // carreras: tiempo total
  laps: number;
  status: "fin" | "out" | "dns" | "dsq" | "ok";
  reason?: string;
  classified?: boolean; // resultado deportivo; ausente en resultados anteriores
  stops: number;
  part?: string; // clasificación: en qué parte quedó
  grid?: number; // carreras: posición de salida
  pen?: number; // carreras: segundos de sanción sumados al tiempo final
}

/**
 * Minutos y segundos con `dec` decimales. Se redondea antes de separar los minutos: si no,
 * 119,9996 s salía como «1:60.000» en vez de «2:00.000».
 */
export function fmtMinSec(t: number, dec = 3): string {
  const k = 10 ** dec;
  const u = Math.round(t * k);
  const m = Math.floor(u / (60 * k));
  const s = (u - m * 60 * k) / k;
  return `${m}:${s.toFixed(dec).padStart(dec ? dec + 3 : 2, "0")}`;
}

export function fmt(t: number) {
  return isFinite(t) && t > 0 ? fmtMinSec(t) : "—";
}

// Re-exportación de tipo útil para consumidores ligeros
export type { PuState };
