// Dónde estaba la meta cuando se guardó algo. Una partida guarda metros de vuelta, minisectores y pasos por ellos, todo
// contado desde la meta. Si después se mueve la meta de un circuito (scripts/reconstruccion/trasladar-meta.ts), aquí se
// pasan a la de ahora: el coche sigue en el mismo punto de la pista, y las vueltas y los tiempos, a la meta nueva.
// La referencia es el punto de la meta sobre el plano, que no cambia al renumerar los metros. Se guarda con la partida:
// por eso no hace falta saber de qué versión es ni se aplica dos veces.
import type { CocheSeguridad } from "./cocheSeguridad";
import type { Car } from "./session";
import type { SessionSnapshot } from "./snapshot";
import { iniciosSector, limitesMs, type Track } from "./track";

/** Punto de la meta en el plano del circuito y longitud de la vuelta (m), que puede variar un poco al volver a medir el eje. */
export interface Origen { x: number; y: number; L: number; /** Metros de la meta a la línea de salida; si falta, eran la misma. */ salida?: number; /** `Track.rejilla`; si falta, los minisectores se contaban desde la meta. */ rejilla?: number }
/** Un coche que ya ha pasado la meta de ahora, pero no la de cuando se guardó: hay que cerrarle la vuelta. */
export interface CrucePendiente { id: number; k: number; t: number }

/** La meta de los circuitos que se movieron antes de guardar la referencia (31-12-2026). */
const META_ANTES: Record<string, Origen> = {
  mexico: { x: -1.97, y: 2.73, L: 4273.18228347599 },
  baku: { x: 1063.576472, y: 413.730576, L: 5972.113430825314 },
  miami: { x: 37.946799999999996, y: 163.17124, L: 5422.367034237538 },
  monaco: { x: -320.1, y: -260.6, L: 3329.6540465371004 },
  melbourne: { x: -152.47665899999998, y: -428.06943899999993, L: 5263.282460334753 },
  jeddah: { x: 242.1981, y: -873.6075500000001, L: 6182.345882071821 },
};

/**
 * En una salida parada tras bandera roja, cada coche espera algo antes de su casilla y todos se colocan en ella a la vez,
 * cuando llega el último (`Session.gridCheck`). Frena hasta quedarse a 0,3 m o menos, y el último paso es de 0,13 m como
 * poco: los últimos 0,17 m solo los recorre al colocarse.
 */
const AL_COLOCARSE = 0.17;

const mod = (x: number, m: number) => ((x % m) + m) % m;
export const origenDe = (t: Track): Origen => ({ x: t.xs[0], y: t.ys[0], L: t.length, salida: t.salida, ...(t.rejilla ? { rejilla: t.rejilla } : {}) });

/** Metros que hay que sumar a lo guardado con la meta en `ref` (sin ella, la de antes de guardar la referencia). */
export function desfaseMeta(t: Track, ref: Origen | undefined = META_ANTES[t.id]): number {
  if (!ref || Math.hypot(ref.x - t.xs[0], ref.y - t.ys[0]) < 1) return 0;
  const n = t.xs.length;
  let best = Infinity, s = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ux = t.xs[j] - t.xs[i], uy = t.ys[j] - t.ys[i];
    const h = Math.max(0, Math.min(1, ((ref.x - t.xs[i]) * ux + (ref.y - t.ys[i]) * uy) / (ux * ux + uy * uy)));
    const d = Math.hypot(t.xs[i] + ux * h - ref.x, t.ys[i] + uy * h - ref.y);
    if (d < best) { best = d; s = (i + h) * t.ds; }
  }
  // si el punto ya no está en la pista, el trazado es otro: no hay a qué referirse
  if (best > 10) return 0;
  return s > t.length / 2 ? s - t.length : s;
}

/** Los minisectores de cuando se guardó, en metros de entonces: el que toca en un metro de la vuelta y dónde empieza cada uno. */
function msAntes(t: Track, ref?: Origen) {
  const n = t.msOfPoint.length, { lim, primera } = limitesMs(n, t.celdas, Math.round((ref?.rejilla ?? 0) / t.ds));
  const N = lim.length - 1, de = new Int32Array(n);
  for (let k = 0; k < N; k++) de.fill(k, lim[k], lim[k + 1]);
  return { N, de, primera, s0: (k: number) => lim[k] * t.ds, iguales: N === t.ms.length && t.ms.every((m, k) => Math.abs(lim[k] * t.ds - m.s0) < 1e-6) };
}
/** Cuántos minisectores tenía el circuito al guardar: uno más si la meta partía una celda de la rejilla. */
export const minisectoresDe = (t: Track, ref?: Origen) => msAntes(t, ref).N;

/** Agua por minisector, repartida en los de ahora. La media de la vuelta es la misma. `ref`: la meta de cuando se guardó. */
export function mueveAgua(t: Track, agua: number[], D: number, ref?: Origen): number[] {
  const antes = msAntes(t, ref);
  if (agua.length !== antes.N || (!D && antes.iguales)) return agua;
  // (los dos trozos de la celda que parte la meta llevan la misma agua)
  const n = t.msOfPoint.length, pasos = Math.round(D / t.ds), suma = new Array<number>(t.celdas).fill(0), puntos = suma.slice();
  for (let i = 0; i < n; i++) { const k = t.msOfPoint[i] % t.celdas; suma[k] += agua[antes.de[mod(i - pasos, n)]]; puntos[k]++; }
  return t.ms.map((_, k) => suma[k % t.celdas] / puntos[k % t.celdas]);
}

type CocheGuardado = Partial<Car> & Pick<Car, "id" | "s" | "msK" | "loc" | "v" | "lapStart" | "lapTimes"> & {
  crossFrom: number; crossArr: (number | null)[]; crossLines?: (number | null)[];
};

/**
 * La instantánea, con los metros desde la meta de ahora. Es una copia: la que se pasa no cambia. `cruces` son los coches
 * a los que hay que cerrar la vuelta una vez volcada (`Session.cierraVueltas`).
 */
export function trasladaInstantanea(snap: SessionSnapshot, t: Track): { snap: SessionSnapshot; cruces: CrucePendiente[] } {
  const D = desfaseMeta(t, snap.origen), cruces: CrucePendiente[] = [];
  const antes = msAntes(t, snap.origen);
  if ((snap.sess.water as number[]).length !== antes.N || (!D && antes.iguales)) return { snap, cruces };
  const L = t.length, N = t.ms.length, NA = antes.N, n = t.vref.length, g = snap.sess;
  const ahora = g.t as number, carrera = snap.kind === "RACE" || snap.kind === "SPRINT";
  const msDe = (pos: number) => t.msOfPoint[Math.min(n - 1, Math.floor(mod(pos, L) / t.ds))];
  const msNuevo = (i: number) => msDe((antes.s0(i) + antes.s0(i + 1)) / 2 + D);
  // metro de la vuelta donde empieza el paso `k` por minisector (ahora y, en los metros de entonces, cuando se guardó), y
  // el tiempo de referencia hasta un metro
  const inicio = (k: number) => Math.floor(k / N) * L + t.ms[mod(k, N)].s0;
  const inicioAntes = (k: number) => Math.floor(k / NA) * L + antes.s0(mod(k, NA));
  const cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) cum[i + 1] = cum[i] + t.ds / t.vref[i];
  const ref = (s: number) => {
    // (justo en la meta, el redondeo puede dejar el resto de la división casi en una vuelta entera)
    const v = Math.floor((s + 1e-6) / L), p = Math.max(0, s - v * L) / t.ds, i = Math.min(n - 1, Math.floor(p));
    return v * cum[n] + cum[i] + (cum[i + 1] - cum[i]) * (p - i);
  };
  // la vuelta empieza en otro sitio y sus sectores ya no miden lo mismo: los mejores tiempos se pasan en proporción, sin
  // cambiar la suma de una vuelta
  const sec = [0, 1, 2].map((j) => t.ms.find((m) => m.sector === j)!.s0), secAntes = [0, ...iniciosSector(t.celdas, antes.primera).map(antes.s0)].map((x) => x + D);
  const dura = (x: number[], j: number) => ref(j === 2 ? L + x[0] : x[j + 1]) - ref(x[j]);
  const sectores = (v?: number[]) => {
    if (!v || v.length !== 3) return v;
    const w = v.map((x, j) => (x * dura(sec, j)) / dura(secAntes, j)), a = v[0] + v[1] + v[2], b = w[0] + w[1] + w[2];
    return Number.isFinite(a) ? w.map((x) => (x * a) / b) : w;
  };
  // las curvas van en el orden de la vuelta: las que quedan entre las dos metas cambian de número
  const curvas = t.curvas.map((_, i) => i).sort((a, b) => mod(t.curvas[a].vertice - D, L) - mod(t.curvas[b].vertice - D, L));

  // a la longitud de vuelta de ahora: un metro de diferencia serían 60 en la vuelta 60
  const ref0 = snap.origen ?? META_ANTES[t.id], escala = L / (ref0?.L ?? L), m = (s?: number) => (s === undefined ? s : s * escala) as number;
  // Las casillas van con la línea de salida, que puede haberse movido otro tanto que la meta (Bakú): los que están
  // parados en la parrilla pasan a su casilla de ahora. En lo demás, cada coche sigue en el mismo punto de la pista.
  const G0 = t.salida - (ref0?.salida ?? 0), G = Math.abs(G0 - D) < 1 ? D : G0;
  const enParrilla = (o: CocheGuardado) => (ahora === 0 ? carrera && o.msK < 0 && o.s === o.gridS : !!g.restartHold && o.loc === "track");
  const coche = (guardado: CocheGuardado): CocheGuardado => {
    const o = { ...guardado, s: m(guardado.s), gridS: m(guardado.gridS), gridAt: m(guardado.gridAt), unlapFrom: m(guardado.unlapFrom) };
    if (o.redQ) o.redQ = { ...o.redQ, entry: m(o.redQ.entry), at: m(o.redQ.at) };
    if (o.pit) o.pit = { ...o.pit, entryS: m(o.pit.entryS), dist: m(o.pit.dist) };
    for (const k of ["gridS", "gridAt", "unlapFrom"] as const) if (guardado[k] === undefined) delete (o as Partial<Car>)[k];
    const c: CocheGuardado = { ...o }, vueltaAntes = Math.max(o.cerradas ?? 0, Math.floor(o.s / L));
    // Con la meta más adelante, el que está entre las dos ya tiene la vuelta cerrada y no la vuelve a cerrar: sigue en su
    // sitio, con esa vuelta contada (`cerradas`). El que ya no corre se deja en la meta: es lo que cuenta sus vueltas.
    const parado = enParrilla(o), entre = !parado && o.msK >= 0 && o.s >= 0 && o.s + D < vueltaAntes * L;
    c.s = parado ? o.s + G : entre && (o.loc === "fin" || o.loc === "out") ? vueltaAntes * L + (o.s - vueltaAntes * L) * 1e-3 : o.s + D;
    delete c.cerradas;
    if (entre && c.s < vueltaAntes * L) c.cerradas = vueltaAntes;
    if (o.gridS !== undefined) c.gridS = o.gridS + (parado ? G : D);
    if (o.gridAt !== undefined) {
      c.gridAt = o.gridAt + G;
      if (G < D) c.s = Math.min(c.s, c.gridAt); // el que ya ha pasado su casilla de ahora espera en ella
    }
    if (o.unlapFrom !== undefined) c.unlapFrom = o.unlapFrom + D;
    if (o.redQ) c.redQ = { ...o.redQ, entry: o.redQ.entry + D, at: o.redQ.at + D };
    if (o.pit) c.pit = { ...o.pit, entryS: o.pit.entryS + D };
    if (o.maneuver?.duel) c.maneuver = { ...o.maneuver, duel: { ...o.maneuver.duel, cv: curvas[o.maneuver.duel.cv] ?? 0 } };
    if (o.lastImpede !== undefined && o.lastImpede <= -2) c.lastImpede = -2 - msNuevo(-2 - o.lastImpede);
    c.secLast = sectores(o.secLast);
    c.secBest = sectores(o.secBest);
    c.bestSecs = sectores(o.bestSecs);
    c.bestSecsByPart = o.bestSecsByPart?.map((v) => sectores(v)!);
    if (o.msK < 0) return c; // aún no ha arrancado: pasará por la meta al empezar, como en una carrera nueva

    // Los pasos por minisector: cada uno, a la hora a la que pasó por donde empieza ahora.
    const ultimo = o.crossFrom + o.crossArr.length - 1; // (al acabar la carrera, `msK` se queda en el anterior)
    const paso = (k: number): number | undefined => {
      if (k < 0 || k > ultimo) return undefined;
      return (k >= o.crossFrom ? o.crossArr[k - o.crossFrom] : k % NA ? undefined : o.crossLines?.[k / NA]) ?? undefined;
    };
    const enBoxes = (a: number) => {
      const p = o.pit!, x = (a - p.entryS) / p.dist, entra = ahora - p.t;
      if (p.inT === undefined) return entra + x * p.total;
      const box = p.box ?? 0.5, parado = (p.wait ?? 0) + p.stationary + (p.releaseWait ?? 0);
      return entra + (x <= box ? (p.inT * x) / box : p.inT + parado + ((x - box) / (1 - box)) * (p.total - parado - p.inT));
    };
    const parrilla = -12 - 8 * Math.max(0, ((g.lapOrder as number[][])[0] ?? []).indexOf(o.id));
    // Cuándo se colocó en su casilla. El reloj se para con los semáforos: durante la espera es la hora de la partida, y
    // después, la de la salida.
    const colocado = g.restartHold ? ahora : (g.launchT as number | undefined) || undefined;
    const hora = (k: number): number | undefined => {
      const q = inicio(k), a = q - D; // el mismo punto, en los metros de antes
      if (o.pit && a >= o.pit.entryS) return Math.min(ahora, enBoxes(a));
      if (a < 0) { const t0 = paso(0); return t0 === undefined ? undefined : t0 * Math.sqrt(Math.max(0, 1 - a / parrilla)); }
      const j = Math.floor(a / L) * NA + antes.de[Math.min(n - 1, Math.floor(mod(a, L) / t.ds))], t0 = paso(j), t1 = paso(j + 1), r0 = ref(inicioAntes(j) + D);
      // la meta, justo donde acaba su casilla de entonces (Miami, la 19): la pasó al colocarse, no al llegar
      const falta = o.gridS - a, encaja = colocado !== undefined && t0 !== undefined && colocado >= t0 && colocado <= (t1 ?? ahora);
      if (encaja && falta >= 0 && falta < AL_COLOCARSE) return colocado;
      const alRitmo = () => { // desde que entró en el minisector, al ritmo del anterior
        const tp = paso(j - 1), ritmo = tp === undefined ? 1 : (t0! - tp) / (r0 - ref(inicioAntes(j - 1) + D));
        return t0! + ritmo * (ref(q) - r0);
      };
      // pasó la meta y se paró después en su casilla: la espera hasta los semáforos no cuenta (Melbourne, las cinco primeras)
      if (encaja && falta > 0) return Math.min(colocado, alRitmo());
      // y al revés: arrancó de su casilla y pasó la meta acelerando, como en la salida
      const b = t1 !== undefined ? inicioAntes(j + 1) : o.s;
      if (encaja && falta <= 0 && b > a) return colocado + ((t1 ?? ahora) - colocado) * Math.sqrt(-falta / (b - o.gridS));
      if (t0 !== undefined && t1 !== undefined) return t0 + ((t1 - t0) * (ref(q) - r0)) / (ref(inicioAntes(j + 1) + D) - r0);
      if (t0 !== undefined && j === ultimo) {
        // el minisector por el que va: hasta donde está ahora o, si se ha parado, al ritmo del anterior
        if (o.loc === "track" && o.v > 5 && c.s > q) return t0 + ((ahora - t0) * (ref(q) - r0)) / (ref(c.s) - r0);
        const x = alRitmo();
        return D < 0 && o.loc === "fin" ? x : Math.min(ahora, x); // (dos que acaban de llegar no pueden empatar)
      }
      // vueltas viejas: solo se guardó el paso por la meta
      const v = Math.round(k / N), tm = k % N ? undefined : paso(v * NA);
      return tm === undefined ? undefined : tm - ((ref(q + D) - ref(q)) * (o.lapTimes[v - 1] ?? cum[n])) / cum[n];
    };
    const vuelta = c.cerradas ?? Math.floor(c.s / L), largo = o.crossArr.length;
    // Al que está entre las dos metas con la vuelta cerrada le falta por pasar la de ahora: si va en marcha, la hora a la
    // que llegará; si está parado en boxes o en la fila de la roja, la hora a la que cerró la vuelta.
    const cerro = paso(vuelta * NA), llega = o.loc === "track" && o.v > 5 && !o.redQ ? ahora + (vuelta * L - c.s) / o.v : cerro;
    const pasa = (k: number) => (c.cerradas === undefined || inicio(k) <= c.s ? hora(k) : k === vuelta * N ? llega : cerro);
    c.msK = vuelta * N + (c.cerradas === undefined ? msDe(c.s) : 0);
    c.crossFrom = Math.max(0, c.msK + 1 - largo);
    c.crossArr = Array.from({ length: c.msK + 1 - c.crossFrom }, (_, i) => pasa(c.crossFrom + i) ?? null);
    c.crossLines = Array.from({ length: Math.ceil(c.crossFrom / N) }, (_, v) => pasa(v * N) ?? null);
    // el que ya ha acabado pasó antes por la meta nueva, como los que quedan por llegar
    const fin = paso(vuelta * NA), finAhora = hora(vuelta * N);
    if (o.loc === "fin" && o.finishT !== undefined && fin !== undefined && finAhora !== undefined) c.finishT = o.finishT + finAhora - fin;

    const cierra = vuelta > vueltaAntes && vuelta >= 1 && (carrera || (o.loc === "track" && !!o.run));
    const enCurso = cierra ? vuelta - 1 : vuelta;
    if (o.lapStart > 0) c.lapStart = pasa(enCurso * N) ?? o.lapStart;
    // sectores de la vuelta en curso, con los puntos de cronometraje de ahora
    if (carrera || ((o.run?.phase === "push" || o.run?.phase === "long") && o.lapValid)) {
      const k = [0, 1, 2].map((j) => enCurso * N + t.ms.findIndex((m) => m.sector === j));
      const h = k.map((x) => (x <= c.msK ? pasa(x) : undefined) ?? NaN);
      c.secCur = [h[1] - h[0], h[2] - h[1], NaN];
    }
    if (cierra) cruces.push({ id: o.id, k: vuelta * N, t: hora(vuelta * N) ?? ahora });
    return c;
  };

  const zona = <T extends { ms?: number }>(v: unknown) => (v as T[] | undefined)?.map((y) => (y.ms === undefined ? y : { ...y, ms: msNuevo(y.ms) }));
  const { msParada: _fuera, ...resto } = g; // el sitio donde el muro decide la parada sale del circuito
  void _fuera;
  const sess: Record<string, unknown> = {
    ...resto,
    cars: (g.cars as CocheGuardado[]).map(coche),
    water: mueveAgua(t, g.water as number[], D, snap.origen),
    waterOff: mueveAgua(t, g.waterOff as number[], D, snap.origen),
    yellows: zona(g.yellows), debris: zona(g.debris), flagLog: zona(g.flagLog),
    secBest: sectores(g.secBest as number[]),
  };
  const sc = g.scCoche as CocheSeguridad | null | undefined;
  if (sc) sess.scCoche = { ...sc, s: m(sc.s) + D, ...(sc.fin === undefined ? {} : { s0: m(sc.s0) + D, fin: m(sc.fin) + D }) };
  for (const k of ["yellows", "debris", "flagLog", "secBest"]) if (g[k] === undefined) delete sess[k];
  cruces.sort((a, b) => a.t - b.t);
  return { snap: { ...snap, origen: origenDe(t), sess }, cruces };
}
