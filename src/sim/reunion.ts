// Reunión de estrategia antes de la carrera, una hora y media antes de la salida. Puro y determinista.
//
// Da lo que hace falta para decidir en una pantalla: por piloto, las estrategias que propone el estratega contando el
// tráfico y la gestión de las gomas (planificador.ts), la que pide él según su carácter y su puesto, y la cuenta de
// cualquier otra que montes en el editor; el ritmo de los libres (`WeekendState.longRuns`) y la previsión. Tú decides
// el plan, el plan B, las órdenes condicionales y la regla entre tus pilotos. El piloto al que haces caso se compromete
// más con el plan; al que contradices, menos (y con poco compromiso obedece peor al muro: `disobeys` en session.ts).
//
// La pantalla está en src/ui/reunion.ts y la decisión se guarda en `WeekendState.reunion`.
import { Weekend, type WeekendState } from "./weekend";
import { pitLoss, type Stint } from "./strategy";
import { juegos, planificador, planInvalido, type PlanEstimado, type Planificador } from "./planificador";
import { COMPOUNDS, WET, type Compound } from "./tyres";
import { caracterOf, hash, type Caracter } from "./caracter";
import { clamp } from "./rng";
import type { Car, DisparadorPlanB, Ordenes, ReglaEquipo, Session } from "./session";
import { hechosDelFinde, rasgosCircuito, type Hilo, type RasgosCircuito } from "./cronica";
import type { Track } from "./track";
import type { TeamDef } from "./session";

export type { DisparadorPlanB, Ordenes, ReglaEquipo };

/** La reunión, en minutos antes de la salida. */
export const ANTES = 90;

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
  /** Puesto en meta que calcula el estratega, a qué puesto sale tras cada parada y vueltas atascado. */
  pos: number;
  salidas: number[];
  trafico: number;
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
  /** El plan, propuesto o montado en el editor. */
  planA: Stint[];
  planB: Stint[] | null;
  disparador: DisparadorPlanB;
  ordenes?: Ordenes;
}

/** Lo que se guarda en el fin de semana y lee la carrera (`Weekend.build`). */
export interface ReunionState {
  pilotos: { carId: number; planA: Stint[]; planB?: { stints: Stint[]; stops: number; disparador: DisparadorPlanB }; compromiso: number; ordenes?: Ordenes }[];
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

/** La reunión montada: los datos (siempre los mismos para el mismo fin de semana) y las cuentas del editor. */
export interface MesaReunion {
  datos: DatosReunion;
  /** La cuenta de un plan cualquiera de un piloto. */
  estima: (carId: number, stints: Stint[]) => PlanEstimado;
  /** Por qué no vale un plan (null: vale). */
  invalido: (carId: number, stints: { c: Compound; endLap: number }[]) => string | null;
  /** Juegos que le quedan de un compuesto. */
  quedan: (carId: number, c: Compound) => number;
}

/**
 * Lo que se sabe del ritmo de carrera de cada coche (s por vuelta frente al más rápido): la clasificación y, si rodó, su
 * tanda larga frente a la media de los que la hicieron con esas gomas.
 */
export function ritmosDelFinde(st: WeekendState): Map<number, number> | undefined {
  const q = (st.results.Q ?? []).filter((r) => Number.isFinite(r.best) && r.best > 0);
  if (q.length < 10 || new Set(q.map((r) => r.best)).size < 5) return undefined;
  const pole = Math.min(...q.map((r) => r.best));
  // (en carrera las diferencias se encogen frente a las de una vuelta a tope, y una vuelta mala no cuenta entera)
  const out = new Map(q.map((r) => [r.id, clamp((r.best - pole) * 0.7, 0, 2)]));
  const secas = Object.values(st.longRuns ?? {}).flat().filter((r) => r && !r.wet && r.n >= 5);
  for (const c of ["S", "M", "H"] as Compound[]) {
    const l = secas.filter((r) => r.c === c && out.has(r.id));
    if (l.length < 5) continue;
    const mejor = Math.min(...l.map((r) => r.avg));
    for (const r of l) out.set(r.id, out.get(r.id)! * 0.6 + clamp(r.avg - mejor, 0, 2) * 0.4);
  }
  return out;
}

/** Monta la mesa con la carrera como la montará el juego (sobre una copia del fin de semana). null si no toca carrera. */
export function montarReunion(st: WeekendState, track: Track, teams: TeamDef[], playerTeam: string, extra: { hilos?: Hilo[]; def?: any } = {}): MesaReunion | null {
  const wk0 = new Weekend(st, track, teams, playerTeam);
  if (wk0.nextKind() !== "RACE") return null;
  const copia = structuredClone(st);
  delete copia.reunion;
  const wk = new Weekend(copia, track, teams, playerTeam);
  const sess: Session = wk.build("RACE");
  const team = teams.find((t) => t.id === playerTeam);
  const grid = sess.lapOrder[0] ?? [];
  const mine = sess.cars.filter((c) => c.player);
  const lluvia = team ? wk.outlook(team.meteo).find((o) => o.kind === "RACE")?.rain ?? 0 : 0;
  const k = mine[0]?.e.knowledge;
  const errorDesgaste = k ? Math.round(((k.noise.M + k.noise.H + k.noise.S) / 3) * 100) : 0;
  const ritmos = ritmosDelFinde(st);
  const cuentas = new Map<number, Planificador>(mine.map((c) => [c.id, planificador(sess, c, c.e.knowledge, ritmos)]));
  const pilotos: PilotoReunion[] = mine.map((c: Car) => {
    const props = cuentas.get(c.id)!.propuestas(3);
    const mejor = Math.min(...props.map((o) => o.total));
    const opts = props.map((o) => opcionDe(o, mejor));
    const salida = grid.indexOf(c.id) + 1 || mine.length;
    const p = preferencias(c.id, c.d.nombre, c.d.abrev, salida, opts, `${st.seed}:${st.circuitId}`);
    // la crónica del fin de semana: su tanda larga y lo que le pasó en la clasificación
    const hs = hechosDelFinde(st.hechos).filter((h) => h.piloto === c.d.nombre);
    const tl = hs.filter((h) => h.tipo === "tanda_larga").pop();
    if (tl && tl.n !== undefined && tl.ref !== undefined && tl.c) {
      const mas = tl.n > tl.ref;
      p.dato = `En ${SES_CORTA[tl.sesion] ?? "los libres"} perdió ${n3(tl.n)} s por vuelta con el ${NOMBRE_C[tl.c]}, ${mas ? "más" : "menos"} que la media (${n3(tl.ref)}): ${mas ? "es duro con las gomas" : "las cuida bien"}.`;
    }
    return p;
  });
  const ids = new Set(mine.map((c) => c.id));
  const tandasLargas = Object.values(st.longRuns ?? {}).some((rs) => (rs ?? []).some((r) => ids.has(r.id) && !r.wet));
  const pique = (extra.hilos ?? []).find((h) => h.tipo === "pique_companeros" && h.hasta === undefined);
  const tension = pique ? `Ojo: entre ${apellidoDe(pique.pilotos[0])} y ${apellidoDe(pique.pilotos[1])} hay tensión${pique.intensidad > 0.5 ? " de verdad" : ""}. ${pique.ultimo}` : undefined;
  const de = (id: number) => mine.find((c) => c.id === id)!;
  return {
    datos: {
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
    },
    estima: (id, stints) => cuentas.get(id)!.estima(stints),
    invalido: (id, stints) => planInvalido(sess, de(id), stints),
    quedan: (id, c) => juegos(de(id), c).length,
  };
}

/** Solo los datos. */
export const prepararReunion = (...a: Parameters<typeof montarReunion>): DatosReunion | null => montarReunion(...a)?.datos ?? null;

/** Un plan calculado como opción de la reunión; `mejor`: el tiempo del más rápido con el que se compara. */
export function opcionDe(o: PlanEstimado, mejor: number): OpcionReunion {
  const p: PlanReunion = { stints: o.stints.map((x) => ({ ...x })), stops: o.stops };
  return { ...p, delta: o.total - mejor, ifWorse: o.ifWorse, riesgo: riesgoDe(o.ifWorse), nombre: nombrePlan(p), pos: o.pos, salidas: o.salidas, trafico: o.trafico };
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

/** Qué recomienda el estratega y qué pide el piloto (según su carácter y su salida), y por qué. La primera opción es la del estratega. */
export function preferencias(carId: number, nombre: string, abrev: string, salida: number, opciones: OpcionReunion[], semilla: string): PilotoReunion {
  const car = caracterOf(nombre);
  const clave = `${semilla}:${nombre}`;
  const base: PilotoReunion = {
    carId, nombre, abrev, caracter: car, salida, opciones,
    recomendada: 0, motivoEstratega: "", prefPiloto: 0, motivoPiloto: "",
  };
  if (!opciones.length) {
    base.motivoEstratega = "No hay estrategias de seco que comparar: decidiremos con la pista.";
    base.motivoPiloto = "Lo que diga el equipo.";
    return base;
  }
  const o = opciones;
  const rec = 0;
  const et = (i: number) => etiquetaPlan(o[i]);
  const paradas = o[0].salidas.length === 1 ? `Al parar sales ${o[0].salidas[0]}.º` : `Al parar sales ${o[0].salidas.map((x) => `${x}.º`).join(" y ")}`;
  const atasco = o[0].trafico >= 5 ? ` y calculo unas ${o[0].trafico} vueltas en tráfico` : " y casi sin tráfico";
  const rapida = o.reduce((b, x, i) => (x.delta < o[b].delta - 1 ? i : b), 0);
  base.motivoEstratega = `${may(et(0))}. ${o[0].salidas.length ? `${paradas}${atasco}.` : ""}${rapida ? ` ${may(et(rapida))} es ${n1(o[0].delta - o[rapida].delta)} s más rápido, pero si las gomas se gastan más de la cuenta perdemos ${n1(o[rapida].ifWorse)} s.` : ""}`;
  // la más segura entre las que no cuestan más de 5 s
  let ing = rec;
  for (let i = 0; i < o.length; i++) if (o[i].delta <= o[rec].delta + 5 && o[i].ifWorse < o[ing].ifWorse - 0.5) ing = i;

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
    pref = rapida;
    motivo = pref === rec
      ? elige([`He mirado los números con mi ingeniero. ${may(et(pref))} es lo correcto.`, `Los datos son claros: ${et(pref)}.`], `${clave}:cer`)
      : `${may(et(pref))} es lo más rápido y el riesgo está medido. Yo lo haría.`;
  } else if (car === "calmado" || car === "autocritico") {
    pref = ing;
    motivo = ing === rec
      ? elige([`Me parece bien. ${may(et(pref))} y a no complicarse.`, `Por mí, perfecto. Lo importante es tener gomas al final.`], `${clave}:cal`)
      : `Yo iría a lo seguro: ${et(pref)}. Prefiero no quedarme sin gomas al final.`;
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

/** El plan B que propone el estratega para un plan: el que cambia el número de paradas, si lo hay. */
export function sugerirPlanB(p: PilotoReunion, planA: Stint[]): Stint[] | null {
  const otras = p.opciones.filter((o) => seqDe(o.stints) !== seqDe(planA));
  return (otras.find((o) => o.stops !== planA.length - 1) ?? otras[0])?.stints ?? null;
}

const seqDe = (s: { c: Compound }[]) => s.map((x) => x.c).join("");

/** Compromiso de cada piloto con lo que has decidido (−1 a 1): cuenta si haces las paradas y las gomas que pide. */
export function compromisoDe(p: PilotoReunion, e: EleccionPiloto, regla: ReglaEquipo, prioridad: number | undefined, companeros: PilotoReunion[]): number {
  const peso = PESO[p.caracter], pide = p.opciones[p.prefPiloto];
  let k = 0;
  if (!pide) return 0;
  if (seqDe(e.planA) === seqDe(pide.stints)) k += 0.5;
  else if (e.planA.length === pide.stints.length) k += 0.1;
  else k -= 0.4 * peso;
  if (e.planB) k += 0.05;
  const mate = companeros.find((x) => x.carId !== p.carId);
  if (mate) {
    if (prioridad !== undefined) k += prioridad === p.carId ? 0.2 : -0.3 * peso;
    if (regla === "congeladas") k += p.salida < mate.salida ? 0.1 : -0.25 * peso;
  }
  return Math.round(clamp(k, -1, 1) * 100) / 100;
}

/** La decisión que se guarda en el fin de semana. */
export function decidirReunion(d: DatosReunion, elecciones: EleccionPiloto[], regla: ReglaEquipo, prioridad?: number): ReunionState {
  const copia = (s: Stint[]) => s.map((x) => ({ ...x }));
  const pilotos = d.pilotos.flatMap((p) => {
    const e = elecciones.find((x) => x.carId === p.carId);
    if (!e || !e.planA.length) return [];
    return [{
      carId: p.carId,
      planA: copia(e.planA),
      planB: e.planB ? { stints: copia(e.planB), stops: e.planB.length - 1, disparador: e.disparador } : undefined,
      compromiso: compromisoDe(p, e, regla, prioridad, d.pilotos),
      ordenes: e.ordenes && Object.values(e.ordenes).some(Boolean) ? { ...e.ordenes } : undefined,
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
