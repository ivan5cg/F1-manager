// Encuentros del paddock (Bloque 5): reglas puras y deterministas.
// Dada la temporada, el momento del fin de semana y una semilla, decide quién te busca, por qué,
// con qué prioridad y qué efectos acotados tiene cada respuesta (o ignorarlo).
// También gestiona la rueda de prensa obligatoria del jueves, denuncias ante la FIA, tanteos de
// mercado y la pista con error al asomarse a un garaje rival.
// J5 (PLAN-PADDOCK-JUGABILIDAD.md): charlas con tu gente (ingeniero, mecánicos y pilotos) y espionaje
// (escuchar un corrillo rival o hacer una foto a su coche), con riesgo de que te pillen.
// J6: reuniones discretas que tú propones a un piloto rival (tanteo de fichaje) en el rincón de detrás de los camiones.
import { Rng, clamp } from "./rng";
import { teamStandings, type SeasonState } from "./season";
import type { ResultRow, TeamDef } from "./session";
import type { WeekendState } from "./weekend";
import { applyPress, carRank, expectedPos, moralOf, rivalryOf } from "./morale";
import { caracterOf, hash, type Caracter } from "./caracter";
import { carLevel, llegadas, type DevArea } from "./development";
import { setupSigma } from "./setup";
import { anclasDelMomento, elegirAncla, type Ancla, type RolAncla } from "./anclas";
import { ruedaDePrensa } from "./ruedaPrensa";
import { decisionesDe, familiaDe, puedePrometer } from "./decisiones";

const AREA_PIEZA: Record<DevArea, string> = {
  aero: "paquete aerodinámico",
  motor: "evolución de motor",
  fiab: "mejora de fiabilidad",
};

export type MomentoPaddock =
  | "jueves"
  | "antes_libres"
  | "despues_libres"
  | "antes_clasi"
  | "despues_clasi"
  | "antes_carrera"
  | "despues_carrera";

export type TipoEncuentro =
  | "prensa_jueves"
  | "aviso_tecnico"
  | "mi_piloto"
  | "piloto_rival"
  | "jefe_rival"
  | "periodista"
  | "invitado_vip"
  /** Fase 5: después de la carrera, detrás de la valla (despuesCarrera.ts). */
  | "zona_mixta"
  /** Fase 5: el debrief con tus pilotos en el hospitality. */
  | "debrief";

export type RolEncuentro = "periodista" | "ingeniero" | "piloto" | "jefe" | "fia" | "vip";
export type TonoOpcion = "diplomatico" | "agresivo" | "cercano" | "estrategico" | "evasivo";

/** Límites estrictos de los efectos pequeños de cualquier encuentro del paddock. */
export const LIMITES_EFECTO = {
  moralMin: -8,
  moralMax: 8,
  repPrensaMin: -10,
  repPrensaMax: 10,
  repRivalMin: -12,
  repRivalMax: 12,
  rivalidadMin: -0.25,
  rivalidadMax: 0.25,
  interesMercadoMin: -20,
  interesMercadoMax: 30,
} as const;

export interface PromesaPaddock {
  id: string;
  ronda: number;
  tipo: "podio" | "puntos" | "prioridad" | "mejora";
  piloto?: string;
  origen: "prensa" | "piloto";
  estado: "pendiente" | "cumplida" | "incumplida";
  /** La has ratificado en público: si la incumples, cuesta la mitad más. */
  doble?: boolean;
}

/** Lo que le has dicho a un piloto sobre su contrato: renovará, depende de los resultados o se va. */
export type EstadoRenovacion = "si" | "espera" | "no";

export interface DirectivaFia {
  equipoId: string;
  equipoNombre: string;
  pieza: string;
  hastaRonda: number;
  penalizacion: number;
}

export interface AlianzaJefe {
  equipoId: string;
  hastaRonda: number;
}

export interface AjusteTecnicoPaddock {
  ronda: number;
  modo: "arriesgar" | "validar" | "conservador";
  deltaAgarre: number;
  multFiab: number;
  vueltasSetup: number;
}

export interface EfectoEncuentro {
  /** Cambio de moral de tus pilotos (por nombre), acotado a [-8, +8]. */
  moral?: Record<string, number>;
  /** Cambio de reputación con la prensa, acotado a [-10, +10]. */
  repPrensa?: number;
  /** Cambio de reputación con un jefe rival (por teamId), acotado a [-12, +12]. */
  repRival?: { equipoId: string; delta: number };
  /** Cambio de rivalidad entre dos pilotos, acotado a [-0.25, +0.25]. */
  rival?: { a: string; b: string; k: number };
  /** Titular sugerido para la siguiente portada. */
  titular?: string;
  /** Rumor o tanteo de mercado generado. */
  rumor?: { piloto: string; equipoOrigen: string; deltaInteres: number };
  /** Efecto técnico real en el fin de semana actual (agarre, fiabilidad o setup). */
  ajusteTecnico?: "arriesgar" | "validar" | "conservador";
  /** Promesa pública o privada que se evalúa al terminar la carrera. */
  promesa?: { tipo: PromesaPaddock["tipo"]; piloto?: string; origen: "prensa" | "piloto" };
  /** Con la promesa de la que se habla: ratificarla (cuesta más fallar) o retirarla. */
  promesaAccion?: "doblar" | "retirar";
  /** Lo que le dices a un piloto sobre su contrato. */
  renovacion?: { piloto: string; estado: EstadoRenovacion };
}

export interface OpcionEncuentro {
  id: string;
  claveTexto: string;
  tono: TonoOpcion;
  efecto: EfectoEncuentro;
  accionEspecial?: "tantear_fichaje" | "denuncia_fia" | "alianza";
}

export interface ContextoEncuentro {
  pilotoPropio?: string;
  pilotoRival?: string;
  companero?: string;
  rivalidad?: number;
  moral?: number;
  pieza?: string;
  posicionReciente?: number;
  /** Dónde ha quedado este piloto en la última clasificación del fin de semana (sprint o carrera), si ya se corrió. */
  posicionClasi?: number;
  repRival?: number;
  circuitoId?: string;
  posicionMundial?: number;
  ultimoResultado?: "victoria" | "podio" | "puntos" | "fuera" | "dnf";
  promesaRota?: PromesaPaddock["tipo"];
  alianzaActiva?: boolean;
  directivaActiva?: string;
  /** Fase 3: lo que le dijiste a esta persona (o sobre este hilo) en un gran premio anterior («en Monza me dijiste…»). */
  recuerdo?: { ronda: number; circuitoId?: string; clave: string; tipo: TipoEncuentro; quien: string; nombres?: Record<string, string> };
}

export interface Encuentro {
  id: string;
  tipo: TipoEncuentro;
  /** 1 = máxima prioridad (rueda de prensa jueves), 2 = avisos técnicos, 3..6 = resto. */
  prioridad: number;
  obligatorio: boolean;
  icono: string;
  rolNpc: RolEncuentro;
  quien: string;
  equipoId?: string;
  equipoNombre?: string;
  caracter?: Caracter;
  tema: string;
  variante: number;
  contexto: ContextoEncuentro;
  opciones: OpcionEncuentro[];
  alIgnorar: EfectoEncuentro;
  /** Índice de opción elegida si ya se resolvió en esta ronda (-1 = ignorado). */
  resuelto?: number;
  /** El momento del fin de semana en el que sale. */
  momento?: MomentoPaddock;
  /** La ronda (índice) de la que se habla, si no es la actual (fase 5: después de la carrera ya corre la siguiente). */
  ronda?: number;
  /** Fase 3 (PLAN-PADDOCK-GP.md): de qué hecho o hilo de la crónica sale la charla y sus datos (ver anclas.ts). */
  ancla?: Ancla;
}

/** Fase 3: lo que respondiste en una charla anclada, para que te lo recuerden más adelante. */
export interface RecuerdoPaddock {
  ronda: number;
  circuitoId?: string;
  quien: string;
  tipo: TipoEncuentro;
  /** La respuesta que diste (claveTexto de la opción). */
  clave: string;
  tono: TonoOpcion;
  hiloId?: string;
  /** Los apellidos de quienes se hablaba ({piloto}, {companero}, {rival}). */
  nombres?: Record<string, string>;
  /** La ronda en la que ya te lo recordaron. */
  usadoEn?: number;
}

export interface PistaGarajeRival {
  ronda: number;
  equipoId: string;
  equipoNombre: string;
  /** Diferencia estimada en décimas/vuelta frente a tu coche (negativo = rival más rápido). */
  ritmoEstimado: number;
  /** Enfoque de reglaje estimado con ruido. */
  reglajeEstimado: "carga_alta" | "equilibrado" | "punta";
  /** Incertidumbre estimada en décimas (±). */
  error: number;
  fiable: boolean;
  nota: string;
}

export interface RumorMercado {
  ronda: number;
  piloto: string;
  equipoOrigen: string;
  interes: number;
  estado: "tanteado" | "rumor" | "enfriado";
}

export interface DenunciaFia {
  ronda: number;
  equipoObjetivo: string;
  pieza: string;
  resultado: "desestimada" | "advertencia" | "aclaracion_tecnica";
  efectoReputacion: number;
}

export interface PaddockState {
  rondaActual: number;
  repPrensa: number;
  repRivales: Record<string, number>;
  resueltos: Record<string, number>;
  prensaJuevesHecha: boolean;
  prensaJuevesFaltaAplicada: boolean;
  titulares: string[];
  rumores: RumorMercado[];
  pistasGaraje: PistaGarajeRival[];
  garajesVistos: string[];
  denuncias: DenunciaFia[];
  dialogosUsados: string[];
  /** J5: acciones ya hechas en la ronda (charlas y espionaje), para no repetirlas. */
  acciones?: string[];
  /** J5: lo que has sacado espiando en la ronda (se ve en el garaje con las pistas de los garajes rivales). */
  notasEspionaje?: string[];
  /** Directivas técnicas de la FIA que frenan temporalmente a un rival tras una denuncia. */
  directivasFia?: DirectivaFia[];
  /** Alianzas políticas activas con jefes de equipos rivales. */
  alianzas?: AlianzaJefe[];
  /** Ajuste técnico elegido para el fin de semana actual (arriesgar/validar/conservador). */
  ajusteTecnico?: AjusteTecnicoPaddock;
  /** Promesas pendientes o resueltas en el paddock. */
  promesas?: PromesaPaddock[];
  /** Lo hablado sobre el contrato de cada piloto (por nombre): cuenta al renovar en invierno (wantsRenew). */
  renovaciones?: Record<string, EstadoRenovacion>;
  /** La última ronda en la que se habló de cada tema, para no volver con lo mismo carrera tras carrera. */
  temasRecientes?: Record<string, number>;
  /** Última promesa incumplida, para que pilotos o prensa te la recuerden. */
  ultimaPromesaRota?: { ronda: number; tipo: PromesaPaddock["tipo"]; piloto?: string };
  /** Fase 3: de qué se ha hablado ya en este gran premio (id del ancla → «momento|tipo de encuentro»). */
  anclasRonda?: Record<string, string>;
  /** Fase 4: la rueda de prensa del jueves ya se hizo o se dejó (no vuelve a abrirse en esta ronda). */
  ruedaCerrada?: boolean;
  /** La última ronda en la que te sentaste en la rueda de prensa del jueves. */
  ultimaRueda?: number;
  /** Fase 3: en qué ronda se habló por última vez de cada hilo o asunto que dura (para no repetirlo cada carrera). */
  anclasPrevias?: Record<string, number>;
  /** Fase 3: lo que has respondido en las charlas ancladas (las últimas 30), para recordártelo. */
  recuerdos?: RecuerdoPaddock[];
}

export interface ResultadoEncuentro {
  encuentroId: string;
  ignorado: boolean;
  efectoAplicado: EfectoEncuentro;
  denuncia?: DenunciaFia;
  resumen: string;
}

/** Fase 3: temas que ya son un recuerdo en sí (el tanteo, tu denuncia, la promesa rota): no se les antepone otro. */
const SIN_RECUERDO = new Set(["ctx_rival_rumor", "ctx_jefe_denuncia", "ctx_promesa_rota"]);

const ESPRENSA = new Set<TipoEncuentro>(["prensa_jueves", "zona_mixta", "periodista"]);

/** Fase 3: carreras que pasan antes de que la misma persona vuelva a sacarte el mismo hilo o asunto. */
export const CARRERAS_SIN_REPETIR = 3;

/** Fase 3: cuánto aviva (+) o calma (−) un hilo de la temporada cada tono de respuesta. */
export const AJUSTE_HILO: Record<TonoOpcion, number> = { agresivo: 0.15, evasivo: 0.05, estrategico: 0, cercano: -0.1, diplomatico: -0.1 };

/** Cuántas frases de NPC se recuerdan al cambiar de ronda (unas 6 carreras). */
export const MEMORIA_DIALOGOS = 260;

/** Inicializa o actualiza el estado del paddock al cambiar de ronda. */
export function asegurarEstadoPaddock(s: SeasonState): PaddockState {
  const ronda = s.round ?? 0;
  if (!s.paddock) {
    s.paddock = {
      rondaActual: ronda,
      repPrensa: 50,
      repRivales: {},
      resueltos: {},
      prensaJuevesHecha: false,
      prensaJuevesFaltaAplicada: false,
      titulares: [],
      rumores: [],
      pistasGaraje: [],
      garajesVistos: [],
      denuncias: [],
      dialogosUsados: [],
    };
  } else if (s.paddock.rondaActual !== ronda) {
    s.paddock.rondaActual = ronda;
    // Enfriamiento suave de reputación de prensa hacia lo neutro entre carreras
    s.paddock.repPrensa = Math.round(50 + (s.paddock.repPrensa - 50) * 0.8);
    s.paddock.resueltos = {};
    s.paddock.prensaJuevesHecha = false;
    s.paddock.prensaJuevesFaltaAplicada = false;
    s.paddock.pistasGaraje = [];
    s.paddock.garajesVistos = [];
    s.paddock.acciones = [];
    s.paddock.notasEspionaje = [];
    s.paddock.anclasRonda = {};
    s.paddock.ruedaCerrada = false;
    s.paddock.anclasPrevias = Object.fromEntries(Object.entries(s.paddock.anclasPrevias ?? {}).filter(([, r]) => ronda - r < CARRERAS_SIN_REPETIR));
    s.paddock.directivasFia = (s.paddock.directivasFia ?? []).filter((d) => d.hastaRonda >= ronda);
    s.paddock.alianzas = (s.paddock.alianzas ?? []).filter((a) => a.hastaRonda >= ronda);
    if (s.paddock.ajusteTecnico && s.paddock.ajusteTecnico.ronda !== ronda) {
      s.paddock.ajusteTecnico = undefined;
    }
    if (s.paddock.ultimaPromesaRota && ronda - s.paddock.ultimaPromesaRota.ronda > 2) {
      s.paddock.ultimaPromesaRota = undefined;
    }
    // Las frases del NPC se recuerdan unas cuantas carreras (no solo el fin de semana) para no repetirse;
    // las variantes de respuesta («op:»), las codas («coda:») y las marcas del fin de semana («wk:»)
    // se olvidan al cambiar de ronda: son pocas y no cansan igual.
    s.paddock.dialogosUsados = (s.paddock.dialogosUsados ?? [])
      .filter((k) => !/^(op|coda|wk):/.test(k))
      .slice(-MEMORIA_DIALOGOS);
  }
  return s.paddock;
}

/** Deduce el momento actual del fin de semana a partir del estado de sesiones y del paddock. */
export function momentoDe(st: WeekendState | null, paddock?: PaddockState): MomentoPaddock {
  if (!st) return "jueves";
  if (st.results.RACE) return "despues_carrera";
  if (st.next === 0) {
    return paddock?.prensaJuevesHecha || paddock?.ruedaCerrada ? "antes_libres" : "jueves";
  }
  const seq = st.sprint
    ? (["FP1", "SQ", "SPRINT", "Q", "RACE"] as const)
    : (["FP1", "FP2", "FP3", "Q", "RACE"] as const);
  const next = seq[st.next];
  if (!next) return "despues_carrera";
  if (next === "FP2" || next === "FP3") return "despues_libres";
  if (next === "SQ" || next === "Q") return "antes_clasi";
  if (next === "SPRINT") return "despues_clasi";
  return "antes_carrera";
}

/** Acota todos los valores de un efecto a sus límites permitidos (nunca puede pasarse). */
export function acotarEfecto(e: EfectoEncuentro): EfectoEncuentro {
  const out: EfectoEncuentro = {};
  if (e.moral) {
    const m: Record<string, number> = {};
    for (const [nombre, d] of Object.entries(e.moral)) {
      const v = Math.round(clamp(d, LIMITES_EFECTO.moralMin, LIMITES_EFECTO.moralMax) * 10) / 10;
      if (v !== 0) m[nombre] = v;
    }
    if (Object.keys(m).length) out.moral = m;
  }
  if (typeof e.repPrensa === "number" && e.repPrensa !== 0) {
    out.repPrensa = Math.round(clamp(e.repPrensa, LIMITES_EFECTO.repPrensaMin, LIMITES_EFECTO.repPrensaMax));
  }
  if (e.repRival && e.repRival.delta !== 0) {
    out.repRival = {
      equipoId: e.repRival.equipoId,
      delta: Math.round(clamp(e.repRival.delta, LIMITES_EFECTO.repRivalMin, LIMITES_EFECTO.repRivalMax)),
    };
  }
  if (e.rival && e.rival.k !== 0) {
    out.rival = {
      a: e.rival.a,
      b: e.rival.b,
      k: Math.round(clamp(e.rival.k, LIMITES_EFECTO.rivalidadMin, LIMITES_EFECTO.rivalidadMax) * 100) / 100,
    };
  }
  if (e.titular) out.titular = e.titular;
  if (e.rumor) {
    out.rumor = {
      ...e.rumor,
      deltaInteres: Math.round(
        clamp(e.rumor.deltaInteres, LIMITES_EFECTO.interesMercadoMin, LIMITES_EFECTO.interesMercadoMax),
      ),
    };
  }
  if (e.ajusteTecnico) out.ajusteTecnico = e.ajusteTecnico;
  if (e.promesa) out.promesa = { ...e.promesa };
  if (e.promesaAccion) out.promesaAccion = e.promesaAccion;
  if (e.renovacion) out.renovacion = { ...e.renovacion };
  return out;
}

const JEFES_POR_DEFECTO: Record<string, string> = {
  mercedes: "Toto Wolff",
  ferrari: "Frédéric Vasseur",
  redbull: "Laurent Mekies",
  mclaren: "Andrea Stella",
  astonmartin: "Adrian Newey",
  alpine: "Flavio Briatore",
  williams: "James Vowles",
  haas: "Ayao Komatsu",
  audi: "Jonathan Wheatley",
  racingbulls: "Alan Permane",
  cadillac: "Graeme Lowdon",
};

/** Habituales del paddock: seis rostros conocidos del paddock (cada uno con voz propia en dialogosPeriodistas.ts). */
export const PERIODISTAS = [
  "Antonio Lobato",
  "Albert Fábrega",
  "Carlos Miquel",
  "Pedro de la Rosa",
  "Marc Gené",
  "Ted Kravitz",
];

export function jefeDe(team: TeamDef): string {
  return JEFES_POR_DEFECTO[team.id] ?? `Jefe de ${team.nombre}`;
}

/** J7: qué tipo de invitado viene a cada circuito (sin nombres reales: solo quién es). */
const VIP_POR_CIRCUITO: Record<string, "estrella" | "leyenda" | "deportista" | "patrocinador"> = {
  monaco: "estrella", lasvegas: "estrella", miami: "estrella", yasmarina: "estrella", singapur: "estrella",
  silverstone: "leyenda", monza: "leyenda", spa: "leyenda", interlagos: "leyenda", suzuka: "leyenda", nurburgring: "leyenda", imola: "leyenda",
  barcelona: "deportista", madrid: "deportista", melbourne: "deportista", austin: "deportista", mexico: "deportista",
};

function invitadoVip(circuitId: string | undefined, rng: Rng): { tipo: "estrella" | "leyenda" | "deportista" | "patrocinador"; quien: string; titular: string } {
  const tipo = (circuitId && VIP_POR_CIRCUITO[circuitId]) || (rng.next() < 0.6 ? "patrocinador" : "deportista");
  switch (tipo) {
    case "estrella": return { tipo, quien: "Estrella de cine invitada", titular: "Una estrella de cine se pasea" };
    case "leyenda": return { tipo, quien: "Leyenda del automovilismo", titular: "Una leyenda del automovilismo, de visita" };
    case "deportista": return { tipo, quien: "Campeona olímpica invitada", titular: "Una campeona olímpica, de visita" };
    default: return { tipo: "patrocinador", quien: "Directora del patrocinador", titular: "La directiva del patrocinador principal, de visita" };
  }
}

export function semillaDe(semilla: number, ronda: number, momento: MomentoPaddock, extra = ""): number {
  return ((semilla * 2654435761) ^ hash(`${ronda}|${momento}|${extra}`)) >>> 0;
}

export function posicionMundialEquipo(s: SeasonState, team: TeamDef, teams: TeamDef[]): number {
  if (s.rounds.length > 0) {
    const idx = teamStandings(s, teams).findIndex((x) => x.team.id === team.id);
    if (idx >= 0) return idx + 1;
  }
  return carRank(teams, team.id);
}

function resultadoRecientePiloto(
  s: SeasonState,
  teams: TeamDef[],
  nombre: string,
): "victoria" | "podio" | "puntos" | "fuera" | "dnf" | undefined {
  const last = s.rounds[s.rounds.length - 1]?.race;
  if (!last?.length) return undefined;
  let id = 0;
  for (const t of teams) {
    for (const p of t.pilotos) {
      if (p.nombre === nombre) {
        const idx = last.findIndex((r) => r.id === id);
        if (idx < 0) return undefined;
        const row = last[idx];
        if (row.status !== "fin") return "dnf";
        const pos = idx + 1;
        return pos === 1 ? "victoria" : pos <= 3 ? "podio" : pos <= 10 ? "puntos" : "fuera";
      }
      id++;
    }
  }
  return undefined;
}

export function resultadoRecienteEquipo(
  s: SeasonState,
  team: TeamDef,
  teams: TeamDef[],
): "victoria" | "podio" | "puntos" | "fuera" | "dnf" | undefined {
  const last = s.rounds[s.rounds.length - 1]?.race;
  if (!last?.length) return undefined;
  let id = 0;
  const misIds = new Set<number>();
  for (const t of teams) {
    for (const _ of t.pilotos) {
      if (t.id === team.id) misIds.add(id);
      id++;
    }
  }
  const rows = last.map((r, i) => ({ r, pos: i + 1 })).filter((x) => misIds.has(x.r.id));
  if (!rows.length) return undefined;
  const fin = rows.filter((x) => x.r.status === "fin");
  if (!fin.length) return "dnf";
  const best = fin[0].pos;
  return best === 1 ? "victoria" : best <= 3 ? "podio" : best <= 10 ? "puntos" : "fuera";
}

export function ultimaPosicionEquipo(s: SeasonState, team: TeamDef, teams: TeamDef[]): number | undefined {
  const last = s.rounds[s.rounds.length - 1]?.race;
  if (!last?.length) return undefined;
  let id = 0;
  const misIds = new Set<number>();
  for (const t of teams) {
    for (const _ of t.pilotos) {
      if (t.id === team.id) misIds.add(id);
      id++;
    }
  }
  const idx = last.findIndex((r) => misIds.has(r.id));
  return idx >= 0 ? idx + 1 : undefined;
}

/** Posición de un piloto en la última clasificación ya corrida del fin de semana (la del sprint o la de la carrera). */
function posicionClasi(st: WeekendState | null | undefined, teams: TeamDef[], nombre: string): number | undefined {
  const filas = st?.results.Q ?? st?.results.SQ;
  if (!filas?.length) return undefined;
  let id = 0;
  for (const t of teams) {
    for (const p of t.pilotos) {
      if (p.nombre === nombre) {
        return filas.find((r) => r.id === id)?.pos;
      }
      id++;
    }
  }
  return undefined;
}

/**
 * Genera de forma pura y determinista los encuentros del paddock para un momento y semilla.
 * Ordenados siempre por prioridad: 1 rueda de prensa jueves, 2 avisos técnicos, 3..6 resto.
 */
export function encuentrosDe(
  s: SeasonState,
  momento: MomentoPaddock,
  semilla: number,
  equipos?: TeamDef[],
  st?: WeekendState | null,
  extra?: { def?: any; jefes?: Record<string, string> },
): Encuentro[] {
  const teams = equipos?.length ? equipos : (s.grid ?? []);
  const miEquipo = teams.find((t) => t.id === s.playerTeam) ?? teams[0];
  if (!miEquipo) return [];

  const rng = new Rng(semillaDe(semilla, s.round ?? 0, momento, miEquipo.id));
  const rivales = teams.filter((t) => t.id !== miEquipo.id);
  const misPilotos = miEquipo.pilotos;
  const pA = misPilotos[0];
  const pB = misPilotos[1] ?? misPilotos[0];
  const resueltos = s.paddock?.rondaActual === (s.round ?? 0) ? s.paddock.resueltos : {};
  const repRivales = s.paddock?.repRivales ?? {};
  const posReciente = ultimaPosicionEquipo(s, miEquipo, teams);
  const posMundial = posicionMundialEquipo(s, miEquipo, teams);
  const resEquipo = resultadoRecienteEquipo(s, miEquipo, teams);
  const circuitoId = st?.circuitId ?? s.weekend?.circuitId ?? s.calendar?.[s.round ?? 0];
  const rondaActual = s.round ?? 0;
  const posEsperada = expectedPos(carRank(teams, miEquipo.id));
  const promesaRotaGlobal =
    s.paddock?.ultimaPromesaRota && rondaActual - s.paddock.ultimaPromesaRota.ronda <= 1
      ? s.paddock.ultimaPromesaRota
      : undefined;

  const lista: Encuentro[] = [];
  const usadoTema = new Set<string>();
  const add = (enc: Encuentro) => {
    if (usadoTema.has(enc.id)) return;
    usadoTema.add(enc.id);
    if (resueltos[enc.id] !== undefined) enc.resuelto = resueltos[enc.id];
    lista.push(enc);
  };

  const periodista = (idx: number) => PERIODISTAS[(rng.int(0, PERIODISTAS.length - 1) + idx) % PERIODISTAS.length];

  // ------------------------------------------------------------------
  // PRIORIDAD 1 · Rueda de prensa obligatoria del jueves, en panel con dos jefes rivales (fase 4, ruedaPrensa.ts):
  // aquí, tus preguntas
  // ------------------------------------------------------------------
  if (momento === "jueves" && !s.gp) {
    for (const e of ruedaDePrensa(s, semilla, teams, st, extra).encuentros) add(e);
  }

  // ------------------------------------------------------------------
  // Fase 3 (PLAN-PADDOCK-GP.md): cada encuentro de aquí abajo se ancla a algo concreto de la crónica (un hecho, un
  // hilo, el mundo de fuera o el circuito, ver anclas.ts). Si no hay de qué hablar, no hay charla.
  // ------------------------------------------------------------------
  const cands = anclasDelMomento({ s, st, momento, mio: miEquipo, teams, def: extra?.def }, rng);
  const usadas = s.paddock?.rondaActual === rondaActual ? (s.paddock.anclasRonda ?? {}) : {};
  // (un hilo o un asunto que dura no vuelve a salir con el mismo rol hasta pasadas unas carreras)
  const previas = s.paddock?.anclasPrevias ?? {};
  const reciente = (a: Ancla) =>
    (a.fuente === "hilo" || a.fuente === "estado") && previas[a.id] !== undefined && previas[a.id] < rondaActual && rondaActual - previas[a.id] < CARRERAS_SIN_REPETIR;
  const tomadas = new Set<string>();
  const baseDe = (id: string) => id.replace(/:(per|rival|jefe|batido)$/, "");
  const elegir = (rol: RolAncla, tipo: TipoEncuentro, filtro?: (a: Ancla) => boolean): Ancla | undefined => {
    const a = elegirAncla(cands, rol, tipo, momento, usadas, tomadas, rng, (x) => !tomadas.has(baseDe(x.id)) && !reciente(x) && (!filtro || filtro(x)));
    if (a) { tomadas.add(a.id); tomadas.add(baseDe(a.id)); }
    return a;
  };
  const recuerdos = s.paddock?.recuerdos ?? [];
  /** Lo que le dijiste a esta persona (o sobre este hilo) en un gran premio anterior, si no te lo ha recordado ya. */
  const recuerdoPara = (quien: string, ancla?: Ancla): ContextoEncuentro["recuerdo"] => {
    // (el tanteo ya es un recuerdo en sí; y a cada persona, como mucho un recuerdo por gran premio)
    if ((ancla && SIN_RECUERDO.has(ancla.tema)) || recuerdos.some((r) => r.quien === quien && r.usadoEn === rondaActual)) return undefined;
    for (let i = recuerdos.length - 1; i >= 0; i--) {
      const r = recuerdos[i];
      if (r.usadoEn !== undefined || r.ronda >= rondaActual || rondaActual - r.ronda > 8) continue;
      // (lo que dijiste en público lo recuerda cualquier periodista; lo hablado a solas, solo esa persona)
      const publico = ESPRENSA.has(r.tipo);
      if (publico !== (ancla?.rol === "periodista") || (!publico && r.quien !== quien)) continue;
      const mismoHilo = !!ancla?.hiloId && r.hiloId === ancla.hiloId;
      // (con la misma persona sin hilo de por medio, solo lo del gran premio anterior y una de cada dos veces)
      const mismaPersona = r.quien === quien && rondaActual - r.ronda === 1 && hash(`${quien}|${rondaActual}|${momento}`) % 2 === 0;
      if (mismoHilo || mismaPersona) return { ronda: r.ronda, circuitoId: r.circuitoId, clave: r.clave, tipo: r.tipo, quien: r.quien, ...(r.nombres ? { nombres: r.nombres } : {}) };
    }
    return undefined;
  };

  /** Lo que se puede contestar sobre un tema, según de qué va y el carácter del piloto (decisiones.ts). */
  const decisiones = (ancla: Ancla, piloto: string, companero?: string): OpcionEncuentro[] => {
    const rival = ancla.otro && !misPilotos.some((p) => p.nombre === ancla.otro) ? ancla.otro : undefined;
    return opcionesDecision(s, ancla, { equipo: miEquipo.nombre, piloto, companero, rival, teams, promesaEquipo: posEsperada <= 4 ? "podio" : "puntos", sinLibres: momento === "antes_carrera" || momento === "despues_clasi" });
  };

  // ------------------------------------------------------------------
  // PRIORIDAD 2 · El director técnico (tanda larga, pieza que llega o no rinde, lo que pide el circuito)
  // ------------------------------------------------------------------
  const piezaLista = s.dev?.parts?.find((p) => p.ready === (s.round ?? 0));
  if (momento === "jueves" || momento === "antes_libres" || momento === "despues_libres" || momento === "antes_clasi") {
    const ancla = elegir("ingeniero", "aviso_tecnico");
    if (ancla) {
      const pieza = ancla.tema === "tecnico_paquete" && piezaLista ? AREA_PIEZA[piezaLista.area] : String(ancla.datos.area ?? "paquete aerodinámico");
      const quien = s.equipo?.tecnico ?? `Director técnico de ${miEquipo.nombre}`;
      const prevAjuste = s.paddock?.ajusteTecnico?.ronda === (s.round ?? 0) ? s.paddock.ajusteTecnico.modo : undefined;
      add({
        id: `aviso_tecnico_${momento}`,
        tipo: "aviso_tecnico",
        prioridad: 2,
        obligatorio: false,
        icono: "🔧",
        rolNpc: "ingeniero",
        quien,
        equipoId: miEquipo.id,
        equipoNombre: miEquipo.nombre,
        tema: ancla.tema,
        variante: rng.int(0, 999),
        momento,
        ancla,
        contexto: {
          pieza: prevAjuste ? `${pieza} (sustituye ajuste: ${prevAjuste})` : pieza,
          pilotoPropio: ancla.piloto ?? pA.nombre,
          companero: pB.nombre !== pA.nombre ? (ancla.piloto === pB.nombre ? pA.nombre : pB.nombre) : undefined,
          circuitoId,
          ultimoResultado: resEquipo,
          recuerdo: recuerdoPara(quien, ancla),
        },
        opciones: [
          {
            id: "arriesgar",
            claveTexto: "tec_arriesgar",
            tono: "agresivo",
            efecto: acotarEfecto({
              moral: { [pA.nombre]: 3, ...(pB.nombre !== pA.nombre ? { [pB.nombre]: 2 } : {}) },
              titular: `${miEquipo.nombre} apuesta fuerte con su evolución de ${pieza.toLowerCase()}`,
              ajusteTecnico: "arriesgar",
            }),
          },
          {
            id: "validar",
            claveTexto: "tec_validar",
            tono: "estrategico",
            efecto: acotarEfecto({
              moral: { [pA.nombre]: 2, ...(pB.nombre !== pA.nombre ? { [pB.nombre]: 1 } : {}) },
              ajusteTecnico: "validar",
            }),
          },
          {
            id: "conservador",
            claveTexto: "tec_conservador",
            tono: "diplomatico",
            efecto: acotarEfecto({
              moral: { [pA.nombre]: -2, ...(pB.nombre !== pA.nombre ? { [pB.nombre]: -1 } : {}) },
              ajusteTecnico: "conservador",
            }),
          },
        ],
        alIgnorar: acotarEfecto({ moral: { [pA.nombre]: -1 } }),
      });
    }
  }

  // ------------------------------------------------------------------
  // PRIORIDAD 3 · Tu piloto: lo que le ha pasado en la sesión, en la última carrera o en un hilo suyo
  // ------------------------------------------------------------------
  {
    const ancla = elegir("mi_piloto", "mi_piloto", (a) => misPilotos.some((p) => p.nombre === a.piloto));
    const elegido = ancla ? misPilotos.find((p) => p.nombre === ancla.piloto) : undefined;
    if (ancla && elegido) {
      const companero = misPilotos.find((p) => p.nombre !== elegido.nombre);
      const moral = moralOf(s, elegido.nombre);
      const resPiloto = resultadoRecientePiloto(s, teams, elegido.nombre) ?? resEquipo;
      const tienePromesaRota = ancla.tema === "ctx_promesa_rota";
      // (el ánimo con el que lo cuenta: su voz de siempre, de dialogosPilotos.ts)
      const temaPiloto = tienePromesaRota
        ? "mi_piloto_promesa_rota"
        : momento === "despues_carrera"
          ? ancla.polaridad === "bueno" ? "mi_piloto_euforia" : "mi_piloto_balance"
          : ancla.polaridad === "bueno"
            ? moral >= 50 ? "mi_piloto_motivado" : "mi_piloto_peticion"
            : ancla.polaridad === "malo"
              ? moral <= 50 ? "mi_piloto_molesto" : "mi_piloto_peticion"
              : moral <= 42 ? "mi_piloto_molesto" : moral >= 75 ? "mi_piloto_motivado" : "mi_piloto_peticion";

      add({
        id: `mi_piloto_${elegido.abrev}_${momento}`,
        tipo: "mi_piloto",
        prioridad: 3,
        obligatorio: false,
        icono: tienePromesaRota ? "🤨" : ancla.polaridad === "malo" && moral <= 50 ? "😠" : ancla.polaridad === "bueno" ? "😄" : "💬",
        rolNpc: "piloto",
        quien: elegido.nombre,
        equipoId: miEquipo.id,
        equipoNombre: miEquipo.nombre,
        caracter: caracterOf(elegido.nombre),
        tema: temaPiloto,
        variante: rng.int(0, 999),
        momento,
        ancla,
        contexto: {
          pilotoPropio: elegido.nombre,
          companero: companero?.nombre,
          pilotoRival: ancla.otro && !misPilotos.some((p) => p.nombre === ancla.otro) ? ancla.otro : undefined,
          moral,
          posicionReciente: posReciente,
          posicionClasi: posicionClasi(st, teams, elegido.nombre),
          posicionMundial: posMundial,
          ultimoResultado: resPiloto,
          circuitoId,
          promesaRota: tienePromesaRota ? promesaRotaGlobal?.tipo ?? "mejora" : undefined,
          recuerdo: recuerdoPara(elegido.nombre, ancla),
        },
        opciones: decisiones(ancla, elegido.nombre, companero?.nombre),
        alIgnorar: acotarEfecto({ moral: { [elegido.nombre]: -3 } }),
      });
    }
  }

  // ------------------------------------------------------------------
  // PRIORIDAD 4 · Piloto rival: el que te estorbó o se tocó contigo, el pique de la temporada, el que gana o el tanteado
  // ------------------------------------------------------------------
  if (rivales.length > 0 && momento !== "antes_carrera") {
    const ancla = elegir("piloto_rival", "piloto_rival", (a) => !!a.piloto && rivales.some((t) => t.id === a.equipoId && t.pilotos.some((p) => p.nombre === a.piloto)));
    const rt = ancla ? rivales.find((t) => t.id === ancla.equipoId) : undefined;
    const rd = ancla && rt ? rt.pilotos.find((p) => p.nombre === ancla.piloto) : undefined;
    if (ancla && rt && rd) {
      const mio = ancla.otro && misPilotos.some((p) => p.nombre === ancla.otro) ? ancla.otro : pA.nombre;
      const k = rivalryOf(s, mio, rd.nombre);
      const hayPique = ancla.polaridad === "malo";
      const ap = rd.nombre.split(" ").slice(1).join(" ") || rd.nombre;
      add({
        id: `piloto_rival_${rd.abrev}_${momento}`,
        tipo: "piloto_rival",
        prioridad: 4,
        obligatorio: false,
        icono: hayPique ? "⚔️" : "🤝",
        rolNpc: "piloto",
        quien: rd.nombre,
        equipoId: rt.id,
        equipoNombre: rt.nombre,
        caracter: caracterOf(rd.nombre),
        tema: hayPique ? "rival_pique" : "rival_tanteo",
        variante: rng.int(0, 999),
        momento,
        ancla,
        contexto: {
          pilotoPropio: mio,
          pilotoRival: rd.nombre,
          rivalidad: k,
          circuitoId,
          recuerdo: recuerdoPara(rd.nombre, ancla),
        },
        opciones: hayPique
          ? [
              {
                id: "encender",
                claveTexto: "rival_encender",
                tono: "agresivo",
                efecto: acotarEfecto({
                  moral: { [mio]: 4 },
                  rival: { a: mio, b: rd.nombre, k: 0.18 },
                  repPrensa: 3,
                  titular: `Chispas en el paddock entre ${miEquipo.nombre} y ${ap}`,
                }),
              },
              {
                id: "rebajar",
                claveTexto: "rival_rebajar",
                tono: "diplomatico",
                efecto: acotarEfecto({
                  rival: { a: mio, b: rd.nombre, k: -0.15 },
                  repRival: { equipoId: rt.id, delta: 3 },
                }),
              },
              {
                id: "tantear",
                claveTexto: "rival_tantear",
                tono: "estrategico",
                accionEspecial: "tantear_fichaje",
                efecto: acotarEfecto({
                  rumor: { piloto: rd.nombre, equipoOrigen: rt.nombre, deltaInteres: 15 },
                  repRival: { equipoId: rt.id, delta: -4 },
                  titular: `Rumor en el paddock: ${miEquipo.nombre} tantea a ${rd.nombre}`,
                }),
              },
            ]
          : [
              {
                id: "tantear",
                claveTexto: "rival_tantear",
                tono: "estrategico",
                accionEspecial: "tantear_fichaje",
                efecto: acotarEfecto({
                  rumor: { piloto: rd.nombre, equipoOrigen: rt.nombre, deltaInteres: 20 },
                  repRival: { equipoId: rt.id, delta: -3 },
                  titular: `¿Fichaje a la vista? ${miEquipo.nombre} charla en privado con ${rd.nombre}`,
                }),
              },
              {
                id: "charla_cordial",
                claveTexto: "rival_cordial",
                tono: "cercano",
                efecto: acotarEfecto({
                  repRival: { equipoId: rt.id, delta: 2 },
                }),
              },
              {
                id: "provocar",
                claveTexto: "rival_provocar",
                tono: "agresivo",
                efecto: acotarEfecto({
                  rival: { a: mio, b: rd.nombre, k: 0.2 },
                  moral: { [mio]: 2 },
                }),
              },
            ],
        alIgnorar: acotarEfecto({}),
      });
    }
  }

  // ------------------------------------------------------------------
  // PRIORIDAD 5 · Jefe de equipo rival: sus mejoras, tu pieza nueva, tu denuncia, su victoria, el pique o el pacto
  // ------------------------------------------------------------------
  if (rivales.length > 0 && (momento === "jueves" || momento === "despues_libres" || momento === "despues_clasi" || momento === "despues_carrera")) {
    const ancla = elegir("jefe_rival", "jefe_rival", (a) => rivales.some((t) => t.id === a.equipoId));
    const rt = ancla ? rivales.find((t) => t.id === ancla.equipoId) : undefined;
    if (ancla && rt) {
      const rep = repRivales[rt.id] ?? 50;
      // la pieza de la que se habla: la suya nueva o la que denunciaste; si no, una suya para contraatacar
      const piezaSospechosa =
        ancla.tema === "ctx_jefe_mejora" || ancla.tema === "ctx_jefe_denuncia"
          ? String(ancla.datos.mia)
          : ["alerón trasero flexible", "fondo plano", "conducto de frenos", "difusor"][rng.int(0, 3)];
      const alianzaActiva = (s.paddock?.alianzas ?? []).some((a) => a.equipoId === rt.id && a.hastaRonda >= rondaActual);
      const directivaActiva = (s.paddock?.directivasFia ?? []).find((d) => d.equipoId === rt.id && d.hastaRonda >= rondaActual)?.pieza;
      const temaJefe =
        ancla.tema === "ctx_jefe_mejora" || ancla.tema === "ctx_jefe_copia"
          ? "jefe_sospecha_fia"
          : ancla.tema === "ctx_jefe_gana" || ancla.tema === "ctx_jefe_pole" || ancla.tema === "ctx_jefe_alianza" || ancla.tema === "ctx_jefe_mundial"
            ? rep < 40 ? "jefe_tension" : "jefe_alianza"
            : "jefe_tension";
      const quien = jefeDe(rt);
      add({
        id: `jefe_rival_${rt.id}_${momento}`,
        tipo: "jefe_rival",
        prioridad: 5,
        obligatorio: false,
        icono: "💼",
        rolNpc: "jefe",
        quien,
        equipoId: rt.id,
        equipoNombre: rt.nombre,
        tema: temaJefe,
        variante: rng.int(0, 999),
        momento,
        ancla,
        contexto: {
          pieza: piezaSospechosa,
          repRival: rep,
          circuitoId,
          alianzaActiva,
          directivaActiva,
          posicionReciente: posReciente,
          pilotoPropio: ancla.piloto ?? pA.nombre,
          pilotoRival: ancla.otro,
          recuerdo: recuerdoPara(quien, ancla),
        },
        opciones: [
          {
            id: "alianza",
            claveTexto: "jefe_alianza_si",
            tono: "diplomatico",
            accionEspecial: "alianza",
            efecto: acotarEfecto({
              repRival: { equipoId: rt.id, delta: 7 },
              repPrensa: 2,
            }),
          },
          {
            id: "denunciar_fia",
            claveTexto: "jefe_denunciar_fia",
            tono: "agresivo",
            accionEspecial: "denuncia_fia",
            efecto: acotarEfecto({
              repRival: { equipoId: rt.id, delta: -9 },
              repPrensa: 4,
              titular: `${miEquipo.nombre} pide a la FIA revisar el ${piezaSospechosa} de ${rt.nombre}`,
            }),
          },
          {
            id: "desmarcarse",
            claveTexto: "jefe_desmarcarse",
            tono: "evasivo",
            efecto: acotarEfecto({
              repRival: { equipoId: rt.id, delta: -2 },
            }),
          },
        ],
        alIgnorar: acotarEfecto({ repRival: { equipoId: rt.id, delta: -2 } }),
      });
    }
  }

  // ------------------------------------------------------------------
  // PRIORIDAD 6 · Periodista suelto en la plaza (fuera del jueves): pregunta por un hilo abierto o por lo de la sesión
  // ------------------------------------------------------------------
  if (momento !== "jueves" && !s.gp) {
    const ancla = elegir("periodista", "periodista");
    if (ancla) {
      const quien = periodista(2);
      const sobre = ancla.piloto && misPilotos.some((p) => p.nombre === ancla.piloto) ? ancla.piloto : pA.nombre;
      add({
        id: `periodista_${momento}`,
        tipo: "periodista",
        prioridad: 6,
        obligatorio: false,
        icono: "📰",
        rolNpc: "periodista",
        quien,
        tema: ancla.tema,
        variante: rng.int(0, 999),
        momento,
        ancla,
        contexto: {
          pilotoPropio: sobre,
          companero: misPilotos.find((p) => p.nombre !== sobre)?.nombre,
          pilotoRival: ancla.otro && !misPilotos.some((p) => p.nombre === ancla.otro) ? ancla.otro : undefined,
          pieza: ancla.datos.area !== undefined ? String(ancla.datos.area) : undefined,
          posicionReciente: posReciente,
          posicionMundial: posMundial,
          ultimoResultado: resEquipo,
          circuitoId,
          promesaRota: promesaRotaGlobal && !promesaRotaGlobal.piloto ? promesaRotaGlobal.tipo : undefined,
          recuerdo: recuerdoPara(quien, ancla),
        },
        opciones: decisiones(ancla, sobre, misPilotos.find((p) => p.nombre !== sobre)?.nombre),
        alIgnorar: acotarEfecto({ repPrensa: -2 }),
      });
    }
  }
  // ------------------------------------------------------------------
  // PRIORIDAD 6 · J7: invitado VIP de tu patrocinador (el domingo antes de la carrera, sin dinero de por medio)
  // ------------------------------------------------------------------
  if (momento === "antes_carrera") {
    const vip = invitadoVip(st?.circuitId ?? s.weekend?.circuitId, rng);
    const rivalRumor = rivales[rng.int(0, rivales.length - 1)];
    const pilotoRumor = rivalRumor?.pilotos[rng.int(0, Math.max(0, rivalRumor.pilotos.length - 1))];
    add({
      id: `vip_${vip.tipo}_${momento}`,
      tipo: "invitado_vip",
      prioridad: 6,
      obligatorio: false,
      icono: "🥂",
      rolNpc: "vip",
      quien: vip.quien,
      tema: `vip_${vip.tipo}`,
      variante: rng.int(0, 999),
      momento,
      // (el invitado lo trae el gran premio: estrellas en Mónaco o Las Vegas, leyendas en Monza o Silverstone...)
      ancla: { id: `vip:${circuitoId ?? ""}`, fuente: "circuito", rol: "periodista", tema: `vip_${vip.tipo}`, polaridad: "neutro", datos: {}, peso: 1, resumen: vip.quien },
      contexto: { pilotoPropio: pA.nombre, pilotoRival: pilotoRumor?.nombre, circuitoId },
      opciones: [
        {
          id: "garaje",
          claveTexto: "vip_garaje",
          tono: "cercano",
          efecto: acotarEfecto({
            repPrensa: 3,
            moral: { [pA.nombre]: 1, [pB.nombre]: 1 },
            titular: `${vip.titular} en el garaje de ${miEquipo.nombre}`,
          }),
        },
        ...(pilotoRumor && rivalRumor
          ? [{
              id: "contactos",
              claveTexto: "vip_contactos",
              tono: "estrategico" as TonoOpcion,
              efecto: acotarEfecto({
                repPrensa: 1,
                rumor: { piloto: pilotoRumor.nombre, equipoOrigen: rivalRumor.nombre, deltaInteres: 5 },
              }),
            }]
          : []),
        {
          id: "saludo",
          claveTexto: "vip_saludo",
          tono: "diplomatico",
          efecto: acotarEfecto({ repPrensa: 1 }),
        },
      ],
      alIgnorar: acotarEfecto({ repPrensa: -3, titular: `Plantón de ${miEquipo.nombre} a sus invitados el domingo` }),
    });
  }

  // Orden estricto por prioridad ascendente (rueda de prensa y avisos técnicos siempre primero)
  lista.sort((a, b) => a.prioridad - b.prioridad || a.id.localeCompare(b.id));
  return lista;
}

const nombresDe = (c: ContextoEncuentro): Record<string, string> =>
  Object.fromEntries(([["piloto", c.pilotoPropio], ["companero", c.companero], ["rival", c.pilotoRival]] as const).filter(([, n]) => n).map(([k, n]) => [k, n!.split(" ").slice(1).join(" ") || n!]));

/** Las decisiones de un tema, ya acotadas. La usan el paddock, la rueda de prensa, la zona mixta y el debrief. */
export function opcionesDecision(
  s: SeasonState,
  ancla: Pick<Ancla, "tema" | "polaridad" | "datos"> & { equipoId?: string },
  o: { equipo: string; piloto: string; companero?: string; rival?: string; teams: TeamDef[]; promesaEquipo: "podio" | "puntos"; sinLibres?: boolean },
): OpcionEncuentro[] {
  const rivalEquipoId = ancla.tema === "ctx_per_pique_jefe" && ancla.datos.equipo !== undefined
    ? String(ancla.datos.equipo)
    : ancla.equipoId ?? (o.rival ? o.teams.find((t) => t.pilotos.some((p) => p.nombre === o.rival))?.id : undefined);
  const conAjuste = s.paddock?.ajusteTecnico?.ronda === (s.round ?? 0);
  return decisionesDe(familiaDe(ancla), { s, equipo: o.equipo, piloto: o.piloto, companero: o.companero, rival: o.rival, rivalEquipoId, promesaEquipo: o.promesaEquipo })
    .map((op) => {
      const efecto = acotarEfecto(op.efecto);
      // (no se pisa lo que ya acordaste con el director técnico; y sin libres por delante no hay reglaje que afinar)
      if (efecto.ajusteTecnico && (conAjuste || (efecto.ajusteTecnico === "validar" && o.sinLibres))) delete efecto.ajusteTecnico;
      return { ...op, efecto };
    });
}

// ------------------------------------------------------------------ cuántas charlas: pocas y con motivo
/** Charlas del paddock (sin contar rueda, zona mixta ni debrief) que caben en un gran premio, como mucho. */
export const CHARLAS_FINDE = 3;
/** Por debajo de este interés, nadie te para. */
export const INTERES_MINIMO = 0.4;
const FIJAS = new Set<TipoEncuentro>(["prensa_jueves", "zona_mixta", "debrief"]);
/** Las charlas del paddock ya tenidas (o perdidas) en esta ronda: «mi_piloto», «aviso_tecnico»... */
const tiposHechos = (s: SeasonState): string[] =>
  s.paddock?.rondaActual === (s.round ?? 0)
    ? Object.keys(s.paddock.resueltos).map((k) => /^(aviso_tecnico|mi_piloto|piloto_rival|jefe_rival|periodista|vip)_/.exec(k)?.[1]).filter((x): x is string => !!x)
    : [];
const tipoCorto = (e: Encuentro) => (e.tipo === "invitado_vip" ? "vip" : e.tipo);

/** Lo que interesa una charla: el peso de lo que ha pasado, menos si ese tema ya salió en las dos últimas carreras. */
export function interesDe(s: SeasonState, e: Encuentro): number {
  const ronda = s.round ?? 0;
  // (el invitado del patrocinador no viene a todas las carreras)
  if (e.tipo === "invitado_vip") return hash(`vip|${s.seed}|${ronda}`) % 4 === 0 ? 0.5 : 0;
  return (e.ancla?.peso ?? 0) + (e.tipo === "mi_piloto" ? 0.15 : 0) - (e.ancla ? yaVisto(s, e.ancla, ronda) : 0);
}

/** Lo que pierde un tema por haber salido hace poco: el mismo, en las dos últimas carreras; uno con la misma decisión, en la última. */
export function yaVisto(s: SeasonState, a: Pick<Ancla, "tema" | "polaridad" | "datos">, ronda: number): number {
  const hace = (k: string) => { const r = s.paddock?.temasRecientes?.[k]; return r === undefined || r >= ronda ? 99 : ronda - r; };
  return hace(a.tema) <= 2 ? 0.3 : hace(`familia:${familiaDe(a)}`) <= 1 ? 0.2 : 0;
}

/**
 * Los encuentros que salen de verdad en el juego: las paradas obligatorias y, de los demás (encuentrosDe), solo el que
 * más interesa en cada momento, sin repetir interlocutor y como mucho CHARLAS_FINDE en todo el gran premio.
 */
export function charlasDelMomento(
  s: SeasonState,
  momento: MomentoPaddock,
  semilla: number,
  equipos?: TeamDef[],
  st?: WeekendState | null,
  extra?: { def?: any },
): Encuentro[] {
  const todos = encuentrosDe(s, momento, semilla, equipos, st, extra);
  const fijas = todos.filter((e) => FIJAS.has(e.tipo));
  const libres = todos.filter((e) => !FIJAS.has(e.tipo));
  // (si en este momento ya hubo charla, no sale otra: lo que contestaste puede haber cambiado los candidatos)
  const previos = tiposHechos(s);
  const yaHubo = previos.length > 0 && Object.keys(s.paddock!.resueltos).some((k) => k.endsWith(`_${momento}`));
  if (yaHubo) return [...fijas, ...libres.filter((e) => e.resuelto !== undefined)];
  if (previos.length >= CHARLAS_FINDE) return fijas;
  const mejor = libres
    .filter((e) => !previos.includes(tipoCorto(e)))
    .map((e) => ({ e, x: interesDe(s, e) }))
    .filter(({ x }) => x >= INTERES_MINIMO)
    .sort((a, b) => b.x - a.x || a.e.prioridad - b.e.prioridad || a.e.id.localeCompare(b.e.id))[0];
  return mejor ? [...fijas, mejor.e] : fijas;
}

/**
 * Aplica la opción elegida en un encuentro (o `-1` si se ignora) sobre `SeasonState`,
 * garantizando efectos acotados y determinismo.
 */
export function aplicarEncuentro(
  s: SeasonState,
  encuentro: Encuentro,
  opcionIdx: number,
  semilla: number,
): ResultadoEncuentro {
  const pdk = asegurarEstadoPaddock(s);
  const ronda = s.round ?? 0;
  const ignorado = opcionIdx < 0 || opcionIdx >= encuentro.opciones.length;
  const opcion = ignorado ? null : encuentro.opciones[opcionIdx];
  const efecto = acotarEfecto(ignorado ? encuentro.alIgnorar : opcion!.efecto);

  // Rendimientos decrecientes en moral alta (>= 80) para evitar que se clave en 100
  if (efecto.moral) {
    const mod: Record<string, number> = {};
    for (const [n, d] of Object.entries(efecto.moral)) {
      const v = d > 0 && moralOf(s, n) >= 80 ? Math.round(d * 0.5 * 10) / 10 : d;
      if (v !== 0) mod[n] = v;
    }
    efecto.moral = Object.keys(mod).length ? mod : undefined;
  }

  // Moral y rivalidades (reutilizando applyPress de morale.ts)
  if (efecto.moral || efecto.rival) {
    applyPress(s, { moral: efecto.moral, rival: efecto.rival });
  }

  // Reputación prensa y jefes rivales (0..100; rendimientos decrecientes por encima de 75)
  if (efecto.repPrensa) {
    const rp = efecto.repPrensa > 0 && pdk.repPrensa >= 75
      ? Math.max(1, Math.round(efecto.repPrensa * 0.5))
      : efecto.repPrensa;
    pdk.repPrensa = clamp(pdk.repPrensa + rp, 0, 100);
  }
  if (efecto.repRival) {
    const prev = pdk.repRivales[efecto.repRival.equipoId] ?? 50;
    pdk.repRivales[efecto.repRival.equipoId] = clamp(prev + efecto.repRival.delta, 0, 100);
  }

  // Titular para portada
  if (efecto.titular && !pdk.titulares.includes(efecto.titular)) {
    pdk.titulares.push(efecto.titular);
    if (pdk.titulares.length > 8) pdk.titulares.shift();
  }

  // Rumor o tanteo de mercado
  if (efecto.rumor) {
    const exist = pdk.rumores.find((r) => r.piloto === efecto.rumor!.piloto);
    if (exist) {
      exist.interes = clamp(exist.interes + efecto.rumor.deltaInteres, 0, 100);
      exist.ronda = ronda;
      if (opcion?.accionEspecial === "tantear_fichaje") exist.estado = "tanteado";
    } else {
      pdk.rumores.push({
        ronda,
        piloto: efecto.rumor.piloto,
        equipoOrigen: efecto.rumor.equipoOrigen,
        interes: clamp(40 + efecto.rumor.deltaInteres, 0, 100),
        estado: opcion?.accionEspecial === "tantear_fichaje" ? "tanteado" : "rumor",
      });
    }
  }

  // Ajuste técnico con efecto real en el fin de semana actual (~±0,10-0,15 s/v)
  if (!ignorado && efecto.ajusteTecnico) {
    pdk.ajusteTecnico =
      efecto.ajusteTecnico === "arriesgar"
        ? { ronda, modo: "arriesgar", deltaAgarre: 0.16, multFiab: 1.15, vueltasSetup: 0 }
        : efecto.ajusteTecnico === "validar"
          ? { ronda, modo: "validar", deltaAgarre: 0, multFiab: 1, vueltasSetup: 4 }
          : { ronda, modo: "conservador", deltaAgarre: -0.1, multFiab: 0.88, vueltasSetup: 0 };
  }

  // Promesa pendiente que se evaluará tras la carrera
  if (!ignorado && efecto.promesa && puedePrometer(s, efecto.promesa.tipo, efecto.promesa.piloto)) {
    const lista = (pdk.promesas ??= []);
    const idProm = `${encuentro.id}_r${ronda}`;
    if (!lista.some((p) => p.id === idProm)) {
      lista.push({
        id: idProm,
        ronda,
        tipo: efecto.promesa.tipo,
        piloto: efecto.promesa.piloto,
        origen: efecto.promesa.origen,
        estado: "pendiente",
      });
      if (lista.length > 16) lista.shift();
    }
  }

  // La promesa de la que se habla: se ratifica o se retira (la del ancla; si no se sabe cuál, la última pendiente)
  if (!ignorado && efecto.promesaAccion) {
    const pend = (pdk.promesas ?? []).filter((p) => p.estado === "pendiente");
    const p = pend.find((x) => encuentro.ancla?.hiloId === `promesa:${x.id}`) ?? pend[pend.length - 1];
    if (p && efecto.promesaAccion === "doblar") p.doble = true;
    else if (p) pdk.promesas = pdk.promesas!.filter((x) => x !== p);
  }
  if (!ignorado && efecto.renovacion) (pdk.renovaciones ??= {})[efecto.renovacion.piloto] = efecto.renovacion.estado;

  // Alianza política con un jefe rival (dura 4 rondas)
  if (opcion?.accionEspecial === "alianza" && encuentro.equipoId) {
    const alianzas = (pdk.alianzas ??= []).filter((a) => a.equipoId !== encuentro.equipoId && a.hastaRonda >= ronda);
    alianzas.push({ equipoId: encuentro.equipoId, hastaRonda: ronda + 4 });
    pdk.alianzas = alianzas;
  }

  // Denuncia ante la FIA (determinista; la presión mediática y tus alianzas empujan la resolución)
  let denuncia: DenunciaFia | undefined;
  if (opcion?.accionEspecial === "denuncia_fia" && encuentro.equipoId) {
    if (pdk.alianzas?.some((a) => a.equipoId === encuentro.equipoId)) {
      pdk.alianzas = pdk.alianzas.filter((a) => a.equipoId !== encuentro.equipoId);
    }
    const rng = new Rng(semillaDe(semilla, ronda, "jueves", `fia:${encuentro.equipoId}`));
    const alianzasActivas = (pdk.alianzas ?? []).filter(
      (a) => a.hastaRonda >= ronda && a.equipoId !== encuentro.equipoId,
    ).length;
    const bonusPrensa = ((pdk.repPrensa - 50) / 50) * 0.14;
    const bonusAlianza = Math.min(2, alianzasActivas) * 0.05;
    const eqNom = encuentro.equipoNombre ?? "";
    const tieneEspionaje =
      (pdk.notasEspionaje ?? []).some((n) => eqNom && n.includes(eqNom)) ||
      (pdk.pistasGaraje ?? []).some((p) => p.equipoId === encuentro.equipoId && p.ronda === ronda);
    const bonusEspionaje = tieneEspionaje ? 0.15 : 0;
    const roll = clamp(rng.next() + bonusPrensa + bonusAlianza + bonusEspionaje, 0, 0.9999);
    const resultado: DenunciaFia["resultado"] =
      roll < 0.45 ? "desestimada" : roll < 0.8 ? "advertencia" : "aclaracion_tecnica";
    const extraRep = resultado === "aclaracion_tecnica" ? 4 : resultado === "advertencia" ? 1 : -2;
    pdk.repPrensa = clamp(pdk.repPrensa + extraRep, 0, 100);
    const pieza = encuentro.contexto.pieza ?? "componente aerodinámico";
    denuncia = {
      ronda,
      equipoObjetivo: encuentro.equipoNombre ?? encuentro.equipoId,
      pieza,
      resultado,
      efectoReputacion: extraRep,
    };
    pdk.denuncias.push(denuncia);
    if (resultado !== "desestimada") {
      const dirs = (pdk.directivasFia ??= []).filter(
        (d) => d.equipoId !== encuentro.equipoId && d.hastaRonda >= ronda,
      );
      dirs.push({
        equipoId: encuentro.equipoId,
        equipoNombre: encuentro.equipoNombre ?? encuentro.equipoId,
        pieza,
        hastaRonda: ronda + (resultado === "aclaracion_tecnica" ? 2 : 1),
        penalizacion: resultado === "aclaracion_tecnica" ? 0.2 : 0.1,
      });
      pdk.directivasFia = dirs;
    }
  }

  pdk.resueltos[encuentro.id] = ignorado ? -1 : opcionIdx;
  encuentro.resuelto = ignorado ? -1 : opcionIdx;

  // Fase 3: de esto ya se ha hablado en este gran premio; lo que respondes se recuerda y mueve el hilo
  if (encuentro.ancla && encuentro.momento) {
    (pdk.anclasRonda ??= {})[encuentro.ancla.id] = `${encuentro.momento}|${encuentro.tipo}`;
    (pdk.anclasPrevias ??= {})[encuentro.ancla.id] = ronda;
    const vistos = (pdk.temasRecientes ??= {});
    vistos[encuentro.ancla.tema] = vistos[`familia:${familiaDe(encuentro.ancla)}`] = encuentro.ronda ?? ronda;
  }
  const rec = encuentro.contexto.recuerdo;
  if (rec) {
    // (lo de esa ronda con esa persona ya está dicho)
    for (const x of pdk.recuerdos ?? []) if (x.ronda === rec.ronda && x.quien === rec.quien && x.usadoEn === undefined) x.usadoEn = ronda;
  }
  if (!ignorado && opcion && encuentro.ancla && encuentro.tipo !== "invitado_vip") {
    const hiloId = encuentro.ancla.hiloId;
    const lista = (pdk.recuerdos ??= []);
    lista.push({ ronda: encuentro.ronda ?? ronda, circuitoId: encuentro.contexto.circuitoId, quien: encuentro.quien, tipo: encuentro.tipo, clave: opcion.claveTexto, tono: opcion.tono, ...(hiloId ? { hiloId } : {}), nombres: nombresDe(encuentro.contexto) });
    if (lista.length > 30) lista.splice(0, lista.length - 30);
    const hilo = hiloId ? s.cronica?.hilos.find((h) => h.id === hiloId && h.hasta === undefined) : undefined;
    if (hilo) {
      (hilo.respuestas ??= []).push({ ronda: encuentro.ronda ?? ronda, circuitoId: encuentro.contexto.circuitoId, quien: encuentro.quien, tono: opcion.tono });
      if (hilo.respuestas.length > 6) hilo.respuestas.shift();
      hilo.ajuste = clamp((hilo.ajuste ?? 0) + AJUSTE_HILO[opcion.tono], -0.4, 0.4);
    }
  }

  // Si ya se resolvieron las preguntas obligatorias del jueves, marcar completada
  if (encuentro.tipo === "prensa_jueves") {
    const hechas = Object.keys(pdk.resueltos).filter((k) => k.startsWith("prensa_jueves_") && pdk.resueltos[k] >= 0).length;
    if (hechas >= 1) pdk.prensaJuevesHecha = true;
  }

  const partes: string[] = [];
  if (efecto.moral) {
    for (const [n, d] of Object.entries(efecto.moral)) {
      const ap = n.split(" ").slice(1).join(" ") || n;
      partes.push(`${ap} ${d > 0 ? "+" : "−"}${Math.abs(d)} moral`);
    }
  }
  if (efecto.repPrensa) partes.push(`Imagen ${efecto.repPrensa > 0 ? "+" : "−"}${Math.abs(efecto.repPrensa)}`);
  if (efecto.repRival) {
    partes.push(`${encuentro.equipoNombre ?? "Rival"} ${efecto.repRival.delta > 0 ? "+" : "−"}${Math.abs(efecto.repRival.delta)}`);
  }
  if (efecto.rival) partes.push(efecto.rival.k > 0 ? "más rivalidad" : "menos rivalidad");
  if (efecto.rumor) partes.push(`rumor: ${efecto.rumor.piloto}`);
  if (!ignorado && efecto.ajusteTecnico) {
    partes.push(
      efecto.ajusteTecnico === "arriesgar"
        ? "coche más agresivo (+ritmo, +riesgo)"
        : efecto.ajusteTecnico === "validar"
          ? "reglaje más preciso en libres"
          : "coche protegido (−riesgo, −ritmo)",
    );
  }
  if (!ignorado && efecto.promesa) {
    const txtP =
      efecto.promesa.tipo === "podio"
        ? "podio"
        : efecto.promesa.tipo === "puntos"
          ? "puntos"
          : efecto.promesa.tipo === "prioridad"
            ? "prioridad en pista"
            : "mejora inmediata";
    partes.push(`promesa: ${txtP}`);
  }
  if (!ignorado && efecto.promesaAccion) partes.push(efecto.promesaAccion === "doblar" ? "promesa ratificada: fallar costará más" : "promesa retirada");
  if (!ignorado && efecto.renovacion) {
    const ap = efecto.renovacion.piloto.split(" ").slice(1).join(" ") || efecto.renovacion.piloto;
    partes.push(efecto.renovacion.estado === "si" ? `cuentas con ${ap} para el año que viene` : efecto.renovacion.estado === "no" ? `${ap} se irá al acabar su contrato` : `la renovación de ${ap}, pendiente`);
  }
  if (opcion?.accionEspecial === "alianza") partes.push("alianza activa (4 rondas)");
  if (denuncia) {
    partes.push(
      denuncia.resultado === "aclaracion_tecnica"
        ? "FIA: directiva técnica (frena al rival)"
        : denuncia.resultado === "advertencia"
          ? "FIA: advertencia oficial"
          : "FIA: desestimada",
    );
  }

  return {
    encuentroId: encuentro.id,
    ignorado,
    efectoAplicado: efecto,
    denuncia,
    resumen: partes.join(" · ") || (ignorado ? "Ignorado sin consecuencias" : "Sin cambios"),
  };
}

/**
 * Aplica al rendimiento de los equipos los efectos vivos del paddock (ajuste técnico de la ronda
 * y directivas FIA vigentes). Si no hay efectos activos, devuelve el array sin cambios.
 */
export function aplicarEfectosPaddockAEquipos(
  s: SeasonState,
  teams: TeamDef[],
  round = s.round ?? 0,
): TeamDef[] {
  const pdk = s.paddock;
  if (!pdk) return teams;
  const ajuste = pdk.ajusteTecnico?.ronda === round ? pdk.ajusteTecnico : undefined;
  const directivas = (pdk.directivasFia ?? []).filter((d) => d.hastaRonda >= round);
  if (!ajuste && !directivas.length) return teams;

  const miId = s.equipo ? "__jugador__" : s.playerTeam;
  const dirPorEquipo = new Map<string, number>();
  for (const d of directivas) {
    dirPorEquipo.set(d.equipoId, (dirPorEquipo.get(d.equipoId) ?? 0) + d.penalizacion);
  }

  return teams.map((t) => {
    let agarre = t.agarre;
    let fiabilidad = t.fiabilidad;
    let touched = false;
    if (ajuste && (t.id === miId || t.id === s.playerTeam)) {
      agarre = Math.round((agarre + ajuste.deltaAgarre) * 100) / 100;
      fiabilidad = Math.round(clamp(fiabilidad * ajuste.multFiab, 0.3, 2.5) * 1000) / 1000;
      touched = true;
    }
    const pen = dirPorEquipo.get(t.id);
    if (pen) {
      agarre = Math.round((agarre - pen) * 100) / 100;
      touched = true;
    }
    return touched ? { ...t, agarre, fiabilidad } : t;
  });
}

/**
 * Aplica al setup del fin de semana las vueltas de validación ganadas con un aviso técnico
 * (una sola vez por ronda si el parque cerrado no está echado).
 */
export function aplicarSetupTecnicoPaddock(
  s: SeasonState,
  st: WeekendState | null | undefined,
): boolean {
  const pdk = s.paddock;
  if (!pdk?.ajusteTecnico || pdk.ajusteTecnico.ronda !== (s.round ?? 0) || pdk.ajusteTecnico.vueltasSetup <= 0) {
    return false;
  }
  const ss = st?.setup;
  const miId = s.equipo ? "__jugador__" : s.playerTeam;
  const teamSetup = ss?.teams[miId] ?? ss?.teams[s.playerTeam];
  if (!ss || !teamSetup || ss.locked) return false;
  if (!registrarAccion(s, `tec_setup:${pdk.ajusteTecnico.ronda}`)) return false;
  teamSetup.laps += pdk.ajusteTecnico.vueltasSetup;
  return true;
}

/**
 * Evalúa al acabar una carrera las promesas pendientes hechas en el paddock (prensa o pilotos).
 * Cumplirlas da un empujón moral; incumplirlas golpea fuerte la moral y deja memoria para la siguiente ronda.
 */
export function evaluarPromesasTrasCarrera(
  s: SeasonState,
  rows: ResultRow[],
  myCars: { id: number; nombre: string }[],
  orders: { carId: number; kind: string; mate?: number; obeyed: boolean }[] = [],
): { cumplidas: string[]; incumplidas: string[]; moralDelta: Record<string, number> } {
  const pdk = s.paddock;
  if (!pdk?.promesas?.length) return { cumplidas: [], incumplidas: [], moralDelta: {} };
  const rondaActual = s.round ?? 0;
  const pendientes = pdk.promesas.filter((p) => p.estado === "pendiente" && p.ronda <= rondaActual);
  if (!pendientes.length) return { cumplidas: [], incumplidas: [], moralDelta: {} };

  const posDe = (id: number) => rows.findIndex((r) => r.id === id) + 1;
  const finDe = (id: number) => rows.find((r) => r.id === id)?.status === "fin";
  const mejores = myCars
    .filter((c) => finDe(c.id))
    .map((c) => posDe(c.id))
    .filter((p) => p > 0);
  const mejorPos = mejores.length ? Math.min(...mejores) : 99;

  const cumplidas: string[] = [];
  const incumplidas: string[] = [];
  const moralDelta: Record<string, number> = {};
  const sumarMoral = (nombre: string, d: number) => {
    moralDelta[nombre] = (moralDelta[nombre] ?? 0) + d;
  };

  for (const prom of pendientes) {
    let ok = false;
    if (prom.tipo === "podio") ok = mejorPos <= 3;
    else if (prom.tipo === "puntos") ok = mejorPos <= 10;
    else if (prom.tipo === "mejora") {
      const huboPieza = llegadas(s.dev).some((pt) => pt.real > 0 && pt.ready > prom.ronda && pt.ready <= rondaActual);
      ok = huboPieza || mejorPos <= 8;
      if (!ok && rondaActual - prom.ronda < 3) continue;
    } else if (prom.tipo === "prioridad") {
      const mio = myCars.find((c) => c.nombre === prom.piloto);
      const otro = myCars.find((c) => c.nombre !== prom.piloto);
      // (si no corre o abandona, no es cosa tuya: la promesa se queda en nada)
      if (!mio || !finDe(mio.id)) { pdk.promesas = pdk.promesas.filter((p) => p !== prom); continue; }
      // lo que depende de ti: no mandarle apartarse; y si acabó detrás, haber pedido al otro que le dejara pasar
      const leApartaste = orders.some((o) => o.kind === "dejarPasar" && o.carId === mio.id);
      const pediste = orders.some((o) => o.kind === "dejarPasar" && o.mate === mio.id);
      if (!leApartaste) {
        const pMio = posDe(mio.id);
        const pOtro = otro && finDe(otro.id) ? posDe(otro.id) : 99;
        ok = pMio < pOtro || pediste;
      }
    }

    prom.estado = ok ? "cumplida" : "incumplida";
    const descTipo =
      prom.tipo === "podio"
        ? "el podio prometido"
        : prom.tipo === "puntos"
          ? "los puntos prometidos"
          : prom.tipo === "prioridad"
            ? `la prioridad prometida a ${prom.piloto?.split(" ").slice(1).join(" ") || prom.piloto}`
            : "la mejora prometida";

    if (ok) {
      cumplidas.push(`Cumpliste ${descTipo}`);
      if (prom.piloto) sumarMoral(prom.piloto, 5);
      else for (const c of myCars) sumarMoral(c.nombre, 3);
      if (prom.origen === "prensa") pdk.repPrensa = clamp(pdk.repPrensa + 4, 0, 100);
    } else {
      incumplidas.push(`Incumpliste ${descTipo}`);
      const x = prom.doble ? 1.5 : 1;
      if (prom.piloto) sumarMoral(prom.piloto, -10 * x);
      else for (const c of myCars) sumarMoral(c.nombre, -7 * x);
      if (prom.origen === "prensa") {
        pdk.repPrensa = clamp(pdk.repPrensa - Math.round(9 * x), 0, 100);
        const tit = `Factura en el paddock: se quedó sin ${descTipo}`;
        if (!pdk.titulares.includes(tit)) pdk.titulares.push(tit);
      }
      pdk.ultimaPromesaRota = { ronda: prom.ronda, tipo: prom.tipo, piloto: prom.piloto };
    }
  }

  if (Object.keys(moralDelta).length) {
    applyPress(s, { moral: moralDelta });
  }
  return { cumplidas, incumplidas, moralDelta };
}

/**
 * Fase 4: cierra la rueda de prensa del jueves. Si te vas sin contestar, las preguntas que quedan se pierden (con su
 * efecto de ignorarlas, que ya es la falta: no se vuelve a cobrar el viernes).
 */
export function cerrarRuedaPrensa(s: SeasonState, encuentros: Encuentro[], semilla: number): ResultadoEncuentro[] {
  const pdk = asegurarEstadoPaddock(s);
  const out: ResultadoEncuentro[] = [];
  for (const e of encuentros) if (e.tipo === "prensa_jueves" && e.resuelto === undefined && pdk.resueltos[e.id] === undefined) out.push(aplicarEncuentro(s, e, -1, semilla));
  if (!pdk.prensaJuevesHecha) pdk.prensaJuevesFaltaAplicada = true;
  pdk.ruedaCerrada = true;
  pdk.ultimaRueda = s.round ?? 0;
  return out;
}

/**
 * Si llega el viernes (u otro momento posterior) sin haber asistido a la rueda de prensa del jueves,
 * aplica una penalización pequeña de reputación con la prensa y genera un titular.
 */
export function verificarFaltaPrensaJueves(
  s: SeasonState,
  momento: MomentoPaddock,
): { aplicada: boolean; deltaRep: number; titular?: string } {
  if (momento === "jueves" || s.gp) return { aplicada: false, deltaRep: 0 };
  const pdk = asegurarEstadoPaddock(s);
  if (pdk.prensaJuevesHecha || pdk.prensaJuevesFaltaAplicada) {
    return { aplicada: false, deltaRep: 0 };
  }
  const deltaRep = -6;
  pdk.prensaJuevesFaltaAplicada = true;
  pdk.repPrensa = clamp(pdk.repPrensa + deltaRep, 0, 100);
  const titular = "Plantón en la rueda de prensa del jueves: malestar entre la prensa del paddock";
  if (!pdk.titulares.includes(titular)) pdk.titulares.push(titular);
  return { aplicada: true, deltaRep, titular };
}

/**
 * Asomarse al garaje de un equipo rival: de vez en cuando da una pista con error sobre su ritmo
 * o su enfoque de reglajes (misma filosofía de error que la previsión del meteorólogo; nunca exacta).
 */
export function asomarseGarajeRival(
  s: SeasonState,
  equipoRival: TeamDef,
  miEquipo: TeamDef,
  semilla: number,
): { pista: PistaGarajeRival | null; yaVisto: boolean; mensaje: string } {
  const pdk = asegurarEstadoPaddock(s);
  if (pdk.garajesVistos.includes(equipoRival.id)) {
    const previa = pdk.pistasGaraje.find((p) => p.equipoId === equipoRival.id) ?? null;
    return {
      pista: previa,
      yaVisto: true,
      mensaje: previa ? previa.nota : `Ya te asomaste al garaje de ${equipoRival.nombre} en esta ronda.`,
    };
  }

  pdk.garajesVistos.push(equipoRival.id);
  const rng = new Rng(semillaDe(semilla, s.round ?? 0, "antes_libres", `garaje:${equipoRival.id}`));

  // Un 35 % de las veces tienen los biombos puestos y no sacas nada en claro
  if (rng.next() < 0.35) {
    return {
      pista: null,
      yaVisto: false,
      mensaje: `En ${equipoRival.nombre} tienen los biombos puestos: hoy no dejan ver nada del coche.`,
    };
  }

  const pista = estimarRival(miEquipo, equipoRival, rng, 1);
  pista.ronda = s.round ?? 0;
  pdk.pistasGaraje.push(pista);
  return { pista, yaVisto: false, mensaje: `Pista anotada para tus ingenieros · ${pista.nota}` };
}

/**
 * Lo que se saca de mirar un coche rival: diferencia de ritmo y enfoque de reglaje, con un error que depende
 * de tu gente (estrategia y meteo) multiplicado por `factorError` (una foto, menos; un corrillo, más).
 */
function estimarRival(miEquipo: TeamDef, equipoRival: TeamDef, rng: Rng, factorError: number): PistaGarajeRival {
  // Diferencia real de nivel convertida a décimas aproximadas + ruido según tu capacidad de análisis
  const diffReal = (carLevel(miEquipo) - carLevel(equipoRival)) * 0.8;
  const calidadOjo = clamp((miEquipo.estrategia + miEquipo.meteo) / 200, 0.3, 0.95);
  const sigma = (0.25 + (1 - calidadOjo) * 0.45) * factorError; // ±0.27 s a ±0.56 s de error al asomarse
  const ruido = clamp(rng.gauss() * sigma, -1.1, 1.1);
  const ritmoEstimado = Math.round((diffReal + ruido) * 10) / 10;
  const error = Math.round(sigma * 10) / 10;

  // Enfoque de reglaje con ruido (nunca exacto)
  const cargaBase = equipoRival.agarre - equipoRival.resistencia * 0.6;
  const cargaRuidosa = cargaBase + rng.gauss() * 1.4;
  const reglajeEstimado: PistaGarajeRival["reglajeEstimado"] =
    cargaRuidosa > 0.6 ? "carga_alta" : cargaRuidosa < -0.6 ? "punta" : "equilibrado";

  const txtReglaje =
    reglajeEstimado === "carga_alta"
      ? "alerón cargado"
      : reglajeEstimado === "punta"
        ? "poca carga para correr en recta"
        : "reglaje equilibrado";
  const txtRitmo =
    ritmoEstimado < -0.15
      ? `parecen unos ${Math.abs(ritmoEstimado).toFixed(1).replace(".", ",")} s/v más rápidos`
      : ritmoEstimado > 0.15
        ? `parecen unos ${ritmoEstimado.toFixed(1).replace(".", ",")} s/v más lentos`
        : "ritmo muy parejo al vuestro";

  return {
    ronda: 0,
    equipoId: equipoRival.id,
    equipoNombre: equipoRival.nombre,
    ritmoEstimado,
    reglajeEstimado,
    error,
    fiable: sigma < 0.42,
    nota: `${equipoRival.nombre}: ${txtRitmo} (±${error.toFixed(1).replace(".", ",")} s) y llevan ${txtReglaje}.`,
  };
}

// ------------------------------------------------------------------ J5 · Charlar con tu gente y espiar

/** Resultado de una charla o de un intento de espionaje. */
export interface ResultadoAccionPaddock {
  /** false si ya se hizo en esta ronda (o en este momento) y no tiene efecto. */
  hecha: boolean;
  mensaje: string;
  /** Espionaje: te han pillado. */
  pillado?: boolean;
}

/** Vueltas de libres que «vale» repasar datos con tu ingeniero de pista (afina la estimación del reglaje). */
export const VUELTAS_CHARLA_INGENIERO = 3;
/** Moral que da hablar con un piloto (una vez por ronda) y animar a los mecánicos (a los dos pilotos). */
export const MORAL_CHARLA_PILOTO = 1;
export const MORAL_ANIMAR_MECANICOS = 0.5;
/** Probabilidad de que te pillen escuchando un corrillo o haciendo una foto a un coche rival. */
export const RIESGO_CORRILLO = 0.3;
export const RIESGO_FOTO = 0.4;

function registrarAccion(s: SeasonState, clave: string): boolean {
  const pdk = asegurarEstadoPaddock(s);
  const hechas = (pdk.acciones ??= []);
  if (hechas.includes(clave)) return false;
  hechas.push(clave);
  return true;
}

const fmtPasos = (x: number) => x.toFixed(1).replace(".", ",");

/**
 * Charla con tu ingeniero de pista (una vez por momento): repasáis datos y la estimación del reglaje afina
 * como si hubieras dado `VUELTAS_CHARLA_INGENIERO` vueltas más. Con el parque cerrado ya no se toca nada.
 */
export function charlarConIngeniero(
  s: SeasonState,
  miEquipo: TeamDef,
  st: WeekendState | null | undefined,
  momento: MomentoPaddock,
): ResultadoAccionPaddock {
  if (!registrarAccion(s, `ing:${momento}`)) {
    return { hecha: false, mensaje: "Tu ingeniero de pista: «Ya lo hemos repasado, jefe. Hablamos después de la siguiente sesión.»" };
  }
  const ss = st?.setup;
  const k = ss?.teams[miEquipo.id];
  if (!ss || !k || ss.locked) {
    return {
      hecha: true,
      mensaje: "Tu ingeniero de pista: «Con el parque cerrado no se toca el reglaje. Repasamos la estrategia y los neumáticos, y todo cuadra.»",
    };
  }
  const antes = setupSigma(miEquipo, k.laps);
  k.laps += VUELTAS_CHARLA_INGENIERO;
  const despues = setupSigma(miEquipo, k.laps);
  return {
    hecha: true,
    mensaje: `Tu ingeniero de pista: «Hemos cruzado los datos con el simulador: el reglaje bueno lo tenemos más claro.» · Error del reglaje: ±${fmtPasos(antes * 1.3)} → ±${fmtPasos(despues * 1.3)} pasos`,
  };
}

/** Animar a los mecánicos (una vez por ronda): el buen ambiente del garaje sube un poco la moral de tus dos pilotos. */
export function animarMecanicos(s: SeasonState, miEquipo: TeamDef): ResultadoAccionPaddock {
  if (!registrarAccion(s, "mec")) {
    return { hecha: false, mensaje: "Tus mecánicos: «¡Que sí, jefe, que vamos a por todas!» (ya los animaste este fin de semana)." };
  }
  const moral: Record<string, number> = {};
  for (const p of miEquipo.pilotos.slice(0, 2)) if (moralOf(s, p.nombre) < 75) moral[p.nombre] = MORAL_ANIMAR_MECANICOS;
  if (Object.keys(moral).length) applyPress(s, { moral });
  const nota = Object.keys(moral).length ? `moral +${String(MORAL_ANIMAR_MECANICOS).replace(".", ",")}` : "tus pilotos ya están a tope";
  return { hecha: true, mensaje: `Tus mecánicos: «¡Vamos, equipo!» · Buen ambiente en el garaje: ${nota}` };
}

/** Hablar con uno de tus pilotos (una vez por ronda y piloto): moral +2; lo que dice depende de su moral y carácter. */
export function charlarConPiloto(s: SeasonState, miEquipo: TeamDef, indicePiloto: number): ResultadoAccionPaddock {
  const piloto = miEquipo.pilotos[indicePiloto % Math.max(1, miEquipo.pilotos.length)];
  if (!piloto) return { hecha: false, mensaje: "No hay piloto con quien hablar." };
  const corto = piloto.nombre.split(" ").slice(1).join(" ") || piloto.nombre;
  if (!registrarAccion(s, `pil:${piloto.nombre}`)) {
    return { hecha: false, mensaje: `${corto}: «Tranquilo, jefe, ya lo hablamos. Ahora déjame mirar la telemetría.»` };
  }
  const m = moralOf(s, piloto.nombre);
  const car = caracterOf(piloto.nombre);
  const idx = hash(`${piloto.nombre}|${s.round ?? 0}|${s.seed}`) % 2;
  const frase =
    m >= 70
      ? car === "socarron"
        ? "El coche va tan fino que casi sospecho de los mecánicos. Hoy damos guerra."
        : car === "volcanico"
          ? "¡Estoy enchufadísimo! Suelta los frenos y verás qué vuelta saco."
          : idx === 0
            ? "El coche está en la ventana buena. Si el muro no se lía, hoy pescamos gordo."
            : "Me siento comodísimo con el balance. Vamos a morder desde la primera salida."
      : m >= 45
        ? car === "cerebral"
          ? "Faltan dos décimas en curva lenta, pero con el ajuste de batería lo sacamos."
          : idx === 0
            ? "Hay margen en el sector dos y las gomas sufren, pero confío en el plan."
            : "Gracias por pasarte. Mientras no hagamos inventos raros por radio, todo bien."
        : car === "quejica"
          ? "Parece que conduzco un tractor con alas, jefe, pero al menos vienes a dar la cara."
          : idx === 0
            ? "Necesitaba oírte. No me como el marrón solo otro domingo más."
            : "Estoy quemado, no te voy a mentir, pero agradezco que me escuches sin cámaras.";
  const sube = m < 75;
  if (sube) applyPress(s, { moral: { [piloto.nombre]: MORAL_CHARLA_PILOTO } });
  return { hecha: true, mensaje: sube ? `${corto}: «${frase}» · Moral de ${corto} +${MORAL_CHARLA_PILOTO}` : `${corto}: «Ya estoy a tope, jefe, vamos a por todas.» · Moral sin cambios (≥ 75)` };
}

function ajustarRepRival(s: SeasonState, equipoId: string, delta: number): number {
  const pdk = asegurarEstadoPaddock(s);
  const prev = pdk.repRivales[equipoId] ?? 50;
  pdk.repRivales[equipoId] = clamp(prev + delta, 0, 100);
  return pdk.repRivales[equipoId] - prev;
}

/**
 * Escuchar un corrillo de un equipo rival (una vez por ronda y equipo). Con un 30 % te pillan: su reputación
 * contigo baja 3. Si no, te enteras de su ritmo y su reglaje, con más error que asomándote a su garaje.
 */
export function escucharCorrillo(
  s: SeasonState,
  miEquipo: TeamDef,
  rival: TeamDef,
  semilla: number,
  momento: MomentoPaddock,
): ResultadoAccionPaddock {
  if (!registrarAccion(s, `esc:${rival.id}`)) {
    return { hecha: false, mensaje: `La gente de ${rival.nombre} ya te ha visto rondar: hoy no sueltan prenda.` };
  }
  const rng = new Rng(semillaDe(semilla, s.round ?? 0, momento, `esc:${rival.id}`));
  if (rng.next() < RIESGO_CORRILLO) {
    const d = ajustarRepRival(s, rival.id, -3);
    return { hecha: true, pillado: true, mensaje: `Te han pillado con la oreja puesta. En ${rival.nombre} no les ha gustado nada (reputación ${d}).` };
  }
  const pista = estimarRival(miEquipo, rival, rng, 1.35);
  pista.ronda = s.round ?? 0;
  const nota = `👂 Oído en un corrillo · ${pista.nota}`;
  (asegurarEstadoPaddock(s).notasEspionaje ??= []).push(nota);
  let extraSetup = "";
  const stSetup = s.weekend?.setup;
  if (stSetup && !stSetup.locked && stSetup.teams[miEquipo.id]) {
    stSetup.teams[miEquipo.id].laps += 2;
    extraSetup = " (+2 vueltas de datos de reglaje)";
  }
  return { hecha: true, mensaje: `${nota} Anotado para tus ingenieros.${extraSetup}` };
}

/**
 * Hacer una foto al coche de un rival desde la puerta de su garaje (una vez por ronda y equipo). Es la pista más
 * fiable, pero con un 40 % te pillan: reputación con ese equipo −5 y, a veces, sale en la prensa (prensa −2).
 */
export function fotografiarCocheRival(
  s: SeasonState,
  miEquipo: TeamDef,
  rival: TeamDef,
  semilla: number,
  momento: MomentoPaddock,
): ResultadoAccionPaddock {
  if (!registrarAccion(s, `foto:${rival.id}`)) {
    return { hecha: false, mensaje: `En ${rival.nombre} ya han subido los biombos: no hay otra foto que hacer.` };
  }
  const pdk = asegurarEstadoPaddock(s);
  const rng = new Rng(semillaDe(semilla, s.round ?? 0, momento, `foto:${rival.id}`));
  if (rng.next() < RIESGO_FOTO) {
    const d = ajustarRepRival(s, rival.id, -5);
    let extra = "";
    if (rng.next() < 0.35) {
      pdk.repPrensa = clamp(pdk.repPrensa - 2, 0, 100);
      pdk.titulares.push(`Pillan a ${miEquipo.nombre} fotografiando el coche de ${rival.nombre}`);
      extra = " Y ya circula por la sala de prensa (prensa −2).";
    }
    return { hecha: true, pillado: true, mensaje: `¡Te han pillado con el móvil! ${rival.nombre} protesta (reputación ${d}).${extra}` };
  }
  const pista = estimarRival(miEquipo, rival, rng, 0.45);
  pista.ronda = s.round ?? 0;
  pista.fiable = true;
  pista.nota = `📷 ${pista.nota}`;
  pdk.pistasGaraje = pdk.pistasGaraje.filter((p) => p.equipoId !== rival.id);
  pdk.pistasGaraje.push(pista);
  let extraSetup = "";
  const stSetup = s.weekend?.setup;
  if (stSetup && !stSetup.locked && stSetup.teams[miEquipo.id]) {
    stSetup.teams[miEquipo.id].laps += 2;
    extraSetup = " (+2 vueltas de datos de reglaje)";
  }
  return { hecha: true, mensaje: `Foto hecha sin que nadie se dé cuenta · ${pista.nota}${extraSetup}` };
}

// ------------------------------------------------------------------ J6 · Mercado desde el paddock

/** Probabilidad de que una reunión discreta se filtre a la prensa. */
export const RIESGO_FILTRACION_REUNION = 0.25;

/** Lo que cambia el interés de un piloto rival al citarlo, antes del azar (para enseñarlo y para los tests). */
export function interesBaseReunion(s: SeasonState, miEquipo: TeamDef, rival: TeamDef, nombrePiloto: string): number {
  let d = 15;
  const dif = carLevel(miEquipo) - carLevel(rival);
  d += clamp(Math.round(dif * 4), -8, 10); // tu coche, mejor o peor que el suyo
  const moral = moralOf(s, nombrePiloto);
  if (moral < 40) d += 8; // no está contento donde está
  else if (moral > 75) d -= 5;
  const rep = s.paddock?.repRivales[rival.id] ?? 50;
  if (rep < 35) d -= 5; // su equipo y tú no os lleváis bien: se lo piensa
  else if (rep > 65) d += 3;
  const repPrensa = s.paddock?.repPrensa ?? 50;
  d += clamp(Math.round((repPrensa - 50) / 12), -4, 4); // escaparate mediático del equipo
  const ronda = s.round ?? 0;
  if (s.paddock?.alianzas?.some((a) => a.equipoId === rival.id && a.hastaRonda >= ronda)) {
    d += 4;
  }
  return d;
}

/**
 * Citar en secreto a un piloto rival para tantear su fichaje (una reunión por ronda). Sube su interés por venir
 * (lo que cuenta en el mercado de invierno: con mucho interés, su cláusula baja). Con un 25 % se filtra: titular,
 * reputación con su equipo −4 y moral −2 a tus pilotos, que se sienten amenazados.
 */
export function citarParaTantear(
  s: SeasonState,
  miEquipo: TeamDef,
  rival: TeamDef,
  nombrePiloto: string,
  semilla: number,
  momento: MomentoPaddock,
): ResultadoAccionPaddock & { interesAntes?: number; interesDespues?: number; filtrada?: boolean } {
  const pdk = asegurarEstadoPaddock(s);
  if (!rival.pilotos.some((p) => p.nombre === nombrePiloto)) {
    return { hecha: false, mensaje: `${nombrePiloto} no corre en ${rival.nombre}.` };
  }
  if (!registrarAccion(s, "reunion")) {
    return { hecha: false, mensaje: "Ya has tenido una reunión discreta este fin de semana: otra llamaría demasiado la atención." };
  }
  const rng = new Rng(semillaDe(semilla, s.round ?? 0, momento, `reunion:${nombrePiloto}`));
  const delta = clamp(interesBaseReunion(s, miEquipo, rival, nombrePiloto) + rng.int(-4, 4), 2, 30);
  const previo = pdk.rumores.find((r) => r.piloto === nombrePiloto);
  const antes = previo ? previo.interes : 40;
  const despues = clamp(antes + delta, 0, 100);
  if (previo) {
    previo.interes = despues;
    previo.ronda = s.round ?? 0;
    previo.estado = "tanteado";
  } else {
    pdk.rumores.push({ ronda: s.round ?? 0, piloto: nombrePiloto, equipoOrigen: rival.nombre, interes: despues, estado: "tanteado" });
  }
  const corto = nombrePiloto.split(" ").slice(1).join(" ") || nombrePiloto;
  const frase = delta >= 20 ? "Me interesa mucho. Hablemos en serio a final de año." : delta >= 12 ? "Puede encajar. Me lo pensaré." : "Estoy a gusto donde estoy, pero te escucho.";
  let mensaje = `${corto}: «${frase}» · Interés ${antes} → ${despues}`;
  let filtrada = false;
  if (rng.next() < RIESGO_FILTRACION_REUNION) {
    filtrada = true;
    const d = ajustarRepRival(s, rival.id, -4);
    const moral: Record<string, number> = {};
    for (const p of miEquipo.pilotos.slice(0, 2)) moral[p.nombre] = -2;
    applyPress(s, { moral });
    pdk.titulares.push(`Reunión secreta en el paddock: ${miEquipo.nombre} tantea a ${nombrePiloto}`);
    mensaje += ` · ¡Se ha filtrado! ${rival.nombre} no está contento (reputación ${d}) y tus pilotos se sienten amenazados (moral −2).`;
  } else {
    mensaje += " · Nadie os ha visto.";
  }
  return { hecha: true, mensaje, interesAntes: antes, interesDespues: despues, filtrada };
}
