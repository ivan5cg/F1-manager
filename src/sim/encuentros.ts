// Encuentros del paddock (Bloque 5): reglas puras y deterministas.
// Dada la temporada, el momento del fin de semana y una semilla, decide quién te busca, por qué,
// con qué prioridad y qué efectos acotados tiene cada respuesta (o ignorarlo).
// También gestiona la rueda de prensa obligatoria del jueves, denuncias ante la FIA, tanteos de
// mercado y la pista con error al asomarse a un garaje rival.
// J5 (PLAN-PADDOCK-JUGABILIDAD.md): charlas con tu gente (ingeniero, mecánicos y pilotos) y espionaje
// (escuchar un corrillo rival o hacer una foto a su coche), con riesgo de que te pillen.
// J6: reuniones discretas que tú propones a un piloto rival (tanteo de fichaje) en el rincón de detrás de los camiones.
import { Rng, clamp } from "./rng";
import type { SeasonState } from "./season";
import type { TeamDef } from "./session";
import type { WeekendState } from "./weekend";
import { applyPress, moralOf, rivalryOf } from "./morale";
import { caracterOf, hash, type Caracter } from "./caracter";
import { carLevel, type DevArea } from "./development";
import { setupSigma } from "./setup";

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
  | "invitado_vip";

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
  rivalidad?: number;
  moral?: number;
  pieza?: string;
  posicionReciente?: number;
  /** Dónde ha quedado este piloto en la última clasificación del fin de semana (sprint o carrera), si ya se corrió. */
  posicionClasi?: number;
  repRival?: number;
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
  ropaAvatar?: { chaqueta?: string; gafas?: boolean };
}

export interface ResultadoEncuentro {
  encuentroId: string;
  ignorado: boolean;
  efectoAplicado: EfectoEncuentro;
  denuncia?: DenunciaFia;
  resumen: string;
}

/** Cuántas frases de NPC se recuerdan al cambiar de ronda (unas 6 carreras). */
export const MEMORIA_DIALOGOS = 120;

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
    s.paddock.resueltos = {};
    s.paddock.prensaJuevesHecha = false;
    s.paddock.prensaJuevesFaltaAplicada = false;
    s.paddock.pistasGaraje = [];
    s.paddock.garajesVistos = [];
    s.paddock.acciones = [];
    s.paddock.notasEspionaje = [];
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
    return paddock?.prensaJuevesHecha ? "antes_libres" : "jueves";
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

function jefeDe(team: TeamDef): string {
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

function semillaDe(semilla: number, ronda: number, momento: MomentoPaddock, extra = ""): number {
  return ((semilla * 2654435761) ^ hash(`${ronda}|${momento}|${extra}`)) >>> 0;
}

function ultimaPosicionEquipo(s: SeasonState, team: TeamDef, teams: TeamDef[]): number | undefined {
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
  // PRIORIDAD 1 · Rueda de prensa obligatoria del jueves (2 o 3 preguntas rápidas)
  // ------------------------------------------------------------------
  if (momento === "jueves" && !s.gp) {
    const nPreg = rng.next() < 0.45 ? 3 : 2;
    const temasJueves = ["jueves_expectativas", "jueves_duelo_interno", "jueves_rivales", "jueves_evoluciones"];
    for (let i = 0; i < nPreg; i++) {
      const tema = temasJueves[i];
      const v = rng.int(0, 999);
      const id = `prensa_jueves_${i + 1}`;
      const opciones: OpcionEncuentro[] =
        tema === "jueves_expectativas"
          ? [
              {
                id: "ambicioso",
                claveTexto: "jueves_exp_ambicioso",
                tono: "agresivo",
                efecto: acotarEfecto({
                  moral: { [pA.nombre]: 3, [pB.nombre]: 2 },
                  repPrensa: 4,
                  titular: `${miEquipo.nombre} avisa el jueves: «Venimos a pelear arriba»`,
                }),
              },
              {
                id: "prudente",
                claveTexto: "jueves_exp_prudente",
                tono: "diplomatico",
                efecto: acotarEfecto({
                  moral: { [pA.nombre]: 1, [pB.nombre]: 2 },
                  repPrensa: 2,
                }),
              },
              {
                id: "esquivo",
                claveTexto: "jueves_exp_esquivo",
                tono: "evasivo",
                efecto: acotarEfecto({ repPrensa: -2 }),
              },
            ]
          : tema === "jueves_duelo_interno"
            ? [
                {
                  id: "igualdad",
                  claveTexto: "jueves_duelo_igualdad",
                  tono: "diplomatico",
                  efecto: acotarEfecto({
                    moral: { [pA.nombre]: -1, [pB.nombre]: 4 },
                    repPrensa: 3,
                  }),
                },
                {
                  id: "respaldo_a",
                  claveTexto: "jueves_duelo_respaldo",
                  tono: "estrategico",
                  efecto: acotarEfecto({
                    moral: { [pA.nombre]: 5, [pB.nombre]: -5 },
                    repPrensa: 4,
                    titular: `${miEquipo.nombre} cierra filas en torno a ${pA.nombre.split(" ").slice(1).join(" ") || pA.nombre}`,
                  }),
                },
                {
                  id: "pista_decide",
                  claveTexto: "jueves_duelo_pista",
                  tono: "cercano",
                  efecto: acotarEfecto({
                    moral: { [pA.nombre]: 2, [pB.nombre]: 1 },
                    repPrensa: 2,
                  }),
                },
              ]
            : [
                {
                  id: "picante",
                  claveTexto: "jueves_riv_picante",
                  tono: "agresivo",
                  efecto: acotarEfecto({
                    repPrensa: 5,
                    moral: { [pA.nombre]: 2 },
                    titular: `Tensión en la rueda de prensa: ${miEquipo.nombre} señala a sus rivales`,
                  }),
                },
                {
                  id: "respeto",
                  claveTexto: "jueves_riv_respeto",
                  tono: "diplomatico",
                  efecto: acotarEfecto({ repPrensa: 2, moral: { [pB.nombre]: 1 } }),
                },
              ];

      add({
        id,
        tipo: "prensa_jueves",
        prioridad: 1,
        obligatorio: true,
        icono: "🎙️",
        rolNpc: "periodista",
        quien: periodista(i),
        tema,
        variante: v,
        contexto: {
          pilotoPropio: pA.nombre,
          posicionReciente: posReciente,
        },
        opciones,
        alIgnorar: acotarEfecto({ repPrensa: -4 }),
      });
    }
  }

  // ------------------------------------------------------------------
  // PRIORIDAD 2 · Avisos del director técnico (pieza lista, túnel o paquete)
  // ------------------------------------------------------------------
  const piezaLista = s.dev?.parts?.find((p) => p.ready === (s.round ?? 0));
  const hayPaquete = !!s.weekend?.pkgTest || !!piezaLista;
  const hayTunel = !!s.dev?.aero;
  if (
    (momento === "jueves" || momento === "antes_libres" || momento === "despues_libres") &&
    (hayPaquete || hayTunel || rng.next() < 0.55)
  ) {
    const pieza = piezaLista ? AREA_PIEZA[piezaLista.area] : "paquete aerodinámico";
    const temaTec = hayPaquete ? "tecnico_paquete" : hayTunel ? "tecnico_tunel" : "tecnico_reglaje";
    add({
      id: `aviso_tecnico_${momento}`,
      tipo: "aviso_tecnico",
      prioridad: 2,
      obligatorio: false,
      icono: "🔧",
      rolNpc: "ingeniero",
      quien: s.equipo?.tecnico ?? `Director técnico de ${miEquipo.nombre}`,
      equipoId: miEquipo.id,
      equipoNombre: miEquipo.nombre,
      tema: temaTec,
      variante: rng.int(0, 999),
      contexto: { pieza, pilotoPropio: pA.nombre },
      opciones: [
        {
          id: "arriesgar",
          claveTexto: "tec_arriesgar",
          tono: "agresivo",
          efecto: acotarEfecto({
            moral: { [pA.nombre]: 3, [pB.nombre]: 2 },
            titular: `${miEquipo.nombre} apuesta fuerte con su evolución de ${pieza.toLowerCase()}`,
          }),
        },
        {
          id: "validar",
          claveTexto: "tec_validar",
          tono: "estrategico",
          efecto: acotarEfecto({ moral: { [pA.nombre]: 2, [pB.nombre]: 2 } }),
        },
        {
          id: "conservador",
          claveTexto: "tec_conservador",
          tono: "diplomatico",
          efecto: acotarEfecto({ moral: { [pA.nombre]: -1, [pB.nombre]: 1 } }),
        },
      ],
      alIgnorar: acotarEfecto({ moral: { [pA.nombre]: -1 } }),
    });
  }

  // ------------------------------------------------------------------
  // PRIORIDAD 3 · Tu piloto (ánimo, peticiones o euforia tras resultado)
  // ------------------------------------------------------------------
  if (misPilotos.length > 0) {
    // Elegimos al piloto con moral más extrema (o por semilla)
    const elegido =
      misPilotos.length > 1 && Math.abs(moralOf(s, pB.nombre) - 60) > Math.abs(moralOf(s, pA.nombre) - 60)
        ? pB
        : misPilotos[rng.int(0, misPilotos.length - 1)];
    const moral = moralOf(s, elegido.nombre);
    const temaPiloto =
      momento === "despues_carrera"
        ? posReciente && posReciente <= 3
          ? "mi_piloto_euforia"
          : "mi_piloto_balance"
        : moral <= 42
          ? "mi_piloto_molesto"
          : moral >= 75
            ? "mi_piloto_motivado"
            : "mi_piloto_peticion";

    add({
      id: `mi_piloto_${elegido.abrev}_${momento}`,
      tipo: "mi_piloto",
      prioridad: 3,
      obligatorio: false,
      icono: moral <= 42 ? "😠" : moral >= 75 ? "😄" : "💬",
      rolNpc: "piloto",
      quien: elegido.nombre,
      equipoId: miEquipo.id,
      equipoNombre: miEquipo.nombre,
      caracter: caracterOf(elegido.nombre),
      tema: temaPiloto,
      variante: rng.int(0, 999),
      contexto: {
        pilotoPropio: elegido.nombre,
        moral,
        posicionReciente: posReciente,
        posicionClasi: posicionClasi(st, teams, elegido.nombre),
      },
      opciones: [
        {
          id: "apoyar",
          claveTexto: "piloto_apoyar",
          tono: "cercano",
          efecto: acotarEfecto({ moral: { [elegido.nombre]: 5 } }),
        },
        {
          id: "exigir",
          claveTexto: "piloto_exigir",
          tono: "agresivo",
          efecto: acotarEfecto({
            moral: { [elegido.nombre]: moral >= 60 ? 2 : -4 },
          }),
        },
        {
          id: "calmar",
          claveTexto: "piloto_calmar",
          tono: "diplomatico",
          efecto: acotarEfecto({ moral: { [elegido.nombre]: 2 } }),
        },
      ],
      alIgnorar: acotarEfecto({ moral: { [elegido.nombre]: -3 } }),
    });
  }

  // ------------------------------------------------------------------
  // PRIORIDAD 4 · Piloto rival (pique por rivalidad o tanteo de fichaje)
  // ------------------------------------------------------------------
  if (rivales.length > 0 && momento !== "antes_carrera") {
    // Buscar si existe rivalidad activa con algún piloto rival
    let rivalElegido: { team: TeamDef; nombre: string; abrev: string; k: number; mio: string } | null = null;
    for (const rt of rivales) {
      for (const rd of rt.pilotos) {
        for (const md of misPilotos) {
          const k = rivalryOf(s, md.nombre, rd.nombre);
          if (k >= 0.3 && (!rivalElegido || k > rivalElegido.k)) {
            rivalElegido = { team: rt, nombre: rd.nombre, abrev: rd.abrev, k, mio: md.nombre };
          }
        }
      }
    }
    if (!rivalElegido) {
      const rt = rivales[rng.int(0, rivales.length - 1)];
      const rd = rt.pilotos[rng.int(0, rt.pilotos.length - 1)];
      rivalElegido = { team: rt, nombre: rd.nombre, abrev: rd.abrev, k: 0, mio: pA.nombre };
    }

    const hayPique = rivalElegido.k >= 0.3;
    const temaRival = hayPique ? "rival_pique" : "rival_tanteo";
    add({
      id: `piloto_rival_${rivalElegido.abrev}_${momento}`,
      tipo: "piloto_rival",
      prioridad: 4,
      obligatorio: false,
      icono: hayPique ? "⚔️" : "🤝",
      rolNpc: "piloto",
      quien: rivalElegido.nombre,
      equipoId: rivalElegido.team.id,
      equipoNombre: rivalElegido.team.nombre,
      caracter: caracterOf(rivalElegido.nombre),
      tema: temaRival,
      variante: rng.int(0, 999),
      contexto: {
        pilotoPropio: rivalElegido.mio,
        pilotoRival: rivalElegido.nombre,
        rivalidad: rivalElegido.k,
      },
      opciones: hayPique
        ? [
            {
              id: "encender",
              claveTexto: "rival_encender",
              tono: "agresivo",
              efecto: acotarEfecto({
                moral: { [rivalElegido.mio]: 4 },
                rival: { a: rivalElegido.mio, b: rivalElegido.nombre, k: 0.18 },
                repPrensa: 3,
                titular: `Chispas en el paddock entre ${miEquipo.nombre} y ${rivalElegido.nombre.split(" ").slice(1).join(" ") || rivalElegido.nombre}`,
              }),
            },
            {
              id: "rebajar",
              claveTexto: "rival_rebajar",
              tono: "diplomatico",
              efecto: acotarEfecto({
                rival: { a: rivalElegido.mio, b: rivalElegido.nombre, k: -0.15 },
                repRival: { equipoId: rivalElegido.team.id, delta: 3 },
              }),
            },
            {
              id: "tantear",
              claveTexto: "rival_tantear",
              tono: "estrategico",
              accionEspecial: "tantear_fichaje",
              efecto: acotarEfecto({
                rumor: { piloto: rivalElegido.nombre, equipoOrigen: rivalElegido.team.nombre, deltaInteres: 15 },
                repRival: { equipoId: rivalElegido.team.id, delta: -4 },
                titular: `Rumor en el paddock: ${miEquipo.nombre} tantea a ${rivalElegido.nombre}`,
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
                rumor: { piloto: rivalElegido.nombre, equipoOrigen: rivalElegido.team.nombre, deltaInteres: 20 },
                repRival: { equipoId: rivalElegido.team.id, delta: -3 },
                titular: `¿Fichaje a la vista? ${miEquipo.nombre} charla en privado con ${rivalElegido.nombre}`,
              }),
            },
            {
              id: "charla_cordial",
              claveTexto: "rival_cordial",
              tono: "cercano",
              efecto: acotarEfecto({
                repRival: { equipoId: rivalElegido.team.id, delta: 2 },
              }),
            },
            {
              id: "provocar",
              claveTexto: "rival_provocar",
              tono: "agresivo",
              efecto: acotarEfecto({
                rival: { a: rivalElegido.mio, b: rivalElegido.nombre, k: 0.2 },
                moral: { [rivalElegido.mio]: 2 },
              }),
            },
          ],
      alIgnorar: acotarEfecto({}),
    });
  }

  // ------------------------------------------------------------------
  // PRIORIDAD 5 · Jefe de equipo rival (rumor, alianza o denuncia FIA)
  // ------------------------------------------------------------------
  if (rivales.length > 0 && (momento === "jueves" || momento === "despues_libres" || momento === "despues_clasi" || momento === "despues_carrera")) {
    const rt = rivales[rng.int(0, rivales.length - 1)];
    const rep = repRivales[rt.id] ?? 50;
    const piezaSospechosa = ["alerón trasero flexible", "fondo plano", "conducto de frenos", "difusor"][rng.int(0, 3)];
    const temaJefe = rep < 40 ? "jefe_tension" : rng.next() < 0.5 ? "jefe_alianza" : "jefe_sospecha_fia";
    add({
      id: `jefe_rival_${rt.id}_${momento}`,
      tipo: "jefe_rival",
      prioridad: 5,
      obligatorio: false,
      icono: "💼",
      rolNpc: "jefe",
      quien: jefeDe(rt),
      equipoId: rt.id,
      equipoNombre: rt.nombre,
      tema: temaJefe,
      variante: rng.int(0, 999),
      contexto: { pieza: piezaSospechosa, repRival: rep },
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

  // ------------------------------------------------------------------
  // PRIORIDAD 6 · Periodista suelto en la plaza (fuera del jueves)
  // ------------------------------------------------------------------
  if (momento !== "jueves" && !s.gp && rng.next() < 0.75) {
    const temaPer =
      momento === "despues_carrera"
        ? "prensa_post_carrera"
        : momento === "antes_clasi" || momento === "despues_clasi"
          ? "prensa_clasi"
          : "prensa_rumor";
    add({
      id: `periodista_${momento}`,
      tipo: "periodista",
      prioridad: 6,
      obligatorio: false,
      icono: "📰",
      rolNpc: "periodista",
      quien: periodista(2),
      tema: temaPer,
      variante: rng.int(0, 999),
      contexto: { pilotoPropio: pA.nombre, posicionReciente: posReciente },
      opciones: [
        {
          id: "titular",
          claveTexto: "per_titular",
          tono: "agresivo",
          efecto: acotarEfecto({
            repPrensa: 6,
            moral: { [pA.nombre]: 2 },
            titular: `${miEquipo.nombre} sube la temperatura en el paddock de cara a pista`,
          }),
        },
        {
          id: "templado",
          claveTexto: "per_templado",
          tono: "diplomatico",
          efecto: acotarEfecto({ repPrensa: 3 }),
        },
        {
          id: "sin_comentarios",
          claveTexto: "per_sin_comentarios",
          tono: "evasivo",
          efecto: acotarEfecto({ repPrensa: -3 }),
        },
      ],
      alIgnorar: acotarEfecto({ repPrensa: -2 }),
    });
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
      contexto: { pilotoPropio: pA.nombre, pilotoRival: pilotoRumor?.nombre },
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
  const ignorado = opcionIdx < 0 || opcionIdx >= encuentro.opciones.length;
  const opcion = ignorado ? null : encuentro.opciones[opcionIdx];
  const efecto = acotarEfecto(ignorado ? encuentro.alIgnorar : opcion!.efecto);

  // Moral y rivalidades (reutilizando applyPress de morale.ts)
  if (efecto.moral || efecto.rival) {
    applyPress(s, { moral: efecto.moral, rival: efecto.rival });
  }

  // Reputación prensa y jefes rivales (0..100)
  if (efecto.repPrensa) {
    pdk.repPrensa = clamp(pdk.repPrensa + efecto.repPrensa, 0, 100);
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
      exist.ronda = s.round ?? 0;
      if (opcion?.accionEspecial === "tantear_fichaje") exist.estado = "tanteado";
    } else {
      pdk.rumores.push({
        ronda: s.round ?? 0,
        piloto: efecto.rumor.piloto,
        equipoOrigen: efecto.rumor.equipoOrigen,
        interes: clamp(40 + efecto.rumor.deltaInteres, 0, 100),
        estado: opcion?.accionEspecial === "tantear_fichaje" ? "tanteado" : "rumor",
      });
    }
  }

  // Denuncia ante la FIA (resultado determinista desde la semilla)
  let denuncia: DenunciaFia | undefined;
  if (opcion?.accionEspecial === "denuncia_fia" && encuentro.equipoId) {
    const rng = new Rng(semillaDe(semilla, s.round ?? 0, "jueves", `fia:${encuentro.equipoId}`));
    const roll = rng.next();
    const resultado: DenunciaFia["resultado"] =
      roll < 0.45 ? "desestimada" : roll < 0.8 ? "advertencia" : "aclaracion_tecnica";
    const extraRep = resultado === "aclaracion_tecnica" ? 4 : resultado === "advertencia" ? 1 : -2;
    pdk.repPrensa = clamp(pdk.repPrensa + extraRep, 0, 100);
    denuncia = {
      ronda: s.round ?? 0,
      equipoObjetivo: encuentro.equipoNombre ?? encuentro.equipoId,
      pieza: encuentro.contexto.pieza ?? "componente aerodinámico",
      resultado,
      efectoReputacion: extraRep,
    };
    pdk.denuncias.push(denuncia);
  }

  pdk.resueltos[encuentro.id] = ignorado ? -1 : opcionIdx;
  encuentro.resuelto = ignorado ? -1 : opcionIdx;

  // Si ya se resolvieron las preguntas obligatorias del jueves, marcar completada
  if (encuentro.tipo === "prensa_jueves") {
    const hechas = Object.keys(pdk.resueltos).filter((k) => k.startsWith("prensa_jueves_") && pdk.resueltos[k] >= 0).length;
    if (hechas >= 2) pdk.prensaJuevesHecha = true;
  }

  const partes: string[] = [];
  if (efecto.moral) {
    for (const [n, d] of Object.entries(efecto.moral)) {
      const ap = n.split(" ").slice(1).join(" ") || n;
      partes.push(`${ap} ${d > 0 ? "+" : "−"}${Math.abs(d)} moral`);
    }
  }
  if (efecto.repPrensa) partes.push(`Prensa ${efecto.repPrensa > 0 ? "+" : "−"}${Math.abs(efecto.repPrensa)}`);
  if (efecto.repRival) {
    partes.push(`${encuentro.equipoNombre ?? "Rival"} ${efecto.repRival.delta > 0 ? "+" : "−"}${Math.abs(efecto.repRival.delta)}`);
  }
  if (efecto.rival) partes.push(efecto.rival.k > 0 ? "más rivalidad" : "menos rivalidad");
  if (efecto.rumor) partes.push(`rumor: ${efecto.rumor.piloto}`);
  if (denuncia) {
    partes.push(
      denuncia.resultado === "aclaracion_tecnica"
        ? "FIA: directiva técnica"
        : denuncia.resultado === "advertencia"
          ? "FIA: advertencia"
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
export const MORAL_CHARLA_PILOTO = 2;
export const MORAL_ANIMAR_MECANICOS = 1;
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
  for (const p of miEquipo.pilotos.slice(0, 2)) moral[p.nombre] = MORAL_ANIMAR_MECANICOS;
  applyPress(s, { moral });
  return { hecha: true, mensaje: `Tus mecánicos: «¡Vamos, equipo!» · Buen ambiente en el garaje: moral +${MORAL_ANIMAR_MECANICOS} a tus pilotos` };
}

/** Hablar con uno de tus pilotos (una vez por ronda y piloto): moral +2; lo que dice depende de su moral. */
export function charlarConPiloto(s: SeasonState, miEquipo: TeamDef, indicePiloto: number): ResultadoAccionPaddock {
  const piloto = miEquipo.pilotos[indicePiloto % Math.max(1, miEquipo.pilotos.length)];
  if (!piloto) return { hecha: false, mensaje: "No hay piloto con quien hablar." };
  const corto = piloto.nombre.split(" ").slice(1).join(" ") || piloto.nombre;
  if (!registrarAccion(s, `pil:${piloto.nombre}`)) {
    return { hecha: false, mensaje: `${corto}: «Tranquilo, jefe, ya lo hablamos. Estoy centrado.»` };
  }
  const m = moralOf(s, piloto.nombre);
  const frase =
    m >= 70 ? "Me siento muy bien con el coche. Este fin de semana podemos hacer algo grande."
      : m >= 45 ? "Gracias por venir. Hay cosas que mejorar, pero confío en el equipo."
        : "Necesitaba hablar. No estoy contento, pero agradezco que me escuches.";
  applyPress(s, { moral: { [piloto.nombre]: MORAL_CHARLA_PILOTO } });
  return { hecha: true, mensaje: `${corto}: «${frase}» · Moral de ${corto} +${MORAL_CHARLA_PILOTO}` };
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
  return { hecha: true, mensaje: `${nota} Anotado para tus ingenieros.` };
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
  return { hecha: true, mensaje: `Foto hecha sin que nadie se dé cuenta · ${pista.nota}` };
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
