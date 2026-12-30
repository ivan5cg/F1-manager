// Cartas de caos del campeonato a medida: antes de cada carrera salen tres y se elige una. Cada carta solo cambia el
// estado del fin de semana (coches, parrilla, puntos, guion de la carrera); la simulación no sabe de cartas.
import { Rng } from "./rng";
import type { TeamDef } from "./sessionMeta";
import type { WeekendState } from "./weekendInfo";

type Familia = "cielo" | "pista" | "parrilla" | "coche" | "puntos" | "muro" | "tapada";
/** Lo que necesita saber una carta: tus coches (el mejor, primero), el rival a batir y los equipos. */
export interface MesaCarta {
  mios: number[];
  rival: number;
  equipo: TeamDef;
  equipoRival: TeamDef;
  equipos: TeamDef[];
  mejor: TeamDef;
  /** Los campos del coche de un equipo (sin lo que es del equipo: paradas, estrategia). */
  coche: (t: TeamDef) => Partial<TeamDef>;
  semilla: number;
}
export interface Carta {
  icono: string;
  nombre: string;
  /** Lo que hace, con {rival} y {equipoRival} para rellenar. */
  que: string;
  familia: Familia;
  /** No tiene sentido con todos los coches iguales. */
  soloReales?: boolean;
  aplica: (st: WeekendState, m: MesaCarta) => void;
}

const cambia = (st: WeekendState, t: TeamDef, x: Partial<TeamDef>) => { st.coches = { ...st.coches, [t.id]: { ...st.coches?.[t.id], ...x } }; };
const todos = (st: WeekendState, m: MesaCarta, f: (t: TeamDef) => Partial<TeamDef>) => m.equipos.forEach((t) => cambia(st, t, f(t)));
const guion = (st: WeekendState, en: number, que: "lluvia" | "sc" | "vsc" | "roja") => { st.guion = [...(st.guion ?? []), { en, que }]; };
const cielo = (st: WeekendState, s: "seco" | "llovizna" | "chubascos") => st.days.forEach((d) => (d.scenario = s));
const mult = (st: WeekendState, ids: number[], k: number) => { st.multi = { ...st.multi, ...Object.fromEntries(ids.map((i) => [i, k])) }; };
const lastre = (st: WeekendState, ids: number[], kg: number) => { st.lastre = { ...st.lastre }; for (const i of ids) st.lastre[i] = (st.lastre[i] ?? 0) + kg; };
const delEquipo = (m: MesaCarta, id: string) => { let i = 0; const out: number[] = []; for (const t of m.equipos) for (const _ of t.pilotos) { if (t.id === id) out.push(i); i++; } return out; };

export const CARTAS: Record<string, Carta> = {
  nube: { icono: "🌧️", nombre: "Nube negra", que: "Llueve hacia el 40 % de la carrera.", familia: "cielo", aplica: (st) => { cielo(st, "seco"); guion(st, 0.4, "lluvia"); } },
  diluvio: { icono: "⛈️", nombre: "Final pasado por agua", que: "Seco hasta que faltan pocas vueltas. Entonces, agua.", familia: "cielo", aplica: (st) => { cielo(st, "seco"); guion(st, 0.75, "lluvia"); } },
  mojado: { icono: "☔", nombre: "Fin de semana gris", que: "Lloviznas todo el fin de semana.", familia: "cielo", aplica: (st) => cielo(st, "llovizna") },
  sol: { icono: "☀️", nombre: "Ni una nube", que: "Tiempo estable y menos errores para todos.", familia: "cielo", aplica: (st) => { cielo(st, "seco"); st.caos = { averias: st.caos?.averias ?? 1, errores: 0.4 }; } },

  safety: { icono: "🚨", nombre: "Coche de seguridad anunciado", que: "Saldrá a mitad de carrera. Tú lo sabes; los demás, no.", familia: "pista", aplica: (st) => guion(st, 0.5, "sc") },
  sprintfinal: { icono: "🏁", nombre: "Todo a las últimas vueltas", que: "Coche de seguridad cuando falta el último 15 %.", familia: "pista", aplica: (st) => guion(st, 0.82, "sc") },
  roja: { icono: "🟥", nombre: "Carrera en dos actos", que: "Bandera roja a mitad: gomas gratis y nueva salida.", familia: "pista", aplica: (st) => guion(st, 0.5, "roja") },
  virtual: { icono: "🟨", nombre: "Dos virtuales", que: "Coche de seguridad virtual al 30 % y al 65 % de la carrera.", familia: "pista", aplica: (st) => { guion(st, 0.3, "vsc"); guion(st, 0.65, "vsc"); } },
  cristal: { icono: "💥", nombre: "Motores de cristal", que: "Las averías se multiplican por cuatro. Para todos.", familia: "pista", aplica: (st) => { st.caos = { averias: 4, errores: st.caos?.errores ?? 1 }; } },
  nervios: { icono: "🌀", nombre: "Manos temblorosas", que: "Los pilotos cometen cuatro veces más errores.", familia: "pista", aplica: (st) => { st.caos = { averias: st.caos?.averias ?? 1, errores: 4 }; } },
  expres: { icono: "⏱️", nombre: "Carrera exprés", que: "Un cuarto de la distancia y sin parada obligatoria.", familia: "pista", aplica: (st) => { st.distancia = 0.25; } },

  fondo: { icono: "⬇️", nombre: "Tu rival, al fondo", que: "{rival} sale último.", familia: "parrilla", aplica: (st, m) => { st.parrillaMod = { ultimo: [m.rival] }; } },
  pole: { icono: "🥇", nombre: "Pole con factura", que: "Tu mejor piloto sale primero. Tu otro piloto, último.", familia: "parrilla", aplica: (st, m) => { st.parrillaMod = { primero: m.mios.slice(0, 1), ultimo: m.mios.slice(1) }; } },
  reves: { icono: "🔄", nombre: "Del revés", que: "La parrilla de la carrera se da la vuelta entera.", familia: "parrilla", aplica: (st) => { st.parrillaMod = { invertir: true }; } },
  bombo: { icono: "🎱", nombre: "El bombo", que: "La parrilla de la carrera se sortea.", familia: "parrilla", aplica: (st, m) => { st.parrillaMod = { azar: m.semilla }; } },
  remontada: { icono: "🚀", nombre: "Remontada o nada", que: "Los tuyos salen últimos y sus puntos valen el triple.", familia: "parrilla", aplica: (st, m) => { st.parrillaMod = { ultimo: m.mios }; mult(st, m.mios, 3); } },

  motor: { icono: "🔥", nombre: "Motor sin límite", que: "Tu motor corre mucho más, pero se rompe el triple.", familia: "coche", aplica: (st, m) => cambia(st, m.equipo, { potencia: m.equipo.potencia + 1.2, ...(m.equipo.potenciaErs !== undefined ? { potenciaErs: m.equipo.potenciaErs + 1.2 } : {}), fiabilidad: m.equipo.fiabilidad * 1.55 }) },
  alas: { icono: "🪽", nombre: "Alas de estreno", que: "Tu coche agarra más y castiga más las gomas.", familia: "coche", aplica: (st, m) => cambia(st, m.equipo, { agarre: m.equipo.agarre + 0.5, desgaste: m.equipo.desgaste * 1.12 }) },
  mecanicos: { icono: "🔧", nombre: "Mecánicos en trance", que: "Tus paradas duran medio segundo menos.", familia: "coche", aplica: (st, m) => cambia(st, m.equipo, { boxes: Math.max(1.8, m.equipo.boxes - 0.5) }) },
  espia: { icono: "🕵️", nombre: "Planos robados", que: "Corres con el mejor coche de la parrilla. Los dos salís últimos.", familia: "coche", soloReales: true, aplica: (st, m) => { cambia(st, m.equipo, m.coche(m.mejor)); st.parrillaMod = { ultimo: m.mios }; } },
  cambiazo: { icono: "🔁", nombre: "El cambiazo", que: "Tú corres con el coche del {equipoRival} y ellos con el tuyo.", familia: "coche", soloReales: true, aplica: (st, m) => { cambia(st, m.equipo, m.coche(m.equipoRival)); cambia(st, m.equipoRival, m.coche(m.equipo)); } },
  clones: { icono: "👯", nombre: "Todos clones", que: "Este fin de semana, todos con el mejor coche.", familia: "coche", soloReales: true, aplica: (st, m) => todos(st, m, () => m.coche(m.mejor)) },
  plomo: { icono: "🏋️", nombre: "Rival con plomo", que: "Los dos {equipoRival} cargan 15 kg de más.", familia: "coche", aplica: (st, m) => lastre(st, delEquipo(m, m.equipoRival.id), 15) },
  dieta: { icono: "🥗", nombre: "Coche a dieta", que: "Tus coches pesan 8 kg menos.", familia: "coche", aplica: (st, m) => lastre(st, delEquipo(m, m.equipo.id), -8) },
  piedra: { icono: "🪨", nombre: "Gomas de piedra", que: "Los neumáticos de todos duran mucho más.", familia: "coche", aplica: (st, m) => todos(st, m, (t) => ({ desgaste: t.desgaste * 0.72 })) },
  mantequilla: { icono: "🧈", nombre: "Gomas de mantequilla", que: "Los neumáticos de todos duran mucho menos.", familia: "coche", aplica: (st, m) => todos(st, m, (t) => ({ desgaste: t.desgaste * 1.3 })) },

  doble: { icono: "✌️", nombre: "Puntos dobles", que: "La carrera reparte el doble a todos.", familia: "puntos", aplica: (st) => { if (st.puntos) st.puntos = { ...st.puntos, RACE: st.puntos.RACE.map((x) => x * 2) }; } },
  podio: { icono: "🏆", nombre: "Solo el podio", que: "En la carrera solo puntúan los tres primeros.", familia: "puntos", aplica: (st) => { if (st.puntos) st.puntos = { ...st.puntos, RACE: st.puntos.RACE.slice(0, 3) }; } },
  apuesta: { icono: "🎰", nombre: "Apuesta al podio", que: "Si subes al podio, +10 para tu mejor piloto. Si no, −5.", familia: "puntos", aplica: (st) => { st.apuesta = { tipo: "podio", gana: 10, pierde: 5 }; } },
  duelo: { icono: "⚔️", nombre: "Duelo", que: "Si tu mejor piloto acaba por delante de {rival}, +8. Si no, {rival} suma 4.", familia: "puntos", aplica: (st, m) => { st.apuesta = { tipo: "duelo", gana: 8, pierde: 4, rival: m.rival }; } },
  sequia: { icono: "🏜️", nombre: "Castigo al líder", que: "Lo que sume {rival} en la carrera vale la mitad.", familia: "puntos", aplica: (st, m) => mult(st, [m.rival], 0.5) },

  mudo: { icono: "🔇", nombre: "Sin radio", que: "No puedes dar órdenes en la carrera. Tus puntos valen el doble.", familia: "muro", aplica: (st, m) => { st.sinRadio = true; mult(st, m.mios, 2); } },
  ciego: { icono: "🙈", nombre: "Pantallas apagadas", que: "La carrera, a ciegas: solo la radio. Tus puntos valen el doble.", familia: "muro", aplica: (st, m) => { st.ciegas = true; mult(st, m.mios, 2); } },
  tapada: { icono: "🃏", nombre: "Carta tapada", que: "Puede ser cualquiera. No sabrás cuál hasta después de la carrera.", familia: "tapada", aplica: () => {} },
};

const mezcla = <T>(xs: T[], rng: Rng): T[] => { const o = xs.slice(); for (let i = o.length - 1; i > 0; i--) { const j = rng.int(0, i); [o[i], o[j]] = [o[j], o[i]]; } return o; };

/** Tres cartas de familias distintas que no hayan salido hace poco. */
export function reparteCartas(semilla: number, recientes: string[], iguales: boolean, ciegas: boolean): string[] {
  const rng = new Rng(semilla ^ 0x6a11);
  const vale = (id: string) => !(iguales && CARTAS[id].soloReales) && !(ciegas && id === "ciego");
  const libres = Object.keys(CARTAS).filter((id) => vale(id) && !recientes.includes(id));
  const out: string[] = [];
  for (const id of mezcla(libres, rng)) if (out.length < 3 && !out.some((x) => CARTAS[x].familia === CARTAS[id].familia)) out.push(id);
  return out;
}
/** Lo que esconde la carta tapada. */
export function destapa(semilla: number, iguales: boolean, ciegas: boolean): string {
  const rng = new Rng(semilla ^ 0x3e7);
  return rng.pick(Object.keys(CARTAS).filter((id) => id !== "tapada" && !(iguales && CARTAS[id].soloReales) && !(ciegas && id === "ciego") && CARTAS[id].familia !== "muro"));
}
