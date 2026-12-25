// Después de la carrera (PLAN-PADDOCK-GP.md, fase 5): la zona mixta y el debrief. Puro y determinista.
//
// Al acabar la carrera de temporada (main.ts, finishSession) se guarda lo que hace falta en `SeasonState.trasCarrera`:
// los hechos de la carrera, cómo fue cada uno de tus pilotos frente al plan de la reunión (¿saltó el plan B?, ¿cuántas
// paradas?) y si se cumplió la regla de equipo. Con eso:
//  - Zona mixta (siempre, también si se simula): detrás de la valla, 2-3 medios (la tele de casa de un piloto, la
//    prensa escrita y una web) preguntan por lo que ha pasado, con el tono según el resultado y las promesas. Absorbe
//    las preguntas de la antigua prensa 2D de antes de la carrera (racha sin puntos, favoritismo, piques, el segundo
//    piloto que no arranca).
//  - Debrief (solo si la carrera se ha corrido, no simulado): en la sala de reuniones del hospitality con el reparto de
//    la reunión. El estratega repasa el plan contra lo que pasó y cada piloto (y su ingeniero) da su opinión; tú
//    contestas a cada uno.
// Los encuentros son los de siempre (aplicarEncuentro): moral, prensa, promesas, titulares, hilos y recuerdos («en
// Monza nos dijiste...»), que se llevan a la ronda siguiente.
import { Rng } from "./rng";
import type { SeasonState } from "./season";
import type { ResultRow, Session, TeamDef } from "./session";
import type { WeekendState } from "./weekend";
import type { Hecho } from "./cronica";
import type { DisparadorPlanB, ReglaEquipo } from "./reunion";
import { anclasDelMomento, causaAbandono, elegirAncla, type Ancla } from "./anclas";
import { moralOf } from "./morale";
import { caracterOf, hash } from "./caracter";
import { driverStandings } from "./season";
import { PERIODISTAS, acotarEfecto, semillaDe, type EfectoEncuentro, type Encuentro, type OpcionEncuentro } from "./encuentros";

export interface PilotoTrasCarrera {
  carId: number;
  nombre: string;
  salida?: number;
  pos: number;
  status: ResultRow["status"];
  causa?: string;
  paradas: number;
  /** Las paradas del plan A de la reunión (si la hubo). */
  paradasPlanA?: number;
  /** Qué fue del plan B: armado (no hizo falta), ofrecido (saltó y no se contestó), activo (se pasó) o descartado. */
  planB?: "armado" | "ofrecido" | "activo" | "descartado";
  disparador?: DisparadorPlanB;
  compromiso?: number;
}

export interface TrasCarrera {
  /** La ronda (índice) que se acaba de correr. */
  ronda: number;
  circuitId: string;
  simulada: boolean;
  /** Los hechos de la carrera (y de la sprint, si la hubo). */
  hechos: Hecho[];
  pilotos: PilotoTrasCarrera[];
  /** La regla de equipo de la reunión y si se rompió (toque entre compañeros). */
  regla?: ReglaEquipo;
  reglaRota?: { vuelta: number };
  /** Quién tenía prioridad y si acabó delante. */
  prioridad?: string;
  prioridadCumplida?: boolean;
  /** La reunión se saltó («que decida el equipo»). */
  sinReunion?: boolean;
  zonaHecha?: boolean;
  debriefHecho?: boolean;
}

/** Lo que se guarda al terminar la carrera para la zona mixta y el debrief. */
export function prepararTrasCarrera(sess: Session, st: WeekendState, ronda: number, simulada: boolean): TrasCarrera {
  const res = sess.results();
  const mios = sess.cars.filter((c) => c.player);
  const reu = st.reunion;
  const pilotos: PilotoTrasCarrera[] = mios.map((c) => {
    const r = res.find((x) => x.id === c.id);
    const rp = reu?.pilotos.find((p) => p.carId === c.id);
    return {
      carId: c.id,
      nombre: c.d.nombre,
      salida: r?.grid,
      pos: r?.pos ?? 99,
      status: r?.status ?? "fin",
      causa: r?.reason,
      paradas: r?.stops ?? c.stops,
      paradasPlanA: rp ? rp.planA.length - 1 : undefined,
      planB: c.planB?.estado,
      disparador: rp?.planB?.disparador,
      compromiso: rp?.compromiso,
    };
  });
  const hechos = [...(st.hechos?.SPRINT ?? []), ...(st.hechos?.RACE ?? [])];
  const toque = hechos.find((h) => h.tipo === "toque" && h.sesion === "RACE" && h.piloto && h.otro && mios.some((c) => c.d.nombre === h.otro));
  const tc: TrasCarrera = { ronda, circuitId: st.circuitId, simulada, hechos, pilotos, sinReunion: !reu || !!reu.auto };
  if (reu && !reu.auto && pilotos.length > 1) {
    tc.regla = reu.regla;
    if (toque) tc.reglaRota = { vuelta: toque.n ?? 0 };
    const pri = pilotos.find((p) => p.carId === reu.prioridad);
    if (pri) {
      const otro = pilotos.find((p) => p !== pri)!;
      tc.prioridad = pri.nombre;
      tc.prioridadCumplida = pri.status === "fin" && (otro.status !== "fin" || pri.pos < otro.pos);
    }
  }
  return tc;
}

/** ¿Queda algo de después de la carrera por hacer? */
export const tocaTrasCarrera = (s: SeasonState | null | undefined): boolean =>
  !!s?.trasCarrera && !s.gp && (!s.trasCarrera.zonaHecha || (!s.trasCarrera.simulada && !s.trasCarrera.debriefHecho && !s.trasCarrera.sinReunion));

/** Si ya se contestó (las respuestas de después de la carrera se apuntan en la ronda siguiente, la que ya corre). */
const resueltoAhora = (s: SeasonState, id: string): number | undefined =>
  s.paddock && s.paddock.rondaActual === (s.round ?? 0) ? s.paddock.resueltos[id] : undefined;

const apellido = (n?: string) => (n ? n.split(" ").slice(1).join(" ") || n : "");

/** Un fin de semana de mentira con solo los hechos de la carrera, para sacar sus anclas (anclas.ts). */
const finde = (tc: TrasCarrera): WeekendState =>
  ({ circuitId: tc.circuitId, sprint: false, seed: 0, next: 9, results: { RACE: [{ id: 0, pos: 1 }] }, hechos: { RACE: tc.hechos.filter((h) => h.sesion === "RACE") } }) as unknown as WeekendState;

// ------------------------------------------------------------------------------------------------ zona mixta
export interface MedioZona {
  id: "tele" | "escrita" | "web";
  /** Cómo se presenta («La tele de casa de Leclerc», «Prensa escrita», «Web especializada»). */
  nombre: string;
  encuentroId: string;
}

export interface ZonaMixta { medios: MedioZona[]; encuentros: Encuentro[] }

/** Las 2-3 preguntas de la zona mixta. */
export function zonaMixta(s: SeasonState, tc: TrasCarrera, semilla: number, equipos?: TeamDef[]): ZonaMixta {
  const teams = equipos?.length ? equipos : (s.grid ?? []);
  const mio = teams.find((t) => t.id === s.playerTeam) ?? teams[0];
  if (!mio || !tc.pilotos.length) return { medios: [], encuentros: [] };
  const rng = new Rng(semillaDe(semilla, tc.ronda, "despues_carrera", `zona:${mio.id}`));
  const nombres = tc.pilotos.map((p) => p.nombre);
  const [pA] = nombres;
  const per = [...PERIODISTAS].sort((a, b) => hash(`${a}|${tc.ronda}|${semilla}`) - hash(`${b}|${tc.ronda}|${semilla}`));
  const medios: MedioZona[] = [];
  const encuentros: Encuentro[] = [];
  const tomadas = new Set<string>();
  const baseDe = (id: string) => id.replace(/:(per|rival|jefe|batido)$/, "");

  const cands = anclasDelMomento({ s, st: finde(tc), momento: "despues_carrera", mio, teams }, rng).filter((a) => a.rol === "periodista");
  const elegir = (filtro: (a: Ancla) => boolean): Ancla | undefined => {
    const a = elegirAncla(cands, "periodista", "zona_mixta", "despues_carrera", {}, tomadas, rng, (x) => !tomadas.has(baseDe(x.id)) && filtro(x));
    if (a) { tomadas.add(a.id); tomadas.add(baseDe(a.id)); }
    return a;
  };
  const resultado = (n: string) => tc.pilotos.find((p) => p.nombre === n);
  const bien = (n: string) => { const p = resultado(n); return !!p && p.status === "fin" && p.pos <= 6; };

  /** Una pregunta de la zona mixta, con el tono según el resultado: tras una mala carrera, dar titular es prometer puntos. */
  const pregunta = (medio: MedioZona["id"], nombreMedio: string, tema: string, sobre: string, ancla?: Ancla, opciones?: OpcionEncuentro[], rival?: string) => {
    const id = `zona_${medio}`;
    const malo = ancla ? ancla.polaridad === "malo" : !bien(sobre);
    const ops: OpcionEncuentro[] = opciones ?? [
      { id: "titular", claveTexto: "per_titular", tono: "agresivo", efecto: acotarEfecto({ repPrensa: malo ? 3 : 4, moral: { [sobre]: malo ? 3 : 1 }, titular: malo ? `${mio.nombre} promete reaccionar: «La próxima, puntos»` : `${mio.nombre} sube la apuesta en la zona mixta`, promesa: { tipo: "puntos", origen: "prensa" } }) },
      { id: "templado", claveTexto: "per_templado", tono: "diplomatico", efecto: acotarEfecto({ repPrensa: 2, moral: { [sobre]: 1 } }) },
      { id: "sin_comentarios", claveTexto: "per_sin_comentarios", tono: "evasivo", efecto: acotarEfecto({ repPrensa: malo ? -4 : -2 }) },
    ];
    const quien = per[medios.length % per.length];
    const e: Encuentro = {
      id, tipo: "zona_mixta", prioridad: 1, obligatorio: true, icono: "🎤", rolNpc: "periodista", quien, tema, variante: rng.int(0, 999),
      momento: "despues_carrera", ronda: tc.ronda, ancla,
      contexto: {
        pilotoPropio: sobre, companero: nombres.find((n) => n !== sobre),
        pilotoRival: rival ?? (ancla?.otro && !nombres.includes(ancla.otro) ? ancla.otro : undefined),
        pieza: ancla?.datos.area !== undefined ? String(ancla.datos.area) : undefined,
        circuitoId: tc.circuitId,
      },
      opciones: ops,
      alIgnorar: acotarEfecto({ repPrensa: -3 }),
    };
    const hecho = resueltoAhora(s, id);
    if (hecho !== undefined) e.resuelto = hecho;
    medios.push({ id: medio, nombre: nombreMedio, encuentroId: id });
    encuentros.push(e);
  };

  // 1 · la tele de casa del piloto del que más se habla: su carrera
  const deCarrera = (a: Ancla) => a.fuente === "hecho" && !!a.piloto && nombres.includes(a.piloto);
  const a1 = elegir(deCarrera);
  if (a1) pregunta("tele", `La tele de casa de ${apellido(a1.piloto)}`, a1.tema, a1.piloto!, a1);

  // 2 · la prensa escrita: la promesa que no se cumplió, el otro piloto o lo del equipo (toque, hilo)
  const rota = s.paddock?.ultimaPromesaRota;
  if (rota && rota.ronda === tc.ronda) {
    const prometido = rota.tipo === "podio" ? "un podio" : rota.tipo === "puntos" ? "puntos" : rota.tipo === "prioridad" ? `prioridad para ${apellido(rota.piloto)}` : "mejoras";
    const sobre = rota.piloto && nombres.includes(rota.piloto) ? rota.piloto : pA;
    const a: Ancla = { id: `promesa_rota:${tc.ronda}:per`, fuente: "estado", rol: "periodista", tema: "ctx_per_promesa_rota", polaridad: "malo", piloto: sobre, datos: { prometido }, peso: 1, resumen: `No cumpliste ${prometido}.` };
    pregunta("escrita", "Prensa escrita", a.tema, sobre, a);
  } else {
    const a2 = elegir((a) => (deCarrera(a) && a.piloto !== a1?.piloto) || a.tema === "ctx_per_toque_companero");
    if (a2) pregunta("escrita", "Prensa escrita", a2.tema, a2.piloto && nombres.includes(a2.piloto) ? a2.piloto : pA, a2);
  }

  // 3 · la web: un hilo de la temporada o lo que se pregunta siempre (racha, favoritismo, piques, el segundo piloto)
  const a3 = elegir((a) => a.fuente === "hilo");
  if (a3) pregunta("web", "Web especializada", a3.tema, a3.piloto && nombres.includes(a3.piloto) ? a3.piloto : pA, a3);
  else {
    const q = preguntaDeTemporada(s, tc, nombres, teams);
    if (q) pregunta("web", "Web especializada", q.tema, q.sobre, undefined, q.opciones, q.rival);
  }
  // (al menos dos medios: si la carrera no dio para más, la pregunta de siempre)
  if (medios.length < 2) {
    const q = preguntaDeTemporada(s, tc, nombres, teams, true);
    if (q && !medios.some((m) => m.id === "web")) pregunta("web", "Web especializada", q.tema, q.sobre, undefined, q.opciones, q.rival);
  }
  return { medios, encuentros };
}

/**
 * Las preguntas que antes se hacían en la sala de prensa 2D antes de la carrera (vestuario.ts): dos carreras sin
 * puntos, favoritismo, un pique, el segundo piloto que no arranca. Si no toca ninguna y `siempre`, el balance.
 */
function preguntaDeTemporada(s: SeasonState, tc: TrasCarrera, nombres: string[], teams: TeamDef[], siempre = false): { tema: string; sobre: string; rival?: string; opciones: OpcionEncuentro[] } | undefined {
  if (nombres.length < 2) return undefined;
  const ids = new Map(teams.flatMap((t) => t.pilotos.map((p) => p.nombre)).map((n, i) => [n, i] as [string, number]));
  const ds = driverStandings(s, ids.size);
  const pts = (n: string) => ds.find((x) => x.id === ids.get(n))?.points ?? 0;
  const [A, B] = [...nombres].sort((x, y) => pts(y) - pts(x));
  const op = (clave: "per_titular" | "per_templado" | "per_sin_comentarios", e: EfectoEncuentro): OpcionEncuentro => ({
    id: clave.slice(4), claveTexto: clave, tono: clave === "per_titular" ? "agresivo" : clave === "per_templado" ? "diplomatico" : "evasivo", efecto: acotarEfecto(e),
  });
  const last2 = s.rounds.slice(-2);
  const seco = last2.length === 2 && last2.every((r) => !(r.race ?? []).slice(0, 10).some((row) => nombres.some((n) => ids.get(n) === row.id)));
  if (seco) return { tema: "zm_racha", sobre: A, opciones: [op("per_titular", { moral: { [A]: 4, [B]: 1 }, repPrensa: 3 }), op("per_templado", { moral: { [A]: 3, [B]: 3 } }), op("per_sin_comentarios", { moral: { [A]: 2, [B]: 2 }, repPrensa: -2 })] };
  const ma = moralOf(s, A), mb = moralOf(s, B);
  if (s.rounds.length >= 2 && (Math.abs(ma - mb) > 12 || pts(A) - pts(B) >= 20)) return { tema: "zm_favorito", sobre: A, opciones: [op("per_titular", { moral: { [A]: 6, [B]: -8 }, repPrensa: 4 }), op("per_templado", { moral: { [A]: -1, [B]: 4 } }), op("per_sin_comentarios", { moral: { [A]: 2, [B]: -2 } })] };
  const rv = (s.rivals ?? []).find((r) => r.k >= 0.3 && (nombres.includes(r.a) !== nombres.includes(r.b)));
  if (rv) {
    const yo = nombres.includes(rv.a) ? rv.a : rv.b, el = yo === rv.a ? rv.b : rv.a;
    return { tema: "zm_rival", sobre: yo, rival: el, opciones: [op("per_titular", { moral: { [yo]: 3 }, rival: { a: yo, b: el, k: 0.2 }, repPrensa: 3 }), op("per_templado", { moral: { [yo]: -3 }, rival: { a: yo, b: el, k: -0.25 } }), op("per_sin_comentarios", {})] };
  }
  if (s.rounds.length >= 3 && mb < 50) return { tema: "zm_segundo", sobre: B, opciones: [op("per_titular", { moral: { [B]: -3, [A]: 3 }, repPrensa: 3 }), op("per_templado", { moral: { [B]: 5 } }), op("per_sin_comentarios", {})] };
  if (!siempre || !tc.pilotos.length) return undefined;
  return { tema: "zm_balance", sobre: A, opciones: [op("per_titular", { moral: { [A]: 2, [B]: 2 }, repPrensa: 4 }), op("per_templado", { repPrensa: 2 }), op("per_sin_comentarios", { repPrensa: -2 })] };
}

// ------------------------------------------------------------------------------------------------ debrief
export interface LineaDebrief {
  /** «estratega», «p<carId>» (piloto), «i<carId>» (su ingeniero) o «jefe» (tú). */
  quien: string;
  texto: string;
}

export interface Debrief {
  apertura: LineaDebrief[];
  /** Por piloto: lo que dice él, lo que matiza su ingeniero y tu respuesta (un encuentro con sus opciones). */
  pilotos: { carId: number; lineas: LineaDebrief[]; encuentro: Encuentro }[];
  cierre: LineaDebrief[];
}

const NOMBRE_DISP: Record<DisparadorPlanB, string> = { desgaste: "el desgaste", coche_seguridad: "el coche de seguridad", posiciones: "los puestos perdidos en la salida" };
const REGLA: Record<ReglaEquipo, string> = { libres: "libres para pelear", sin_riesgo: "sin riesgos entre ellos", congeladas: "posiciones congeladas" };
const elegirDe = <T>(xs: T[], v: number) => xs[((v % xs.length) + xs.length) % xs.length];

/** El debrief en el hospitality: el plan contra lo que pasó, la opinión de cada piloto y de su ingeniero. */
export function debrief(s: SeasonState, tc: TrasCarrera, semilla: number): Debrief {
  const rng = new Rng(semillaDe(semilla, tc.ronda, "despues_carrera", "debrief"));
  const v = () => rng.int(0, 999);
  // --- el estratega: el plan contra lo que pasó
  const apertura: LineaDebrief[] = [];
  const resumenPiloto = (p: PilotoTrasCarrera) => {
    const a = apellido(p.nombre);
    const res = p.status !== "fin" ? `fuera en carrera${p.causa ? ` (${p.causa})` : ""}` : `${p.pos}.º${p.salida ? ` desde el ${p.salida}.º` : ""}`;
    const plan = p.paradasPlanA === undefined
      ? ""
      : p.planB === "activo"
        ? `: saltó el plan B por ${NOMBRE_DISP[p.disparador ?? "desgaste"]} y pasamos a él`
        : p.planB === "ofrecido" || p.planB === "descartado"
          ? `: saltó el plan B y seguimos con el A`
          : p.paradas === p.paradasPlanA
            ? `: el plan A tal cual, ${p.paradas} ${p.paradas === 1 ? "parada" : "paradas"}`
            : `: el plan A decía ${p.paradasPlanA} ${p.paradasPlanA === 1 ? "parada" : "paradas"} y hicimos ${p.paradas}`;
    return `${a}, ${res}${plan}`;
  };
  apertura.push({ quien: "estratega", texto: elegirDe([
    `Repaso rápido. ${tc.pilotos.map(resumenPiloto).join(". ")}.`,
    `Vamos con los números. ${tc.pilotos.map(resumenPiloto).join(". ")}.`,
  ], v()) });
  if (tc.regla) {
    const reglaTxt = tc.reglaRota
      ? `La regla era ${REGLA[tc.regla]} y en la vuelta ${tc.reglaRota.vuelta} se tocaron. Eso no puede volver a pasar.`
      : `La regla era ${REGLA[tc.regla]} y se cumplió.`;
    const pri = tc.prioridad ? ` ${apellido(tc.prioridad)} tenía prioridad y ${tc.prioridadCumplida ? "acabó delante" : "no acabó delante"}.` : "";
    apertura.push({ quien: "estratega", texto: reglaTxt + pri });
  }

  // --- cada piloto y su ingeniero
  const pilotos = tc.pilotos.map((p) => {
    const a = apellido(p.nombre);
    const otro = tc.pilotos.find((x) => x !== p);
    const car = caracterOf(p.nombre);
    const bien = p.status === "fin" && (p.pos <= 3 || (p.salida !== undefined && p.salida - p.pos >= 3));
    const fuera = p.status !== "fin";
    const conB = p.planB === "activo";
    const ignoroB = p.planB === "ofrecido" || p.planB === "descartado";
    const toco = !!tc.reglaRota && !!otro;
    const sinPrioridad = tc.prioridad !== undefined && tc.prioridad !== p.nombre && !!otro;
    const frases: string[] = [];
    if (fuera) frases.push(elegirDe([`No hay mucho que analizar: me quedé fuera por ${causaAbandono(p.causa)}.`, `Abandonar duele más que cualquier estrategia, y más por ${causaAbandono(p.causa)}.`], v()));
    else if (bien) frases.push(elegirDe([`${p.pos}.º. El plan funcionó y el coche respondió.`, `Contento con el ${p.pos}.º: hicimos lo que dijimos en la reunión.`, `Así sí: ${p.pos}.º y sin dudas en el muro.`], v()));
    else frases.push(elegirDe([`${p.pos}.º. Me quedé corto y no fue solo culpa del coche.`, `${p.pos}.º no es lo que veníamos a buscar.`, `Con el ${p.pos}.º no puedo estar contento.`], v()));
    if (conB) frases.push(elegirDe(["Pasar al plan B fue la decisión correcta.", "El plan B nos salvó la carrera."], v()));
    else if (ignoroB) frases.push(elegirDe(["Saltó el plan B y nos quedamos con el A. Yo habría cambiado.", "Teníamos el plan B y no lo usamos. No lo entiendo."], v()));
    if (toco) frases.push(car === "volcanico" || car === "quejica" ? `Y lo de ${apellido(otro!.nombre)}... ya sabes lo que pienso.` : `Lo del toque con ${apellido(otro!.nombre)} lo tenemos que hablar los tres.`);
    else if (sinPrioridad && !tc.prioridadCumplida && !fuera) frases.push(`La prioridad era para ${apellido(tc.prioridad!)}, pero acabé delante. Algo dirá eso.`);
    else if (sinPrioridad) frases.push(elegirDe([`Lo de la prioridad para ${apellido(tc.prioridad!)}... lo acepté, pero no me gustó.`, `Respeté la prioridad. Espero que se tenga en cuenta.`], v()));
    const ing = conB
      ? "Los datos lo confirman: con el plan B ganamos tiempo."
      : ignoroB
        ? "Con los datos en la mano, seguir con el A no fue un error: las gomas aguantaron."
        : fuera
          ? "Tenemos la telemetría hasta el final. Mañana sabremos qué falló."
          : bien
            ? "La degradación fue la prevista. Buen trabajo de todos."
            : "Perdimos tiempo en las tandas largas; el reglaje no era el de los libres.";
    const lineas: LineaDebrief[] = [{ quien: `p${p.carId}`, texto: frases.join(" ") }, { quien: `i${p.carId}`, texto: ing }];
    const moral = moralOf(s, p.nombre);
    // (tu respuesta: reconocerle, exigirle o cerrar el tema; con su voz de siempre al replicar)
    const hilo = toco ? (s.cronica?.hilos ?? []).find((h) => h.tipo === "pique_companeros" && h.hasta === undefined && h.pilotos.includes(p.nombre)) : undefined;
    const encuentro: Encuentro = {
      id: `debrief_${p.carId}`,
      tipo: "debrief", prioridad: 1, obligatorio: true, icono: "📋", rolNpc: "piloto", quien: p.nombre, caracter: car,
      tema: bien ? "mi_piloto_euforia" : "mi_piloto_balance", variante: v(), momento: "despues_carrera", ronda: tc.ronda,
      ...(hilo ? { ancla: { id: `debrief:${hilo.id}`, fuente: "hilo" as const, rol: "mi_piloto" as const, tema: "ctx_pique_companeros", polaridad: "malo" as const, piloto: p.nombre, otro: otro?.nombre, hiloId: hilo.id, datos: {}, peso: 1, resumen: hilo.ultimo } } : {}),
      contexto: { pilotoPropio: p.nombre, companero: otro?.nombre, moral, circuitoId: tc.circuitId },
      opciones: [
        { id: "apoyar", claveTexto: "piloto_apoyar", tono: "cercano", efecto: acotarEfecto({ moral: { [p.nombre]: bien ? 3 : 4, ...(bien && otro ? { [otro.nombre]: -1 } : {}) }, ...(bien ? {} : { repPrensa: -1 }) }) },
        { id: "exigir", claveTexto: "piloto_exigir", tono: "agresivo", efecto: acotarEfecto({ moral: { [p.nombre]: moral >= 55 || bien ? 2 : -3 }, repPrensa: 2 }) },
        { id: "calmar", claveTexto: "piloto_calmar", tono: "diplomatico", efecto: acotarEfecto({ moral: { [p.nombre]: 1 }, ...(otro ? { rival: { a: p.nombre, b: otro.nombre, k: -0.15 } } : {}) }) },
      ],
      alIgnorar: acotarEfecto({ moral: { [p.nombre]: -2 } }),
    };
    const hecho = resueltoAhora(s, encuentro.id);
    if (hecho !== undefined) encuentro.resuelto = hecho;
    return { carId: p.carId, lineas, encuentro };
  });
  const cierre: LineaDebrief[] = [{ quien: "estratega", texto: elegirDe(["Apuntado todo. Lo llevamos a la próxima reunión.", "Con esto preparamos el próximo gran premio.", "Gracias a todos. Nos vemos en la fábrica."], v()) }];
  return { apertura, pilotos, cierre };
}

/**
 * Un después de carrera de ejemplo para la página de prueba (`?trascarrera=prueba`) y los tests: tu primer piloto
 * remonta hasta el podio con el plan B; el segundo abandona tras tocarse con su compañero, con posiciones congeladas.
 */
export function trasCarreraDePrueba(mio: TeamDef, teams: TeamDef[], ronda = 2, circuitId = "monza", simulada = false): TrasCarrera {
  const ids = teams.flatMap((t) => t.pilotos.map((p) => ({ t, p })));
  const [a, b] = mio.pilotos.map((p) => ({ nombre: p.nombre, carId: ids.findIndex((x) => x.p.nombre === p.nombre) }));
  const rival = teams.find((t) => t.id !== mio.id)?.pilotos[0]?.nombre;
  const h = (x: Partial<Hecho> & Pick<Hecho, "tipo">): Hecho => ({ sesion: "RACE", mio: true, peso: 0.7, texto: "", ...x });
  const hechos: Hecho[] = [
    h({ tipo: "podio", piloto: a.nombre, n: 3, peso: 0.85 }),
    h({ tipo: "remontada", piloto: a.nombre, n: 5, ref: 8, peso: 0.7 }),
    ...(b ? [h({ tipo: "abandono", piloto: b.nombre, n: 23, causa: "daños tras el toque", peso: 0.9 }), h({ tipo: "toque", piloto: b.nombre, otro: a.nombre, n: 22, peso: 0.95 })] : []),
    ...(rival ? [h({ tipo: "ganador_rival", piloto: rival, mio: false, peso: 0.5 })] : []),
  ];
  return {
    ronda, circuitId, simulada, hechos,
    pilotos: [
      { carId: a.carId, nombre: a.nombre, salida: 8, pos: 3, status: "fin", paradas: 2, paradasPlanA: 1, planB: "activo", disparador: "desgaste", compromiso: 0.5 },
      ...(b ? [{ carId: b.carId, nombre: b.nombre, salida: 5, pos: 18, status: "out" as const, causa: "daños tras el toque", paradas: 0, paradasPlanA: 1, planB: "armado" as const, disparador: "coche_seguridad" as const, compromiso: -0.2 }] : []),
    ],
    ...(b ? { regla: "congeladas" as const, reglaRota: { vuelta: 22 }, prioridad: a.nombre, prioridadCumplida: true } : {}),
  };
}
