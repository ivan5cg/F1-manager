// Lo que puedes contestar en el paddock, la zona mixta, el debrief y la rueda de prensa según de qué se hable.
//
// Cada tema de la crónica (anclas.ts) cae en una familia y cada familia tiene sus tres decisiones: ante un toque entre
// compañeros se le da la razón a uno, se asume o se pone una regla; ante un contrato, se renueva, se condiciona o se
// aplaza. Dos reglas:
//  - Toda decisión tiene algo que perder: moral de uno u otro, imagen, relación con un rival o una promesa.
//  - Lo que le sienta a un piloto depende de su carácter (GUSTO): a un volcánico, que lo defiendas en público; a un
//    cerebral, la verdad. Ninguna familia tiene una respuesta mejor para todos (tests/paddock-decisiones.test.ts).
// Los textos están en src/paddock/dialogosDecisiones.ts, por claveTexto.
import type { Caracter } from "./caracter";
import { caracterOf } from "./caracter";
import type { Ancla } from "./anclas";
import type { EfectoEncuentro, OpcionEncuentro, PromesaPaddock, TonoOpcion } from "./encuentros";
import type { SeasonState } from "./season";

/** Cómo le tratas al contestar. */
export type Gesto = "publico" | "verdad" | "calma" | "reto" | "asumir" | "prioridad" | "igualdad" | "privado";

/** Lo que mueve la moral cada gesto, según el carácter. */
export const GUSTO: Record<Caracter, Record<Gesto, number>> = {
  volcanico: { publico: 6, verdad: -3, calma: -2, reto: 4, asumir: 4, prioridad: 6, igualdad: -2, privado: -2 },
  quejica: { publico: 5, verdad: -4, calma: 1, reto: -3, asumir: 6, prioridad: 6, igualdad: -3, privado: -1 },
  socarron: { publico: 2, verdad: 4, calma: 1, reto: 3, asumir: 2, prioridad: 4, igualdad: 1, privado: 2 },
  cerebral: { publico: 1, verdad: 5, calma: 3, reto: 2, asumir: 1, prioridad: 4, igualdad: 3, privado: 4 },
  novato: { publico: 4, verdad: -2, calma: 5, reto: -4, asumir: 5, prioridad: 3, igualdad: 2, privado: 2 },
  autocritico: { publico: 3, verdad: 1, calma: 6, reto: -3, asumir: 4, prioridad: 3, igualdad: 2, privado: 3 },
  calmado: { publico: 2, verdad: 3, calma: 4, reto: 2, asumir: 2, prioridad: 4, igualdad: 3, privado: 3 },
};

/** Las palabras pesan menos que los resultados (RACE_K en morale.ts). */
const PESO_PALABRA = 0.75;

export type FamiliaDecision =
  | "protesta" | "companeros" | "duelo" | "error" | "racha" | "coche" | "exito" | "contrato" | "promesa" | "promesa_rota" | "casa" | "pique" | "irse"
  | "p_culpa" | "p_exito" | "p_companeros" | "p_pique" | "p_contrato" | "p_promesa" | "p_promesa_rota" | "p_casa" | "p_jefe" | "p_irse";

const FAMILIA: Record<string, FamiliaDecision> = {
  // --- tu piloto
  ctx_molestado: "protesta", ctx_toque: "protesta",
  ctx_toque_companero: "companeros", ctx_pique_companeros: "companeros",
  ctx_bate_companero: "duelo", ctx_batido_companero: "duelo",
  ctx_eliminado: "error", ctx_perdida: "error", ctx_fuera_puntos: "error", ctx_racha_mala: "racha", ctx_sancion: "error",
  ctx_abandono: "coche", ctx_parada_lenta: "coche",
  ctx_pole: "exito", ctx_victoria: "exito", ctx_podio: "exito", ctx_puntos: "exito", ctx_remontada: "exito",
  ctx_racha_buena: "exito", ctx_primera_victoria: "exito", ctx_posicion_clasi: "exito",
  ctx_contrato: "contrato", ctx_promesa: "promesa", ctx_promesa_rota: "promesa_rota", ctx_gp_casa: "casa",
  ctx_pique_rival: "pique", ctx_quiere_irse: "irse",
  // --- la prensa
  ctx_per_eliminado: "p_culpa", ctx_per_abandono: "p_culpa", ctx_per_perdida: "p_culpa", ctx_per_fuera_puntos: "p_culpa",
  ctx_per_parada_lenta: "p_culpa", ctx_per_sancion: "p_culpa", ctx_per_pieza_no_rinde: "p_culpa", ctx_per_racha_mala: "p_culpa", zm_racha: "p_culpa",
  ctx_per_pole: "p_exito", ctx_per_victoria: "p_exito", ctx_per_podio: "p_exito", ctx_per_remontada: "p_exito", ctx_per_puntos: "p_exito",
  ctx_per_racha_buena: "p_exito", ctx_per_primera_victoria: "p_exito", zm_balance: "p_exito",
  ctx_per_toque_companero: "p_companeros", ctx_per_pique_companeros: "p_companeros", zm_favorito: "p_companeros", zm_segundo: "p_companeros",
  ctx_per_pique_rival: "p_pique", zm_rival: "p_pique",
  ctx_per_contrato: "p_contrato", ctx_per_promesa: "p_promesa", ctx_per_promesa_rota: "p_promesa_rota", ctx_per_gp_casa: "p_casa",
  ctx_per_pique_jefe: "p_jefe", ctx_per_quiere_irse: "p_irse",
};

/** La familia de un tema; un abandono por accidente es cosa del piloto, no del coche. */
export function familiaDe(ancla: Pick<Ancla, "tema" | "polaridad" | "datos">): FamiliaDecision {
  if (ancla.tema === "ctx_abandono" && /accidente/.test(String(ancla.datos.causa ?? ""))) return "error";
  if (ancla.tema === "ctx_posicion_clasi" && ancla.polaridad === "malo") return "error";
  return FAMILIA[ancla.tema] ?? (ancla.tema.startsWith("ctx_per_") || ancla.tema.startsWith("zm_") ? "p_exito" : ancla.polaridad === "malo" ? "error" : "exito");
}

export interface EntornoDecision {
  s: SeasonState;
  /** Tu equipo, para los titulares. */
  equipo: string;
  /** El piloto del que se habla (o el que te habla) y su compañero. */
  piloto: string;
  companero?: string;
  /** El piloto rival implicado y su equipo. */
  rival?: string;
  rivalEquipoId?: string;
  /** Lo que se puede prometer con este coche. */
  promesaEquipo: "podio" | "puntos";
}

const apellido = (n: string) => n.split(" ").slice(1).join(" ") || n;

// ------------------------------------------------------------------------------------------------ promesas
/** Las promesas que siguen en pie. */
export const promesasPendientes = (s: Pick<SeasonState, "paddock">): PromesaPaddock[] => (s.paddock?.promesas ?? []).filter((p) => p.estado === "pendiente");

/**
 * ¿Se puede prometer esto sin contradecirse? Una promesa por piloto, una del equipo (puntos o podio) y la prioridad,
 * para uno solo.
 */
export function puedePrometer(s: Pick<SeasonState, "paddock">, tipo: PromesaPaddock["tipo"], piloto?: string): boolean {
  return !promesasPendientes(s).some((p) => (piloto ? p.piloto === piloto || (tipo === "prioridad" && p.tipo === "prioridad") : !p.piloto));
}

// ------------------------------------------------------------------------------------------------ las decisiones
type Dec = Omit<OpcionEncuentro, "efecto" | "id"> & { efecto: EfectoEncuentro };

/** Las decisiones de una familia. Las que obligan a una promesa que ya no cabe no salen (siempre quedan dos o más). */
export function decisionesDe(familia: FamiliaDecision, env: EntornoDecision): OpcionEncuentro[] {
  const { s, piloto: A, companero: M, rival: R, rivalEquipoId: T, equipo } = env;
  const g = GUSTO[caracterOf(A)];
  const gM = M ? GUSTO[caracterOf(M)] : undefined;
  const moral = (a: number, m = 0): Record<string, number> => ({ ...(a ? { [A]: a } : {}), ...(M && m ? { [M]: m } : {}) });
  const entreEllos = (k: number) => (M ? { rival: { a: A, b: M, k } } : {});
  const conRival = (k: number) => (R ? { rival: { a: A, b: R, k } } : {});
  const relacion = (delta: number) => (T ? { repRival: { equipoId: T, delta } } : {});
  const dec = (claveTexto: string, tono: TonoOpcion, efecto: EfectoEncuentro): Dec => ({ claveTexto, tono, efecto });
  const prioridad = { tipo: "prioridad", piloto: A, origen: "piloto" } as const;
  const deEquipo = (origen: "prensa" | "piloto") => ({ tipo: env.promesaEquipo, origen }) as const;
  const a = apellido(A);
  const medio = (x: number) => Math.trunc(x / 2);

  const porFamilia: Record<FamiliaDecision, () => Dec[]> = {
    // ---------------------------------------------------------------- tu piloto
    protesta: () => [
      dec("dec_protesta_publica", "agresivo", { moral: moral(g.publico), ...relacion(-6), ...conRival(0.12), repPrensa: 1, titular: `${equipo} señala a ${R ? apellido(R) : "un rival"}: «Eso no se puede repetir»` }),
      dec("dec_protesta_privado", "diplomatico", { moral: moral(g.privado), ...relacion(3), ...conRival(-0.12), repPrensa: -1 }),
      dec("dec_protesta_verdad", "cercano", { moral: moral(g.verdad), ...conRival(-0.2) }),
    ],
    companeros: () => [
      dec("dec_comp_razon", "agresivo", { moral: moral(g.publico, -6), ...entreEllos(0.15) }),
      dec("dec_comp_asumir", "cercano", { moral: moral(medio(g.asumir), 2), repPrensa: -4 }),
      dec("dec_comp_regla", "estrategico", { moral: moral(g.igualdad - 3, (gM?.igualdad ?? 0) - 3), ...entreEllos(-0.25) }),
    ],
    duelo: () => [
      dec("dec_duelo_prioridad", "agresivo", { moral: moral(g.prioridad, -4), promesa: prioridad }),
      dec("dec_duelo_libres", "cercano", { moral: moral(g.reto, 1), ...entreEllos(0.12) }),
      dec("dec_duelo_equipo", "diplomatico", { moral: moral(g.igualdad - 1, 1), ...entreEllos(-0.15) }),
    ],
    error: () => [
      dec("dec_error_asumir", "cercano", { moral: moral(g.asumir), repPrensa: -4 }),
      dec("dec_error_verdad", "agresivo", { moral: moral(g.verdad), ajusteTecnico: "validar" }),
      dec("dec_error_calma", "diplomatico", { moral: moral(g.calma), repPrensa: -1 }),
    ],
    racha: () => [
      dec("dec_racha_mejora", "estrategico", { moral: moral(g.asumir, 1), promesa: { tipo: "mejora", piloto: A, origen: "piloto" } }),
      dec("dec_racha_reto", "agresivo", { moral: moral(g.reto), repPrensa: 1 }),
      dec("dec_racha_calma", "diplomatico", { moral: moral(g.calma), repPrensa: -2 }),
    ],
    coche: () => [
      dec("dec_coche_asumir", "cercano", { moral: moral(g.asumir), repPrensa: -4 }),
      dec("dec_coche_garaje", "diplomatico", { moral: moral(g.verdad - 2, 1), repPrensa: 3 }),
      dec("dec_coche_fiabilidad", "estrategico", { moral: moral(g.privado), ajusteTecnico: "conservador" }),
    ],
    exito: () => [
      dec("dec_exito_publico", "cercano", { moral: moral(g.publico, -3), repPrensa: 2, titular: `${equipo} se rinde a ${a}` }),
      dec("dec_exito_reparto", "diplomatico", { moral: moral(1, 3) }),
      dec("dec_exito_liston", "agresivo", { moral: moral(g.reto), repPrensa: 1, promesa: deEquipo("piloto") }),
    ],
    contrato: () => [
      dec("dec_contrato_ya", "cercano", { moral: moral(g.prioridad, -1), renovacion: { piloto: A, estado: "si" } }),
      dec("dec_contrato_resultados", "agresivo", { moral: moral(g.reto), renovacion: { piloto: A, estado: "espera" } }),
      dec("dec_contrato_verdad", "estrategico", { moral: moral(g.verdad - 2) }),
    ],
    promesa: () => [
      dec("dec_prom_ratificar", "agresivo", { moral: moral(3), promesaAccion: "doblar" }),
      dec("dec_prom_rebajar", "diplomatico", { moral: moral(g.verdad - 4), promesaAccion: "retirar" }),
      dec("dec_prom_reto", "estrategico", { moral: moral(g.reto - 1) }),
    ],
    promesa_rota: () => [
      dec("dec_rota_perdon", "cercano", { moral: moral(g.asumir), repPrensa: -3 }),
      dec("dec_rota_compensar", "estrategico", { moral: moral(g.prioridad, -4), promesa: prioridad }),
      dec("dec_rota_verdad", "agresivo", { moral: moral(g.verdad) }),
    ],
    casa: () => [
      dec("dec_casa_prioridad", "agresivo", { moral: moral(g.prioridad, -4), promesa: prioridad }),
      dec("dec_casa_calma", "diplomatico", { moral: moral(g.calma), repPrensa: -2 }),
      dec("dec_casa_fiesta", "cercano", { moral: moral(g.publico - 5), repPrensa: 5, titular: `${a}, recibido como un héroe en casa` }),
    ],
    pique: () => [
      dec("dec_pique_encender", "agresivo", { moral: moral(g.publico), ...conRival(0.2), repPrensa: 2, titular: `${a}, a por ${R ? apellido(R) : "su rival"}: ${equipo} no lo frena` }),
      dec("dec_pique_enfriar", "diplomatico", { moral: moral(g.calma - 2), ...conRival(-0.25) }),
      dec("dec_pique_jefe", "estrategico", { moral: moral(g.privado), ...relacion(4), ...conRival(-0.1), repPrensa: -2 }),
    ],
    irse: () => [
      dec("dec_irse_prioridad", "cercano", { moral: moral(g.prioridad + 2, -5), promesa: prioridad }),
      dec("dec_irse_contrato", "agresivo", { moral: moral(g.verdad - 3), repPrensa: 1 }),
      dec("dec_irse_aceptar", "diplomatico", { moral: moral(5), renovacion: { piloto: A, estado: "no" }, repPrensa: -3, titular: `${a} y ${equipo} separarán sus caminos` }),
    ],
    // ---------------------------------------------------------------- la prensa
    p_culpa: () => [
      dec("prn_culpa_piloto", "agresivo", { moral: moral(Math.min(-2, g.verdad - 4), 1), repPrensa: 5, titular: `${equipo} señala a ${a}` }),
      dec("prn_culpa_coche", "cercano", { moral: moral(g.publico, 1), repPrensa: -5, titular: `${equipo} admite que el coche no está a la altura` }),
      dec("prn_culpa_yo", "estrategico", { moral: moral(medio(g.asumir), 1), repPrensa: 3, promesa: deEquipo("prensa"), titular: `${equipo} promete reaccionar en la próxima` }),
    ],
    p_exito: () => [
      dec("prn_exito_piloto", "cercano", { moral: moral(g.publico, -3), repPrensa: 3, titular: `${equipo}: «${a} está a otro nivel»` }),
      dec("prn_exito_equipo", "diplomatico", { moral: moral(1, 2) }),
      dec("prn_exito_prometer", "agresivo", { moral: moral(medio(g.reto)), repPrensa: 5, promesa: deEquipo("prensa"), titular: `${equipo} sube la apuesta para la próxima carrera` }),
    ],
    p_companeros: () => [
      dec("prn_comp_lider", "agresivo", { moral: moral(g.prioridad, -7), repPrensa: 4, titular: `${equipo} ya tiene número uno: ${a}` }),
      dec("prn_comp_iguales", "diplomatico", { moral: moral(g.igualdad - 2, 3), repPrensa: 1 }),
      dec("prn_comp_casa", "evasivo", { ...entreEllos(-0.2), repPrensa: -4 }),
    ],
    p_pique: () => [
      dec("prn_pique_fuego", "agresivo", { moral: moral(g.publico), ...conRival(0.2), ...relacion(-4), repPrensa: 5, titular: `${equipo} echa leña al duelo de ${a}` }),
      dec("prn_pique_respeto", "diplomatico", { moral: moral(g.igualdad - 3), ...conRival(-0.2), ...relacion(3), repPrensa: 1 }),
      dec("prn_pique_comisarios", "estrategico", { moral: moral(g.privado), ...relacion(-6), repPrensa: -1 }),
    ],
    p_contrato: () => [
      dec("prn_contrato_si", "cercano", { moral: moral(g.publico, -1), repPrensa: 2, renovacion: { piloto: A, estado: "si" }, titular: `${equipo} quiere seguir con ${a}` }),
      dec("prn_contrato_espera", "diplomatico", { moral: moral(g.reto - 2), repPrensa: 1, renovacion: { piloto: A, estado: "espera" } }),
      dec("prn_contrato_puerta", "agresivo", { moral: moral(-6, 2), repPrensa: 5, renovacion: { piloto: A, estado: "espera" }, titular: `El asiento de ${a}, en el aire` }),
    ],
    p_promesa: () => [
      dec("prn_prom_mantener", "agresivo", { moral: moral(2), repPrensa: 4, promesaAccion: "doblar" }),
      dec("prn_prom_rebajar", "diplomatico", { moral: moral(-2, -1), repPrensa: -5, promesaAccion: "retirar", titular: `${equipo} recoge velas` }),
      dec("prn_prom_pista", "evasivo", { repPrensa: -1 }),
    ],
    p_promesa_rota: () => [
      dec("prn_rota_repetir", "agresivo", { moral: moral(1, 1), repPrensa: 4, promesa: deEquipo("prensa"), titular: `${equipo} insiste: «Esta vez, sí»` }),
      dec("prn_rota_perdon", "cercano", { moral: moral(medio(g.asumir), 1), repPrensa: -3 }),
      dec("prn_rota_todos", "estrategico", { moral: moral(-3, -3), repPrensa: 3 }),
    ],
    p_casa: () => [
      dec("prn_casa_prometer", "agresivo", { moral: moral(g.reto), repPrensa: 5, promesa: deEquipo("prensa"), titular: `${equipo} promete una fiesta en la casa de ${a}` }),
      dec("prn_casa_presion", "diplomatico", { moral: moral(g.calma), repPrensa: -3 }),
      dec("prn_casa_aficion", "cercano", { moral: moral(-1), repPrensa: 3 }),
    ],
    p_jefe: () => [
      dec("prn_jefe_ataque", "agresivo", { ...relacion(-8), repPrensa: 5, titular: `${equipo} no afloja en la guerra de jefes` }),
      dec("prn_jefe_paz", "diplomatico", { ...relacion(8), repPrensa: -3 }),
      dec("prn_jefe_pista", "evasivo", { moral: moral(1, 1), ...relacion(-2) }),
    ],
    p_irse: () => [
      dec("prn_irse_quiero", "cercano", { moral: moral(g.publico, -2), repPrensa: -2 }),
      dec("prn_irse_contrato", "agresivo", { moral: moral(g.verdad - 4), repPrensa: 4, titular: `${equipo} a ${a}: «Tiene un contrato»` }),
      dec("prn_irse_casa", "evasivo", { moral: moral(g.privado - 1), repPrensa: -4 }),
    ],
  };
  return porFamilia[familia]()
    .filter((d) => !d.efecto.promesa || puedePrometer(s, d.efecto.promesa.tipo, d.efecto.promesa.piloto))
    .map((d) => ({ id: d.claveTexto.replace(/^(dec|prn)_/, ""), ...d, efecto: { ...d.efecto, ...(d.efecto.moral ? { moral: Object.fromEntries(Object.entries(d.efecto.moral).map(([n, x]) => [n, Math.round(x * PESO_PALABRA)])) } : {}) } }));
}
