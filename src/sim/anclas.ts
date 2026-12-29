// Encuentros con contexto (PLAN-PADDOCK-GP.md, fase 3). Puro y determinista.
//
// Cada encuentro del paddock se ancla a algo concreto de la crónica (src/sim/cronica.ts): un hecho de este fin de
// semana, uno del gran premio anterior, un hilo de la temporada, el mundo de fuera o el circuito. Aquí se sacan, para
// cada rol (ingeniero, tu piloto, piloto rival, jefe rival, periodista), los candidatos con sus datos (vueltas,
// décimas, puestos, nombres, pieza) y su peso; `encuentrosDe` elige uno por rol y, si no hay ninguno, no hay charla.
//
// Los datos van ya escritos (en español, con coma decimal) para que los textos solo tengan que poner los huecos:
// los textos viven en src/paddock/dialogosContexto.ts.
import { hechosDelFinde, hilosAbiertos, rasgosCircuito, type Hecho, type Hilo } from "./cronica";
import type { MomentoPaddock, TipoEncuentro } from "./encuentros";
import { teamStandings, type SeasonState } from "./season";
import type { SessionKind, TeamDef } from "./session";
import type { WeekendState } from "./weekend";
import { carRank, rivalryOf } from "./morale";
import { hash } from "./caracter";
import type { Rng } from "./rng";

export type FuenteAncla = "hecho" | "pasado" | "hilo" | "mundo" | "estado" | "circuito";
export type Polaridad = "bueno" | "malo" | "neutro";
/** Quién puede sacar un tema. */
export type RolAncla = "ingeniero" | "mi_piloto" | "piloto_rival" | "jefe_rival" | "periodista";

export interface Ancla {
  /** Único en el fin de semana: un mismo hecho o hilo no sale en dos charlas del mismo gran premio. */
  id: string;
  fuente: FuenteAncla;
  rol: RolAncla;
  /** El banco de textos que lo cuenta (src/paddock/dialogosContexto.ts). */
  tema: string;
  polaridad: Polaridad;
  /** El protagonista: tu piloto (o, para un piloto rival, el rival que te habla). */
  piloto?: string;
  /** El otro implicado (nombre completo). */
  otro?: string;
  /** El equipo rival implicado (para el piloto o el jefe que te habla). */
  equipoId?: string;
  hiloId?: string;
  /** Los huecos del texto, ya escritos. Ver MARCADORES_ANCLA. */
  datos: Record<string, string | number>;
  peso: number;
  /** El hecho o el hilo en una frase neutra (para depurar). */
  resumen: string;
}

/** Los huecos que pueden traer los datos de un ancla (además de los de siempre: {piloto}, {rival}, {equipo}...). */
export const MARCADORES_ANCLA = [
  "cuando", "Cuando", "sesion", "parte", "puesto", "parrilla", "puestos", "vuelta", "segundos", "causa", "otro",
  "compuesto", "deg", "media", "dif", "vueltas", "distancia", "area", "rinde", "carreras", "gp", "podios", "n",
  "rasgo", "mia", "prometido", "anio", "hasta", "donde", "puntos", "lado", "contra", "jefe", "mio",
] as const;

export interface EntornoAnclas {
  s: SeasonState;
  st?: WeekendState | null;
  momento: MomentoPaddock;
  mio: TeamDef;
  teams: TeamDef[];
  /** El circuito del fin de semana (para su carácter), si se tiene. */
  def?: any;
}

const apellido = (n?: string) => (n ? n.split(" ").slice(1).join(" ") || n : "");
const f1 = (x: number) => x.toFixed(1).replace(".", ",");
const f3 = (x: number) => x.toFixed(3).replace(".", ",");
const NOMBRE_C: Record<string, string> = { S: "blando", M: "medio", H: "duro", I: "intermedio", W: "de lluvia" };
const SES: Partial<Record<SessionKind, string>> = { TEST: "el test", FP1: "los Libres 1", FP2: "los Libres 2", FP3: "los Libres 3", SQ: "la clasificación sprint", Q: "la clasificación", SPRINT: "la sprint", RACE: "la carrera" };
const AREA: Record<string, string> = { aero: "paquete aerodinámico", motor: "evolución de motor", fiab: "mejora de fiabilidad" };
const PIEZAS_RIVAL = ["alerón delantero", "fondo plano", "difusor", "conducto de frenos", "alerón trasero", "pontón"];

/** «47 milésimas», «2,1 décimas», «1,3 segundos». */
export function distancia(s: number): string {
  if (s < 0.1) return `${Math.max(1, Math.round(s * 1000))} milésimas`;
  if (s < 1) return `${f1(s * 10)} décimas`;
  return `${f1(s)} segundos`;
}

/** La causa de un abandono lista para «por {causa}». */
export function causaAbandono(c?: string): string {
  if (!c) return "un problema en el coche";
  const r = c.replace(/, se retira en boxes$/, "");
  if (r === "descalificado" || r.startsWith("descalificado")) return "la descalificación";
  if (r.startsWith("avería")) return `una ${r}`;
  if (r.startsWith("accidente")) return `un ${r}`;
  if (r === "daños tras el toque") return "los daños del toque";
  if (r === "sin combustible") return "quedarse sin combustible";
  return r;
}

// ------------------------------------------------------------------------------------------------ cuándo pasó
const DIA: Record<"normal" | "sprint", Partial<Record<SessionKind, number>>> = {
  normal: { FP1: 1, FP2: 1, FP3: 2, Q: 2, RACE: 3 },
  sprint: { FP1: 1, SQ: 1, SPRINT: 2, Q: 2, RACE: 3 },
};
const ORDEN: SessionKind[] = ["TEST", "FP1", "FP2", "FP3", "SQ", "SPRINT", "Q", "RACE"];

/** La última sesión cerrada del fin de semana. */
function ultimaCerrada(st?: WeekendState | null): SessionKind | undefined {
  if (!st) return undefined;
  return [...ORDEN].reverse().find((k) => st.results[k]?.length);
}

/** «hoy», «ayer» o «el viernes»: cuándo fue una sesión vista desde el momento del fin de semana. */
function cuandoFue(st: WeekendState, k: SessionKind, momento: MomentoPaddock): string {
  const dias = DIA[st.sprint ? "sprint" : "normal"];
  const ult = ultimaCerrada(st);
  const hoy = momento === "antes_carrera" || momento === "despues_carrera" ? 3 : (ult ? dias[ult] ?? 1 : 1);
  const d = hoy - (dias[k] ?? hoy);
  return d <= 0 ? "hoy" : d === 1 ? "ayer" : "el viernes";
}

// ------------------------------------------------------------------------------------------------ hechos → anclas
/** Lo que cuenta un hecho de tu equipo, para tu piloto (o el ingeniero, si es una tanda larga). */
function anclaDeHecho(h: Hecho, fuente: "hecho" | "pasado", base: { cuando?: string; donde?: string; peso: number }, mios: string[]): Ancla[] {
  const id = `${fuente}:${h.sesion}:${h.tipo}:${h.piloto ?? ""}:${h.otro ?? ""}`;
  const p = h.piloto;
  const cuando = base.cuando ?? "";
  const datos: Record<string, string | number> = { cuando, sesion: SES[h.sesion] ?? "la sesión" };
  if (base.donde) datos.donde = base.donde;
  const peso = h.peso * base.peso;
  const a = (rol: RolAncla, tema: string, polaridad: Polaridad, extra: Record<string, string | number> = {}, quien = p, otro = h.otro, sufijo = ""): Ancla => ({
    id: id + sufijo, fuente, rol, tema, polaridad, piloto: quien, otro, datos: { ...datos, ...(otro ? { otro: apellido(otro) } : {}), ...extra }, peso, resumen: h.texto,
  });
  switch (h.tipo) {
    case "tanda_larga": {
      const ref = h.ref ?? 0, n = h.n ?? 0;
      const dif = ref > 0 ? `${Math.round((Math.abs(n - ref) / ref) * 100)} %` : "bastante";
      return [a("ingeniero", n > ref ? "ctx_tanda_gasta" : "ctx_tanda_cuida", n > ref ? "malo" : "bueno", {
        compuesto: NOMBRE_C[h.c ?? "M"] ?? "medio", deg: `${f3(Math.max(0, n))} s`, media: `${f3(ref)} s`, dif, vueltas: h.vueltas ?? 8,
      })];
    }
    case "molestado":
      return h.otro && !mios.includes(h.otro)
        ? [a("mi_piloto", "ctx_molestado", "malo"), a("piloto_rival", "ctx_rival_molestado", "malo", { otro: apellido(p) }, h.otro, p, ":rival")]
        : [a("mi_piloto", "ctx_molestado", "malo")];
    case "companero":
      if (h.sesion !== "Q" && h.sesion !== "SQ") return [];
      return [
        a("mi_piloto", "ctx_bate_companero", "bueno", { distancia: distancia(h.n ?? 0.1) }),
        a("mi_piloto", "ctx_batido_companero", "malo", { distancia: distancia(h.n ?? 0.1), otro: apellido(p) }, h.otro, p, ":batido"),
      ];
    case "eliminado":
      return [a("mi_piloto", "ctx_eliminado", "malo", { parte: h.parte ?? "la Q1", puesto: h.n ?? 16 }), a("periodista", "ctx_per_eliminado", "malo", { parte: h.parte ?? "la Q1", puesto: h.n ?? 16 }, p, undefined, ":per")];
    case "pole":
      return [a("mi_piloto", "ctx_pole", "bueno"), a("periodista", "ctx_per_pole", "bueno", {}, p, undefined, ":per")];
    case "victoria":
      return [a("mi_piloto", "ctx_victoria", "bueno"), a("periodista", "ctx_per_victoria", "bueno", {}, p, undefined, ":per")];
    case "podio":
      return [a("mi_piloto", "ctx_podio", "bueno", { puesto: h.n ?? 3 }), a("periodista", "ctx_per_podio", "bueno", { puesto: h.n ?? 3 }, p, undefined, ":per")];
    case "puntos":
      return [a("mi_piloto", "ctx_puntos", "neutro", { puesto: h.n ?? 8 }), a("periodista", "ctx_per_puntos", "neutro", { puesto: h.n ?? 8 }, p, undefined, ":per")];
    case "fuera_puntos":
      return [a("mi_piloto", "ctx_fuera_puntos", "malo", { puesto: h.n ?? 12 }), a("periodista", "ctx_per_fuera_puntos", "malo", { puesto: h.n ?? 12 }, p, undefined, ":per")];
    case "abandono": {
      const ex = { causa: causaAbandono(h.causa), vuelta: h.n ?? 1 };
      return [a("mi_piloto", "ctx_abandono", "malo", ex), a("periodista", "ctx_per_abandono", "malo", ex, p, undefined, ":per")];
    }
    case "remontada":
      const ex = { puestos: h.n ?? 4, parrilla: h.ref ?? 10, puesto: (h.ref ?? 10) - (h.n ?? 4) };
      return [a("mi_piloto", "ctx_remontada", "bueno", ex), a("periodista", "ctx_per_remontada", "bueno", ex, p, undefined, ":per")];
    case "perdida": {
      const ex = { puestos: h.n ?? 4, parrilla: h.ref ?? 5, puesto: (h.ref ?? 5) + (h.n ?? 4) };
      return [a("mi_piloto", "ctx_perdida", "malo", ex), a("periodista", "ctx_per_perdida", "malo", ex, p, undefined, ":per")];
    }
    case "toque": {
      const ex = { vuelta: h.n ?? 1 };
      if (h.otro && mios.includes(h.otro)) return [a("mi_piloto", "ctx_toque_companero", "malo", ex), a("periodista", "ctx_per_toque_companero", "malo", ex, p, h.otro, ":per")];
      return [a("mi_piloto", "ctx_toque", "malo", ex), ...(h.otro ? [a("piloto_rival", "ctx_rival_toque", "malo", { ...ex, otro: apellido(p) }, h.otro, p, ":rival")] : [])];
    }
    case "parada_lenta": {
      const ex = { segundos: `${f1(h.n ?? 5)} s`, vuelta: h.ref ?? 1 };
      return [a("mi_piloto", "ctx_parada_lenta", "malo", ex), a("periodista", "ctx_per_parada_lenta", "malo", ex, p, undefined, ":per")];
    }
    case "sancion": {
      const ex = { segundos: `${h.n ?? 5} s`, causa: h.causa ?? "de los comisarios" };
      return [a("mi_piloto", "ctx_sancion", "malo", ex), a("periodista", "ctx_per_sancion", "malo", ex, p, undefined, ":per")];
    }
    default:
      return [];
  }
}

/** Los hechos de los rivales que te tocan: el que gana, el que hace la pole (para el piloto y el jefe rivales). */
function anclaDeHechoRival(h: Hecho, fuente: "hecho" | "pasado", base: { cuando?: string; donde?: string; peso: number }, equipoId?: string, ronda = 0): Ancla[] {
  if ((h.tipo !== "ganador_rival" && h.tipo !== "pole_rival") || !h.piloto || !equipoId) return [];
  // (no todos los fines de semana viene el que gana o el de la pole a presumir: más o menos uno de cada dos)
  if (hash(`${h.piloto}|${h.tipo}|${ronda}|${fuente}`) % 2 === 1) return [];
  const id = `${fuente}:${h.sesion}:${h.tipo}:${h.piloto}`;
  const datos: Record<string, string | number> = { cuando: base.cuando ?? "", sesion: SES[h.sesion] ?? "la sesión", otro: apellido(h.piloto) };
  if (base.donde) datos.donde = base.donde;
  const gana = h.tipo === "ganador_rival";
  const peso = h.peso * base.peso;
  return [
    { id, fuente, rol: "piloto_rival", tema: gana ? "ctx_rival_gana" : "ctx_rival_pole", polaridad: "bueno", piloto: h.piloto, equipoId, datos, peso, resumen: h.texto },
    { id: `${id}:jefe`, fuente, rol: "jefe_rival", tema: gana ? "ctx_jefe_gana" : "ctx_jefe_pole", polaridad: "bueno", otro: h.piloto, equipoId, datos, peso: peso * 0.9, resumen: h.texto },
  ];
}

// ------------------------------------------------------------------------------------------------ hilos → anclas
function anclasDeHilo(h: Hilo, mios: string[], equipoDe: (n: string) => TeamDef | undefined, ronda: number, rng: Rng, teamsDe: (id: string) => string | undefined = () => undefined): Ancla[] {
  // (si ya te sacaron el tema en el gran premio anterior, pesa menos)
  const hace = h.respuestas?.length ? ronda - h.respuestas[h.respuestas.length - 1].ronda : 99;
  const peso = Math.max(0.2, h.intensidad) * (hace <= 1 ? 0.6 : 1);
  const base = (rol: RolAncla, tema: string, polaridad: Polaridad, datos: Record<string, string | number> = {}, piloto?: string, otro?: string, sufijo = ""): Ancla => ({
    id: `hilo:${h.id}${sufijo}`, fuente: "hilo", rol, tema, polaridad, piloto, otro, hiloId: h.id,
    datos: { ...(otro ? { otro: apellido(otro) } : {}), ...datos }, peso, resumen: h.ultimo,
  });
  const [a, b] = h.pilotos;
  const uno = h.pilotos.length ? h.pilotos[rng.int(0, h.pilotos.length - 1)] : undefined;
  switch (h.tipo) {
    case "pique_companeros": {
      const [x, y] = rng.next() < 0.5 ? [a, b] : [b, a];
      return [base("mi_piloto", "ctx_pique_companeros", "malo", {}, x, y), base("periodista", "ctx_per_pique_companeros", "malo", {}, a, b, ":per")];
    }
    case "pique_rival": {
      const eq = equipoDe(b);
      return [
        base("mi_piloto", "ctx_pique_rival", "malo", {}, a, b),
        { ...base("piloto_rival", "ctx_rival_pique", "malo", { otro: apellido(a) }, b, a, ":rival"), equipoId: eq?.id },
        { ...base("jefe_rival", "ctx_jefe_pique", "malo", { otro: apellido(b) }, a, b, ":jefe"), equipoId: eq?.id },
        base("periodista", "ctx_per_pique_rival", "malo", {}, a, b, ":per"),
      ];
    }
    case "contrato":
      return [base("mi_piloto", "ctx_contrato", "neutro", { anio: Number(h.datos.hasta) || 2026 }, a), base("periodista", "ctx_per_contrato", "neutro", { anio: Number(h.datos.hasta) || 2026 }, a, undefined, ":per")];
    case "promesa": {
      const t = String(h.datos.tipo);
      const prometido = t === "podio" ? "un podio" : t === "puntos" ? "puntos" : t === "prioridad" ? "prioridad" : "mejoras en el coche";
      const out: Ancla[] = [base("periodista", "ctx_per_promesa", "neutro", { prometido }, a, undefined, ":per")];
      if (a && mios.includes(a)) out.push(base("mi_piloto", "ctx_promesa", "neutro", { prometido }, a));
      return out;
    }
    case "pieza_en_camino": {
      const faltan = Number(h.datos.faltan) || 0;
      if (faltan < 1) return [];
      return [base("ingeniero", "ctx_pieza_en_camino", "neutro", { area: AREA[String(h.datos.area)] ?? "evolución", carreras: faltan + 1 })];
    }
    case "pieza_no_rinde": {
      const d = { area: AREA[String(h.datos.area)] ?? "evolución", rinde: `${h.datos.rinde} %` };
      return [base("ingeniero", "ctx_pieza_no_rinde", "malo", d), base("periodista", "ctx_per_pieza_no_rinde", "malo", d, undefined, undefined, ":per")];
    }
    case "racha_buena":
    case "racha_mala": {
      const pol = h.tipo === "racha_buena" ? "bueno" : "malo";
      return [base("mi_piloto", `ctx_${h.tipo}`, pol, { n: Number(h.datos.n) || 3 }, uno), base("periodista", `ctx_per_${h.tipo}`, pol, { n: Number(h.datos.n) || 3 }, uno, undefined, ":per")];
    }
    case "gp_casa":
      return [base("mi_piloto", "ctx_gp_casa", "neutro", { gp: String(h.datos.gp ?? "gran premio") }, a), base("periodista", "ctx_per_gp_casa", "neutro", { gp: String(h.datos.gp ?? "gran premio") }, a, undefined, ":per")];
    case "pique_jefe": {
      // (fase 4) el jefe con el que estás a malas viene a por ti; la prensa pregunta por la guerra de despachos
      const eq = String(h.datos.equipo);
      const contra = teamsDe(eq) ?? eq;
      return [
        { ...base("jefe_rival", "ctx_jefe_guerra", "malo", { contra }), equipoId: eq },
        base("periodista", "ctx_per_pique_jefe", "malo", { contra, equipo: eq }, undefined, undefined, ":per"),
      ];
    }
    case "quiere_irse":
      return [base("mi_piloto", "ctx_quiere_irse", "malo", {}, a), base("periodista", "ctx_per_quiere_irse", "malo", {}, a, undefined, ":per")];
    case "primera_victoria":
      return [base("mi_piloto", "ctx_primera_victoria", "bueno", { podios: Number(h.datos.podios) || 2 }, a), base("periodista", "ctx_per_primera_victoria", "bueno", { podios: Number(h.datos.podios) || 2 }, a, undefined, ":per")];
    default:
      return [];
  }
}

// ------------------------------------------------------------------------------------------------ todos los candidatos
/** Momentos en los que habla cada rol (los demás roles salen cuando ya salían antes de la fase 3). */
const ANTES_DE_RODAR: MomentoPaddock[] = ["jueves", "antes_libres"];

/** Todos los temas posibles de este momento, de todos los roles. */
export function anclasDelMomento(env: EntornoAnclas, rng: Rng): Ancla[] {
  const { s, st, momento, mio, teams } = env;
  const ronda = s.round ?? 0;
  const mios = mio.pilotos.map((p) => p.nombre);
  const equipoDe = (n?: string) => (n ? teams.find((t) => t.pilotos.some((p) => p.nombre === n)) : undefined);
  const equipoPorNombre = (n?: string) => (n ? teams.find((t) => t.nombre === n) : undefined);
  const out: Ancla[] = [];

  // hechos de este fin de semana: los de la última sesión pesan más que los de antes
  if (st?.hechos) {
    const ult = ultimaCerrada(st);
    for (const h of hechosDelFinde(st.hechos)) {
      // (tras la carrera solo se habla de la carrera; el domingo por la mañana, de la clasificación y la sprint)
      if (momento === "despues_carrera" && h.sesion !== "RACE") continue;
      if (momento === "antes_carrera" && !["Q", "SQ", "SPRINT"].includes(h.sesion)) continue;
      const base = { cuando: cuandoFue(st, h.sesion, momento), peso: h.sesion === ult ? 1 : 0.7 };
      if (h.mio && h.piloto && mios.includes(h.piloto)) out.push(...anclaDeHecho(h, "hecho", base, mios));
      else if (!h.mio) out.push(...anclaDeHechoRival(h, "hecho", base, equipoDe(h.piloto)?.id, ronda));
    }
  }

  // el gran premio anterior, antes de rodar («en Monza…»)
  const cr = s.cronica;
  const previa = cr?.rondas.find((x) => x.ronda === ronda - 1);
  if (previa && ANTES_DE_RODAR.includes(momento)) {
    const base = { donde: previa.circuitoId, peso: 0.75 };
    for (const h of previa.hechos) {
      if (h.sesion !== "RACE") continue;
      if (h.mio && h.piloto && mios.includes(h.piloto)) {
        if (["abandono", "toque", "victoria", "podio", "remontada", "perdida", "parada_lenta", "sancion"].includes(h.tipo)) out.push(...anclaDeHecho(h, "pasado", base, mios));
      } else if (!h.mio) out.push(...anclaDeHechoRival(h, "pasado", base, equipoDe(h.piloto)?.id, ronda));
    }
  }

  // hilos de la temporada
  const nombreEquipo = (id: string) => teams.find((t) => t.id === id)?.nombre;
  if (!s.gp) for (const h of hilosAbiertos(s)) out.push(...anclasDeHilo(h, mios, equipoDe, ronda, rng, nombreEquipo));

  // piques con pilotos rivales que aún no son hilo (la rivalidad es de esta misma carrera)
  for (const rv of s.rivals ?? []) {
    const ma = mios.includes(rv.a), mb = mios.includes(rv.b);
    if (ma === mb || rv.k < 0.3) continue;
    const yo = ma ? rv.a : rv.b, el = ma ? rv.b : rv.a;
    if (out.some((x) => x.hiloId === `pique_rival:${yo}|${el}`)) continue;
    const eq = equipoDe(el);
    const k = rivalryOf(s, yo, el);
    const r: Omit<Ancla, "id" | "rol" | "tema" | "piloto" | "otro" | "datos"> = { fuente: "estado", polaridad: "malo", equipoId: eq?.id, peso: Math.min(1, k), resumen: `${apellido(yo)} y ${apellido(el)} se tienen ganas.` };
    out.push({ ...r, id: `rival:${yo}|${el}`, rol: "piloto_rival", tema: "ctx_rival_pique", piloto: el, otro: yo, datos: { otro: apellido(yo) } });
    out.push({ ...r, id: `rival:${yo}|${el}:jefe`, rol: "jefe_rival", tema: "ctx_jefe_pique", piloto: yo, otro: el, datos: { otro: apellido(el) }, peso: Math.min(1, k) * 0.8 });
  }

  const pdk = s.paddock;
  // la promesa que no cumpliste en la última carrera: tu piloto te la recuerda
  const rota = pdk?.ultimaPromesaRota;
  if (rota && ronda - rota.ronda <= 1 && momento !== "despues_carrera") {
    const quien = rota.piloto && mios.includes(rota.piloto) ? rota.piloto : mios[rng.int(0, mios.length - 1)];
    const prometido = rota.tipo === "podio" ? "un podio" : rota.tipo === "puntos" ? "puntos" : rota.tipo === "prioridad" ? "prioridad" : "mejoras en el coche";
    const donde = s.rounds[s.rounds.length - 1]?.circuitId;
    out.push({ id: `promesa_rota:${rota.ronda}`, fuente: "estado", rol: "mi_piloto", tema: "ctx_promesa_rota", polaridad: "malo", piloto: quien, datos: { prometido, ...(donde ? { donde } : {}) }, peso: 0.95, resumen: `No cumpliste ${prometido}.` });
  }

  // el piloto rival al que tanteaste en el gran premio anterior vuelve a por más
  for (const r of pdk?.rumores ?? []) {
    if (r.ronda !== ronda - 1 || r.estado !== "tanteado") continue;
    const eq = equipoDe(r.piloto) ?? equipoPorNombre(r.equipoOrigen);
    const donde = s.rounds[s.rounds.length - 1]?.circuitId;
    if (!eq || eq.id === mio.id || !donde) continue;
    out.push({ id: `rumor:${r.piloto}`, fuente: "estado", rol: "piloto_rival", tema: "ctx_rival_rumor", polaridad: "neutro", piloto: r.piloto, equipoId: eq.id, datos: { donde }, peso: 0.3 + r.interes / 300, resumen: `Tanteaste a ${r.piloto}.` });
  }

  // tu denuncia ante la FIA: el jefe denunciado no la olvida
  for (const d of pdk?.denuncias ?? []) {
    if (d.ronda >= ronda || ronda - d.ronda > 3) continue;
    const eq = equipoPorNombre(d.equipoObjetivo);
    if (!eq) continue;
    const donde = s.rounds.find((x) => x.round === d.ronda + 1)?.circuitId ?? s.calendar?.[d.ronda];
    out.push({ id: `denuncia:${d.ronda}:${eq.id}`, fuente: "estado", rol: "jefe_rival", tema: "ctx_jefe_denuncia", polaridad: "malo", equipoId: eq.id, datos: { mia: d.pieza, ...(donde ? { donde } : {}) }, peso: 0.85, resumen: `Denunciaste el ${d.pieza} de ${d.equipoObjetivo}.` });
  }

  // un pacto en vigor con un jefe rival
  for (const al of pdk?.alianzas ?? []) {
    // (el pacto que se acaba de firmar en este gran premio no es tema todavía)
    if (al.hastaRonda < ronda || al.hastaRonda - 4 >= ronda) continue;
    out.push({ id: `alianza:${al.equipoId}`, fuente: "estado", rol: "jefe_rival", tema: "ctx_jefe_alianza", polaridad: "neutro", equipoId: al.equipoId, datos: { hasta: al.hastaRonda - ronda + 1 }, peso: 0.5, resumen: "Pacto en vigor." });
  }

  // el mundo de fuera de la última carrera: quién trae mejoras (su jefe presume; tú sospechas)
  if (cr?.mundo && cr.mundo.ronda === ronda - 1) {
    for (const n of cr.mundo.noticias) {
      if (n.tipo !== "mejora" || !n.equipoId || n.equipoId === mio.id) continue;
      const pieza = PIEZAS_RIVAL[hash(`${n.equipoId}|${ronda}`) % PIEZAS_RIVAL.length];
      out.push({ id: `mejora:${n.equipoId}`, fuente: "mundo", rol: "jefe_rival", tema: "ctx_jefe_mejora", polaridad: "neutro", equipoId: n.equipoId, datos: { mia: pieza }, peso: n.peso, resumen: n.texto });
    }
  }

  // el rival directo en el mundial de constructores (el de delante o el de detrás, si está cerca): su jefe te lo recuerda
  if (!s.gp && s.rounds.length >= 2) {
    const tabla = teamStandings(s, teams);
    const i = tabla.findIndex((x) => x.team.id === mio.id);
    const cerca = [tabla[i - 1], tabla[i + 1]].filter((x) => x && Math.abs(x.points - tabla[i].points) <= 30);
    const v = cerca[0];
    if (i >= 0 && v) {
      const gap = Math.abs(v.points - tabla[i].points);
      out.push({
        id: `mundial:${v.team.id}`, fuente: "estado", rol: "jefe_rival", tema: "ctx_jefe_mundial", polaridad: "neutro", equipoId: v.team.id,
        datos: { puntos: gap === 0 ? "ni un punto" : gap === 1 ? "un punto" : `${gap} puntos`, lado: v === tabla[i - 1] ? "delante" : "detrás" },
        peso: 0.4 + (30 - gap) / 100, resumen: `${v.team.nombre}, a ${gap} puntos en el mundial.`,
      });
    }
  }

  // tus piezas: la que estrenas (el ingeniero la presenta; un rival dice que se parece a la suya)
  const lista = s.dev?.parts?.find((p) => p.ready === ronda);
  if (lista || s.weekend?.pkgTest) {
    const area = lista ? AREA[lista.area] : "paquete aerodinámico";
    out.push({ id: `pieza_lista:${ronda}`, fuente: "estado", rol: "ingeniero", tema: "tecnico_paquete", polaridad: "neutro", datos: { area }, peso: 0.9, resumen: `Estrenas ${area}.` });
    // (el rival más cercano en nivel de coche es el que mira)
    const mi = carRank(teams, mio.id);
    const vecino = teams.filter((t) => t.id !== mio.id).sort((x, y) => Math.abs(carRank(teams, x.id) - mi) - Math.abs(carRank(teams, y.id) - mi) || x.id.localeCompare(y.id))[0];
    const mia = `${/^(evoluci|mejora)/.test(area) ? "la" : "el"} ${area}`;
    if (vecino) out.push({ id: `copia:${ronda}`, fuente: "estado", rol: "jefe_rival", tema: "ctx_jefe_copia", polaridad: "malo", equipoId: vecino.id, datos: { mia }, peso: 0.7, resumen: `${vecino.nombre} mira ${mia}.` });
  }

  // el circuito, antes de rodar: el ingeniero cuenta lo que pide
  if (env.def && ANTES_DE_RODAR.includes(momento)) {
    const r = rasgosCircuito(env.def);
    const frases = r.frases.filter((f) => f !== r.lema);
    const rasgo = frases.length ? frases[rng.int(0, frases.length - 1)] : r.lema;
    if (rasgo) out.push({ id: `circuito:${r.id}`, fuente: "circuito", rol: "ingeniero", tema: "ctx_circuito_tec", polaridad: "neutro", datos: { rasgo }, peso: 0.45, resumen: rasgo });
  }

  // (el equipo del piloto rival que te habla, si el hecho no lo traía)
  for (const x of out) if (!x.equipoId && x.rol === "piloto_rival") x.equipoId = equipoDe(x.piloto)?.id;

  // tras la clasificación, sin nada más gordo, al menos dónde sale cada uno
  if (momento === "despues_clasi" && st) {
    const filas = st.results.Q ?? st.results.SQ;
    const ids = teams.flatMap((t) => t.pilotos.map((p) => ({ t, p })));
    for (const [i, x] of ids.entries()) {
      if (x.t.id !== mio.id) continue;
      const pos = filas?.find((r) => r.id === i)?.pos;
      if (pos) out.push({ id: `parrilla:${x.p.nombre}`, fuente: "estado", rol: "mi_piloto", tema: "ctx_posicion_clasi", polaridad: pos <= 3 ? "bueno" : pos > 10 ? "malo" : "neutro", piloto: x.p.nombre, datos: { puesto: pos }, peso: 0.25, resumen: `${apellido(x.p.nombre)} sale ${pos}.º.` });
    }
  }
  return out;
}

/**
 * Elige el tema de un rol: el que ya tenía en este momento (si se habló de él y se vuelve a mirar) o el de más peso
 * entre los que no han salido en otra charla del fin de semana (con algo de azar entre los que pesan parecido).
 */
export function elegirAncla(
  cands: Ancla[],
  rol: RolAncla,
  tipo: TipoEncuentro,
  momento: MomentoPaddock,
  usadas: Record<string, string>,
  tomadas: Set<string>,
  rng: Rng,
  filtro: (a: Ancla) => boolean = () => true,
): Ancla | undefined {
  // (se tira siempre una vez, haya o no candidatos: así volver a mirar el mismo momento da lo mismo)
  const tirada = rng.next();
  const marca = `${momento}|${tipo}`;
  const delRol = cands.filter((a) => a.rol === rol && !tomadas.has(a.id) && filtro(a));
  const ya = delRol.find((a) => usadas[a.id] === marca);
  if (ya) return ya;
  const libres = delRol.filter((a) => usadas[a.id] === undefined).sort((a, b) => b.peso - a.peso || a.id.localeCompare(b.id));
  if (!libres.length) return undefined;
  const cerca = libres.filter((a) => a.peso >= libres[0].peso - 0.15).slice(0, 3);
  return cerca[Math.min(cerca.length - 1, Math.floor(tirada * cerca.length))];
}

/**
 * Una crónica de ejemplo para la página de prueba del paddock (`?encuentros=1`): un contrato que vence, un pique con
 * un piloto rival, una buena racha, un podio en el gran premio anterior y un rival que trae mejoras. Para ver
 * encuentros con contexto sin jugar una temporada.
 */
export function cronicaDePrueba(mio: TeamDef, teams: TeamDef[]): NonNullable<SeasonState["cronica"]> {
  const [a, b = a] = mio.pilotos.map((p) => p.nombre);
  const otros = teams.filter((t) => t.id !== mio.id);
  const rival = otros[0]?.pilotos[0]?.nombre ?? b;
  return {
    hilos: [
      { id: `contrato:${a}:2026`, tipo: "contrato", desde: 0, pilotos: [a], intensidad: 0.5, datos: { hasta: 2026 }, ultimo: "" },
      { id: `pique_rival:${b}|${rival}`, tipo: "pique_rival", desde: 0, pilotos: [b, rival], intensidad: 0.6, datos: { k: 0.45 }, ultimo: "" },
      { id: "racha_buena", tipo: "racha_buena", desde: 0, pilotos: [a, b], intensidad: 0.5, datos: { n: 3 }, ultimo: "" },
    ],
    rondas: [{ ronda: 1, circuitoId: "bahrein", hechos: [{ tipo: "podio", sesion: "RACE", piloto: a, n: 3, mio: true, peso: 0.85, texto: "" }] }],
    mundo: { ronda: 1, noticias: otros[1] ? [{ texto: "", tipo: "mejora", equipoId: otros[1].id, equipo: otros[1].nombre, peso: 0.6 }] : [] },
  };
}
