// Por dónde anda el coche de seguridad: espera a la salida de boxes, sale justo antes de que llegue el líder, lo recoge y
// va delante de él. Los coches no lo miran (su ritmo sale de `Session.neutralCap`) y no gasta azar: es solo para
// dibujarlo, y los resultados son los mismos con él o sin él.
import type { Car, Session } from "./session";

export interface CocheSeguridad {
  /** Metro absoluto, como `Car.s`. Parado en boxes, el de la vuelta en la que se dio la orden. */
  s: number;
  v: number;
  fase: "boxes" | "sale" | "pista";
  /** Dónde estaba parado y dónde acaba el pit-lane (s absolutas). Sin ellas, no ha salido de boxes: ya iba delante. */
  s0?: number;
  fin?: number;
}

/** Metros por delante del líder a los que va. */
export const SC_HUECO = 47;
const ACELERA = 5, ACELERA_PISTA = 12, FRENA = 15; // m/s²
/** Segundos que le saca al líder al llegar los dos a la salida: lo justo para coger velocidad. */
const MARGEN = 4, MARGEN_MIN = 1.5;

const mod = (a: number, n: number) => ((a % n) + n) % n;

/**
 * Metro de la vuelta donde espera: pasado el último garaje, fuera del paso de los que salen de su cajón. Como poco a
 * 130 m de la salida: en algún circuito (Lusail) el carril dibujado es más largo que el de la simulación.
 */
export function sitioEspera(sess: Session): number {
  const p = sess.track.pit, len = sess.L - p.entry + p.exit;
  return mod(p.entry + Math.min(p.zona ? p.zona.boxB : Infinity, len - 130), sess.L);
}

export function despliegaCoche(sess: Session): CocheSeguridad {
  return { s: sitioEspera(sess), v: 0, fase: "boxes" };
}

/** Segundos que le faltan a un coche para llegar a la salida del pit-lane, al ritmo de la neutralización. */
function llegaEn(sess: Session, c: Car): number {
  if (c.loc === "pit" && c.pit) return c.pit.total - c.pit.t;
  const tr = sess.track, n = tr.vref.length, falta = mod(tr.pit.exit - c.s, sess.L);
  if (falta > 2500) return Infinity;
  let t = 0, i = Math.floor(mod(c.s, sess.L) / tr.ds);
  for (let d = 0; d < falta; d += tr.ds, i++) t += tr.ds / Math.min(tr.vref[i % n], sess.neutralCap.sc);
  return t;
}

/** Velocidad para acabar a SC_HUECO metros por delante de uno que va a `v`, con tiempo para igualársela. */
function ritmoDelante(v: number, hueco: number): number {
  const sobra = hueco - SC_HUECO;
  return Math.max(0, sobra < 0 ? v - 0.5 * sobra : v - Math.min(0.5 * sobra, Math.sqrt(10 * sobra)));
}

/** Un paso del coche de seguridad. Devuelve null cuando no lo hay. */
export function mueveCoche(sess: Session, sc: CocheSeguridad | null, dt: number): CocheSeguridad | null {
  if (sess.flag !== "sc" && sess.flag !== "sc_in") return null;
  let lider: Car | null = null, primero: Car | null = null; // primero: el de delante de los que van por la pista
  for (const c of sess.cars) {
    if (c.loc !== "track" && c.loc !== "pit") continue;
    if (!lider || c.s > lider.s) lider = c;
    if (c.loc === "track" && (!primero || c.s > primero.s)) primero = c;
  }
  if (!lider) return sc;
  // salida con lluvia, reanudación tras bandera roja o partida guardada sin él: ya va delante
  if (!sc) return { s: lider.s + SC_HUECO, v: lider.v, fase: "pista" };
  const tr = sess.track, L = sess.L, lim = tr.pit.limit;
  if (sc.fase === "boxes") {
    const carril = mod(tr.pit.exit - sc.s, L), tarda = carril / lim + lim / (2 * ACELERA);
    // si el líder está parando, puede pasarle antes el que le sigue
    const tl = llegaEn(sess, lider), tp = primero && primero !== lider ? llegaEn(sess, primero) : Infinity;
    const ref = tp < tl ? primero! : lider, t = Math.min(tl, tp);
    if (t > tarda + MARGEN || t < tarda + MARGEN_MIN) return sc;
    // deja pasar al que va por el pit-lane, mientras le dé tiempo
    const paso = sess.cars.some((c) => c.loc === "pit" && c.v > 0 && mod(c.s - sc.s + 50, L) < 62);
    if (paso && t > tarda + MARGEN_MIN + 0.5) return sc;
    const fin = ref.s + mod(tr.pit.exit - ref.s, L);
    return { s: fin - carril, v: 0, fase: "sale", s0: fin - carril, fin };
  }
  if (sc.fase === "sale") {
    sc.v = Math.min(lim, sc.v + ACELERA * dt);
    sc.s += sc.v * dt;
    if (sc.s >= sc.fin!) sc.fase = "pista";
    return sc;
  }
  const hueco = sc.s - lider.s;
  // (el líder ha cambiado de sitio de golpe, como al colocar la fila tras una bandera roja)
  if (hueco < 0 || hueco > L / 2) { sc.s = lider.s + SC_HUECO; sc.v = lider.v; return sc; }
  let v = ritmoDelante(lider.v, hueco);
  // con el líder en boxes no se para a esperarlo: va a llegar el que le sigue
  if (lider.loc === "pit") {
    v = Math.max(v, 0.6 * Math.min(tr.vref[Math.floor(mod(sc.s, L) / tr.ds) % tr.vref.length], sess.neutralCap.sc));
    if (primero) v = Math.max(v, ritmoDelante(primero.v, sc.s - primero.s));
  }
  sc.v = Math.max(sc.v - FRENA * dt, Math.min(sc.v + ACELERA_PISTA * dt, v));
  sc.s = Math.max(sc.s + sc.v * dt, lider.s + 12);
  return sc;
}
