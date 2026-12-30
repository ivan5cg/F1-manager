// Modos especiales del campeonato a medida: eliminación, rey de la pista, robo de pilotos, traidor, leyendas y cartas.
// Lo que cambia entre carreras (quién corre dónde, quién queda) se decide aquí, siempre igual con la misma semilla.
import { Rng } from "./rng";
import { clamp } from "./rng";
import { carLevel } from "./development";
import { driverStandings, isClassified, type RoundResult, type SeasonState } from "./season";
import { CARTAS, destapa, reparteCartas, type MesaCarta } from "./cartas";
import { cocheDe, mejorCoche } from "./copa";
import type { DriverDef, ResultRow, TeamDef } from "./sessionMeta";
import type { WeekendState } from "./weekendInfo";

export interface CopaEstado {
  /** Con qué equipo y pilotos se empezó (para repetirlo). */
  inicio: { team: string; pilotos: string[] };
  /** Queda por procesar lo que pasa después de la última carrera. */
  porCerrar?: boolean;
  /** Abreviaturas de los eliminados, en orden. */
  eliminados: string[];
  noticias: { ronda: number; icono: string; texto: string }[];
  /** Rey de la pista: equipos con los que has ganado, en orden. */
  victorias: string[];
  /** Has ganado y puedes robar un piloto. */
  robo?: boolean;
  traidor?: { abrev: string; destino: string; sale: number; acusado?: string; fuera?: boolean };
  /** La carta de cada ronda (`real`, lo que escondía la tapada). */
  cartas: { ronda: number; opciones: string[]; elegida?: string; real?: string }[];
}

// ------------------------------------------------------------------ leyendas
const leyenda = (nombre: string, abrev: string, year: number, numero: number, ritmo: number, nac: number, debut: number, x: Partial<DriverDef> = {}): DriverDef => ({
  nombre: `${nombre} ${year}`, abrev, numero, ritmo,
  regularidad: ritmo - 3, neumaticos: ritmo - 4, lluvia: ritmo - 3, ataque: ritmo - 3, defensa: ritmo - 3, agresividad: 60, salida: ritmo - 5,
  // la edad de aquel año, no la de hoy
  nacimiento: nac + (2027 - year), debut: debut + (2027 - year), ...x,
});
/** Con el nivel y el estilo que tienen en los escenarios (sim/escenarios.ts) el año que se indica. */
export const LEYENDAS: DriverDef[] = [
  leyenda("Fernando Alonso", "A12", 2012, 5, 97, 1981, 2001, { defensa: 99, salida: 99, lluvia: 97, regularidad: 97 }),
  leyenda("Sebastian Vettel", "V11", 2011, 1, 96, 1987, 2007, { salida: 94, lluvia: 95 }),
  leyenda("Lewis Hamilton", "H20", 2020, 44, 96, 1985, 2007, { lluvia: 98, ataque: 97, agresividad: 64 }),
  leyenda("Max Verstappen", "M23", 2023, 33, 98, 1997, 2015, { lluvia: 99, ataque: 99, defensa: 99, agresividad: 72 }),
  leyenda("Michael Schumacher", "S12", 2012, 7, 88, 1969, 1991, { lluvia: 91, defensa: 90, agresividad: 72 }),
  leyenda("Kimi Räikkönen", "R12", 2012, 9, 92, 1979, 2001, { regularidad: 91, salida: 89 }),
  leyenda("Jenson Button", "B11", 2011, 4, 92, 1980, 2000, { lluvia: 96, neumaticos: 95, agresividad: 48 }),
  leyenda("Robert Kubica", "K10", 2010, 11, 93, 1984, 2006, { ataque: 93, lluvia: 93 }),
  leyenda("Nico Rosberg", "N16", 2016, 6, 93, 1985, 2006),
  leyenda("Daniel Ricciardo", "D16", 2016, 3, 94, 1989, 2011, { ataque: 99, salida: 87 }),
  leyenda("Mark Webber", "W10", 2010, 2, 92, 1976, 2002, { salida: 81, regularidad: 90 }),
];
/** Cada equipo, con su mejor piloto de hoy y una leyenda. */
export function conLeyendas(teams: TeamDef[]): TeamDef[] {
  return teams.map((t, i) => {
    const mejor = t.pilotos.reduce((a, b) => (b.ritmo > a.ritmo ? b : a));
    return { ...t, pilotos: [mejor, LEYENDAS[i % LEYENDAS.length]] };
  });
}

// ------------------------------------------------------------------ quién corre dónde
const asientos = (s: SeasonState) => s.grid!.flatMap((t) => t.pilotos.map((d) => d.abrev));
const vivo = (s: SeasonState, abrev: string) => !s.copaEstado!.eliminados.includes(abrev);
const equipoDe = (s: SeasonState, abrev: string) => s.grid!.find((t) => t.pilotos.some((d) => d.abrev === abrev))!;
const pilotoDe = (s: SeasonState, abrev: string) => equipoDe(s, abrev).pilotos.find((d) => d.abrev === abrev)!;
const miEquipo = (s: SeasonState) => s.grid!.find((t) => t.id === s.playerTeam)!;
/** Abreviaturas en el orden de la general. */
const general = (s: SeasonState) => { const a = asientos(s); return driverStandings(s, a.length).map((x) => a[x.id]); };
/** Pilotos de un equipo del mejor al peor en la general (antes de la primera, por ritmo); los eliminados, al final. */
function porNivel(s: SeasonState, t: TeamDef): DriverDef[] {
  const g = s.rounds.length ? general(s) : [];
  return t.pilotos.slice().sort((a, b) => Number(vivo(s, b.abrev)) - Number(vivo(s, a.abrev)) || (g.length ? g.indexOf(a.abrev) - g.indexOf(b.abrev) : b.ritmo - a.ritmo));
}
export const misPilotos = (s: SeasonState) => porNivel(s, miEquipo(s));
/** Tus dos pilotos están eliminados: ya no corres. */
export const sinPilotos = (s: SeasonState) => !!s.copaEstado && miEquipo(s).pilotos.every((d) => !vivo(s, d.abrev));

/** Dos pilotos se cambian el asiento. */
export function cambiaAsientos(s: SeasonState, a: string, b: string): void {
  const da = pilotoDe(s, a), db = pilotoDe(s, b);
  s.grid = s.grid!.map((t) => ({ ...t, pilotos: t.pilotos.map((d) => (d.abrev === a ? db : d.abrev === b ? da : d)) }));
}

const noticia = (s: SeasonState, icono: string, texto: string) => s.copaEstado!.noticias.push({ ronda: s.rounds.length, icono, texto });

// ------------------------------------------------------------------ eliminación
/** Cuántos pilotos tienen que haber caído tras `k` carreras de `n`, para que la última la corran `quedan`. */
export const caidosTras = (k: number, n: number, total: number, quedan: number) => (n < 2 ? 0 : Math.round(((total - quedan) * Math.min(k, n - 1)) / (n - 1)));

function eliminar(s: SeasonState, total: number): void {
  const e = s.copaEstado!, c = s.copa!, a = asientos(s);
  const faltan = caidosTras(s.rounds.length, total, a.length, c.eliminacion!) - e.eliminados.length;
  if (faltan <= 0) return;
  const ult = s.rounds[s.rounds.length - 1].race ?? [];
  const puesto = (id: number) => { const i = ult.findIndex((r) => r.id === id); return i < 0 ? 99 : i; };
  // el último de la general; a igualdad de todo, el que ha acabado más atrás en esta carrera
  const ds = driverStandings(s, a.length).filter((x) => vivo(s, a[x.id]))
    .sort((x, y) => x.points - y.points || x.wins - y.wins || y.best - x.best || puesto(y.id) - puesto(x.id));
  const caen = ds.slice(0, faltan).map((x) => a[x.id]);
  const mios = caen.filter((x) => equipoDe(s, x).id === s.playerTeam);
  e.eliminados.push(...caen);
  noticia(s, "❌", `${caen.length === 1 ? "Queda eliminado" : `Quedan eliminados ${caen.length}`}: ${caen.map((x) => pilotoDe(s, x).nombre).join(", ")}. Siguen ${a.length - e.eliminados.length}.${mios.length ? ` ${mios.length === 1 ? "Uno es tuyo." : "Dos son tuyos."}` : ""}`);
}

// ------------------------------------------------------------------ rey de la pista
/** Los equipos del mejor coche al peor. */
export const escalera = (s: SeasonState) => s.grid!.slice().sort((a, b) => carLevel(b) - carLevel(a));

function bajaUnEscalon(s: SeasonState, ultima: boolean): void {
  const e = s.copaEstado!, yo = miEquipo(s), esc = escalera(s);
  e.victorias.push(yo.id);
  const sig = esc.slice(esc.findIndex((t) => t.id === yo.id) + 1).find((t) => t.pilotos.some((d) => vivo(s, d.abrev)));
  if (!sig) { noticia(s, "👑", `Has ganado con ${yo.nombre}, el peor coche que queda. Eres el rey absoluto de la pista.`); return; }
  if (ultima) { noticia(s, "👑", `Ganas la última con ${yo.nombre}.`); return; }
  s.playerTeam = sig.id;
  noticia(s, "👑", `Ganas con ${yo.nombre} y bajas un escalón: ahora diriges ${sig.nombre}, el ${esc.indexOf(sig) + 1}.º coche de ${esc.length}.`);
}

// ------------------------------------------------------------------ robo de pilotos
/** Los pilotos que puedes robar: los que siguen vivos en otros equipos, en el orden de la general. */
export const robables = (s: SeasonState): { d: DriverDef; t: TeamDef }[] => general(s).filter((a) => vivo(s, a) && equipoDe(s, a).id !== s.playerTeam).map((a) => ({ d: pilotoDe(s, a), t: equipoDe(s, a) }));

/** Robas a `suyo` y das a cambio a `mio`. */
export function robar(s: SeasonState, suyo: string, mio: string): void {
  const e = s.copaEstado!, t = equipoDe(s, suyo), a = pilotoDe(s, suyo).nombre, b = pilotoDe(s, mio).nombre;
  cambiaAsientos(s, suyo, mio);
  e.robo = undefined;
  noticia(s, "🫳", `Robas a ${a} (${t.nombre}). ${b} ocupa su sitio allí.`);
  revisaTraidor(s);
}

/**
 * Te roban a tu mejor piloto. El ladrón es el mejor clasificado de los equipos que ganan con el cambio (te deja a uno
 * peor): si no, quedar último con un mal equipo sería un premio.
 */
function teRoban(s: SeasonState, orden: string[]): void {
  const vivos = (t: TeamDef) => t.pilotos.filter((d) => vivo(s, d.abrev)).sort((a, b) => a.ritmo - b.ritmo);
  const mio = vivos(miEquipo(s)).at(-1)!;
  const ladron = orden.map((id) => s.grid!.find((t) => t.id === id)!).find((t) => t.id !== s.playerTeam && vivos(t)[0] && vivos(t)[0].ritmo < mio.ritmo);
  if (!ladron) { noticia(s, "😅", "Has quedado último, pero nadie quiere a tus pilotos. Te los quedas."); return; }
  const suyo = vivos(ladron)[0];
  cambiaAsientos(s, mio.abrev, suyo.abrev);
  noticia(s, "😱", `Has quedado último y ${ladron.nombre} te roba a ${mio.nombre}. Te deja a ${suyo.nombre}.`);
  revisaTraidor(s);
}

/** El mejor puesto de cada equipo con pilotos en carrera, del mejor al peor. */
function equiposPorPuesto(s: SeasonState, race: ResultRow[]): string[] {
  const a = asientos(s), out: string[] = [];
  for (const r of race) { const t = equipoDe(s, a[r.id]).id; if (!out.includes(t)) out.push(t); }
  return out;
}

// ------------------------------------------------------------------ el traidor
/** Elige al traidor, el equipo con el que ha firmado (de los buenos) y cuándo se va. */
export function nuevoTraidor(s: SeasonState, total: number): CopaEstado["traidor"] {
  const rng = new Rng(s.seed ^ 0x7a1d);
  const otros = escalera(s).filter((t) => t.id !== s.playerTeam).slice(0, 5);
  return { abrev: rng.pick(miEquipo(s).pilotos).abrev, destino: rng.pick(otros).id, sale: clamp(Math.round(total * 0.6), 1, total - 1) };
}
/** Si el traidor ya no es tuyo (te lo han robado, o lo has dado), se acabó el misterio. */
function revisaTraidor(s: SeasonState): void {
  const t = s.copaEstado!.traidor;
  if (!t || t.fuera || equipoDe(s, t.abrev).id === s.playerTeam) return;
  t.fuera = true;
  noticia(s, "🕵️", `El traidor era ${pilotoDe(s, t.abrev).nombre}. Ya es problema de otro.`);
}
/** El traidor se va al equipo con el que firmó. Cazado, te quedas con el mejor de allí; si no, con el peor de la parrilla. */
function seVa(s: SeasonState, cazado: boolean): string {
  const t = s.copaEstado!.traidor!, d = s.grid!.find((x) => x.id === t.destino)!;
  const orden = porNivel(s, d), vivos = orden.filter((x) => vivo(s, x.abrev)), sale = (cazado ? vivos[0] : vivos.at(-1)) ?? orden[0];
  cambiaAsientos(s, t.abrev, sale.abrev);
  t.fuera = true;
  if (cazado) return `se va a ${d.nombre} y a cambio llega ${sale.nombre}`;
  // el que deja su sitio al traidor no viene contigo: se va al equipo del peor que queda, y ese es el que te toca
  const peor = s.grid!.filter((x) => x.id !== s.playerTeam && x.id !== d.id).flatMap((x) => x.pilotos).filter((x) => vivo(s, x.abrev)).sort((a, b) => a.ritmo - b.ritmo)[0];
  if (!peor || peor.ritmo >= sale.ritmo) return `se va a ${d.nombre} y a ti te queda ${sale.nombre}`;
  const otro = equipoDe(s, peor.abrev).nombre;
  cambiaAsientos(s, sale.abrev, peor.abrev);
  return `se va a ${d.nombre}, ${sale.nombre} acaba en ${otro} y a ti te queda ${peor.nombre}`;
}
/** Acusas a uno de tus pilotos. Una sola oportunidad. Devuelve si has acertado. */
export function acusar(s: SeasonState, abrev: string): boolean {
  const t = s.copaEstado!.traidor!, quien = pilotoDe(s, abrev).nombre;
  t.acusado = abrev;
  if (t.abrev !== abrev) { noticia(s, "🕵️", `${quien} era inocente. El traidor sigue dentro y ya no puedes acusar a nadie más.`); return false; }
  noticia(s, "🕵️", `¡Lo has cazado! ${quien} había firmado con otro equipo: ${seVa(s, true)}, su mejor piloto.`);
  return true;
}
function pistasDelTraidor(s: SeasonState, r: RoundResult): void {
  const t = s.copaEstado!.traidor!, rng = new Rng(s.seed * 31 + s.rounds.length);
  const mios = miEquipo(s).pilotos, a = asientos(s);
  const datos = mios.map((d) => ({ d, x: r.sospechas?.[a.indexOf(d.abrev)] })).filter(({ x }) => x);
  const n = (k: number, uno: string, varios: string) => (k === 1 ? `una ${uno}` : `${k} ${varios}`);
  for (const { d, x } of datos) if (x!.no || x!.fallos) noticia(s, "🔎", `${d.nombre}: ${[x!.no && `${n(x!.no, "orden desobedecida", "órdenes desobedecidas")}`, x!.fallos && `${n(x!.fallos, "frenada pasada de largo", "frenadas pasadas de largo")}`].filter(Boolean).join(" y ")}.`);
  // el rumor del paddock acierta dos de cada tres veces
  const cual = rng.chance(0.67) ? mios.find((d) => d.abrev === t.abrev)! : mios.find((d) => d.abrev !== t.abrev)!;
  if (rng.chance(0.6)) noticia(s, "👂", `En el paddock han visto a ${cual.nombre} saliendo del motorhome de ${rng.chance(0.75) ? s.grid!.find((x) => x.id === t.destino)!.nombre : rng.pick(s.grid!.filter((x) => x.id !== s.playerTeam)).nombre}.`);
}

// ------------------------------------------------------------------ cartas
/** Las tres cartas de la próxima carrera (se reparten una vez y ya no cambian). null si no toca elegir. */
export function cartasDeRonda(s: SeasonState): CopaEstado["cartas"][number] | null {
  const e = s.copaEstado;
  if (!s.copa?.cartas || !e || s.weekend) return null;
  let c = e.cartas.find((x) => x.ronda === s.round);
  if (!c) {
    const recientes = e.cartas.slice(-6).flatMap((x) => (x.elegida ? [x.elegida, x.real ?? x.elegida] : []));
    c = { ronda: s.round, opciones: reparteCartas(s.seed * 53 + s.round * 101, recientes, s.copa.coches === "iguales", !!s.copa.ciegas) };
    e.cartas.push(c);
  }
  return c.elegida ? null : c;
}
export function eligeCarta(s: SeasonState, id: string): void {
  const c = s.copaEstado!.cartas.find((x) => x.ronda === s.round)!;
  if (!c.opciones.includes(id) || c.elegida) return;
  c.elegida = id;
  if (id === "tapada") c.real = destapa(s.seed * 53 + s.round * 101, s.copa!.coches === "iguales", !!s.copa!.ciegas);
}
/** El rival a batir: el primero de la general que no es tuyo; antes de empezar, el mejor piloto del mejor coche ajeno. */
export function mesaDeCartas(s: SeasonState): MesaCarta {
  const a = asientos(s), equipos = s.grid!, yo = miEquipo(s);
  const otro = escalera(s).find((t) => t.id !== yo.id)!;
  const rival = s.rounds.length ? general(s).find((x) => vivo(s, x) && equipoDe(s, x).id !== yo.id)! : porNivel(s, otro)[0].abrev;
  return {
    mios: misPilotos(s).filter((d) => vivo(s, d.abrev)).map((d) => a.indexOf(d.abrev)), rival: a.indexOf(rival),
    equipo: yo, equipoRival: equipoDe(s, rival), equipos, mejor: mejorCoche(equipos), coche: cocheDe, semilla: s.seed * 7 + s.round,
  };
}
/** El texto de una carta con los nombres de esta carrera. */
export function textoCarta(s: SeasonState, id: string): string {
  const m = mesaDeCartas(s);
  return CARTAS[id].que.replaceAll("{rival}", pilotoDe(s, asientos(s)[m.rival]).nombre).replaceAll("{equipoRival}", m.equipoRival.nombre);
}

// ------------------------------------------------------------------ antes y después de cada carrera
/** Lo que los modos especiales cambian en un fin de semana recién creado. */
export function prepararEspeciales(s: SeasonState, st: WeekendState): void {
  const e = s.copaEstado;
  if (!e) return;
  const a = asientos(s);
  if (e.eliminados.length) st.fuera = e.eliminados.map((x) => a.indexOf(x));
  if (s.copa!.ciegas) st.ciegas = true;
  if (e.traidor && !e.traidor.fuera) st.traidor = a.indexOf(e.traidor.abrev);
  const c = e.cartas.find((x) => x.ronda === s.round);
  if (c?.elegida) CARTAS[c.real ?? c.elegida].aplica(st, mesaDeCartas(s));
}

/** Resultado de la apuesta de una carta: puntos sueltos por asiento. */
export function resuelveApuesta(s: SeasonState, st: WeekendState): Record<number, number> | undefined {
  const x = st.apuesta, race = st.results.RACE;
  if (!x || !race) return undefined;
  const a = asientos(s), mios = race.filter((r) => equipoDe(s, a[r.id]).id === s.playerTeam);
  if (!mios.length) return undefined;
  const mejor = mios[0], pos = race.indexOf(mejor);
  if (x.tipo === "podio") return { [mejor.id]: isClassified(mejor) && pos < 3 ? x.gana : -x.pierde };
  const rival = race.findIndex((r) => r.id === x.rival);
  return isClassified(mejor) && (rival < 0 || pos < rival || !isClassified(race[rival])) ? { [mejor.id]: x.gana } : { [x.rival!]: x.pierde };
}

/** Lo que pasa después de una carrera, una sola vez: cartas que se destapan, pistas, robos, eliminados y cambios de equipo. */
export function cerrarRonda(s: SeasonState, total: number): void {
  const e = s.copaEstado, c = s.copa!;
  if (!e?.porCerrar) return;
  e.porCerrar = undefined;
  const r = s.rounds[s.rounds.length - 1], race = r.race ?? [], ultima = s.rounds.length >= total;
  const a = asientos(s), gano = race.find(isClassified), heGanado = !!gano && equipoDe(s, a[gano.id]).id === s.playerTeam;
  const carta = e.cartas.find((x) => x.ronda === s.rounds.length - 1);
  if (carta?.real) noticia(s, "🃏", `La carta tapada era «${CARTAS[carta.real].nombre}».`);
  const orden = equiposPorPuesto(s, race);
  if (e.traidor && !e.traidor.fuera) pistasDelTraidor(s, r);
  if (c.robo && !ultima) {
    if (heGanado) e.robo = true;
    else if (orden.length > 2 && orden.at(-1) === s.playerTeam) teRoban(s, orden);
  }
  if (e.traidor && !e.traidor.fuera && !ultima && s.rounds.length >= e.traidor.sale) {
    const quien = pilotoDe(s, e.traidor.abrev).nombre;
    noticia(s, "🕵️", `El traidor era ${quien}: ${seVa(s, false)}.`);
  }
  if (c.eliminacion && !ultima) eliminar(s, total);
  if (c.rey && heGanado) bajaUnEscalon(s, ultima);
  if (sinPilotos(s)) e.robo = undefined;
}
