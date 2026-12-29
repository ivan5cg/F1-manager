// Trayectoria de un coche que se estrella: sale con la velocidad que llevaba, resbala según lo que pisa, golpea la
// barrera, rebota y se para. Se calcula entera al empezar, sin azar propio: el mismo golpe da siempre la misma, y así
// la repetición y las fotos la leen en cualquier instante. Solo es dibujo; la simulación ya ha retirado el coche.
// Va en el plano del mapa (x, z), contra las mismas barreras que se dibujan. Un rumbo `a` mira a (cos a, sin a) y
// crece hacia la derecha del piloto.

const PASO = 1 / 60, LARGO = 2.7, ANCHO = 0.95, CELDA = 16;
/** Radio de giro al cuadrado (m²) de una caja de 5,4 × 1,9 m. */
const K2 = (LARGO * LARGO + ANCHO * ANCHO) / 3;
/** Aire que se deja entre el coche y la línea de la barrera. */
export const HOLGURA_GOLPE = 0.12;
/** Puntos del coche que pueden tocar: morro, cola, costados y esquinas (adelante, derecha). */
const PUNTOS = [[LARGO, 0], [-LARGO, 0], [0, ANCHO], [0, -ANCHO], [LARGO, ANCHO], [LARGO, -ANCHO], [-LARGO, ANCHO], [-LARGO, -ANCHO]];

export interface DatosAccidente {
  x: number;
  z: number;
  /** Rumbo de la pista donde pierde el control. */
  rumbo: number;
  /** Velocidad al perderlo (m/s). */
  v: number;
  /** Lado por el que se va: 1 derecha, -1 izquierda. */
  lado: number;
  /** Dos números de 0 a 1, fijos para cada golpe: cómo pierde el control y cuánto se abre. */
  h: number;
  h2: number;
  /** Barreras cercanas: tramos rectos [x0, z0, x1, z1]. */
  muros: ArrayLike<number>[];
  /** Qué pisa: 0 asfalto, 0,3 escapatoria, 0,5 hierba, 1 grava. Se pregunta siguiendo el recorrido. */
  suelo(x: number, z: number, empieza: boolean): number;
}

/** `a` y `b`: qué parte del coche toca (m hacia delante y hacia la derecha); `vx`, `vz`, lo que llevaba; `nx`, `nz`, hacia fuera del muro. */
export interface Golpe { t: number; x: number; z: number; fuerza: number; a: number; b: number; vx: number; vz: number; nx: number; nz: number }
export interface EstadoAccidente { x: number; z: number; rumbo: number; v: number }
export interface Trayectoria {
  paso: number;
  dura: number;
  golpes: Golpe[];
  /** Un estado cada `paso` segundos. */
  estados: EstadoAccidente[];
}

/** Lo que frena (m/s²) un coche que resbala con las ruedas bloqueadas o cruzado. */
export function frenada(suelo: number): number {
  return suelo >= 1 ? 13 : suelo >= 0.5 ? 5.5 : suelo > 0 ? 9 : 10;
}

const clave = (i: number, j: number): number => i * 100003 + j;

function rejilla(muros: ArrayLike<number>[]): Map<number, ArrayLike<number>[]> {
  const r = new Map<number, ArrayLike<number>[]>();
  for (const m of muros) {
    const n = Math.max(1, Math.ceil(Math.hypot(m[2] - m[0], m[3] - m[1]) / (CELDA / 2)));
    let antes = NaN;
    for (let k = 0; k <= n; k++) {
      const c = clave(Math.floor((m[0] + ((m[2] - m[0]) * k) / n) / CELDA), Math.floor((m[1] + ((m[3] - m[1]) * k) / n) / CELDA));
      if (c === antes) continue;
      antes = c;
      const l = r.get(c);
      if (l) l.push(m); else r.set(c, [m]);
    }
  }
  return r;
}

/** Un intento: `apertura` es el ángulo inicial hacia fuera y `roce`, cuánto frena el suelo de lo que le toca. */
function intenta(d: DatosAccidente, celdas: Map<number, ArrayLike<number>[]>, apertura: number, roce: number) {
  const estados: EstadoAccidente[] = [], golpes: Golpe[] = [];
  let { x, z } = d, a = d.rumbo, suelo = d.suelo(x, z, true);
  const v0 = Math.max(3, d.v), dir = d.rumbo + d.lado * apertura;
  let vx = v0 * Math.cos(dir), vz = v0 * Math.sin(dir), ultimo = -1;
  // unos se van de frente con las ruedas bloqueadas; otros, cruzados o dando vueltas
  let w = d.lado * (d.h < 0.4 ? (d.h - 0.2) * 0.8 : (d.h < 0.7 ? 1 : -1) * (0.9 + 2.2 * d.h2) * Math.min(1, d.v / 40));
  for (let i = 0; i < 9 / PASO; i++) {
    const t = i * PASO, v = Math.hypot(vx, vz);
    estados.push({ x, z, rumbo: a, v });
    if (v < 0.15 && Math.abs(w) < 0.05) break;
    if (i % 4 === 0) suelo = d.suelo(x, z, false);
    // tras el golpe rueda mal y arrastra el fondo; el aire también frena, y mucho, a más de 200
    const freno = (golpes.length ? 14 : frenada(suelo) * roce) + 0.0014 * v * v, f = v > 0 ? Math.max(0, 1 - (freno * PASO) / v) : 0;
    vx *= f; vz *= f;
    w *= Math.exp(-(golpes.length ? 2.2 + 12 / (v + 2) : 0.5) * PASO);
    const x0 = x, z0 = z;
    x += vx * PASO; z += vz * PASO; a += w * PASO;

    // lo más que se ha metido en una barrera, visto desde donde estaba el centro: así no la salta ni a 350 km/h
    for (let vez = 0; vez < 3; vez++) {
      const ca = Math.cos(a), sa = Math.sin(a);
      let hondo = 0, nx = 0, nz = 0, rx = 0, rz = 0, la = 0, lb = 0;
      const ci = Math.floor(x / CELDA), cj = Math.floor(z / CELDA);
      for (let gi = ci - 1; gi <= ci + 1; gi++) for (let gj = cj - 1; gj <= cj + 1; gj++) for (const m of celdas.get(clave(gi, gj)) ?? []) {
        const ex = m[2] - m[0], ez = m[3] - m[1], largo = Math.hypot(ex, ez);
        if (largo < 1e-6) continue;
        // normal hacia el lado del coche
        let ux = -ez / largo, uz = ex / largo;
        let c0 = (x0 - m[0]) * ux + (z0 - m[1]) * uz;
        if (c0 < 0) { ux = -ux; uz = -uz; c0 = -c0; }
        for (const [px, pz] of PUNTOS) {
          const qx = px * ca - pz * sa, qz = px * sa + pz * ca;
          const c1 = (x + qx - m[0]) * ux + (z + qz - m[1]) * uz - HOLGURA_GOLPE;
          if (c1 >= -hondo) continue;
          // ¿cruza el tramo, y no su prolongación?
          const k = c0 / Math.max(1e-6, c0 - c1), ix = x0 + (x + qx - x0) * k, iz = z0 + (z + qz - z0) * k;
          const s = ((ix - m[0]) * ex + (iz - m[1]) * ez) / (largo * largo);
          if (s < -0.02 || s > 1.02) continue;
          hondo = -c1; nx = ux; nz = uz; rx = qx; rz = qz; la = px; lb = pz;
        }
      }
      if (hondo <= 1e-4) break;
      x += nx * hondo; z += nz * hondo;
      // choque de un cuerpo rígido: el punto que toca decide hacia dónde gira
      const cx = vx - w * rz, cz = vz + w * rx, vn = -(cx * nx + cz * nz);
      if (vn <= 0) continue;
      const llevaX = vx, llevaZ = vz;
      const tx = -nz, tz = nx, vt = cx * tx + cz * tz, rn = rx * nz - rz * nx, rt = rx * tz - rz * tx;
      const J = (1.2 * vn) / (1 + (rn * rn) / K2), F = -Math.sign(vt) * Math.min(0.32 * J, Math.abs(vt) / (1 + (rt * rt) / K2));
      vx += nx * J + tx * F; vz += nz * J + tz * F;
      w = Math.max(-5, Math.min(5, w + (0.7 * (rn * J + rt * F)) / K2));
      // no sale despedido hacia la pista: la barrera se come casi todo
      const sale = vx * nx + vz * nz, tope = Math.min(4, 90 / Math.max(1, Math.hypot(vx, vz)));
      if (sale > tope) { vx -= nx * (sale - tope); vz -= nz * (sale - tope); }
      const toca = t + PASO;
      if (!golpes.length || (vn > 2 && toca - ultimo > 0.25)) {
        golpes.push({ t: toca, x: x + rx, z: z + rz, fuerza: Math.min(1, vn / 22), a: la, b: lb, vx: llevaX, vz: llevaZ, nx, nz });
      }
      ultimo = toca;
    }
  }
  return { estados, golpes };
}

export function calculaAccidente(d: DatosAccidente): Trayectoria {
  const celdas = rejilla(d.muros), base = 0.07 + 0.13 * d.h2;
  // Con mucha escapatoria o poca velocidad se abre más y resbala mejor hasta que llega: la simulación dice que ha
  // acabado contra las barreras.
  let r = intenta(d, celdas, base, 1), mejor = r;
  const vale = (x: typeof r): boolean => !!x.golpes[0] && x.golpes[0].t < 3.4 && x.golpes[0].fuerza * 22 >= Math.min(4, d.v * 0.15);
  for (let k = 1; k <= 7 && !vale(r); k++) {
    r = intenta(d, celdas, base + 0.1 * k, Math.max(0.12, 1 - 0.14 * k));
    if (r.golpes.length && (!mejor.golpes.length || vale(r) || r.golpes[0].t < mejor.golpes[0].t)) mejor = r;
  }
  // si por ahí no hay ninguna barrera a mano, se queda clavado en la escapatoria
  if (!mejor.golpes.length || mejor.golpes[0].t > 5.8) mejor = intenta(d, celdas, base, 2);
  return { paso: PASO, dura: (mejor.estados.length - 1) * PASO, golpes: mejor.golpes, estados: mejor.estados };
}

// ------------------------------------------------------------------ rotura
/** Centro de cada rueda: delante derecha, delante izquierda, detrás derecha, detrás izquierda (adelante, derecha). */
const RUEDAS = [[1.8, 0.83], [1.8, -0.83], [-1.7, 0.82], [-1.7, -0.82]];

/** Cómo queda una pieza y desde cuándo: 1 doblada, 2 arrancada. */
export interface Rotura { t: number; grado: 1 | 2 }
export interface Dano {
  ruedas: (Rotura | null)[];
  /** Alerón delantero. Doblado, `lado` dice cuál cuelga (1 derecha). */
  morro: (Rotura & { lado: number; cuanto: number }) | null;
  alaTrasera: Rotura | null;
}

/** Qué se rompe: lo decide por dónde pega el coche y con cuánta fuerza. */
export function danoAccidente(golpes: Golpe[]): Dano {
  const d: Dano = { ruedas: [null, null, null, null], morro: null, alaTrasera: null };
  for (const { t, a, b, fuerza: f } of golpes) {
    const rueda = (w: number, dobla: number, arranca: number): void => {
      const grado = f >= arranca ? 2 : f >= dobla ? 1 : 0, antes = d.ruedas[w];
      if (grado && (!antes || antes.grado < grado)) d.ruedas[w] = { t, grado: grado as 1 | 2 };
    };
    const lado = b < 0 ? 1 : 0, otro = 1 - lado;
    if (a > 1) {
      if (f >= 0.26) { if (d.morro?.grado !== 2) d.morro = { t, grado: 2, lado: b < 0 ? -1 : 1, cuanto: 1 }; }
      else if (f >= 0.05 && !d.morro) d.morro = { t, grado: 1, lado: b < 0 ? -1 : 1, cuanto: Math.min(1, 0.45 + 2 * f) };
      rueda(lado, 0.14, 0.48); rueda(otro, 0.6, 0.95);
    } else if (a < -1) {
      if (f >= 0.32 && !d.alaTrasera) d.alaTrasera = { t, grado: 2 };
      rueda(2 + lado, 0.14, 0.48); rueda(2 + otro, 0.6, 0.95);
    } else { rueda(lado, 0.2, 0.55); rueda(2 + lado, 0.25, 0.6); }
  }
  return d;
}

export type TipoPieza = "rueda" | "morro" | "ala";
/** Una pieza arrancada: sale en `t` y tiene un estado cada `PASO`. `y`, sobre el suelo; `cae`, de 0 (de pie) a 1 (tumbada). */
export interface Pieza {
  tipo: TipoPieza;
  rueda: number;
  t: number;
  estados: { x: number; z: number; y: number; rumbo: number; giro: number; cae: number }[];
}
const RADIO_RUEDA = 0.36, CENTRO: Record<"morro" | "ala", number[]> = { morro: [2.45, 0], ala: [-2.25, 0] };

/** Vuelo, botes y rodada de cada pieza arrancada, sin cruzar las barreras. */
export function piezasAccidente(tray: Trayectoria, dano: Dano, muros: ArrayLike<number>[], h: number): Pieza[] {
  const celdas = rejilla(muros), piezas: Pieza[] = [];
  const lanza = (tipo: TipoPieza, rueda: number, t: number): void => {
    const g = tray.golpes.find((x) => x.t === t), e = tray.estados[Math.min(tray.estados.length - 1, Math.round(t / PASO))];
    if (!g || !e) return;
    const u = (h * 7.31 + piezas.length * 0.387 + rueda * 0.23) % 1, esRueda = tipo === "rueda", radio = esRueda ? RADIO_RUEDA : 0.5;
    const [a, b] = tipo === "rueda" ? RUEDAS[rueda] : CENTRO[tipo], ca = Math.cos(e.rumbo), sa = Math.sin(e.rumbo);
    let x = e.x + a * ca - b * sa, z = e.z + a * sa + b * ca, y = esRueda ? RADIO_RUEDA : 0.3;
    // conserva casi todo lo que llevaba a lo largo del muro y sale despedida de él
    const n = g.vx * g.nx + g.vz * g.nz, sale = 1 + (1.5 + 3 * u) * g.fuerza;
    const queda = esRueda ? 0.62 + 0.25 * u : 0.4 + 0.2 * u;
    let vx = (g.vx - n * g.nx) * queda + g.nx * sale, vz = (g.vz - n * g.nz) * queda + g.nz * sale, vy = 1.5 + (3 + 3 * u) * g.fuerza;
    let rumbo = esRueda ? Math.atan2(vz, vx) : e.rumbo, giro = 0, cae = 0, w = (u - 0.5) * 9;
    const estados: Pieza["estados"] = [];
    for (let i = 0; i < 10 / PASO; i++) {
      estados.push({ x, z, y, rumbo, giro, cae });
      const v = Math.hypot(vx, vz), suelo = esRueda ? RADIO_RUEDA * (1 - 0.6 * cae) : 0.12;
      if (v < 0.05 && y <= suelo + 0.01 && (!esRueda || cae >= 1)) break;
      vy -= 9.81 * PASO; y += vy * PASO;
      const enSuelo = y <= suelo;
      if (enSuelo) { y = suelo; vy = vy < -1.2 ? -vy * (esRueda ? 0.5 : 0.25) : 0; }
      const freno = (enSuelo ? (esRueda ? 6 : 10) : 0) + 0.003 * v * v, f = v > 0 ? Math.max(0, 1 - (freno * PASO) / v) : 0;
      vx *= f; vz *= f;
      const x0 = x, z0 = z;
      x += vx * PASO; z += vz * PASO;
      if (esRueda) {
        // rueda hacia donde va y, casi parada, se tumba
        if (v > 0.5) rumbo = Math.atan2(vz, vx);
        giro += (v / RADIO_RUEDA) * PASO;
        if (v < 2.5 && enSuelo) cae = Math.min(1, cae + PASO * 1.4);
      } else {
        rumbo += w * PASO; w *= Math.exp(-(enSuelo ? 4 : 0.3) * PASO);
        giro = enSuelo ? giro * Math.exp(-8 * PASO) : giro + (u - 0.5) * 6 * PASO;
      }
      const ci = Math.floor(x / CELDA), cj = Math.floor(z / CELDA);
      for (let gi = ci - 1; gi <= ci + 1; gi++) for (let gj = cj - 1; gj <= cj + 1; gj++) for (const m of celdas.get(clave(gi, gj)) ?? []) {
        const ex = m[2] - m[0], ez = m[3] - m[1], largo = Math.hypot(ex, ez);
        if (largo < 1e-6) continue;
        let nx = -ez / largo, nz = ex / largo, c0 = (x0 - m[0]) * nx + (z0 - m[1]) * nz;
        if (c0 < 0) { nx = -nx; nz = -nz; c0 = -c0; }
        const c1 = (x - m[0]) * nx + (z - m[1]) * nz, s = ((x - m[0]) * ex + (z - m[1]) * ez) / (largo * largo);
        if (c1 >= radio || s < -0.02 || s > 1.02) continue;
        x += nx * (radio - c1); z += nz * (radio - c1);
        const vn = vx * nx + vz * nz;
        if (vn < 0) { vx -= 1.35 * vn * nx; vz -= 1.35 * vn * nz; }
      }
    }
    piezas.push({ tipo, rueda, t, estados });
  };
  dano.ruedas.forEach((r, w) => { if (r?.grado === 2) lanza("rueda", w, r.t); });
  if (dano.morro?.grado === 2) lanza("morro", 0, dano.morro.t);
  if (dano.alaTrasera) lanza("ala", 0, dano.alaTrasera.t);
  return piezas;
}

/**
 * Metros que se adelanta el dibujo en un trompo o una salida. La simulación le quita de golpe el 60 % de la velocidad;
 * así la pierde en cosa de un segundo y vuelve a su sitio.
 */
export function inerciaPercance(v: number, t: number): number {
  return t <= 0 ? 0 : 0.6 * Math.min(v, 60) * t * Math.exp(-t / 0.45);
}
