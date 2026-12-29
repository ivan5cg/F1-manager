// Rueda de prensa del jueves en panel (PLAN-PADDOCK-GP.md, fase 4). Pura y determinista.
//
// En la sala de prensa de la FIA te sientas con dos jefes rivales. Los elige la crónica: el jefe con el que estás a
// malas, el del equipo que denunciaste, el del piloto con el que tu piloto tiene un pique, el que trae mejoras, el
// líder del mundial o tu rival directo en la tabla. No vas todos los jueves (convocadoRueda). El guion:
//   apertura de la moderadora → a ti (un hilo o el GP anterior; si no, las expectativas) → a los dos rivales → a ti
//   otra vez: qué le contestas al que te ha provocado o, si nadie provoca, el duelo entre tus pilotos → cierre.
// Los rivales contestan con el carácter de su jefe (afilado, diplomático o esquivo) y según cómo estéis (con mala
// relación, provoca). Tus preguntas son encuentros `prensa_jueves` normales (aplicarEncuentro): sus efectos, titulares,
// promesas y la relación con el jefe rival. Replicar a un dardo puede romper la relación y abrir un pique entre jefes
// (hilo `pique_jefe` de la crónica). Los textos de los rivales y de la moderadora están en src/paddock/dialogosRueda.ts.
import { Rng } from "./rng";
import { teamStandings, type SeasonState } from "./season";
import type { TeamDef } from "./session";
import type { WeekendState } from "./weekend";
import { hilosAbiertos } from "./cronica";
import { anclasDelMomento, elegirAncla, type Ancla } from "./anclas";
import { carRank, expectedPos, rivalryOf } from "./morale";
import { hash } from "./caracter";
import { familiaDe, puedePrometer } from "./decisiones";
import {
  CARRERAS_SIN_REPETIR,
  PERIODISTAS,
  acotarEfecto,
  jefeDe,
  opcionesDecision,
  posicionMundialEquipo,
  resultadoRecienteEquipo,
  semillaDe,
  ultimaPosicionEquipo,
  type Encuentro,
  type OpcionEncuentro,
  type PaddockState,
  type PromesaPaddock,
} from "./encuentros";

/** Por qué se sienta un jefe rival contigo. */
export type MotivoPonente = "pique_jefe" | "denuncia" | "pique_rival" | "lider" | "mundial" | "mejora" | "vecino";
/** Cómo contesta un jefe: con un dardo, con elogios o sin mojarse. */
export type TonoRival = "provoca" | "elogia" | "esquiva";
export type CaracterJefe = "afilado" | "diplomatico" | "esquivo";

export interface PonenteRueda {
  equipoId: string;
  equipo: string;
  jefe: string;
  motivo: MotivoPonente;
  tono: TonoRival;
  /** Datos para sus textos: pieza, pilotos, puntos, lado. */
  datos: Record<string, string | number>;
}

export type PasoRueda =
  | { tipo: "moderador"; momento: "apertura" | "cierre" }
  | { tipo: "tuya"; encuentroId: string }
  | { tipo: "rival"; equipoId: string; periodista: string; variante: number };

export interface RuedaPrensa {
  ponentes: PonenteRueda[];
  pasos: PasoRueda[];
  /** Tus preguntas, como encuentros `prensa_jueves` (en el orden en que salen). */
  encuentros: Encuentro[];
}

/** El carácter de cada jefe en la sala de prensa (los que no están, según su nombre). */
const CARACTER_JEFE: Record<string, CaracterJefe> = {
  "Toto Wolff": "afilado",
  "Flavio Briatore": "afilado",
  "Graeme Lowdon": "afilado",
  "Frédéric Vasseur": "diplomatico",
  "Laurent Mekies": "diplomatico",
  "Andrea Stella": "diplomatico",
  "James Vowles": "diplomatico",
  "Jonathan Wheatley": "diplomatico",
  "Adrian Newey": "esquivo",
  "Ayao Komatsu": "esquivo",
  "Alan Permane": "esquivo",
};
const CARACTERES: CaracterJefe[] = ["afilado", "diplomatico", "esquivo"];
export const caracterJefe = (nombre: string): CaracterJefe => CARACTER_JEFE[nombre] ?? CARACTERES[hash(nombre) % 3];

/** Cuánto pesa cada motivo para sentarse contigo. */
const PESO_MOTIVO: Record<MotivoPonente, number> = { pique_jefe: 1, denuncia: 0.9, pique_rival: 0.8, lider: 0.7, mundial: 0.65, mejora: 0.6, vecino: 0.3 };

const apellido = (n?: string) => (n ? n.split(" ").slice(1).join(" ") || n : "");

/** ¿Toca la rueda de prensa? El jueves de un fin de semana de temporada (no en el GP suelto ni en la pretemporada). */
export function tocaRuedaPrensa(s: SeasonState | null | undefined): boolean {
  const st = s?.weekend;
  if (!s || !st || s.gp || st.preseason || st.next !== 0 || Object.keys(st.results ?? {}).length) return false;
  const pdk = s.paddock;
  if (pdk && pdk.rondaActual === (s.round ?? 0) && (pdk.prensaJuevesHecha || pdk.ruedaCerrada)) return false;
  return convocadoRueda(s);
}

/**
 * La FIA no convoca a los mismos jefes todos los jueves: vas a la primera carrera, cuando has dado que hablar (guerra
 * con otro jefe, una denuncia, una promesa rota, un piloto que se quiere ir, un pique caliente) y, si no, a una de cada
 * tres; nunca dos veces seguidas.
 */
export function convocadoRueda(s: SeasonState): boolean {
  const ronda = s.round ?? 0;
  if (ronda === 0) return true;
  if (s.paddock?.ultimaRueda === ronda - 1) return false; // (nunca dos jueves seguidos)
  const rec = (x?: number) => x !== undefined && ronda - x <= 1;
  const reciente = (id: string) => (s.paddock?.anclasPrevias?.[id] ?? -9) > ronda - CARRERAS_SIN_REPETIR;
  if (s.paddock?.denuncias?.some((d) => rec(d.ronda)) || rec(s.paddock?.ultimaPromesaRota?.ronda)) return true;
  if (hilosAbiertos(s).some((h) => (h.tipo === "pique_jefe" || h.tipo === "quiere_irse" || (h.tipo.startsWith("pique_") && h.intensidad >= 0.5)) && !reciente(`hilo:${h.id}:per`))) return true;
  return hash(`rueda|${s.seed}|${ronda}`) % 3 === 0;
}

/** Si esta vez no te toca ir, el jueves se da por cerrado (sin falta). */
export function saltarRuedaSiNoToca(s: SeasonState, pdk: PaddockState): void {
  if (s.weekend?.next === 0 && !s.gp && !pdk.prensaJuevesHecha && !pdk.ruedaCerrada && !convocadoRueda(s)) {
    pdk.ruedaCerrada = true;
    pdk.prensaJuevesFaltaAplicada = true;
  }
}

/**
 * Prepara la rueda de prensa del jueves: los dos jefes que se sientan contigo, el guion y tus preguntas.
 * `jefes`: el nombre del jefe de cada equipo, si se sabe mejor que el de siempre (interinos, jefe fichado).
 */
export function ruedaDePrensa(
  s: SeasonState,
  semilla: number,
  equipos?: TeamDef[],
  st?: WeekendState | null,
  extra?: { def?: any; jefes?: Record<string, string> },
): RuedaPrensa {
  const teams = equipos?.length ? equipos : (s.grid ?? []);
  const mio = teams.find((t) => t.id === s.playerTeam) ?? teams[0];
  if (!mio) return { ponentes: [], pasos: [], encuentros: [] };
  const ronda = s.round ?? 0;
  const rng = new Rng(semillaDe(semilla, ronda, "jueves", `rueda:${mio.id}`));
  const pA = mio.pilotos[0];
  const pB = mio.pilotos[1] ?? pA;
  const tieneMate = pB.nombre !== pA.nombre;
  const nombreJefe = (t: TeamDef) => extra?.jefes?.[t.id] ?? jefeDe(t);
  const repRivales = s.paddock?.repRivales ?? {};

  // ---------------------------------------------------------------- quién se sienta contigo
  const cands: { t: TeamDef; motivo: MotivoPonente; datos: Record<string, string | number> }[] = [];
  const equipoDe = (n: string) => teams.find((t) => t.pilotos.some((p) => p.nombre === n));
  const porId = (id?: string) => teams.find((t) => t.id === id && t.id !== mio.id);
  const porNombre = (n?: string) => teams.find((t) => t.nombre === n && t.id !== mio.id);
  for (const h of hilosAbiertos(s)) {
    if (h.tipo === "pique_jefe") { const t = porId(String(h.datos.equipo)); if (t) cands.push({ t, motivo: "pique_jefe", datos: {} }); }
  }
  for (const d of s.paddock?.denuncias ?? []) {
    if (d.ronda >= ronda || ronda - d.ronda > 3) continue;
    const t = porNombre(d.equipoObjetivo);
    if (t) cands.push({ t, motivo: "denuncia", datos: { pieza: d.pieza } });
  }
  for (const rv of s.rivals ?? []) {
    const mios = mio.pilotos.map((p) => p.nombre);
    const ma = mios.includes(rv.a), mb = mios.includes(rv.b);
    if (ma === mb || rv.k < 0.3) continue;
    const yo = ma ? rv.a : rv.b, el = ma ? rv.b : rv.a;
    const t = equipoDe(el);
    if (t && t.id !== mio.id) cands.push({ t, motivo: "pique_rival", datos: { pilotoMio: apellido(yo), pilotoSuyo: apellido(el), k: Math.round(rivalryOf(s, yo, el) * 100) / 100 } });
  }
  if (s.rounds.length) {
    const tabla = teamStandings(s, teams);
    const i = tabla.findIndex((x) => x.team.id === mio.id);
    if (tabla[0] && tabla[0].team.id !== mio.id) cands.push({ t: tabla[0].team, motivo: "lider", datos: { puntos: tabla[0].points - (tabla[i]?.points ?? 0) } });
    for (const v of [tabla[i - 1], tabla[i + 1]]) {
      if (!v || i < 0 || Math.abs(v.points - tabla[i].points) > 30) continue;
      cands.push({ t: v.team, motivo: "mundial", datos: { puntos: Math.abs(v.points - tabla[i].points), lado: v === tabla[i - 1] ? "delante" : "detrás" } });
    }
  }
  const mundo = s.cronica?.mundo;
  if (mundo && mundo.ronda === ronda - 1) {
    for (const n of mundo.noticias) if (n.tipo === "mejora") { const t = porId(n.equipoId); if (t) cands.push({ t, motivo: "mejora", datos: {} }); }
  }
  // y, para completar, los más cercanos en nivel de coche
  const mi = carRank(teams, mio.id);
  for (const t of teams.filter((x) => x.id !== mio.id).sort((a, b) => Math.abs(carRank(teams, a.id) - mi) - Math.abs(carRank(teams, b.id) - mi) || a.id.localeCompare(b.id)).slice(0, 3)) {
    cands.push({ t, motivo: "vecino", datos: {} });
  }
  // (a igualdad de motivo, un poco de azar para que no salgan siempre los mismos)
  const orden = cands.map((c) => ({ c, p: PESO_MOTIVO[c.motivo] + rng.next() * 0.12 })).sort((a, b) => b.p - a.p);
  const ponentes: PonenteRueda[] = [];
  for (const { c } of orden) {
    if (ponentes.length >= 2) break;
    if (ponentes.some((p) => p.equipoId === c.t.id)) continue;
    const jefe = nombreJefe(c.t);
    const rep = repRivales[c.t.id] ?? 50;
    const car = caracterJefe(jefe);
    // con mala relación, o si le denunciaste, provoca; con buena, elogia; si no, según su carácter
    const tono: TonoRival = rep < 40 || c.motivo === "pique_jefe" || c.motivo === "denuncia"
      ? "provoca"
      : rep > 70
        ? "elogia"
        : car === "afilado" ? "provoca" : car === "diplomatico" ? "elogia" : "esquiva";
    ponentes.push({ equipoId: c.t.id, equipo: c.t.nombre, jefe, motivo: c.motivo, tono, datos: c.datos });
  }

  // ---------------------------------------------------------------- quién pregunta
  const per = [...PERIODISTAS].sort((a, b) => hash(`${a}|${ronda}|${semilla}`) - hash(`${b}|${ronda}|${semilla}`));
  let iPer = 0;
  const periodista = () => per[iPer++ % per.length];

  // ---------------------------------------------------------------- tus preguntas
  const posReciente = ultimaPosicionEquipo(s, mio, teams);
  const posMundial = posicionMundialEquipo(s, mio, teams);
  const resEquipo = resultadoRecienteEquipo(s, mio, teams);
  const circuitoId = st?.circuitId ?? s.weekend?.circuitId ?? s.calendar?.[ronda];
  const rota = s.paddock?.ultimaPromesaRota && ronda - s.paddock.ultimaPromesaRota.ronda <= 1 ? s.paddock.ultimaPromesaRota : undefined;
  const tipoPromesaPrensa: PromesaPaddock["tipo"] = expectedPos(carRank(teams, mio.id)) <= 4 ? "podio" : "puntos";
  const resueltos = s.paddock?.rondaActual === ronda ? s.paddock.resueltos : {};
  const contexto = (sobre = pA.nombre): Encuentro["contexto"] => ({
    pilotoPropio: sobre,
    companero: tieneMate ? mio.pilotos.find((p) => p.nombre !== sobre)?.nombre : undefined,
    posicionReciente: posReciente,
    posicionMundial: posMundial,
    ultimoResultado: resEquipo,
    circuitoId,
    promesaRota: rota && !rota.piloto ? rota.tipo : undefined,
  });
  const encuentros: Encuentro[] = [];
  const pregunta = (id: string, tema: string, opciones: OpcionEncuentro[], extraEnc: Partial<Encuentro> = {}): Encuentro => {
    const e: Encuentro = {
      id, tipo: "prensa_jueves", prioridad: 1, obligatorio: true, icono: "🎙️", rolNpc: "periodista", quien: periodista(), tema,
      variante: rng.int(0, 999), momento: "jueves", contexto: contexto(), opciones, alIgnorar: acotarEfecto({ repPrensa: -4 }), ...extraEnc,
    };
    if (resueltos[id] !== undefined) e.resuelto = resueltos[id];
    encuentros.push(e);
    return e;
  };
  const expectativas = () => pregunta("prensa_jueves_1", "jueves_expectativas", [
    { id: "ambicioso", claveTexto: "jueves_exp_ambicioso", tono: "agresivo", efecto: acotarEfecto({ moral: { [pA.nombre]: 3, ...(tieneMate ? { [pB.nombre]: 2 } : {}) }, repPrensa: 4, titular: `${mio.nombre} avisa el jueves: «Venimos a pelear arriba»`, ...(puedePrometer(s, tipoPromesaPrensa) ? { promesa: { tipo: tipoPromesaPrensa, origen: "prensa" } } : {}) }) },
    { id: "prudente", claveTexto: "jueves_exp_prudente", tono: "diplomatico", efecto: acotarEfecto({ moral: { [pA.nombre]: 1, ...(tieneMate ? { [pB.nombre]: 2 } : {}) }, repPrensa: 2 }) },
    { id: "esquivo", claveTexto: "jueves_exp_esquivo", tono: "evasivo", efecto: acotarEfecto({ repPrensa: -2 }) },
  ]);
  const duelo = (id: string) => pregunta(id, "jueves_duelo_interno", [
    { id: "igualdad", claveTexto: "jueves_duelo_igualdad", tono: "diplomatico", efecto: acotarEfecto({ moral: { [pA.nombre]: -1, [pB.nombre]: 4 }, repPrensa: 3 }) },
    { id: "respaldo_a", claveTexto: "jueves_duelo_respaldo", tono: "estrategico", efecto: acotarEfecto({ moral: { [pA.nombre]: 5, [pB.nombre]: -5 }, repPrensa: 4, titular: `${mio.nombre} cierra filas en torno a ${apellido(pA.nombre)}`, ...(puedePrometer(s, "prioridad", pA.nombre) ? { promesa: { tipo: "prioridad", piloto: pA.nombre, origen: "prensa" } } : {}) }) },
    { id: "pista_decide", claveTexto: "jueves_duelo_pista", tono: "cercano", efecto: acotarEfecto({ moral: { [pA.nombre]: 2, [pB.nombre]: 1 }, rival: { a: pA.nombre, b: pB.nombre, k: 0.12 } }) },
  ]);
  /** La pregunta de la crónica: un hilo abierto o lo del gran premio anterior (los mismos temas que la prensa del paddock, fase 3). */
  const deLaCronica = (): Encuentro | undefined => {
    const cands = anclasDelMomento({ s, st, momento: "jueves", mio, teams, def: extra?.def }, rng)
      .filter((a) => a.rol === "periodista" && (a.fuente === "hilo" || a.fuente === "pasado"));
    const previas = s.paddock?.anclasPrevias ?? {};
    const usadas = s.paddock?.rondaActual === ronda ? (s.paddock.anclasRonda ?? {}) : {};
    const a: Ancla | undefined = elegirAncla(cands, "periodista", "prensa_jueves", "jueves", usadas, new Set(), rng,
      (x) => x.fuente !== "hilo" || previas[x.id] === undefined || previas[x.id] >= ronda || ronda - previas[x.id] >= CARRERAS_SIN_REPETIR);
    if (!a) return undefined;
    const sobre = a.piloto && mio.pilotos.some((p) => p.nombre === a.piloto) ? a.piloto : pA.nombre;
    const companero = mio.pilotos.find((p) => p.nombre !== sobre)?.nombre;
    const rival = a.otro && !mio.pilotos.some((p) => p.nombre === a.otro) ? a.otro : undefined;
    return pregunta("prensa_jueves_2", a.tema, opcionesDecision(s, a, { equipo: mio.nombre, piloto: sobre, companero, rival, teams, promesaEquipo: tipoPromesaPrensa === "podio" ? "podio" : "puntos" }), {
      ancla: a,
      contexto: {
        ...contexto(sobre),
        pilotoRival: rival,
        pieza: a.datos.area !== undefined ? String(a.datos.area) : undefined,
      },
    });
  };
  /** La cruzada: «¿qué le contesta a X?», sobre lo que acaba de decir un rival (el que provoca, si hay). */
  const cruzada = (p: PonenteRueda) => {
    const tema = `jueves_cruzada_${p.tono}`;
    const dureza = p.tono === "provoca" ? 12 : 8;
    return pregunta("prensa_jueves_cruzada", tema, [
      { id: "replicar", claveTexto: "cruz_replicar", tono: "agresivo", efecto: acotarEfecto({ repPrensa: 4, repRival: { equipoId: p.equipoId, delta: -dureza }, moral: { [pA.nombre]: 2 }, titular: `${mio.nombre} y ${p.equipo} se enzarzan en la rueda de prensa` }) },
      { id: "matizar", claveTexto: "cruz_matizar", tono: "diplomatico", efecto: acotarEfecto({ repPrensa: 2, repRival: { equipoId: p.equipoId, delta: 3 } }) },
      { id: "no_entrar", claveTexto: "cruz_no_entrar", tono: "evasivo", efecto: acotarEfecto({ repPrensa: -2 }) },
    ], {
      equipoId: p.equipoId,
      equipoNombre: p.equipo,
      ancla: { id: `rueda:${p.equipoId}:${ronda}`, fuente: "estado", rol: "periodista", tema, polaridad: p.tono === "provoca" ? "malo" : "neutro", equipoId: p.equipoId, datos: { jefe: apellido(p.jefe), mio: mio.nombre }, peso: 1, resumen: `Lo que dijo ${p.jefe}.` },
    });
  };

  // ---------------------------------------------------------------- el guion
  const pasos: PasoRueda[] = [{ tipo: "moderador", momento: "apertura" }];
  const tuya = (e: Encuentro) => pasos.push({ tipo: "tuya", encuentroId: e.id });
  const rival = (p?: PonenteRueda) => { if (p) pasos.push({ tipo: "rival", equipoId: p.equipoId, periodista: periodista(), variante: rng.int(0, 999) }); };
  // tus preguntas, dos: lo que ha dado que hablar (si no hay nada, las expectativas del gran premio) y la réplica al
  // jefe que te ha provocado (si nadie provoca, el duelo entre tus pilotos)
  const cron = deLaCronica();
  tuya(cron ?? expectativas());
  rival(ponentes[0]);
  rival(ponentes[1]);
  const blanco = ponentes.find((p) => p.tono === "provoca");
  const deCompaneros = cron && familiaDe(cron.ancla!) === "p_companeros";
  if (blanco) tuya(cruzada(blanco));
  else if (tieneMate && !deCompaneros) tuya(duelo("prensa_jueves_3"));
  else if (ponentes[0]) tuya(cruzada(ponentes[0]));
  pasos.push({ tipo: "moderador", momento: "cierre" });
  return { ponentes, pasos, encuentros };
}
