// Crónica del gran premio y de la temporada (PLAN-PADDOCK-GP.md, fase 2). Pura y determinista.
//
// Da a cada escena y a cada encuentro del paddock algo concreto de lo que hablar:
//  - Hechos de sesión: lo que pasó en cada sesión que se cierra (`hechosDeSesion`, desde `Weekend.finish`): la tanda
//    larga que gastó más que la media, las décimas entre compañeros, el eliminado en Q1, la parada lenta, el abandono,
//    la remontada... Se guardan en `WeekendState.hechos`, por sesión.
//  - Hilos de temporada: historias que duran varias carreras (`actualizarCronica`, tras cada carrera): piques, contratos
//    que vencen, promesas, piezas que no llegan o no rinden, rachas, el GP de casa de un piloto, la primera victoria.
//    Salen de lo que ya guarda la temporada (rivalidades, contratos, promesas, desarrollo y resultados); aquí se
//    conserva cuándo empezó cada una, cómo de fuerte es y su última novedad. En `SeasonState.cronica`.
//  - Circuito y GP: el carácter de cada sitio (`rasgosCircuito`), de sus datos y de data/cronica-circuitos.json.
//  - Mundo de fuera: lo que hacen los demás (`mundoDeFuera`): quién gana, sanciones de parrilla, mejoras, fichajes.
//
// Los textos son en tercera persona y neutros (para depurar y para scripts/cronica.ts): las voces de cada personaje
// las ponen las escenas a partir de los campos de cada hecho o hilo.
import { llegadas } from "./development";
import circuitosJson from "../../data/cronica-circuitos.json";
import type { ResultRow, RaceEvent, Session, SessionKind } from "./session";
import type { SeasonState } from "./season";
import type { SeatAt } from "./hitos";
import type { Compound } from "./tyres";
import { MORAL_QUIERE_IRSE, moralOf, rivalryOf } from "./morale";

// ------------------------------------------------------------------------------------------------ tipos
export type TipoHecho =
  | "tanda_larga" | "companero" | "eliminado" | "pole" | "molestado"
  | "victoria" | "podio" | "puntos" | "fuera_puntos" | "remontada" | "perdida" | "abandono" | "sancion"
  | "parada_lenta" | "toque" | "pole_rival" | "ganador_rival";

export interface Hecho {
  tipo: TipoHecho;
  sesion: SessionKind;
  /** El protagonista (nombre completo). */
  piloto?: string;
  /** El otro implicado: el compañero al que batió, con quién se tocó, quién le estorbó. */
  otro?: string;
  equipo?: string;
  /** La cifra del hecho: décimas, puestos, segundos, posición, desgaste por vuelta. */
  n?: number;
  /** La referencia con la que se compara `n` (p. ej. el desgaste medio de la parrilla). */
  ref?: number;
  c?: Compound;
  /** Vueltas de la tanda larga. */
  vueltas?: number;
  /** En qué parte de la clasificación cayó (Q1, Q2, SQ1...). */
  parte?: string;
  /** El porqué: la causa del abandono o el motivo de la sanción («avería (hidráulica)», «por los límites de pista»). */
  causa?: string;
  /** Implica a tu equipo. */
  mio: boolean;
  /** Lo que importa (0 a 1), para elegir de qué se habla. */
  peso: number;
  texto: string;
}

export type TipoHilo =
  | "pique_companeros" | "pique_rival" | "contrato" | "promesa" | "pieza_en_camino" | "pieza_no_rinde"
  | "racha_buena" | "racha_mala" | "gp_casa" | "primera_victoria" | "pique_jefe" | "quiere_irse";

export interface Hilo {
  id: string;
  tipo: TipoHilo;
  /** Ronda (índice) en la que empezó y, si se cerró, en la que acabó. */
  desde: number;
  hasta?: number;
  pilotos: string[];
  /** Cómo de vivo está (0 a 1). */
  intensidad: number;
  datos: Record<string, string | number>;
  /** La última novedad, en una frase. */
  ultimo: string;
  /** Fase 3: lo que has respondido cuando alguien te sacó el tema en el paddock (lo recuerdan en carreras siguientes). */
  respuestas?: RespuestaHilo[];
  /** Fase 3: cuánto has avivado (+) o calmado (−) el hilo con tus respuestas; se suma a su intensidad tras cada carrera. */
  ajuste?: number;
}

export interface RespuestaHilo { ronda: number; circuitoId?: string; quien: string; tono: string }

export interface RondaCronica { ronda: number; circuitoId: string; hechos: Hecho[] }
export interface CronicaState {
  hilos: Hilo[];
  /** Lo más destacado de cada gran premio ya corrido (los últimos 12): para recordarlo («en Monza…»). */
  rondas: RondaCronica[];
  /** Fase 3: el mundo de fuera tras la última carrera (para los encuentros del gran premio siguiente). */
  mundo?: { ronda: number; noticias: Noticia[] };
}

const apellido = (n?: string) => (n ? n.split(" ").slice(1).join(" ") || n : "");
const f1 = (x: number) => x.toFixed(1).replace(".", ",");
const f3 = (x: number) => x.toFixed(3).replace(".", ",");
const NOMBRE_C: Record<Compound, string> = { S: "blando", M: "medio", H: "duro", I: "intermedio", W: "de lluvia" };
const SES: Record<SessionKind, string> = { TEST: "el test", FP1: "los Libres 1", FP2: "los Libres 2", FP3: "los Libres 3", SQ: "la clasificación sprint", Q: "la clasificación", SPRINT: "la sprint", RACE: "la carrera" };

// ------------------------------------------------------------------------------------------------ hechos de sesión
/** Diferencia de desgaste (s/vuelta) con la media para que una tanda larga sea noticia. */
const DEG_NOTICIA = 0.025;

/** Lo que pasó en una sesión que se acaba de cerrar. Tus pilotos, y de los demás solo lo gordo (pole y ganador). */
export function hechosDeSesion(sess: Session, playerTeam: string): Hecho[] {
  const k = sess.kind;
  const out: Hecho[] = [];
  const car = (id: number) => sess.cars.find((c) => c.id === id);
  const mine = sess.cars.filter((c) => c.team.id === playerTeam);
  const isMine = (id?: number) => id !== undefined && car(id)?.team.id === playerTeam;
  const nom = (id?: number) => (id === undefined ? undefined : car(id)?.d.nombre);
  const ev = (code: RaceEvent["code"]) => sess.events.filter((e) => e.code === code);
  const res = sess.results();
  const add = (h: Omit<Hecho, "sesion">) => out.push({ ...h, sesion: k });

  if (k === "FP1" || k === "FP2" || k === "FP3" || k === "TEST") {
    // tandas largas: el desgaste de las tuyas frente a la media de la parrilla con el mismo compuesto
    const secas = sess.longRuns.filter((r) => !r.wet && r.n >= 5);
    for (const r of secas) {
      const c = car(r.id);
      if (!c || c.team.id !== playerTeam) continue;
      const otras = secas.filter((x) => x.c === r.c && x.id !== r.id);
      if (otras.length < 3) continue;
      const media = otras.reduce((a, x) => a + x.deg, 0) / otras.length;
      const d = r.deg - media;
      if (Math.abs(d) < DEG_NOTICIA) continue;
      add({
        tipo: "tanda_larga", piloto: c.d.nombre, equipo: c.team.nombre, n: r.deg, ref: media, c: r.c, vueltas: r.n, mio: true,
        peso: Math.min(1, 0.4 + Math.abs(d) * 6),
        texto: `En ${SES[k]}, ${apellido(c.d.nombre)} perdió ${f3(r.deg)} s por vuelta con el ${NOMBRE_C[r.c]} en ${r.n} vueltas (la media, ${f3(media)} s): ${d > 0 ? "gasta más" : "cuida más"} que los demás.`,
      });
    }
  }

  if (k === "Q" || k === "SQ") {
    const valid = (r: ResultRow) => r.best > 0 && Number.isFinite(r.best);
    const p0 = res[0];
    if (p0) {
      const c = car(p0.id)!;
      if (c.team.id === playerTeam) add({ tipo: "pole", piloto: c.d.nombre, equipo: c.team.nombre, n: p0.best, mio: true, peso: 1, texto: `${apellido(c.d.nombre)} hace la pole${k === "SQ" ? " de la sprint" : ""}.` });
      else add({ tipo: "pole_rival", piloto: c.d.nombre, equipo: c.team.nombre, n: p0.best, mio: false, peso: 0.5, texto: `${c.d.nombre} (${c.team.nombre}) hace la pole${k === "SQ" ? " de la sprint" : ""}.` });
    }
    for (const r of res) {
      if (!isMine(r.id) || !r.part || r.part === "Q3" || r.part === "SQ3") continue;
      add({ tipo: "eliminado", piloto: nom(r.id), equipo: car(r.id)!.team.nombre, n: r.pos, parte: r.part, mio: true, peso: r.part.endsWith("1") ? 0.8 : 0.6, texto: `${apellido(nom(r.id))} cae en ${r.part} (P${r.pos}).` });
    }
    for (const e of ev("trafico")) {
      if (!isMine(e.carId)) continue;
      add({ tipo: "molestado", piloto: nom(e.carId), otro: nom(e.other), mio: true, peso: 0.6, texto: `${apellido(nom(e.other))} estorba a ${apellido(nom(e.carId))} en su vuelta rápida.` });
    }
    const [a, b] = mine.map((c) => res.find((r) => r.id === c.id)).filter((r): r is ResultRow => !!r && valid(r)).sort((x, y) => x.best - y.best);
    if (a && b && b.best > a.best) {
      const gap = b.best - a.best;
      add({ tipo: "companero", piloto: nom(a.id), otro: nom(b.id), n: gap, mio: true, peso: gap > 0.3 || gap < 0.05 ? 0.6 : 0.35, texto: `${apellido(nom(a.id))} le saca ${f3(gap)} s a ${apellido(nom(b.id))} en ${SES[k]}.` });
    }
  }

  if (k === "RACE" || k === "SPRINT") {
    const sprint = k === "SPRINT";
    const pts = sess.puestosConPuntos();
    const w = res[0];
    if (w && !isMine(w.id)) add({ tipo: "ganador_rival", piloto: nom(w.id), equipo: car(w.id)!.team.nombre, mio: false, peso: 0.5, texto: `${nom(w.id)} (${car(w.id)!.team.nombre}) gana ${SES[k]}.` });
    for (const c of mine) {
      const r = res.find((x) => x.id === c.id);
      if (!r) continue;
      const ap = apellido(c.d.nombre), eq = c.team.nombre;
      if (r.status === "out" || r.status === "dns" || r.status === "dsq") {
        add({ tipo: "abandono", piloto: c.d.nombre, equipo: eq, n: r.laps, causa: r.status === "dsq" ? "descalificado" : r.reason, mio: true, peso: 0.9, texto: `${ap} ${r.status === "dsq" ? "es descalificado" : "abandona"}${r.reason ? `: ${r.reason}` : ""} (vuelta ${r.laps}).` });
      } else if (r.pos === 1) add({ tipo: "victoria", piloto: c.d.nombre, equipo: eq, n: 1, mio: true, peso: 1, texto: `${ap} gana ${SES[k]}.` });
      else if (r.pos <= 3) add({ tipo: "podio", piloto: c.d.nombre, equipo: eq, n: r.pos, mio: true, peso: 0.85, texto: `${ap}, ${r.pos}.º: podio.` });
      else if (r.pos <= pts) add({ tipo: "puntos", piloto: c.d.nombre, equipo: eq, n: r.pos, mio: true, peso: 0.45, texto: `${ap} acaba ${r.pos}.º, en los puntos.` });
      else add({ tipo: "fuera_puntos", piloto: c.d.nombre, equipo: eq, n: r.pos, mio: true, peso: 0.4, texto: `${ap} acaba ${r.pos}.º, fuera de los puntos.` });
      if (r.grid && r.status === "fin") {
        const g = r.grid - r.pos;
        if (g >= 4) add({ tipo: "remontada", piloto: c.d.nombre, equipo: eq, n: g, ref: r.grid, mio: true, peso: Math.min(0.9, 0.4 + g * 0.06), texto: `${ap} remonta ${g} puestos (de ${r.grid}.º a ${r.pos}.º).` });
        else if (g <= -4) add({ tipo: "perdida", piloto: c.d.nombre, equipo: eq, n: -g, ref: r.grid, mio: true, peso: Math.min(0.85, 0.4 - g * 0.06), texto: `${ap} pierde ${-g} puestos (de ${r.grid}.º a ${r.pos}.º).` });
      }
    }
    for (const e of ev("sancion")) if (isMine(e.carId)) add({ tipo: "sancion", piloto: nom(e.carId), n: e.n, causa: e.motivo ? MOTIVO[e.motivo] : undefined, mio: true, peso: 0.7, texto: `${apellido(nom(e.carId))}: ${e.n} s de sanción${e.motivo ? ` (${MOTIVO[e.motivo]})` : ""}.` });
    for (const e of ev("parada")) if (isMine(e.carId) && (e.n ?? 0) > 4) add({ tipo: "parada_lenta", piloto: nom(e.carId), n: e.n, ref: e.lap, mio: true, peso: 0.7, texto: `Parada lenta de ${apellido(nom(e.carId))} en la vuelta ${e.lap}: ${f1(e.n!)} s de los mecánicos.` });
    for (const e of ev("toque")) {
      const a = isMine(e.carId), b = isMine(e.other);
      if (!a && !b) continue;
      const yo = a ? e.carId : e.other, el = a ? e.other : e.carId;
      add({ tipo: "toque", piloto: nom(yo), otro: nom(el), n: e.lap, mio: true, peso: a && b ? 0.95 : 0.6, texto: `Toque de ${apellido(nom(yo))} con ${apellido(nom(el))} en la vuelta ${e.lap}.` });
    }
    for (const e of ev("carambola")) if (isMine(e.carId)) {
      add({ tipo: "toque", piloto: nom(e.carId), otro: e.other !== undefined ? nom(e.other) : undefined, n: e.lap, mio: true, peso: 0.75, texto: `${apellido(nom(e.carId))} se vio arrastrado en una carambola en la vuelta 1.` });
    }
    for (const e of ev("pinchazoRestos")) if (isMine(e.carId) && e.kind === "incident") {
      add({ tipo: "toque", piloto: nom(e.carId), n: e.lap, mio: true, peso: 0.65, texto: `${apellido(nom(e.carId))} sufrió un pinchazo al pisar restos en la vuelta ${e.lap}.` });
    }
    for (const e of ev("negraNaranja")) if (isMine(e.carId)) {
      add({ tipo: "sancion", piloto: nom(e.carId), n: e.lap, causa: "por bandera negra y naranja (alerón peligroso)", mio: true, peso: 0.7, texto: `Bandera negra y naranja para ${apellido(nom(e.carId))} en la vuelta ${e.lap}: obligado a cambiar el morro.` });
    }
    // el duelo entre compañeros: quién acaba delante
    const [x, y] = mine.map((c) => res.find((r) => r.id === c.id)).filter((r): r is ResultRow => !!r && r.status === "fin").sort((p, q) => p.pos - q.pos);
    if (x && y) add({ tipo: "companero", piloto: nom(x.id), otro: nom(y.id), n: y.pos - x.pos, mio: true, peso: y.pos - x.pos <= 1 ? 0.5 : 0.3, texto: `${apellido(nom(x.id))} acaba delante de ${apellido(nom(y.id))} en ${SES[k]} (${x.pos}.º y ${y.pos}.º).` });
  }
  return out;
}

const MOTIVO: Record<NonNullable<RaceEvent["motivo"]>, string> = {
  toque: "por provocar un toque", limites: "por los límites de pista", pitlane: "por velocidad en el pit-lane",
  insegura: "por salida insegura", azules: "por ignorar las banderas azules", frenada: "por moverse en la frenada",
};

/** Los hechos de todo el fin de semana (en el orden de las sesiones), los de tu equipo primero si se pide. */
export function hechosDelFinde(hechos: Partial<Record<SessionKind, Hecho[]>> | undefined): Hecho[] {
  const orden: SessionKind[] = ["TEST", "FP1", "FP2", "FP3", "SQ", "SPRINT", "Q", "RACE"];
  return orden.flatMap((k) => hechos?.[k] ?? []);
}

// ------------------------------------------------------------------------------------------------ circuito y GP
export interface RasgosCircuito {
  id: string;
  lema?: string;
  callejero: boolean;
  adelantar: "muy_dificil" | "dificil" | "normal" | "facil";
  degradacion: "baja" | "normal" | "alta";
  lluvia: "rara" | "posible" | "frecuente";
  carga: "baja" | "media" | "alta";
  noche: boolean;
  /** Las frases que salen de lo anterior (para el estratega, la prensa o un piloto). */
  frases: string[];
}

const CIRC = (circuitosJson as { circuitos: Record<string, { lema?: string; callejero?: boolean }> }).circuitos;

/** El carácter de un circuito, de sus datos (adelantamientos, abrasividad, clima, carga, horario) y su lema. */
export function rasgosCircuito(def: any): RasgosCircuito {
  const extra = CIRC[def.id] ?? {};
  const adel = Number(def.adelantamientos?.objetivo ?? 35);
  const abr = Number(def.abrasividad ?? 1);
  const pesos = def.clima?.pesos ?? { seco: 70 };
  const total = Object.values(pesos as Record<string, number>).reduce((a, b) => a + b, 0) || 100;
  const seco = (pesos.seco ?? 70) / total;
  const cl = Number(def.aero?.cl ?? 1);
  const hora = Number(String(def.horario?.carrera ?? "D 15:00").split(" ")[1]?.split(":")[0] ?? 15);
  const r: RasgosCircuito = {
    id: def.id,
    lema: extra.lema,
    callejero: !!extra.callejero,
    adelantar: adel < 15 ? "muy_dificil" : adel < 28 ? "dificil" : adel > 55 ? "facil" : "normal",
    degradacion: abr >= 1.12 ? "alta" : abr <= 0.88 ? "baja" : "normal",
    lluvia: seco < 0.5 ? "frecuente" : seco < 0.68 ? "posible" : "rara",
    carga: cl < 0.8 ? "baja" : cl > 1.12 ? "alta" : "media",
    noche: hora >= 18,
    frases: [],
  };
  if (r.lema) r.frases.push(r.lema);
  // (lo que ya dice el lema no se repite)
  const dice = (re: RegExp) => !!r.lema && re.test(r.lema);
  if (dice(/adelant/i)) { /* el lema ya habla de adelantar */ }
  else if (r.adelantar === "muy_dificil") r.frases.push("adelantar es casi imposible: la clasificación y la estrategia lo deciden");
  else if (r.adelantar === "dificil") r.frases.push("cuesta adelantar: salir delante vale mucho");
  else if (r.adelantar === "facil") r.frases.push("se adelanta bien: una mala clasificación tiene arreglo");
  if (r.degradacion === "alta" && !dice(/goma|neumátic/i)) r.frases.push("el asfalto se come los neumáticos");
  else if (r.degradacion === "baja") r.frases.push("las gomas aguantan: se puede ir largo");
  if (r.lluvia === "frecuente") r.frases.push("la lluvia aparece a menudo");
  if (r.carga === "baja") r.frases.push("poca carga y rebufos en las rectas");
  else if (r.carga === "alta") r.frases.push("máxima carga aerodinámica");
  if (r.noche && !dice(/noche/i)) r.frases.push("se corre de noche");
  return r;
}

// ------------------------------------------------------------------------------------------------ hilos de temporada
export interface ContextoCronica {
  /** Quién ocupaba cada asiento en cada ronda (como en hitos.ts). */
  at: SeatAt;
  /** Bandera del país de un piloto (cadena vacía si no se conoce). */
  bandera: (nombre: string) => string;
  /** El próximo gran premio (si queda): para el GP de casa. */
  siguiente?: { id: string; bandera: string; gp: string } | null;
  /** Puesto que se espera de tu mejor coche según el nivel del coche (expectedPos en morale.ts). */
  esperado: number;
  /** Hasta qué año tiene contrato un piloto (la temporada los guarda por abreviatura). */
  contratoHasta?: (nombre: string) => number | undefined;
  /** Nivel del coche de cada equipo en una ronda (para ver quién trae mejoras). */
  niveles?: (round: number) => Record<string, { nombre: string; nivel: number }>;
}

const MAX_RONDAS = 12;

/**
 * Tras cada carrera (con `s.round` ya en la siguiente y la carrera en `s.rounds`): guarda lo más destacado del gran
 * premio y pone al día los hilos de la temporada. `hechos`, los del fin de semana que se acaba de cerrar.
 */
export function actualizarCronica(s: SeasonState, hechos: Hecho[], ctx: ContextoCronica): CronicaState {
  const cr: CronicaState = (s.cronica ??= { hilos: [], rondas: [] });
  const last = s.rounds[s.rounds.length - 1];
  const r = s.round - 1; // la ronda (índice) que se acaba de correr
  if (last && !cr.rondas.some((x) => x.ronda === r)) {
    const top = [...hechos].sort((a, b) => Number(b.mio) - Number(a.mio) || b.peso - a.peso).slice(0, 8);
    cr.rondas.push({ ronda: r, circuitoId: last.circuitId, hechos: top });
    if (cr.rondas.length > MAX_RONDAS) cr.rondas.splice(0, cr.rondas.length - MAX_RONDAS);
  }
  const vivos = hilosAhora(s, ctx);
  const ids = new Set(vivos.map((h) => h.id));
  // los que siguen conservan cuándo empezaron; los que ya no están, se cierran
  for (const h of vivos) {
    const prev = cr.hilos.find((x) => x.id === h.id && x.hasta === undefined);
    // (lo que has avivado o calmado el hilo con tus respuestas en el paddock se suma a lo que sale de la temporada)
    // (y se va olvidando: la mitad en cada carrera)
    if (prev) {
      prev.intensidad = clamp01(h.intensidad + (prev.ajuste ?? 0));
      prev.datos = h.datos; prev.ultimo = h.ultimo; prev.pilotos = h.pilotos;
      if (prev.ajuste) prev.ajuste = Math.abs(prev.ajuste) < 0.02 ? undefined : Math.round(prev.ajuste * 50) / 100;
    }
    else cr.hilos.push(h);
  }
  for (const h of cr.hilos) if (h.hasta === undefined && !ids.has(h.id)) { h.hasta = r; h.ultimo = cierreDe(h); }
  // se guardan los abiertos y los cerrados de las últimas 6 rondas
  cr.hilos = cr.hilos.filter((h) => h.hasta === undefined || h.hasta >= r - 6);
  cr.mundo = { ronda: r, noticias: mundoDeFuera(s, ctx) };
  return cr;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Los hilos abiertos ahora mismo. */
export const hilosAbiertos = (s: Pick<SeasonState, "cronica">): Hilo[] => (s.cronica?.hilos ?? []).filter((h) => h.hasta === undefined);

/** Cómo se cuenta que un hilo se ha cerrado. */
function cierreDe(h: Hilo): string {
  const [a, b] = h.pilotos.map(apellido);
  switch (h.tipo) {
    case "pique_companeros": return `${a} y ${b} han enterrado el hacha.`;
    case "pique_rival": return `Se acabó el pique entre ${a} y ${b}.`;
    case "racha_buena": return `Se corta la racha buena.`;
    case "racha_mala": return `Se acabó la mala racha.`;
    case "pieza_en_camino": return `La pieza ya está en el coche.`;
    case "gp_casa": return `Pasó el gran premio de casa de ${a}.`;
    case "quiere_irse": return `${a} ya no habla de irse.`;
    case "pique_jefe": return "Los jefes han hecho las paces.";
    default: return h.ultimo;
  }
}

/** Fase 4: por debajo de esta relación (0-100) con un jefe rival hay pique entre jefes. */
export const PIQUE_JEFE = 40;

/** Lo que está vivo ahora, calculado de la temporada (sin estado propio salvo lo que conserva `actualizarCronica`). */
export function hilosAhora(s: SeasonState, ctx: ContextoCronica): Hilo[] {
  const out: Hilo[] = [];
  const r = s.round; // la próxima ronda (índice)
  const year = s.year ?? 2026;
  // (el índice de cada ronda en s.rounds es el que usa `at`)
  const rows = s.rounds.map((x, i) => ({ x, i })).filter(({ x }) => x.race?.length);
  const quien = (ri: number, id: number) => { try { return ctx.at(ri, id); } catch { return null; } };
  // mis pilotos: los de la última carrera corrida
  const ult = rows[rows.length - 1];
  const mis = ult ? (ult.x.race ?? []).map((x) => quien(ult.i, x.id)).filter((w): w is NonNullable<typeof w> => !!w?.mine).map((w) => w.nombre) : [];
  const nuevo = (h: Omit<Hilo, "desde">): Hilo => ({ ...h, desde: r });

  // pique entre compañeros (rivalidad de temporada de morale.ts)
  if (mis.length >= 2) {
    const [a, b] = mis;
    const k = rivalryOf(s, a, b);
    if (k >= 0.25) out.push(nuevo({ id: `pique_companeros:${[a, b].sort().join("|")}`, tipo: "pique_companeros", pilotos: [a, b], intensidad: Math.min(1, k), datos: { k: Math.round(k * 100) / 100 }, ultimo: `Hay tensión entre ${apellido(a)} y ${apellido(b)}${k > 0.5 ? ": se han tocado y ya no se hablan" : ""}.` }));
  }
  // piques con rivales de otros equipos
  for (const rv of s.rivals ?? []) {
    const ma = mis.includes(rv.a), mb = mis.includes(rv.b);
    if ((ma && mb) || (!ma && !mb) || rv.k < 0.3) continue;
    const yo = ma ? rv.a : rv.b, el = ma ? rv.b : rv.a;
    out.push(nuevo({ id: `pique_rival:${yo}|${el}`, tipo: "pique_rival", pilotos: [yo, el], intensidad: Math.min(1, rv.k), datos: { k: Math.round(rv.k * 100) / 100 }, ultimo: `${apellido(yo)} y ${apellido(el)} llevan varias carreras peleándose en pista.` }));
  }
  // contratos que vencen este año (a partir de la tercera carrera se habla de ello)
  if ((s.contracts || ctx.contratoHasta) && rows.length >= 3) {
    for (const n of mis) {
      // (ya hablado: con un sí o un no deja de ser tema)
      if ((ctx.contratoHasta?.(n) ?? s.contracts?.[n]) !== year || ["si", "no"].includes(s.paddock?.renovaciones?.[n] ?? "")) continue;
      out.push(nuevo({ id: `contrato:${n}:${year}`, tipo: "contrato", pilotos: [n], intensidad: Math.min(1, 0.3 + rows.length * 0.05), datos: { hasta: year }, ultimo: `El contrato de ${apellido(n)} acaba en ${year} y nadie ha dicho nada de renovar.` }));
    }
  }
  // un piloto hundido pide irse (hasta que le prometes algo, lo aceptas o levanta cabeza)
  for (const n of mis) {
    const m = moralOf(s, n);
    if (m >= MORAL_QUIERE_IRSE || s.paddock?.renovaciones?.[n] === "no") continue;
    out.push(nuevo({ id: `quiere_irse:${n}`, tipo: "quiere_irse", pilotos: [n], intensidad: Math.min(1, 0.75 + (MORAL_QUIERE_IRSE - m) / 60), datos: {}, ultimo: `${apellido(n)} no está a gusto y piensa en irse.` }));
  }
  // fase 4: la relación con un jefe rival rota (por la rueda de prensa, una denuncia o un tanteo): pique entre jefes
  for (const [id, rep] of Object.entries(s.paddock?.repRivales ?? {})) {
    if (rep >= PIQUE_JEFE || id === s.playerTeam) continue;
    const nombre = s.grid?.find((t) => t.id === id)?.nombre ?? id;
    out.push(nuevo({ id: `pique_jefe:${id}`, tipo: "pique_jefe", pilotos: [], intensidad: Math.min(1, (PIQUE_JEFE - rep) / 30 + 0.3), datos: { equipo: id, rep: Math.round(rep) }, ultimo: `La relación con ${nombre} está rota: los jefes se lanzan dardos.` }));
  }
  // promesas pendientes del paddock
  for (const p of s.paddock?.promesas ?? []) {
    if (p.estado !== "pendiente") continue;
    const que = p.tipo === "podio" ? "un podio" : p.tipo === "puntos" ? "puntos" : p.tipo === "prioridad" ? `prioridad para ${apellido(p.piloto)}` : "mejoras en el coche";
    out.push(nuevo({ id: `promesa:${p.id}`, tipo: "promesa", pilotos: p.piloto ? [p.piloto] : [], intensidad: 0.6, datos: { tipo: p.tipo, ronda: p.ronda, origen: p.origen }, ultimo: `Prometiste ${que}${p.origen === "prensa" ? " delante de la prensa" : ""}.` }));
  }
  // piezas: en camino, o que llegaron y no rinden
  for (const p of llegadas(s.dev)) {
    const area = p.area === "aero" ? "paquete aerodinámico" : p.area === "motor" ? "evolución de motor" : "mejora de fiabilidad";
    if (p.ready > r - 1 && p.ready >= r) {
      const faltan = p.ready - r;
      out.push(nuevo({ id: `pieza:${p.id}`, tipo: "pieza_en_camino", pilotos: [], intensidad: faltan === 0 ? 0.7 : 0.4, datos: { area: p.area, faltan, ronda: p.ready }, ultimo: faltan === 0 ? `La ${area} llega para la próxima carrera.` : `La ${area} llega dentro de ${faltan + 1} carreras.` }));
    } else if (p.ready <= r - 1 && p.ready >= r - 3 && p.expect > 0 && p.real < p.expect * 0.75) {
      out.push(nuevo({ id: `no_rinde:${p.id}`, tipo: "pieza_no_rinde", pilotos: [], intensidad: Math.min(1, 1 - p.real / p.expect), datos: { area: p.area, rinde: Math.round((p.real / p.expect) * 100) }, ultimo: `La ${area} solo da el ${Math.round((Math.max(0, p.real) / p.expect) * 100)} % de lo que prometía el túnel.` }));
    }
  }
  // rachas: carreras seguidas en las que tu mejor coche acaba donde se espera (o muy por detrás)
  const mejorDe = (idx: number) => {
    const { x: rr, i } = rows[idx];
    const pos = (rr.race ?? []).filter((x) => quien(i, x.id)?.mine).map((x) => (x.status === "fin" ? x.pos : 99));
    return pos.length ? Math.min(...pos) : 99;
  };
  let buena = 0, mala = 0;
  for (let i = rows.length - 1; i >= 0; i--) { if (mejorDe(i) <= ctx.esperado) buena++; else break; }
  for (let i = rows.length - 1; i >= 0; i--) { if (mejorDe(i) > ctx.esperado + 4) mala++; else break; }
  if (buena >= 3) out.push(nuevo({ id: "racha_buena", tipo: "racha_buena", pilotos: mis, intensidad: Math.min(1, buena / 6), datos: { n: buena }, ultimo: `${buena} carreras seguidas en las que el equipo cumple o mejora lo esperado.` }));
  if (mala >= 3) out.push(nuevo({ id: "racha_mala", tipo: "racha_mala", pilotos: mis, intensidad: Math.min(1, mala / 5), datos: { n: mala }, ultimo: `${mala} carreras seguidas muy por debajo de lo esperado.` }));
  // el GP de casa de uno de tus pilotos
  if (ctx.siguiente) {
    for (const n of mis) {
      if (ctx.bandera(n) && ctx.bandera(n) === ctx.siguiente.bandera)
        out.push(nuevo({ id: `gp_casa:${n}:${ctx.siguiente.id}:${year}`, tipo: "gp_casa", pilotos: [n], intensidad: 0.7, datos: { circuito: ctx.siguiente.id, gp: ctx.siguiente.gp }, ultimo: `El ${ctx.siguiente.gp} es la carrera de casa de ${apellido(n)}.` }));
    }
  }
  // la primera victoria: podios esta temporada pero ninguna victoria (en esta partida)
  for (const n of mis) {
    let podios = 0, wins = 0;
    for (const { x: rr, i } of rows) for (const x of rr.race ?? []) {
      if (quien(i, x.id)?.nombre !== n || x.status !== "fin") continue;
      if (x.pos === 1) wins++;
      if (x.pos <= 3) podios++;
    }
    if (podios >= 2 && wins === 0) out.push(nuevo({ id: `primera_victoria:${n}:${year}`, tipo: "primera_victoria", pilotos: [n], intensidad: Math.min(1, podios / 5), datos: { podios }, ultimo: `${apellido(n)} lleva ${podios} podios y ninguna victoria: la primera está cerca.` }));
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ mundo de fuera
export interface Noticia {
  texto: string;
  equipo?: string;
  peso: number;
  /** Qué es (fase 3, para los encuentros): quién ganó, una sanción de parrilla, un cambio de piloto o una mejora. */
  tipo?: "ganador" | "sancion" | "cambio" | "mejora";
  equipoId?: string;
  piloto?: string;
}

/** Lo que han hecho los demás en la última carrera: quién gana, sanciones para la próxima, mejoras y fichajes. */
export function mundoDeFuera(s: SeasonState, ctx: ContextoCronica): Noticia[] {
  const out: Noticia[] = [];
  const last = s.rounds[s.rounds.length - 1];
  const r = s.round - 1;
  if (last?.race?.[0]) {
    const w = last.race[0];
    let ganador: ReturnType<SeatAt> | null = null;
    try { ganador = ctx.at(s.rounds.length - 1, w.id); } catch { ganador = null; }
    if (ganador && !ganador.mine) out.push({ texto: `${ganador.nombre} (${ganador.equipo}) ganó la última carrera.`, equipo: ganador.equipo, piloto: ganador.nombre, tipo: "ganador", peso: 0.6 });
  }
  for (const g of s.gridPens ?? []) out.push({ texto: `${g.nombre} saldrá ${g.places} puestos atrás en la próxima: ${g.why}.`, piloto: g.nombre, tipo: "sancion", peso: 0.5 });
  for (const sw of (s.swaps ?? []).filter((x) => x.round >= r)) out.push({ texto: `${sw.in.nombre} sustituye a ${sw.out.nombre} (${sw.why}).`, piloto: sw.in.nombre, tipo: "cambio", peso: 0.7 });
  if (ctx.niveles && r >= 1) {
    const ahora = ctx.niveles(r + 1), antes = ctx.niveles(r);
    for (const [id, v] of Object.entries(ahora)) {
      const d = v.nivel - (antes[id]?.nivel ?? v.nivel);
      if (d > 0.06) out.push({ texto: `${v.nombre} trae mejoras para la próxima carrera.`, equipo: v.nombre, equipoId: id, tipo: "mejora", peso: Math.min(0.9, 0.4 + d * 3) });
    }
  }
  return out.sort((a, b) => b.peso - a.peso);
}

// ------------------------------------------------------------------------------------------------ resumen para depurar
/** Un hecho, un hilo o una noticia en una línea (scripts/cronica.ts y tests). */
export const lineaHilo = (h: Hilo) => `[${h.tipo}${h.hasta !== undefined ? " · cerrado" : ""}] ${h.ultimo} (desde la ronda ${h.desde + 1}, ${Math.round(h.intensidad * 100)} %)`;
export const lineaHecho = (h: Hecho) => `${h.mio ? "•" : "·"} ${h.texto}`;
