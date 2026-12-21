// Rueda de prensa del jueves en panel (PLAN-PADDOCK-GP.md, fase 4). Pura y determinista.
//
// En la sala de prensa de la FIA te sientas con dos jefes rivales. Los elige la crónica: el jefe con el que estás a
// malas, el del equipo que denunciaste, el del piloto con el que tu piloto tiene un pique, el que trae mejoras, el
// líder del mundial o tu rival directo en la tabla. El guion (4-6 preguntas):
//   apertura de la moderadora → a ti (expectativas) → a un rival → a ti (un hilo o el GP anterior, si no el duelo entre
//   tus pilotos) → al otro rival → a ti otra vez, cruzada («¿qué le contesta a X?») → (a veces) el duelo → cierre.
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
import {
  CARRERAS_SIN_REPETIR,
  PERIODISTAS,
  acotarEfecto,
  jefeDe,
  posicionMundialEquipo,
  resultadoRecienteEquipo,
  semillaDe,
  ultimaPosicionEquipo,
  type Encuentro,
  type OpcionEncuentro,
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
  return true;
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
    { id: "ambicioso", claveTexto: "jueves_exp_ambicioso", tono: "agresivo", efecto: acotarEfecto({ moral: { [pA.nombre]: 3, ...(tieneMate ? { [pB.nombre]: 2 } : {}) }, repPrensa: 4, titular: `${mio.nombre} avisa el jueves: «Venimos a pelear arriba»`, promesa: { tipo: tipoPromesaPrensa, origen: "prensa" } }) },
    { id: "prudente", claveTexto: "jueves_exp_prudente", tono: "diplomatico", efecto: acotarEfecto({ moral: { [pA.nombre]: 1, ...(tieneMate ? { [pB.nombre]: 2 } : {}) }, repPrensa: 2 }) },
    { id: "esquivo", claveTexto: "jueves_exp_esquivo", tono: "evasivo", efecto: acotarEfecto({ repPrensa: -2 }) },
  ]);
  const duelo = (id: string) => pregunta(id, "jueves_duelo_interno", [
    { id: "igualdad", claveTexto: "jueves_duelo_igualdad", tono: "diplomatico", efecto: acotarEfecto({ moral: { [pA.nombre]: -1, [pB.nombre]: 4 }, repPrensa: 3 }) },
    { id: "respaldo_a", claveTexto: "jueves_duelo_respaldo", tono: "estrategico", efecto: acotarEfecto({ moral: { [pA.nombre]: 5, [pB.nombre]: -5 }, repPrensa: 4, titular: `${mio.nombre} cierra filas en torno a ${apellido(pA.nombre)}`, promesa: { tipo: "prioridad", piloto: pA.nombre, origen: "prensa" } }) },
    { id: "pista_decide", claveTexto: "jueves_duelo_pista", tono: "cercano", efecto: acotarEfecto({ moral: { [pA.nombre]: 2, [pB.nombre]: 1 }, repPrensa: 2 }) },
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
    return pregunta("prensa_jueves_2", a.tema, [
      { id: "titular", claveTexto: "per_titular", tono: "agresivo", efecto: acotarEfecto({ repPrensa: 5, moral: { [sobre]: 2 }, titular: `${mio.nombre} no se esconde en la rueda de prensa` }) },
      { id: "templado", claveTexto: "per_templado", tono: "diplomatico", efecto: acotarEfecto({ repPrensa: 3 }) },
      { id: "sin_comentarios", claveTexto: "per_sin_comentarios", tono: "evasivo", efecto: acotarEfecto({ repPrensa: -3 }) },
    ], {
      ancla: a,
      contexto: {
        ...contexto(sobre),
        pilotoRival: a.otro && !mio.pilotos.some((p) => p.nombre === a.otro) ? a.otro : undefined,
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
  tuya(expectativas());
  rival(ponentes[0]);
  const cron = deLaCronica();
  const hayDuelo = !cron && tieneMate;
  if (cron) tuya(cron);
  else if (hayDuelo) tuya(duelo("prensa_jueves_2"));
  rival(ponentes[1]);
  const blanco = ponentes.find((p) => p.tono === "provoca") ?? ponentes[0];
  if (blanco) tuya(cruzada(blanco));
  if (!hayDuelo && tieneMate && rng.next() < 0.5) tuya(duelo("prensa_jueves_3"));
  pasos.push({ tipo: "moderador", momento: "cierre" });
  return { ponentes, pasos, encuentros };
}
