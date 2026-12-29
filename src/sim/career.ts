// Varias temporadas seguidas: lo que pasa entre una y la siguiente.
//
//  · Los pilotos cumplen años: mejoran hasta los ~27, se mantienen hasta los ~34 y luego bajan poco a poco (Alonso o
//    Hamilton siguen arriba pasados los 40); algunos se retiran, menos los que siguen siendo buenos.
//  · Contratos: cada piloto tiene contrato hasta un año. Al acabar, su equipo lo renueva si le sirve (según lo bueno que
//    es el coche, quiere un piloto mejor o peor) o lo deja libre. Los asientos libres se llenan de mejor a peor equipo
//    con los mejores pilotos que queden (libres, reservas y novatos que suben, algunos inventados).
//  · Coches: el del año siguiente sale de cómo acabó cada uno (con su desarrollo) más el coche nuevo del invierno, que
//    es donde más cambian (winterConcept): casi siempre un paso grande, a veces un gran acierto y alguna vez nada o
//    algo peor.
// Todo sale de la semilla de la temporada: la misma partida da el mismo mercado.
import { Rng, clamp } from "./rng";
import { hash } from "./caracter";
import type { TeamDef, DriverDef } from "./session";
import type { SeatSwap } from "./season";
import { carLevel, catchUpMult, aduoMult, atrMult, isWorks, DRAG_PER_GRIP, DRAG_CLAMP } from "./development";
import { factorClausulaTanteo } from "../paddock/mercado";

export const FIRST_YEAR = 2026;
/** @deprecated Mantenido solo por compatibilidad: la evolución entre años ahora ocurre 100 % vía desarrollo de invierno. */
/**
 * El coche nuevo del invierno, como múltiplo del paso medio (WINTER_STEP): es cuando más cambian los coches (conceptos
 * nuevos). Casi siempre un paso grande (a veces un gran acierto); 1 de cada 10, apenas nada; 1 de cada 12, algo peor
 * que el del año pasado. Mejorar es 11 veces más probable que empeorar y la mayor mejora (×1,75) es 7 veces la peor
 * caída (×−0,25).
 */
export function winterConcept(rng: Rng): number {
  const u = rng.next();
  if (u < WINTER_WORSE) return -rng.range(0, 0.25);
  if (u < WINTER_WORSE + 0.1) return rng.range(0, 0.35);
  return clamp(rng.gauss(1.2, 0.4), 0.35, 1.75);
}
/** Lo que gana de media un coche en invierno (agarre, ~0,8 s/vuelta): más que en toda una temporada de evoluciones
 *  (0,48). Antes eran 0,30 y siempre parecido, así que el invierno apenas movía el orden. */
export const WINTER_STEP = 0.8;
/** El dinero del año agranda o encoge el paso del invierno (y no agranda un fallo). */
const conDineroK = (paso: number, k = 1) => (paso > 0 ? paso * k : paso);
/** Probabilidad de que el coche nuevo sea algo peor que el del año pasado. */
export const WINTER_WORSE = 0.08;
/** Recorte aerodinámico reglamentario de 2027 (borde de ataque del suelo 5→3 elementos, tablón 900→600 mm y alerón
 *  trasero ~20 mm más estrecho): pérdida base de carga en [lenta, media, rápida] y ligero alivio en aire sucio. */
export const REG_2027_AERO_CUT: [number, number, number] = [-0.08, -0.14, -0.24];
export const REG_2027_DIRTY_RELIEF = 0.02;
/** La cuota ATR y los rendimientos decrecientes pesan algo menos en el paso del invierno que en las evoluciones del año
 *  (×0,7 de su efecto): con un paso tan grande, a pleno efecto la parrilla se igualaría en pocos inviernos, y con muy
 *  poco el azar del coche nuevo la iría separando año tras año. Así el hueco del mejor al peor se queda en 2-4 a lo
 *  largo de 8 temporadas (tests/temporada.test.ts). */
export const winterTilt = (atrK: number, cuK: number) => 1 + (atrK * cuK - 1) * 0.7;

/** Plan de desarrollo en fábrica durante el invierno (entre la última carrera del año X y la primera del año Y). */
export interface WinterPlan {
  /** Reparto de horas de túnel de viento en invierno: [curva lenta, media, rápida, eficiencia en recta] (suma 1). */
  aeroSplit: [number, number, number, number];
  /** Enfoque de fábrica: [chasis y ritmo de carrera, unidad de potencia, fiabilidad] (suma 1). */
  factoryFocus: [number, number, number];
}
export const DEFAULT_WINTER: WinterPlan = {
  aeroSplit: [0.25, 0.25, 0.25, 0.25],
  factoryFocus: [0.45, 0.35, 0.20],
};

/** El invierno en una sola decisión: en qué pone la fábrica el esfuerzo. */
export type EnfoqueInvierno = "equilibrado" | "chasis" | "motor" | "fiab";
export const ENFOQUES_INVIERNO: Record<EnfoqueInvierno, { nombre: string; icono: string; que: string; reparto: [number, number, number] }> = {
  equilibrado: { nombre: "Equilibrado", icono: "⚖️", que: "Un poco de todo.", reparto: [0.45, 0.35, 0.2] },
  chasis: { nombre: "Chasis", icono: "🏎️", que: "Más carga y mejor trato a las gomas.", reparto: [0.75, 0.15, 0.1] },
  motor: { nombre: "Motor", icono: "⚡", que: "Más potencia y energía.", reparto: [0.2, 0.7, 0.1] },
  fiab: { nombre: "Fiabilidad", icono: "🔧", que: "Menos averías todo el año.", reparto: [0.3, 0.15, 0.55] },
};

export { carLevel };

/** Lo que se guarda de cada temporada terminada. */
export interface SeasonRecord {
  year: number;
  champion: { nombre: string; equipo: string; puntos: number };
  constructores: { equipo: string; puntos: number };
  /** Tu equipo: puesto en constructores y tus pilotos (puesto en el mundial). */
  mine: { equipo: string; pos: number; puntos: number; pilotos: { nombre: string; pos: number; puntos: number }[] };
  /** Objetivos de la directiva (solo las temporadas jugadas antes de quitarla, en noviembre de 2026). */
  carreras: number;
  /** Tus podios de la temporada (sala de trofeos), quién ganó en cada circuito (previa) y la gala (ver hitos.ts). */
  trofeos?: { year: number; round: number; circuitId: string; gp: string; nombre: string; pos: number }[];
  ganadores?: Record<string, { nombre: string; equipo: string }>;
  gala?: { icon: string; title: string; who: string; detail: string }[];
}

/** Lo bueno que es un piloto (para renovar y fichar). */
export const rating = (d: DriverDef) => 0.55 * d.ritmo + 0.15 * d.regularidad + 0.1 * d.neumaticos + 0.1 * d.lluvia + 0.05 * d.ataque + 0.05 * d.defensa;
export const ageOf = (d: DriverDef, year: number) => year - (d.nacimiento ?? year - 28);

/** Vínculos bidireccionales de academia/cantera entre equipos socios. */
export const ACADEMY_PARTNERS: Record<string, string[]> = {
  redbull: ["racingbulls"],
  racingbulls: ["redbull"],
  ferrari: ["haas"],
  haas: ["ferrari"],
  mercedes: ["williams"],
  williams: ["mercedes"],
};

export type AcademyAffinity = "propia" | "socia" | "rival" | "libre";

/** Relación de un piloto con la academia de un equipo concreto. */
export function academyAffinity(d: DriverDef, teamId: string): AcademyAffinity {
  if (!d.academia) return "libre";
  if (d.academia === teamId) return "propia";
  if (ACADEMY_PARTNERS[teamId]?.includes(d.academia)) return "socia";
  return "rival";
}

/** Techo de desarrollo real del piloto (compatible con partidas antiguas sin `potencial`). */
export function potentialOf(d: DriverDef, year: number): number {
  const cur = Math.max(d.ritmo, rating(d));
  if (typeof d.potencial === "number" && Number.isFinite(d.potencial)) return Math.round(clamp(Math.max(d.potencial, cur), 55, 99));
  const age = ageOf(d, year);
  const bonus = age <= 20 ? 5 : age <= 22 ? 3.5 : age <= 24 ? 2 : age <= 27 ? 1 : 0;
  return Math.round(clamp(cur + bonus, 55, 99));
}

/** Etiqueta orientativa de proyección sin revelar el potencial numérico exacto (ligera incertidumbre en jóvenes sin debut). */
export function projectionLabel(d: DriverDef, year: number, seed: number): { label: string; cls: string; tip: string } {
  const age = ageOf(d, year);
  if (age >= 34) return { label: "Veterano", cls: "dim", tip: "Experiencia máxima; ligera pérdida gradual de ritmo puro." };
  const realPot = potentialOf(d, year);
  const uncertain = d.debut === undefined || age <= 21;
  const noise = uncertain ? (((hash(`${d.abrev}|${seed}|pot`) % 5) - 2) * 1.0) : 0;
  const est = realPot + noise;
  const headroom = realPot - d.ritmo;
  if (headroom <= 1 && age >= 26) return { label: "En su techo", cls: "dim", tip: "Ya rinde muy cerca de su máximo nivel." };
  if (est >= 93 && headroom >= 1) return { label: "Talento generacional", cls: "green", tip: "Proyección de campeón del mundo." };
  if (est >= 89 && headroom >= 1.5) return { label: "Gran promesa", cls: "green", tip: "Alto margen de mejora para pelear arriba." };
  if (est >= 85 && headroom >= 1.5) return { label: "Proyección sólida", cls: "yellow", tip: "Margen claro para consolidarse en F1." };
  if (headroom <= 1.5) return { label: "En su techo", cls: "dim", tip: "Margen de progresión muy reducido." };
  return { label: "Techo limitado", cls: "dim", tip: "Puede progresar algo, sin perfil de estrella." };
}

/** Cuánto cambia un piloto en un año según la edad que cumple (puntos de ritmo). */
export function ageStep(age: number): number {
  if (age <= 21) return 2.2;
  if (age <= 24) return 1.3;
  if (age <= 27) return 0.6;
  if (age <= 31) return 0.2;
  if (age <= 34) return 0;
  if (age <= 36) return -0.3;
  if (age <= 38) return -0.6;
  if (age <= 40) return -0.9;
  return -1.2;
}

/** Un año más: los jóvenes ganan ritmo y oficio hacia su techo; los mayores pierden ritmo pero no la cabeza. */
export function ageDriver(d: DriverDef, year: number, rng: Rng, growthScale = 1, perfBonus = 0, preF1Cap?: number): DriverDef {
  const age = ageOf(d, year);
  const step = ageStep(age);
  const pot = potentialOf(d, year);
  const headroom = Math.max(0, pot - d.ritmo);
  let baseG = step;
  if (step > 0) {
    const potMult = headroom >= 6 ? 1.25 : headroom >= 3 ? 1.0 : headroom > 1 ? 0.65 : headroom > 0 ? 0.3 : 0.1;
    baseG = step * growthScale * potMult;
  }
  const pb = clamp(perfBonus, -0.5, 0.7);
  const g = baseG + (age <= 31 ? pb : pb * 0.35) + rng.gauss(0, 0.9 * (growthScale < 1 ? 0.7 : 1));
  const exp = age <= 30 ? 0.4 : 0.1; // los años en la F1 enseñan a cuidar gomas y a ser regular
  const r = (x: number, cap = 99) => Math.round(clamp(x, 55, cap));
  const maxRitmo = preF1Cap !== undefined ? Math.min(preF1Cap, Math.max(d.ritmo, pot)) : Math.max(d.ritmo, pot);
  return {
    ...d,
    ritmo: r(d.ritmo + g, step >= 0 ? maxRitmo : 99),
    regularidad: r(d.regularidad + 0.6 * g + exp, preF1Cap !== undefined ? Math.min(preF1Cap + 1, 99) : 99),
    neumaticos: r(d.neumaticos + 0.5 * g + exp),
    lluvia: r(d.lluvia + 0.6 * g + 0.2),
    ataque: r(d.ataque + 0.7 * g),
    defensa: r(d.defensa + 0.5 * g + 0.2),
    salida: r(d.salida + 0.4 * g),
    agresividad: r(d.agresividad - 0.4 + rng.gauss(0, 0.6)),
  };
}

/** Nadie corre con más años (también tus pilotos: hay que buscarles sustituto). */
export const MAX_AGE = 50;

/** Probabilidad de que un piloto lo deje este año. */
export function retireChance(d: DriverDef, year: number): number {
  const age = ageOf(d, year);
  if (age > MAX_AGE) return 1;
  let p = age < 34 ? 0 : age < 36 ? 0.06 : age < 38 ? 0.15 : age < 40 ? 0.3 : age < 42 ? 0.45 : age < 44 ? 0.6 : age < 46 ? 0.8 : 0.95;
  if (age > 30 && rating(d) < 80) p += 0.15;
  // los que siguen arriba aguantan más (Alonso, Hamilton), pero pasados los 44 ya pesa la edad
  if (age < 44 && rating(d) > 88) p *= 0.4;
  else if (age < 44 && rating(d) > 85) p *= 0.7;
  return Math.min(0.95, p);
}

/** Salario (M por temporada) que pide un piloto según lo bueno que es: de ~0,5 M un novato a ~55 M el mejor. */
export function salaryFor(d: DriverDef): number {
  const r = rating(d);
  return r <= 78 ? 0.5 : Math.round((0.5 + 55 * Math.pow((r - 78) / 17, 2.4)) * 10) / 10;
}

/** Lo que cuesta romper un contrato en vigor: la mitad de lo que le queda por cobrar (como mínimo, 1 M). */
export function clauseFor(salary: number, until: number, year: number): number {
  const left = until - year + 1; // temporadas que le quedan contando la que empieza
  return left <= 0 ? 0 : Math.max(1, Math.round(left * salary * 0.5 * 10) / 10);
}

/** Desglose del coste total de fichar a un piloto: cláusula, prima de fichaje y compensación de academia. */
export function signingCost(inp: {
  driver: DriverDef;
  targetTeamId: string;
  currentTeamId: string | null;
  salary?: number;
  contractUntil?: number;
  year: number;
  tanteo?: { estado: "tanteado" | "rumor"; interes: number };
  /** Factor multiplicador exacto de la cláusula (si se pasa, sustituye al calculado desde `tanteo`). */
  clauseMult?: number;
}): { total: number; clause: number; fee: number; academyFee: number } {
  const sal = inp.salary ?? salaryFor(inp.driver);
  const aff = academyAffinity(inp.driver, inp.targetTeamId);
  const mult = inp.clauseMult ?? factorClausulaTanteo(inp.tanteo);
  const clause = inp.currentTeamId
    ? Math.round(clauseFor(sal, inp.contractUntil ?? inp.year - 1, inp.year) * mult * 10) / 10
    : 0;
  // Prima de fichaje proporcional al salario para estrellas libres o que acaban contrato (academia propia/socia: 0 M)
  const fee = aff === "propia" || aff === "socia" || sal <= 5
    ? 0
    : Math.round(sal * 0.25 * 10) / 10;
  const age = ageOf(inp.driver, inp.year);
  const academyFee = aff === "rival" && age <= 23 ? 1.5 : 0;
  const total = Math.round((clause + fee + academyFee) * 10) / 10;
  return { total, clause, fee, academyFee };
}

/** Determina si un piloto acepta fichar por un equipo concreto según nivel deportivo, academia y tanteo. */
export function driverWillingness(inp: {
  driver: DriverDef;
  targetTeamId: string;
  targetCarRank: number;
  totalTeams: number;
  currentTeamId: string | null;
  currentCarRank?: number;
  year: number;
  tanteo?: { estado: "tanteado" | "rumor"; interes: number };
  contractEnds?: boolean;
  moral?: number;
  academyTeamName?: string;
}): { willing: boolean; reason: string; score: number } {
  const aff = academyAffinity(inp.driver, inp.targetTeamId);
  const r = rating(inp.driver);
  const age = ageOf(inp.driver, inp.year);
  const isTanteado = inp.tanteo?.estado === "tanteado";
  const interes = isTanteado ? inp.tanteo!.interes : 0;
  // 1. Academia propia o socia: siempre acepta (salto natural de cantera/filial)
  if (aff === "propia") return { willing: true, reason: "Piloto de tu academia", score: 100 };
  if (aff === "socia" && (!inp.currentTeamId || age <= 25 || (inp.currentCarRank ?? 99) > inp.targetCarRank)) {
    return { willing: true, reason: "Vínculo con equipo socio", score: 92 };
  }
  // 2. Piloto libre o en F2: siempre quiere un asiento en F1
  if (!inp.currentTeamId) return { willing: true, reason: "Libre / busca asiento en F1", score: 85 };

  // 3. Junior de academia rival top-4 (sin tanteo fuerte)
  if (aff === "rival" && age <= 23 && interes < 70) {
    const teamLbl = inp.academyTeamName ?? inp.driver.academia;
    return { willing: false, reason: `Vinculado a la academia de ${teamLbl}`, score: 15 };
  }

  const curRank = inp.currentCarRank ?? Math.ceil(inp.totalTeams / 2);
  // 4. Muy enfadado en su equipo actual: abre la puerta
  const unhappy = inp.moral !== undefined && inp.moral < 35;
  // 5. Mejora clara de coche (≥ 2 puestos mejor)
  if (inp.targetCarRank <= curRank - 2) return { willing: true, reason: "Salto claro a un coche mejor", score: 82 };

  if (r >= 91) {
    const maxRank = interes >= 75 ? 5 : unhappy ? 6 : 4;
    if (inp.targetCarRank <= maxRank) return { willing: true, reason: "Proyecto competitivo para ganar", score: 78 - inp.targetCarRank * 3 };
    return { willing: false, reason: "Busca un coche para luchar por el título", score: 20 };
  }
  if (r >= 87) {
    const maxRank = interes >= 65 ? 8 : unhappy ? 9 : 7;
    if (inp.targetCarRank <= maxRank || inp.targetCarRank <= curRank) {
      return { willing: true, reason: "Ve un proyecto atractivo", score: 70 - inp.targetCarRank * 2 };
    }
    return { willing: false, reason: "No quiere bajar a un equipo de menor nivel", score: 30 };
  }
  const maxStepDown = curRank + 3;
  if (inp.targetCarRank <= maxStepDown || (inp.contractEnds && (inp.targetCarRank <= 9 || isTanteado)) || unhappy) {
    return { willing: true, reason: "Dispuesto a cambiar de aires", score: 62 - inp.targetCarRank };
  }
  return { willing: false, reason: "Prefiere quedarse en un coche más competitivo", score: 35 };
}

/** Años de contrato que se firman: los novatos y los mayores, cortos; los buenos en su mejor edad, largos. */
function contractYears(d: DriverDef, year: number, rng: Rng): number {
  const age = ageOf(d, year);
  if (age >= 35) return 1;
  if (d.debut === undefined || year - d.debut <= 1) return rng.int(1, 2);
  return clamp(Math.round(1 + (rating(d) - 82) / 6 + rng.range(0, 1)), 1, 3);
}

/** Contratos de la primera temporada (no se conocen todos: estimación del juego), hasta qué año. */
export function initialContracts(teams: TeamDef[], year: number, seed: number): Record<string, number> {
  const rng = new Rng(seed * 7 + 2027);
  const out: Record<string, number> = {};
  for (const t of teams) for (const d of t.pilotos) out[d.abrev] = year + contractYears(d, year, rng) - 1;
  return out;
}

const FIRST = ["Mateo", "Lucas", "Noah", "Leo", "Hugo", "Oliver", "Theo", "Elias", "Marco", "Pablo", "Luca", "Tomás", "Rafael", "Kai", "Jonas", "Felix", "Nico", "Adrián", "Bruno", "Diego", "Emil", "Ivan", "Jules", "Rui"];
const LAST = ["Moreau", "Kowalski", "Lindqvist", "Ferreira", "Okafor", "Brandt", "Vidal", "Hartmann", "Sato", "Romano", "Novak", "Larsen", "Castillo", "Dubois", "Keller", "Marín", "Petrov", "Nakamura", "Ortega", "Fontaine", "Becker", "Rossi", "Haas", "Silva"];

/** Un novato inventado que sube de la F2 (nombre, número y valoración propios del juego). */
export function rookie(year: number, rng: Rng, used: Set<string>, numbers: Set<number>): DriverDef {
  let nombre = "", abrev = "";
  for (let k = 0; k < 50; k++) {
    nombre = `${rng.pick(FIRST)} ${rng.pick(LAST)}`;
    abrev = nombre.split(" ")[1].normalize("NFD").replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase();
    if (!used.has(abrev)) break;
  }
  used.add(abrev);
  let numero = rng.int(2, 99);
  while (numbers.has(numero)) numero = numero >= 99 ? 2 : numero + 1;
  numbers.add(numero);
  const base = rng.gauss(80.5, 1.6);
  const a = (k: number, sd = 1.5) => Math.round(clamp(base + k + rng.gauss(0, sd), 70, 90));
  const ritmo = a(0.5, 1);
  const potencial = Math.round(clamp(Math.max(ritmo + 2, rng.gauss(84.5, 3.8)), 78, 96));
  return {
    nombre, abrev, numero,
    ritmo, regularidad: a(-2), neumaticos: a(-2), lluvia: a(-2), ataque: a(0), defensa: a(-2), agresividad: a(-8, 4), salida: a(-1),
    nacimiento: year - rng.int(19, 21), debut: year,
    potencial,
  };
}

const DEFAULT_ACADEMIES = ["redbull", "ferrari", "mercedes", "mclaren", "alpine", "williams", "astonmartin", "audi"];

/** Un joven que llega a la F2 desde la F3 (inventado): aún le falta para la F1, pero con los años puede llegar. */
export function f2Newcomer(year: number, rng: Rng, used: Set<string>, numbers: Set<number>, academyTeams?: string[]): DriverDef {
  const d = rookie(year, rng, used, numbers);
  const k = rng.range(2.5, 5.5);
  const r = (x: number) => Math.round(clamp(x - k, 66, 86));
  const ritmo = r(d.ritmo);
  const potencial = Math.round(clamp(Math.max(ritmo + 3, rng.gauss(84.5, 4.0)), 78, 96));
  const poolAcad = academyTeams?.length ? academyTeams : DEFAULT_ACADEMIES;
  const academia = rng.chance(0.5) ? rng.pick(poolAcad) : undefined;
  return {
    ...d,
    ritmo,
    regularidad: r(d.regularidad),
    neumaticos: r(d.neumaticos),
    lluvia: r(d.lluvia),
    ataque: r(d.ataque),
    defensa: r(d.defensa),
    salida: r(d.salida),
    nacimiento: year - rng.int(18, 19),
    debut: undefined,
    serie: "F2",
    potencial,
    ...(academia ? { academia } : {}),
  };
}

export interface OffSeasonInput {
  year: number; // la temporada que empieza
  seed: number;
  /** Todos los equipos tal como acabaron la temporada (con todas sus mejoras en pista) y los de la IA de base. */
  final: TeamDef[];
  base: TeamDef[];
  /** Medias de referencia de la parrilla 2026 (para directiva FIA uniforme que evita inflación de tiempos sin tocar huecos). */
  meanAgarre: number;
  meanPotencia?: number;
  /** Lo que ha rendido el dinero de cada equipo en la temporada (1, lo normal): economia.ts. */
  dineroK?: Record<string, number>;
  /** Cuota ATR (%) de cada equipo en el último periodo (para el trabajo invernal de túnel). */
  atrByTeam?: Record<string, number>;
  /** Pilotos sin equipo (libres, reservas, novatos). */
  pool: DriverDef[];
  contracts: Record<string, number>;
  /** Salario de cada piloto con contrato (M por temporada). */
  salaries: Record<string, number>;
  /** Tus pilotos y lo que decides con cada uno: seguir (renovar si acaba) o cambiarlo por otro: uno libre o de otro
   *  equipo (si tiene contrato, pagando su cláusula). Romper el contrato del tuyo también se paga. */
  mine: { d: DriverDef; keep: boolean; sign?: string }[];
  /** Factor de descuento en cláusulas por tanteo en el paddock (por nombre del piloto). */
  clauseFactor?: Record<string, number>;
  /** Id de la escudería del jugador (para academias y primas de fichaje). */
  playerTeamId?: string;
  /** Bonus de desarrollo según rendimiento en pista del año anterior (por abrev, acotado en [-0.5, +0.7]). */
  perfByDriver?: Record<string, number>;
  /** Abrevs de jóvenes libres que el jugador apadrina en su academia este invierno. */
  academySponsors?: string[];
  /** Abrevs de jóvenes que el jugador libera de su academia este invierno. */
  academyDrop?: string[];
}

export interface OffSeasonOutput {
  base: TeamDef[]; // equipos de la IA para la temporada nueva
  mine: DriverDef[]; // tus pilotos para la temporada nueva
  pool: DriverDef[];
  contracts: Record<string, number>;
  salaries: Record<string, number>;
  news: string[];
  /** Lo que has pagado en cláusulas (M), que sale del presupuesto de desarrollo. */
  cost: number;
}

/**
 * Lo que pasa entre una temporada y la siguiente en los equipos de la IA (y con tus decisiones sobre tus pilotos):
 * edad, retiradas, renovaciones, fichajes y novatos, y los coches del año siguiente.
 */
export function offSeason(inp: OffSeasonInput): OffSeasonOutput {
  const rng = new Rng((inp.seed * 31 + inp.year * 977) >>> 0);
  const y = inp.year;
  const news: string[] = [];
  const contracts = { ...inp.contracts };
  const salaries = { ...inp.salaries };
  let cost = 0;
  const sign = (d: DriverDef) => { contracts[d.abrev] = y + contractYears(d, y, rng) - 1; salaries[d.abrev] = salaryFor(d); };
  const used = new Set<string>([...inp.base.flatMap((t) => t.pilotos.map((d) => d.abrev)), ...inp.pool.map((d) => d.abrev), ...inp.mine.map((m) => m.d.abrev)]);
  // dorsales ocupados: los de la parrilla y también los de los libres (pueden volver a la parrilla con el suyo)
  const numbers = new Set<number>([...inp.base.flatMap((t) => t.pilotos.map((d) => d.numero)), ...inp.mine.map((m) => m.d.numero), ...inp.pool.map((d) => d.numero)]);
  const age = (d: DriverDef) => ageDriver(d, y, rng, 1, inp.perfByDriver?.[d.abrev] ?? 0);
  const agePool = (d: DriverDef) => ageDriver(d, y, rng, 0.75, 0, d.serie === "F2" || d.debut === undefined ? 84 : undefined);

  // 1. un año más para todos (los jóvenes F2/pool progresan al 75 % hacia su techo pre-F1)
  const teams = inp.base.map((t) => ({ t, seats: t.pilotos.map(age) as (DriverDef | null)[] }));
  let pool = inp.pool.map(agePool);
  const mineAged = inp.mine.map((m) => ({ ...m, d: age(m.d) }));

  // 1a. Apadrinamiento y bajas en la academia del jugador (antes de que la IA elija)
  const myTeamId = inp.playerTeamId ?? "_mios";
  if (inp.academyDrop?.length) {
    const dropSet = new Set(inp.academyDrop);
    pool = pool.map((d) => (dropSet.has(d.abrev) && d.academia === myTeamId ? { ...d, academia: undefined } : d));
  }
  if (inp.academySponsors?.length) {
    const spSet = new Set(inp.academySponsors);
    pool = pool.map((d) => {
      if (!spSet.has(d.abrev) || d.academia) return d;
      news.push(`🎓 Tu academia ficha a ${d.nombre} (${ageOf(d, y)} años).`);
      return { ...d, academia: myTeamId };
    });
  }

  // 1b. Mini-temporada anual de F2: corona al campeón (impulso +1 en ritmo y regularidad) y rota veteranos de F2
  const f2Contenders = pool.filter((d) => d.serie === "F2" || (d.debut === undefined && ageOf(d, y) <= 24));
  if (f2Contenders.length >= 4) {
    const rankedF2 = f2Contenders
      .map((d) => ({ d, pts: rating(d) + rng.gauss(0, 2.2) }))
      .sort((a, b) => b.pts - a.pts);
    const champ = rankedF2[0].d;
    const pot = potentialOf(champ, y);
    const boosted: DriverDef = {
      ...champ,
      ritmo: Math.min(85, Math.max(champ.ritmo, pot), champ.ritmo + 1),
      regularidad: Math.min(99, champ.regularidad + 1),
    };
    pool = pool.map((d) => (d === champ ? boosted : d));
    const acadTeam = champ.academia ? inp.base.find((t) => t.id === champ.academia)?.nombre ?? (champ.academia === myTeamId ? "tu academia" : undefined) : undefined;
    news.push(`🏆 ${champ.nombre} gana la F2${acadTeam ? ` (${acadTeam === "tu academia" ? "tu academia" : `academia ${acadTeam}`})` : ""} y llama a la puerta de la F1.`);
  }
  pool = pool.filter((d) => !(d.serie === "F2" && d.debut === undefined && ageOf(d, y) > 25 && d.academia !== myTeamId));

  // 1c. tus fichajes van primero: de los libres, o de otro equipo pagando cláusula + prima (academia propia/socia: prima 0)
  const mine: DriverDef[] = [];
  for (const m of mineAged) {
    // retirada también para tus pilotos (si superan MAX_AGE o por probabilidad desde los 35 años)
    if (m.keep && (ageOf(m.d, y) > MAX_AGE || (ageOf(m.d, y) >= 35 && rng.chance(retireChance(m.d, y))))) {
      const pick = pool.slice().sort((a, b) => rating(b) - rating(a))[0];
      if (pick) {
        news.push(`🏁 ${m.d.nombre} se retira a los ${ageOf(m.d, y)} años; en su lugar llega ${pick.nombre}.`);
        pool = pool.filter((d) => d !== pick);
        sign(pick);
        mine.push(pick);
        continue;
      }
    }
    if (m.keep) {
      if ((contracts[m.d.abrev] ?? y) < y) sign(m.d);
      mine.push(m.d);
      continue;
    }
    const out = clauseFor(salaries[m.d.abrev] ?? salaryFor(m.d), contracts[m.d.abrev] ?? y - 1, y);
    cost += out;
    pool.push(m.d);
    let pick = pool.find((d) => d.abrev === m.sign && d !== m.d);
    let from = "";
    let pickedFromTeam: string | null = null;
    if (!pick) {
      for (const x of teams) x.seats.forEach((d, j) => {
        if (pick || !d || d.abrev !== m.sign) return;
        pick = d;
        x.seats[j] = null;
        from = x.t.nombre;
        pickedFromTeam = x.t.id;
      });
    }
    pick ??= pool.slice().sort((a, b) => rating(b) - rating(a)).find((d) => d !== m.d)!;
    const mult = inp.clauseFactor?.[pick.nombre] ?? 1;
    const sc = signingCost({
      driver: pick,
      targetTeamId: myTeamId,
      currentTeamId: pickedFromTeam,
      salary: salaries[pick.abrev] ?? salaryFor(pick),
      contractUntil: contracts[pick.abrev] ?? y - 1,
      year: y,
      clauseMult: mult,
    });
    cost += sc.total;
    if (pickedFromTeam) {
      const parts: string[] = [];
      if (sc.clause) parts.push(`cláusula de ${sc.clause} M${mult < 1 ? ", rebajada" : ""}`);
      if (sc.fee) parts.push(`prima de ${sc.fee} M`);
      if (sc.academyFee) parts.push(`academia ${sc.academyFee} M`);
      if (parts.length) from += ` (${parts.join(" + ")})`;
    } else if (sc.fee || sc.academyFee) {
      const parts: string[] = [];
      if (sc.fee) parts.push(`prima de ${sc.fee} M`);
      if (sc.academyFee) parts.push(`academia ${sc.academyFee} M`);
      from = `agente libre (${parts.join(" + ")})`;
    }
    pool = pool.filter((d) => d !== pick);
    sign(pick);
    news.push(`✍️ Fichas a ${pick.nombre}${from ? ` de ${from}` : ""} en lugar de ${m.d.nombre}${out ? ` (romper su contrato cuesta ${out} M)` : ""}.`);
    mine.push(pick);
  }
  // 2. retiradas (los de la IA; los tuyos, si se retiran, también: lo dice la noticia)
  for (const x of teams) x.seats = x.seats.map((d) => {
    if (d && rng.chance(retireChance(d, y))) { news.push(`🏁 ${d.nombre} se retira a los ${ageOf(d, y)} años (${x.t.nombre}).`); return null; }
    return d;
  });
  pool = pool.filter((d) => !(ageOf(d, y) > 36 || rng.chance(retireChance(d, y) * 0.8)));

  // 3. contratos que acaban: el equipo renueva si le sirve; si no, queda libre
  const order = teams.slice().sort((a, b) => carLevel(b.t) - carLevel(a.t));
  const want = (x: (typeof teams)[number]) => 88 - (order.indexOf(x) / Math.max(1, order.length - 1)) * 8;
  const released = new Map<string, string>(); // a quién ha soltado cada equipo (no lo vuelve a fichar)
  const free = new Set<string>(); // los que acababan contrato este año (pueden irse a un equipo mejor)
  for (const x of teams) x.seats = x.seats.map((d) => {
    if (!d || (contracts[d.abrev] ?? y) >= y) return d;
    free.add(d.abrev);
    if (rating(d) >= want(x) - 1.5 - rng.range(0, 2)) {
      sign(d);
      return d;
    }
    news.push(`🔚 ${x.t.nombre} no renueva a ${d.nombre}.`);
    released.set(d.abrev, x.t.id);
    pool.push(d);
    return null;
  });
  // traspasos: un equipo mejor con un asiento libre se lleva al mejor de los que acababan contrato en uno peor
  for (let i = 0; i < order.length; i++) {
    const x = order[i];
    for (let k = 0; k < x.seats.length; k++) {
      if (x.seats[k]) continue;
      const cands = order.slice(i + 1).flatMap((o) => o.seats.map((d, j) => ({ o, d, j }))).filter((c) => c.d && free.has(c.d.abrev) && rating(c.d) >= want(x) - 1);
      cands.sort((a, b) => {
        const sa = rating(a.d!) + (academyAffinity(a.d!, x.t.id) === "propia" ? 4 : academyAffinity(a.d!, x.t.id) === "socia" ? 2.5 : 0);
        const sb = rating(b.d!) + (academyAffinity(b.d!, x.t.id) === "propia" ? 4 : academyAffinity(b.d!, x.t.id) === "socia" ? 2.5 : 0);
        return sb - sa;
      });
      const c = cands[0];
      if (!c || !rng.chance(0.65)) continue;
      x.seats[k] = c.d;
      c.o.seats[c.j] = null;
      free.delete(c.d!.abrev);
      sign(c.d!);
      news.push(`🔁 ${c.d!.nombre} deja ${c.o.t.nombre} y se va a ${x.t.nombre}.`);
    }
  }

  // poaching con contrato para equipos top-3 si siguen con hueco y no hay estrella/joya en el pool
  for (let i = 0; i < Math.min(3, order.length); i++) {
    const x = order[i];
    for (let k = 0; k < x.seats.length; k++) {
      if (x.seats[k]) continue;
      const goodInPool = pool.some((p) => rating(p) >= want(x) - 1.5 || (p.academia === x.t.id && potentialOf(p, y) >= 90));
      if (goodInPool || !rng.chance(0.65)) continue;
      const poach = order
        .slice(Math.max(i + 1, 4))
        .flatMap((o) => o.seats.map((d, j) => ({ o, d, j })))
        .filter((c) => c.d && rating(c.d) >= want(x) - 1.5 && ageOf(c.d, y) <= 33)
        .sort((a, b) => {
          const affA = academyAffinity(a.d!, x.t.id);
          const affB = academyAffinity(b.d!, x.t.id);
          const sa = rating(a.d!) + (affA === "propia" ? 5 : affA === "socia" ? 3.5 : 0) + (potentialOf(a.d!, y) >= 90 ? 1.5 : 0);
          const sb = rating(b.d!) + (affB === "propia" ? 5 : affB === "socia" ? 3.5 : 0) + (potentialOf(b.d!, y) >= 90 ? 1.5 : 0);
          return sb - sa;
        })[0];
      if (!poach) continue;
      x.seats[k] = poach.d;
      poach.o.seats[poach.j] = null;
      sign(poach.d!);
      news.push(`💰 ${x.t.nombre} paga la cláusula de ${poach.d!.nombre} (${poach.o.t.nombre}).`);
    }
  }

  // 5. asientos libres: criterio por nivel de equipo (top/medio/modesto), academia y potencial.
  // Cada año llegan a la F2 unos cuantos jóvenes nuevos (inventados) con potencial y posible academia.
  const acadTeamIds = teams.map((x) => x.t.id);
  for (let k = 0; k < 4; k++) pool.push(f2Newcomer(y, rng, used, numbers, acadTeamIds));
  const aiCandidateScore = (d: DriverDef, teamId: string, tier: number) => {
    const r = rating(d);
    const pot = potentialOf(d, y);
    const age = ageOf(d, y);
    const aff = academyAffinity(d, teamId);
    let score = 0;
    if (tier <= 0.35) {
      // Equipos top: calidad inmediata, joyas de academia/alto potencial y evitan veteranos en declive
      score = r + (aff === "propia" ? 4.5 : aff === "socia" ? 3.0 : 0) + (pot >= 90 && age <= 24 ? 3.5 : 0);
      if (age >= 34 && r < 88) score -= 8;
    } else if (tier <= 0.7) {
      // Zona media: equilibrio entre rendimiento actual y potencial
      score = 0.75 * r + 0.25 * pot + (aff === "propia" ? 3.0 : aff === "socia" ? 2.0 : 0);
    } else {
      // Modestos: priorizan jóvenes F2, academia propia/socia y proyección
      score = 0.65 * r + 0.35 * pot + (aff === "propia" ? 4.0 : aff === "socia" ? 3.0 : 0) + (age <= 23 ? 2.5 : 0);
    }
    return score + rng.gauss(0, 0.6);
  };
  for (let idx = 0; idx < order.length; idx++) {
    const x = order[idx];
    const tier = idx / Math.max(1, order.length - 1);
    x.seats = x.seats.map((d) => {
      if (d) return d;
      const poolScore = new Map(pool.map((p) => [p.abrev, aiCandidateScore(p, x.t.id, tier)]));
      pool.sort((a, b) => poolScore.get(b.abrev)! - poolScore.get(a.abrev)!);
      let pick = pool.find((p) => released.get(p.abrev) !== x.t.id);
      if (!pick) {
        const r = rookie(y, rng, used, numbers);
        pool.push(r);
        pick = r;
      }
      pool = pool.filter((p) => p !== pick);
      sign(pick);
      const isRookie = pick.debut === y || pick.debut === undefined;
      const acadTag = pick.academia === x.t.id ? " (su academia)" : ACADEMY_PARTNERS[x.t.id]?.includes(pick.academia ?? "") ? " (equipo socio)" : "";
      news.push(isRookie ? `🆕 ${x.t.nombre} sube a ${pick.nombre}, novato de ${ageOf(pick, y)} años${acadTag}.` : `✍️ ${x.t.nombre} ficha a ${pick.nombre}${acadTag}.`);
      return pick;
    });
  }
  // el grupo de libres no crece sin fin: se quedan los 40 mejores (priorizando jóvenes F2 y pilotos de academia)
  pool = pool.sort((a, b) => {
    const ba = rating(a) + (ageOf(a, y) <= 21 ? 3 : 0) + (a.academia ? 1.5 : 0) + Math.max(0, potentialOf(a, y) - 86) * 0.5;
    const bb = rating(b) + (ageOf(b, y) <= 21 ? 3 : 0) + (b.academia ? 1.5 : 0) + Math.max(0, potentialOf(b, y) - 86) * 0.5;
    return bb - ba;
  }).slice(0, 40);

  // 6. coches de la IA: 100 % vía desarrollo de invierno (conservan TODO lo ganado en el año + mejoras invernales
  //    con ATR, rendimientos decrecientes del reglamento y concesiones ADUO de motor; cero reseteos ni CAR_CARRY).
  const finals = new Map(inp.final.map((t) => [t.id, t]));
  const topLevel = Math.max(...inp.final.map(carLevel));
  const topPot = Math.max(...inp.final.map((t) => t.potencia));

  // Evolución invernal de unidad de potencia compartida por motorista (con concesiones FIA ADUO Nivel 1 y 2)
  const puWinter = new Map<string, number>();
  const motors = [...new Set(inp.final.map((t) => t.motor))];
  for (const m of motors) {
    const mPow = Math.max(...inp.final.filter((t) => t.motor === m).map((t) => t.potencia));
    const aduoK = aduoMult(mPow, topPot, true);
    const roll = clamp(rng.gauss(1.0, 0.22), 0.55, 1.45);
    // Recuperación extra de banco/arquitectura cuando el déficit de motor es severo (> 1,5 puntos)
    const catchUpPu = Math.max(0, topPot - mPow - 1.5) * 0.14;
    puWinter.set(m, (0.16 * aduoK + catchUpPu) * roll);
  }

  const base = teams.map(({ t, seats }) => {
    const f = finals.get(t.id) ?? t;
    const cv0: [number, number, number] = f.curvas ? [f.curvas[0], f.curvas[1], f.curvas[2]] : [0, 0, 0];
    const atr = inp.atrByTeam?.[t.id] ?? 95;
    const atrK = atrMult(atr);
    const cuK = catchUpMult(carLevel(f), topLevel);
    const rawConcept = winterConcept(rng);
    // 2027 es una corrección técnica del reglamento 2026 (evolución, no reset): varianza de concepto moderada
    const concept = y === 2027 ? 1 + (rawConcept - 1) * 0.55 : rawConcept;
    const winterAero = conDineroK(WINTER_STEP * winterTilt(atrK, cuK) * concept, inp.dineroK?.[t.id]);
    if (concept >= 1.6) news.push(`📈 ${t.nombre} acierta de lleno con el coche nuevo.`);
    else if (concept < 0) news.push(`📉 El coche nuevo de ${t.nombre} no funciona: va algo peor que el del año pasado.`);

    // Recorte base del reglamento aerodinámico 2027 (suelo/bib y alerón trasero) antes de aplicar el desarrollo invernal
    const regCut: [number, number, number] = y === 2027 ? REG_2027_AERO_CUT : [0, 0, 0];

    // La IA concentra sus horas de túnel invernal parcialmente en sus debilidades de curva/recta
    const w0 = clamp(0.25 - cv0[0] * 0.25, 0.10, 0.45);
    const w1 = clamp(0.25 - cv0[1] * 0.25, 0.10, 0.45);
    const w2 = clamp(0.25 - cv0[2] * 0.25, 0.10, 0.45);
    const w3 = clamp(0.25 + f.resistencia * 0.12, 0.10, 0.40);
    const ws = w0 + w1 + w2 + w3;
    const sp = [w0 / ws, w1 / ws, w2 / ws, w3 / ws];
    const cvNew: [number, number, number] = [
      cv0[0] + regCut[0] + 3 * winterAero * sp[0],
      cv0[1] + regCut[1] + 3 * winterAero * sp[1],
      cv0[2] + regCut[2] + 3 * winterAero * sp[2],
    ];
    // Re-centrar media de curvas dentro de agarre (conservación exacta: agarre + curvas[i] idéntico)
    const cMean = (cvNew[0] + cvNew[1] + cvNew[2]) / 3;
    const agarre = f.agarre + cMean;
    const curvas: [number, number, number] = [
      Math.round((cvNew[0] - cMean) * 100) / 100,
      Math.round((cvNew[1] - cMean) * 100) / 100,
      Math.round((cvNew[2] - cMean) * 100) / 100,
    ];
    const resistencia = Math.round(clamp(f.resistencia - winterAero * sp[3] * DRAG_PER_GRIP, -DRAG_CLAMP, DRAG_CLAMP) * 100) / 100;

    // Motor invernal (100 % oficial, 75 % cliente); en 2027 la parte ICE y la ERS evolucionan en paralelo
    const puGain = (puWinter.get(f.motor) ?? 0) * (isWorks(f) ? 1 : 0.75);
    const potencia = f.potencia + puGain;
    const potenciaErs = f.potenciaErs !== undefined ? Math.round((f.potenciaErs + puGain * 0.9) * 100) / 100 : undefined;

    // Fiabilidad invernal: conserva mejoras del año + maduración en fábrica (sin resetear nunca)
    const fiabCut = Math.max(0, f.fiabilidad - 0.88) * clamp(rng.gauss(0.28, 0.08), 0.10, 0.48);
    const fiabilidad = Math.round(Math.max(0.88, f.fiabilidad - fiabCut) * 100) / 100;

    // Gestión energética ERS en tanda larga (mejora con el trabajo de unidad de potencia + refrigeración)
    const en0 = f.energia ?? 1;
    const enCut = en0 > 0.94 ? Math.min(en0 - 0.94, Math.max(0.005, puGain * 0.14 + winterAero * 0.04) * clamp(rng.gauss(1.0, 0.2), 0.5, 1.5)) : 0;
    const energia = Math.round(Math.max(0.94, en0 - enCut) * 1000) / 1000;

    // Estabilidad aerodinámica en aire sucio y desgaste de neumáticos (mejoran con desarrollo de chasis)
    const da0 = (f.aireSucio ?? 1) - (y === 2027 ? REG_2027_DIRTY_RELIEF : 0);
    const daCut = da0 > 0.92 ? Math.min(da0 - 0.92, winterAero * 0.08 * clamp(rng.gauss(1.0, 0.2), 0.5, 1.5)) : 0;
    const aireSucio = Math.round(Math.max(0.92, da0 - daCut) * 1000) / 1000;
    const dgCut = f.desgaste > 0.95 ? Math.min(f.desgaste - 0.95, winterAero * 0.03 * clamp(rng.gauss(1.0, 0.2), 0.5, 1.5)) : 0;
    const desgaste = Math.round(Math.max(0.95, f.desgaste - dgCut) * 1000) / 1000;

    const { ritmoCarrera: _oldRc, ...rest } = f;
    return {
      ...rest,
      pilotos: seats as DriverDef[],
      agarre: Math.round(agarre * 100) / 100,
      potencia: Math.round(potencia * 100) / 100,
      ...(potenciaErs !== undefined ? { potenciaErs } : {}),
      resistencia,
      fiabilidad,
      desgaste,
      energia,
      aireSucio,
      curvas,
    };
  });
  // salarios solo de los que tienen equipo
  for (const k of Object.keys(salaries)) if (!base.some((t) => t.pilotos.some((d) => d.abrev === k)) && !mine.some((d) => d.abrev === k)) delete salaries[k];
  return { base, mine, pool, contracts, salaries, news, cost: Math.round(cost * 10) / 10 };
}

/**
 * Desarrollo invernal del coche del jugador (mismas reglas orgánicas que la IA: conserva el 100 % de las mejoras
 * del año anterior y suma el trabajo invernal elegido por el jugador en túnel de viento y fábrica).
 */
export function developPlayerWinter(
  myFin: TeamDef,
  allFinals: TeamDef[],
  atr: number,
  plan: WinterPlan,
  seed: number,
  year: number,
  devK = 1,
  dinero?: { k: number; futuro: number },
): { team: TeamDef; summary: { aero: number; motor: number; fiabCut: number; energiaCut: number; aireSucioCut: number; concept: number } } {
  const rng = new Rng(((seed * 53) ^ (year * 1997) ^ 0x71e3) >>> 0);
  const topLevel = Math.max(...allFinals.map(carLevel));
  const topPot = Math.max(...allFinals.map((t) => t.potencia));
  const atrK = atrMult(atr);
  const cuK = catchUpMult(carLevel(myFin), topLevel);
  const rawFocus = plan.factoryFocus.map((x) => Math.pow(Math.max(0, x), 0.85));
  const fSum = rawFocus.reduce((a, b) => a + b, 0) || 1;
  const [fChassis, fMotor, fFiab] = rawFocus.map((x) => x / fSum);
  const spSum = plan.aeroSplit.reduce((a, b) => a + b, 0) || 1;
  const sp = plan.aeroSplit.map((x) => x / spSum);

  // 1. Aero invernal (túnel de viento + enfoque de chasis en fábrica)
  const rawConcept = winterConcept(rng);
  const concept = year === 2027 ? 1 + (rawConcept - 1) * 0.55 : rawConcept;
  const regCut: [number, number, number] = year === 2027 ? REG_2027_AERO_CUT : [0, 0, 0];
  const chassisMult = 0.80 + 0.45 * fChassis;
  const winterAero = conDineroK(WINTER_STEP * winterTilt(atrK, cuK) * devK * chassisMult * concept, dinero?.k) + (dinero?.futuro ?? 0);
  const cv0: [number, number, number] = myFin.curvas ? [myFin.curvas[0], myFin.curvas[1], myFin.curvas[2]] : [0, 0, 0];
  const cvNew: [number, number, number] = [
    cv0[0] + regCut[0] + 3 * winterAero * sp[0],
    cv0[1] + regCut[1] + 3 * winterAero * sp[1],
    cv0[2] + regCut[2] + 3 * winterAero * sp[2],
  ];
  const cMean = (cvNew[0] + cvNew[1] + cvNew[2]) / 3;
  const agarre = Math.round((myFin.agarre + cMean) * 100) / 100;
  const curvas: [number, number, number] = [
    Math.round((cvNew[0] - cMean) * 100) / 100,
    Math.round((cvNew[1] - cMean) * 100) / 100,
    Math.round((cvNew[2] - cMean) * 100) / 100,
  ];
  const resistencia = Math.round(clamp(myFin.resistencia - winterAero * sp[3] * DRAG_PER_GRIP, -DRAG_CLAMP, DRAG_CLAMP) * 100) / 100;

  // 2. Unidad de potencia invernal (con concesiones ADUO Nivel 1/2 si el motor va rezagado) + gestión energética ERS en carrera
  const works = isWorks(myFin);
  const aduoK = aduoMult(myFin.potencia, topPot, works);
  const motorRoll = clamp(rng.gauss(1.0, 0.12), 0.75, 1.28);
  const motorBase = works ? 0.18 : 0.11;
  const catchUpPu = Math.max(0, topPot - myFin.potencia - 1.5) * (works ? 0.14 : 0.09);
  const motorGain = (motorBase * aduoK + catchUpPu) * (0.50 + 1.45 * fMotor) * devK * motorRoll;
  const potencia = Math.round((myFin.potencia + motorGain) * 100) / 100;
  const potenciaErs = myFin.potenciaErs !== undefined ? Math.round((myFin.potenciaErs + motorGain * 0.9) * 100) / 100 : undefined;

  const en0 = myFin.energia ?? 1;
  const energiaCut = en0 > 0.94 ? Math.min(en0 - 0.94, (motorGain * 0.16 + winterAero * 0.04) * (0.7 + 0.7 * fMotor)) : 0;
  const energia = Math.round(Math.max(0.94, en0 - energiaCut) * 1000) / 1000;

  // 3. Fiabilidad invernal (sin resetear; cuanto más frágil, más margen al invertir enfoque)
  const fiabRoll = clamp(rng.gauss(1.0, 0.10), 0.80, 1.22);
  const fiabCut = Math.max(0, myFin.fiabilidad - 0.88) * clamp(0.14 + 0.65 * fFiab, 0.12, 0.60) * fiabRoll;
  const fiabilidad = Math.round(Math.max(0.88, myFin.fiabilidad - fiabCut) * 100) / 100;

  // 4. Estabilidad en aire sucio y desgaste de neumáticos (mejoran con el trabajo de chasis en tandas largas)
  const da0 = (myFin.aireSucio ?? 1) - (year === 2027 ? REG_2027_DIRTY_RELIEF : 0);
  const aireSucioCut = da0 > 0.92 ? Math.min(da0 - 0.92, winterAero * (0.06 + 0.12 * fChassis)) : 0;
  const aireSucio = Math.round(Math.max(0.92, da0 - aireSucioCut) * 1000) / 1000;
  const dgCut = myFin.desgaste > 0.95 ? Math.min(myFin.desgaste - 0.95, winterAero * (0.02 + 0.05 * fChassis)) : 0;
  const desgaste = Math.round(Math.max(0.95, myFin.desgaste - dgCut) * 1000) / 1000;

  const { ritmoCarrera: _oldRc, ...rest } = myFin;
  return {
    team: { ...rest, agarre, potencia, ...(potenciaErs !== undefined ? { potenciaErs } : {}), resistencia, fiabilidad, desgaste, energia, aireSucio, curvas },
    summary: { aero: winterAero, motor: motorGain, fiabCut, energiaCut, aireSucioCut, concept },
  };
}

/**
 * Directiva FIA uniforme de cambio de año: desplaza la escala de toda la parrilla en la misma cantidad exacta
 * para mantener los tiempos por vuelta realistas a lo largo de 5-10 temporadas SIN alterar ni una milésima
 * las diferencias entre equipos.
 */
export function normalizeGridScale(teams: TeamDef[], refMeanAgarre: number, refMeanPotencia: number, refMeanResistencia = 0): TeamDef[] {
  if (!teams.length) return teams;
  const mAg = teams.reduce((a, t) => a + t.agarre, 0) / teams.length;
  const mPot = teams.reduce((a, t) => a + t.potencia, 0) / teams.length;
  const mRes = teams.reduce((a, t) => a + t.resistencia, 0) / teams.length;
  // Solo recortar si la media global sube por encima de la referencia + 0,25 (los coches pueden evolucionar algo, sin dispararse)
  const dAg = mAg > refMeanAgarre + 0.25 ? mAg - (refMeanAgarre + 0.15) : 0;
  const dPot = mPot > refMeanPotencia + 0.25 ? mPot - (refMeanPotencia + 0.15) : 0;
  // Re-centrar también la resistencia (drag) si la media se hunde por debajo de referencia - 1,5
  const dRes = mRes < refMeanResistencia - 1.5 ? (refMeanResistencia - 0.5) - mRes : 0;
  if (!dAg && !dPot && !dRes) return teams;
  return teams.map((t) => ({
    ...t,
    agarre: Math.round((t.agarre - dAg) * 100) / 100,
    potencia: Math.round((t.potencia - dPot) * 100) / 100,
    resistencia: dRes ? Math.round(clamp(t.resistencia + dRes, -DRAG_CLAMP, DRAG_CLAMP) * 100) / 100 : t.resistencia,
    ...(t.potenciaErs !== undefined ? { potenciaErs: Math.round((t.potenciaErs - dPot) * 100) / 100 } : {}),
  }));
}


// ------------------------------------------------------------------ a mitad de temporada
/** Un asiento en la carrera que acaba de terminar. */
export interface SeatNow { seat: number; d: DriverDef; teamId: string; team: string; player: boolean; mate: number }

export interface MidSeasonInput {
  next: number; // índice de la próxima ronda (los cambios valen desde ella)
  rounds: number; // carreras de la temporada
  year: number;
  seed: number;
  seats: SeatNow[];
  /** Resultado de la carrera que acaba de terminar (por asiento) y puntos de cada asiento en la temporada. */
  race: { seat: number; status: string; reason?: string }[];
  points: Map<number, number>;
  /** Pilotos sin equipo; los reservas de cada equipo (por id de equipo), que son los primeros en sustituir. */
  pool: DriverDef[];
  reserves: Record<string, string[]>;
  /** Cambios que ya ha habido esta temporada. */
  swaps: SeatSwap[];
}

/**
 * Cambios de piloto tras una carrera: un accidente fuerte puede dejar a un piloto lesionado unas carreras (le sustituye
 * el reserva del equipo o el mejor libre, y vuelve después); y pasado un tercio de la temporada, un equipo de la IA
 * puede destituir al piloto que no rinde (muy por detrás de su compañero) por uno mejor de los libres o de la F2.
 */
export function midSeason(inp: MidSeasonInput): { swaps: SeatSwap[]; pool: DriverDef[]; news: string[] } {
  const rng = new Rng((inp.seed * 131 + inp.next * 7919 + inp.year) >>> 0);
  const swaps: SeatSwap[] = [];
  const news: string[] = [];
  let pool = [...inp.pool];
  if (inp.next >= inp.rounds) return { swaps, pool, news };
  const busy = new Set(inp.swaps.filter((x) => x.round >= inp.next).map((x) => x.seat)); // ya con un cambio pendiente
  const take = (teamId: string, better = 0): DriverDef | undefined => {
    const res = inp.reserves[teamId]?.map((a) => pool.find((d) => d.abrev === a)).find((d) => d);
    const pick = better ? pool.filter((d) => rating(d) > better).sort((a, b) => rating(b) - rating(a))[0] : res ?? pool.slice().sort((a, b) => rating(b) - rating(a))[0];
    if (pick) pool = pool.filter((d) => d !== pick);
    return pick;
  };
  // lesiones
  for (const r of inp.race) {
    const st = inp.seats.find((x) => x.seat === r.seat);
    if (!st || busy.has(r.seat) || r.status !== "out" || !/^accidente/.test(r.reason ?? "") || !rng.chance(0.15)) continue;
    const sub = take(st.teamId);
    if (!sub) continue;
    const n = rng.int(1, 3);
    swaps.push({ round: inp.next, seat: r.seat, in: sub, out: st.d, why: `lesión de ${st.d.nombre}` });
    if (inp.next + n < inp.rounds) swaps.push({ round: inp.next + n, seat: r.seat, in: st.d, out: sub, why: `vuelve ${st.d.nombre}` });
    busy.add(r.seat);
    news.push(`🚑 ${st.d.nombre} (${st.team}) se ha lesionado en el accidente: se pierde ${n === 1 ? "la próxima carrera" : `las ${n} próximas carreras`}. Le sustituye ${sub.nombre}.`);
  }
  // destituciones (solo equipos de la IA, una por equipo y temporada)
  if (inp.next >= inp.rounds / 3) {
    for (const st of inp.seats) {
      if (st.player || busy.has(st.seat) || busy.has(st.mate)) continue;
      if (inp.swaps.some((x) => x.why.startsWith("destitu") && inp.seats.find((y) => y.seat === x.seat)?.teamId === st.teamId)) continue;
      const mine = inp.points.get(st.seat) ?? 0, mate = inp.points.get(st.mate) ?? 0;
      const mateD = inp.seats.find((x) => x.seat === st.mate)?.d;
      if (!mateD || mate < 10 || mine > mate * 0.25 || rating(st.d) > rating(mateD) - 3 || !rng.chance(0.1)) continue;
      const sub = take(st.teamId, rating(st.d));
      if (!sub) continue;
      swaps.push({ round: inp.next, seat: st.seat, in: sub, out: st.d, why: "destituido" });
      pool.push(st.d);
      busy.add(st.seat);
      news.push(`🔄 ${st.team} destituye a ${st.d.nombre} (${mine} puntos frente a ${mate} de su compañero) y sube a ${sub.nombre}${sub.serie ? ` desde la ${sub.serie}` : ""}.`);
    }
  }
  return { swaps, pool, news };
}
