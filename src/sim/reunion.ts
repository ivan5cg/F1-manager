// Reunión de estrategia antes de la carrera (PLAN-PADDOCK-GP.md, fase 1). Puro y determinista.
//
// En el hospitality, el estratega expone lo que sabe el equipo (las 2-3 mejores estrategias de `planOptions`, la
// pérdida en boxes, la lluvia y el error que queda en el desgaste), cada piloto pide la suya según su carácter y su
// puesto de salida y su ingeniero de pista matiza. Tú decides por piloto el plan A y el plan B (con lo que lo hace
// saltar) y la regla entre tus pilotos. El piloto al que haces caso se compromete más con el plan; al que contradices,
// menos (y con poco compromiso obedece peor al muro: `disobeys` en session.ts).
//
// Este módulo da los datos de la reunión, las frases de cada uno y la decisión que se guarda en el fin de semana
// (`WeekendState.reunion`). La escena (3D o 2D) está en src/ui/reunion.ts y src/paddock/reunion3d.ts.
import { Weekend, type WeekendState } from "./weekend";
import { pitLoss, planOptions, type Stint } from "./strategy";
import { COMPOUNDS, WET, type Compound } from "./tyres";
import { caracterOf, hash, type Caracter } from "./caracter";
import { clamp } from "./rng";
import type { DisparadorPlanB, ReglaEquipo } from "./session";
import { hechosDelFinde, rasgosCircuito, type Hilo, type RasgosCircuito } from "./cronica";
import type { Track } from "./track";
import type { TeamDef } from "./session";

export type { DisparadorPlanB, ReglaEquipo };

export interface PlanReunion { stints: Stint[]; stops: number }
export type Riesgo = "bajo" | "medio" | "alto";
export interface OpcionReunion extends PlanReunion {
  /** s respecto a la más rápida. */
  delta: number;
  /** s que perdería si los neumáticos se gastan un 15 % más de lo que cree el equipo. */
  ifWorse: number;
  riesgo: Riesgo;
  /** «1 parada: medio y duro». */
  nombre: string;
}

export interface PilotoReunion {
  carId: number;
  nombre: string;
  abrev: string;
  caracter: Caracter;
  /** Puesto de salida (1 = pole). */
  salida: number;
  opciones: OpcionReunion[];
  /** Lo que recomienda el estratega (índice en `opciones`) y por qué. */
  recomendada: number;
  motivoEstratega: string;
  /** Lo que pide el piloto y por qué (con su voz). */
  prefPiloto: number;
  motivoPiloto: string;
  /** Lo que prefiere su ingeniero de pista y por qué. */
  prefIngeniero: number;
  motivoIngeniero: string;
  /** Crónica (fase 2): lo que midió en su tanda larga de los libres, en boca del estratega. */
  dato?: string;
}

export interface DatosReunion {
  circuitoId: string;
  vueltas: number;
  /** Lo que se pierde en una parada (s), con el paso por el pit-lane. */
  perdidaBoxes: number;
  /** Probabilidad de lluvia en la carrera según tu meteorólogo (0 a 1). */
  lluvia: number;
  /** Se sale en mojado: las estrategias son para cuando se seque. */
  salidaMojada: boolean;
  /** Error que le queda al equipo en el desgaste (%), según las tandas largas de los libres. */
  errorDesgaste: number;
  /** Tus pilotos rodaron tandas largas en seco en los libres (si no, el desgaste es el de la fábrica). */
  tandasLargas: boolean;
  /** Crónica (fase 2): lo que el circuito pide a la estrategia, en una frase. */
  circuito?: string;
  /** Crónica (fase 2): la tensión entre tus pilotos, si la hay (para la regla de equipo). */
  tension?: string;
  pilotos: PilotoReunion[];
}

/** Lo que eliges para cada piloto. */
export interface EleccionPiloto {
  carId: number;
  planA: number;
  /** Índice del plan B en las opciones del piloto, o null si no hay plan B. */
  planB: number | null;
  disparador: DisparadorPlanB;
}

/** Lo que se guarda en el fin de semana y lee la carrera (`Weekend.build`). */
export interface ReunionState {
  pilotos: { carId: number; planA: Stint[]; planB?: { stints: Stint[]; stops: number; disparador: DisparadorPlanB }; compromiso: number }[];
  regla: ReglaEquipo;
  /** Tu piloto con prioridad en la estrategia (con dos pilotos). */
  prioridad?: number;
  /** La saltaste: el equipo elige como siempre en la parrilla y no hay compromiso ni plan B. */
  auto?: boolean;
}

export const DISPARADORES: Record<DisparadorPlanB, { nombre: string; detalle: string }> = {
  desgaste: { nombre: "Si gastan más", detalle: "Si el neumático se gasta un 15 % más de lo previsto." },
  coche_seguridad: { nombre: "Con coche de seguridad", detalle: "Si sale el coche de seguridad (o el virtual) a mitad de carrera." },
  posiciones: { nombre: "Si pierde puestos", detalle: "Si en la vuelta 3 ha perdido 3 puestos o más desde la salida." },
};

export const REGLAS: Record<ReglaEquipo, { nombre: string; detalle: string }> = {
  libres: { nombre: "Libres para pelear", detalle: "Pueden atacarse como a cualquier otro." },
  sin_riesgo: { nombre: "Sin riesgos entre ellos", detalle: "Pelean, pero sin maniobras duras entre compañeros." },
  congeladas: { nombre: "Posiciones congeladas", detalle: `No se atacan hasta las 10 últimas vueltas.` },
};

/** Lo que puede costar una estrategia frente a la más rápida para que se hable de ella en la reunión (s). */
export const MAX_DELTA = 60;

const NOMBRE_C: Record<Compound, string> = { S: "blando", M: "medio", H: "duro", I: "intermedio", W: "de lluvia" };
const riesgoDe = (x: number): Riesgo => (x < 4 ? "bajo" : x < 9 ? "medio" : "alto");
const unaS = (n: number) => `${n} ${n === 1 ? "parada" : "paradas"}`;
const n1 = (x: number) => x.toFixed(1).replace(".", ",");

const listaC = (p: PlanReunion) => {
  const cs = p.stints.map((s) => NOMBRE_C[s.c]);
  return cs.length === 1 ? cs[0] : `${cs.slice(0, -1).join(", ")} y ${cs[cs.length - 1]}`;
};
/** «1 parada · medio y duro» (para los botones). */
export function nombrePlan(p: PlanReunion): string {
  return `${p.stops === 0 ? "Sin parar" : unaS(p.stops)} · ${listaC(p)}`;
}
/** «una parada con medio y duro» (para las frases). */
export function etiquetaPlan(p: PlanReunion): string {
  const n = ["sin parar", "una parada", "dos paradas", "tres paradas"][p.stops] ?? unaS(p.stops);
  return p.stops === 0 ? `ir sin parar con ${listaC(p)}` : `${n} con ${listaC(p)}`;
}
const may = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** «medio hasta la vuelta 22 y duro hasta el final». */
export function describirPlan(p: PlanReunion): string {
  const partes = p.stints.map((s, i) => (i === p.stints.length - 1 ? `${NOMBRE_C[s.c]} hasta el final` : `${NOMBRE_C[s.c]} hasta la vuelta ${s.endLap}`));
  return partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}`;
}

/** Variante determinista de una lista de frases. */
const elige = <T>(lista: T[], clave: string): T => lista[hash(clave) % lista.length];

/** Cuánto pesa en cada carácter que no le hagas caso (y que le quites la prioridad). */
const PESO: Record<Caracter, number> = { volcanico: 1.3, quejica: 1.1, socarron: 0.8, cerebral: 0.7, calmado: 0.5, autocritico: 0.5, novato: 0.4 };

/**
 * Los datos de la reunión, con la carrera montada como la montará el juego (sobre una copia del fin de semana: montar
 * la sesión no puede tocar los juegos ni lo que sabe el equipo). null si lo siguiente no es la carrera.
 */
export function prepararReunion(st: WeekendState, track: Track, teams: TeamDef[], playerTeam: string, extra: { hilos?: Hilo[]; def?: any } = {}): DatosReunion | null {
  const wk0 = new Weekend(st, track, teams, playerTeam);
  if (wk0.nextKind() !== "RACE") return null;
  const wk = new Weekend(structuredClone(st), track, teams, playerTeam);
  const sess = wk.build("RACE");
  const team = teams.find((t) => t.id === playerTeam);
  const grid = sess.lapOrder[0] ?? [];
  const mine = sess.cars.filter((c) => c.player);
  const lluvia = team ? wk.outlook(team.meteo).find((o) => o.kind === "RACE")?.rain ?? 0 : 0;
  const k = mine[0]?.e.knowledge;
  const errorDesgaste = k ? Math.round(((k.noise.M + k.noise.H + k.noise.S) / 3) * 100) : 0;
  const pilotos: PilotoReunion[] = mine.map((c) => {
    // (planOptions da siempre una alternativa, aunque cueste minutos: en la reunión no se discute lo que no tiene sentido)
    const opts = planOptions(sess, c, c.e.knowledge, 3).filter((o) => o.delta <= MAX_DELTA).map((o) => {
      const p: PlanReunion = { stints: o.plan.stints.map((x) => ({ ...x })), stops: o.stops };
      return { ...p, delta: o.delta, ifWorse: o.ifWorse, riesgo: riesgoDe(o.ifWorse), nombre: nombrePlan(p) };
    });
    const salida = grid.indexOf(c.id) + 1 || mine.length;
    const p = preferencias(c.id, c.d.nombre, c.d.abrev, salida, opts, `${st.seed}:${st.circuitId}`);
    // la crónica del fin de semana: su tanda larga y lo que le pasó en la clasificación
    const hs = hechosDelFinde(st.hechos).filter((h) => h.piloto === c.d.nombre);
    const tl = hs.filter((h) => h.tipo === "tanda_larga").pop();
    if (tl && tl.n !== undefined && tl.ref !== undefined && tl.c) {
      const mas = tl.n > tl.ref;
      p.dato = `En ${SES_CORTA[tl.sesion] ?? "los libres"} perdió ${n3(tl.n)} s por vuelta con el ${NOMBRE_C[tl.c]}, ${mas ? "más" : "menos"} que la media (${n3(tl.ref)}): ${mas ? "es duro con las gomas" : "las cuida bien"}.`;
    }
    const q = hs.find((h) => (h.sesion === "Q" || h.sesion === "SQ") && (h.tipo === "molestado" || h.tipo === "eliminado"));
    if (q && p.opciones.length) {
      const pre = q.tipo === "molestado" ? `Lo de ${apellidoDe(q.otro)} en la clasificación todavía me escuece. ` : `Después de lo de la clasificación, necesito una carrera limpia.`;
      p.motivoPiloto = q.tipo === "molestado" ? pre + p.motivoPiloto : `${pre} ${p.motivoPiloto}`;
    }
    return p;
  });
  const ids = new Set(mine.map((c) => c.id));
  const tandasLargas = Object.values(st.longRuns ?? {}).some((rs) => (rs ?? []).some((r) => ids.has(r.id) && !r.wet));
  const pique = (extra.hilos ?? []).find((h) => h.tipo === "pique_companeros" && h.hasta === undefined);
  const tension = pique ? `Ojo: entre ${apellidoDe(pique.pilotos[0])} y ${apellidoDe(pique.pilotos[1])} hay tensión${pique.intensidad > 0.5 ? " de verdad" : ""}. ${pique.ultimo}` : undefined;
  return {
    circuitoId: st.circuitId,
    vueltas: sess.laps,
    perdidaBoxes: Math.round((pitLoss(sess) + (mine[0]?.team.boxes ?? 0)) * 10) / 10,
    lluvia,
    salidaMojada: mine.some((c) => sess.startWater(c) > WET.si),
    errorDesgaste,
    tandasLargas,
    circuito: extra.def ? fraseEstrategia(rasgosCircuito(extra.def)) : undefined,
    tension,
    pilotos,
  };
}

const SES_CORTA: Partial<Record<string, string>> = { FP1: "los Libres 1", FP2: "los Libres 2", FP3: "los Libres 3" };
const n3 = (x: number) => x.toFixed(3).replace(".", ",");
const apellidoDe = (n?: string) => (n ? n.split(" ").slice(1).join(" ") || n : "");

/** Lo que el circuito pide a la estrategia, en boca del estratega. */
function fraseEstrategia(r: RasgosCircuito): string | undefined {
  if (r.adelantar === "muy_dificil") return "Aquí adelantar es casi imposible: la posición en pista vale más que unas gomas nuevas.";
  if (r.degradacion === "alta") return "Este asfalto se come las gomas: nadie va a poder alargar las tandas como quiera.";
  if (r.adelantar === "dificil") return "Aquí cuesta adelantar: una parada de más hay que ganarla en boxes, no en pista.";
  if (r.degradacion === "baja") return "Las gomas aguantan: el que se atreva a ir largo puede ganar mucho.";
  if (r.adelantar === "facil") return "Aquí se adelanta bien: unas gomas más frescas se notan en pista.";
  return undefined;
}

/** Quién quiere qué y por qué: el estratega, el piloto (según su carácter y su salida) y su ingeniero. */
export function preferencias(carId: number, nombre: string, abrev: string, salida: number, opciones: OpcionReunion[], semilla: string): PilotoReunion {
  const car = caracterOf(nombre);
  const clave = `${semilla}:${nombre}`;
  const base: PilotoReunion = {
    carId, nombre, abrev, caracter: car, salida, opciones,
    recomendada: 0, motivoEstratega: "", prefPiloto: 0, motivoPiloto: "", prefIngeniero: 0, motivoIngeniero: "",
  };
  if (!opciones.length) {
    base.motivoEstratega = "No hay estrategias de seco que comparar: decidiremos con la pista.";
    base.motivoPiloto = "Lo que diga el equipo.";
    base.motivoIngeniero = "Esperamos a ver cómo está la pista.";
    return base;
  }
  const o = opciones;
  // estratega: la más rápida, salvo que sea arriesgada y haya otra parecida más segura
  let rec = 0;
  if (o[0].riesgo === "alto") {
    const alt = o.findIndex((x, i) => i > 0 && x.riesgo !== "alto" && x.delta <= 4);
    if (alt >= 0) rec = alt;
  }
  base.recomendada = rec;
  const et = (i: number) => etiquetaPlan(o[i]);
  base.motivoEstratega = rec === 0
    ? o.length > 1
      ? `Lo más rápido, con lo que sabemos, es ${et(0)}. ${may(et(1))} cuesta ${n1(o[1].delta)} s más.`
      : `Con los juegos que quedan, lo único que tiene sentido es ${et(0)}.`
    : `Sobre el papel, ${et(0)} es ${n1(o[rec].delta)} s más rápido, pero si las gomas se gastan un 15 % más perdemos ${n1(o[0].ifWorse)} s. Me quedo con ${et(rec)}.`;

  // ingeniero de pista: la más segura entre las que no cuestan más de 5 s
  let ing = rec;
  for (let i = 0; i < o.length; i++) if (o[i].delta <= 5 && o[i].ifWorse < o[ing].ifWorse - 0.5) ing = i;
  base.prefIngeniero = ing;
  base.motivoIngeniero = ing === rec && o[ing].riesgo === "alto"
    ? elige([
      `Estoy con el estratega, pero ojo: si las gomas se gastan un 15 % más, perdemos ${n1(o[ing].ifWorse)} s. Hay que vigilarlas desde la primera vuelta.`,
      `Es lo mejor que tenemos, aunque aquí las gomas sufren: con un 15 % más de desgaste, son ${n1(o[ing].ifWorse)} s. Por eso quiero un plan B claro.`,
    ], `${clave}:ing`)
    : ing === rec
    ? elige([
      `Estoy con el estratega. Si las gomas se gastan más de la cuenta, perdemos ${n1(o[ing].ifWorse)} s: asumible.`,
      `De acuerdo. Lo que hay que vigilar es el desgaste: con un 15 % más, son ${n1(o[ing].ifWorse)} s.`,
      `Lo mismo. Y si algo se tuerce, tenemos el plan B para reaccionar.`,
    ], `${clave}:ing`)
    : `Yo haría ${et(ing)}. Cuesta ${n1(o[ing].delta)} s, pero si las gomas se gastan más solo perdemos ${n1(o[ing].ifWorse)} s, no ${n1(o[rec].ifWorse)}.`;

  // piloto: según su carácter y desde dónde sale
  const masParadas = o.reduce((b, x, i) => (x.delta <= 12 && x.stops > o[b].stops ? i : b), rec);
  const menosParadas = o.reduce((b, x, i) => (x.delta <= 12 && x.stops < o[b].stops ? i : b), rec);
  const distinta = o.findIndex((x) => x.stops !== o[rec].stops && x.delta <= 15);
  let pref = rec;
  let motivo = "";
  const atras = salida >= 12;
  if (atras && distinta >= 0 && car !== "novato") {
    pref = distinta;
    motivo = elige([
      `Salgo ${salida}.º. Si hacemos lo mismo que todos, acabo ${salida}.º. Quiero ${et(pref)}: algo distinto.`,
      `Desde ahí atrás no me sirve la de manual. ${may(et(pref))}, y que se peleen los de delante.`,
    ], `${clave}:atras`);
  } else if ((car === "volcanico" || car === "quejica") && salida > 4 && masParadas !== rec) {
    pref = masParadas;
    motivo = elige([
      `Con gomas nuevas adelanto. Dadme ${et(pref)} y yo hago el resto en pista.`,
      `No quiero ir a gestionar. ${may(et(pref))}: atacar de principio a fin.`,
      `Siempre la conservadora... Yo haría ${et(pref)}. Para remontar hay que apretar.`,
    ], `${clave}:agr`);
  } else if ((car === "volcanico" || car === "quejica") && salida <= 3 && menosParadas !== rec) {
    pref = menosParadas;
    motivo = `Salgo delante: cada parada es una puerta abierta para el undercut. ${may(et(pref))}, y que me pasen en pista si pueden.`;
  } else if (car === "socarron" && salida > 6 && menosParadas !== rec) {
    pref = menosParadas;
    motivo = elige([
      `Yo me iría largo: ${et(pref)}. Que paren ellos, que yo tengo paciencia.`,
      `¿Sabéis qué funciona aquí? Parar menos que los demás. ${may(et(pref))}.`,
    ], `${clave}:soc`);
  } else if (car === "cerebral") {
    pref = rec === 0 || o[0].riesgo !== "alto" ? 0 : rec;
    motivo = pref === rec
      ? elige([`He mirado los números con mi ingeniero. ${may(et(pref))} es lo correcto.`, `Los datos son claros: ${et(pref)}.`], `${clave}:cer`)
      : `${may(et(0))} es lo más rápido y el riesgo está medido. Yo lo haría.`;
  } else if (car === "calmado" || car === "autocritico") {
    pref = ing;
    motivo = ing === rec
      ? elige([`Me parece bien. ${may(et(pref))} y a no complicarse.`, `Por mí, perfecto. Lo importante es tener gomas al final.`], `${clave}:cal`)
      : `Me fío más de lo que dice mi ingeniero: ${et(pref)}. Prefiero no quedarme sin gomas al final.`;
  } else {
    pref = rec;
    motivo = car === "novato"
      ? elige([`Lo que decidáis. Yo me concentro en la salida.`, `Vosotros tenéis los datos. ${may(et(pref))}, perfecto.`], `${clave}:nov`)
      : elige([`${may(et(pref))}. Me vale.`, `De acuerdo con el estratega.`], `${clave}:def`);
  }
  base.prefPiloto = pref;
  base.motivoPiloto = motivo;
  return base;
}

/** El plan B que propone el estratega para un plan A: el que cambia el número de paradas, con su disparador natural. */
export function sugerirPlanB(p: PilotoReunion, planA: number): { planB: number | null; disparador: DisparadorPlanB } {
  const a = p.opciones[planA];
  if (!a) return { planB: null, disparador: "desgaste" };
  let b = -1;
  for (let i = 0; i < p.opciones.length; i++) {
    if (i === planA) continue;
    if (b < 0 || (p.opciones[i].stops !== a.stops && p.opciones[b].stops === a.stops)) b = i;
  }
  if (b < 0) return { planB: null, disparador: "desgaste" };
  const bo = p.opciones[b];
  return { planB: b, disparador: bo.stops < a.stops ? "posiciones" : "desgaste" };
}

/** Compromiso de cada piloto con lo que has decidido (−1 a 1). */
export function compromisoDe(p: PilotoReunion, e: EleccionPiloto, regla: ReglaEquipo, prioridad: number | undefined, companeros: PilotoReunion[]): number {
  const peso = PESO[p.caracter];
  let k = 0;
  if (!p.opciones.length) return 0;
  if (e.planA === p.prefPiloto) k += 0.5;
  else k -= 0.4 * peso;
  if (e.planA === p.prefIngeniero) k += 0.15;
  if (e.planB !== null) k += 0.05;
  const mate = companeros.find((x) => x.carId !== p.carId);
  if (mate) {
    if (prioridad !== undefined) k += prioridad === p.carId ? 0.2 : -0.3 * peso;
    if (regla === "congeladas") k += p.salida < mate.salida ? 0.1 : -0.25 * peso;
  }
  return Math.round(clamp(k, -1, 1) * 100) / 100;
}

/** La decisión que se guarda en el fin de semana. */
export function decidirReunion(d: DatosReunion, elecciones: EleccionPiloto[], regla: ReglaEquipo, prioridad?: number): ReunionState {
  const pilotos = d.pilotos.flatMap((p) => {
    const e = elecciones.find((x) => x.carId === p.carId);
    const a = e ? p.opciones[e.planA] : undefined;
    if (!e || !a) return [];
    const b = e.planB !== null ? p.opciones[e.planB] : undefined;
    return [{
      carId: p.carId,
      planA: a.stints.map((x) => ({ ...x })),
      planB: b ? { stints: b.stints.map((x) => ({ ...x })), stops: b.stops, disparador: e.disparador } : undefined,
      compromiso: compromisoDe(p, e, regla, prioridad, d.pilotos),
    }];
  });
  return { pilotos, regla: d.pilotos.length > 1 ? regla : "libres", prioridad: d.pilotos.length > 1 ? prioridad : undefined };
}

/** Saltarse la reunión: decide el equipo, como antes. */
export const reunionAutomatica = (): ReunionState => ({ pilotos: [], regla: "libres", auto: true });

/** Moral de temporada que deja la reunión en cada piloto (por nombre): ±4 como mucho. */
export function moralDeReunion(d: DatosReunion, r: ReunionState): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of r.pilotos) {
    const pr = d.pilotos.find((x) => x.carId === p.carId);
    const m = Math.round(p.compromiso * 4);
    if (pr && m) out[pr.nombre] = m;
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ guion
export type Quien = { rol: "estratega" } | { rol: "jefe" } | { rol: "piloto"; carId: number } | { rol: "ingeniero"; carId: number };
export interface LineaReunion { quien: Quien; texto: string }

/** Lo que cuenta el estratega al empezar. */
export function lineasApertura(d: DatosReunion, gp: string): LineaReunion[] {
  const out: LineaReunion[] = [];
  const e = (texto: string): LineaReunion => ({ quien: { rol: "estratega" }, texto });
  out.push({ quien: { rol: "jefe" }, texto: `Vamos allá. ${gp}, ${d.vueltas} vueltas. ¿Qué tenemos?` });
  out.push(e(`Una parada aquí cuesta ${n1(d.perdidaBoxes)} s con el pit-lane. ${d.tandasLargas ? `Con las tandas largas de los libres, el desgaste lo tenemos con un error de un ${d.errorDesgaste} % arriba o abajo.` : `Sin tandas largas en los libres, el desgaste es el que dicen los datos de la fábrica: un ${d.errorDesgaste} % de error, arriba o abajo.`}`));
  if (d.circuito) out.push(e(d.circuito));
  if (d.salidaMojada) out.push(e(`Se sale en mojado. Lo que vamos a ver es para cuando se seque la pista.`));
  else if (d.lluvia >= 0.3) out.push(e(`El meteorólogo da un ${Math.round(d.lluvia * 100)} % de lluvia durante la carrera. Si llega, todo esto se tira y mandan las intermedias.`));
  else if (d.lluvia >= 0.1) out.push(e(`Poca lluvia a la vista: un ${Math.round(d.lluvia * 100)} %. Planificamos en seco.`));
  return out;
}

/** Lo de cada piloto: las opciones (el estratega), lo que pide el piloto y lo que matiza su ingeniero. */
export function lineasPiloto(p: PilotoReunion): LineaReunion[] {
  if (!p.opciones.length) return [{ quien: { rol: "estratega" }, texto: `${p.abrev}: ${p.motivoEstratega}` }];
  const o = p.opciones[p.recomendada];
  return [
    { quien: { rol: "estratega" }, texto: `${p.nombre.split(" ").slice(1).join(" ") || p.nombre} sale ${p.salida}.º. ${p.dato ? `${p.dato} ` : ""}${p.motivoEstratega} El plan sería: ${describirPlan(o)}.` },
    { quien: { rol: "piloto", carId: p.carId }, texto: p.motivoPiloto },
    { quien: { rol: "ingeniero", carId: p.carId }, texto: p.motivoIngeniero },
  ];
}

/** Cómo se lo toma cada piloto al acabar. */
export function lineasCierre(d: DatosReunion, r: ReunionState): LineaReunion[] {
  const out: LineaReunion[] = [];
  for (const rp of r.pilotos) {
    const p = d.pilotos.find((x) => x.carId === rp.carId);
    if (!p) continue;
    const k = rp.compromiso, clave = `${d.circuitoId}:${p.nombre}:cierre`;
    let texto: string;
    if (k >= 0.4) texto = elige(["Me gusta. Vamos a por ello.", "Perfecto. Sé lo que tengo que hacer.", "Buen plan. Salgo con ganas."], clave);
    else if (k >= -0.1) texto = elige(["Vale. Lo haremos así.", "Entendido.", "De acuerdo, aunque ya sabéis lo que pienso."], clave);
    else if (p.caracter === "volcanico" || p.caracter === "quejica") texto = elige(["Pues no lo veo. Que conste.", "Como siempre, a mí me toca lo peor.", "Vale... Pero cuando salga mal, acordaos de esta reunión."], clave);
    else if (p.caracter === "socarron") texto = "Bueno, vosotros mandáis. Ya hablaremos el lunes.";
    else texto = elige(["No es lo que quería, pero lo haré.", "Lo acepto. No me convence."], clave);
    out.push({ quien: { rol: "piloto", carId: p.carId }, texto });
  }
  if (r.pilotos.length > 1 && r.regla !== "libres")
    out.push({ quien: { rol: "estratega" }, texto: r.regla === "congeladas" ? "Y recordad: entre vosotros, posiciones congeladas hasta las diez últimas vueltas." : "Y entre vosotros, limpios. Nada de maniobras duras." });
  out.push({ quien: { rol: "jefe" }, texto: "Hecho. Nos vemos en la parrilla." });
  return out;
}
