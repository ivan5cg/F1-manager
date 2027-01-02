// Las posiciones de la simulación y las dibujadas pueden diferir, sobre todo al volver de boxes.
// Se reservan filas solo si no caben de frente. El ajuste lateral usa el rumbo final de cada coche.
import { arrAt, topeCoche } from "./trazado";
import { MEDIO_COCHE } from "./trazada";

interface Pista {
  L: number; W_REAL: number; wr: Float32Array; medio?: Float32Array;
  line: Float32Array; margenIzq: Float32Array; margenDer: Float32Array;
}
interface Pose {
  c: { id: number; loc: string; maneuver?: { a: number; touch?: object } }; s: number; w: number; vDib: number; lat: number;
  px: number; py: number; pz: number; l0: number; bank: number;
  rx: number; rz: number; sx: number; sz: number;
  enBoxes: boolean; tocaCon?: number; libreIzq?: number; libreDer?: number; mezcla?: number; fxK: string | null; yaw: number; b?: { arcen: number };
  metro: number; filaT?: number; filaS?: number; filaV?: number; objetivo?: number;
}
interface Sitio {
  p: Pose; m: number; min: number; max: number; d: number; prevD: number; dt: number;
  t: number; x: number; z: number; sx: number; sz: number; escala: number; ancho: number; largo: number;
}
interface Pareja {
  izq: Sitio; der: Sitio; margen: number; ki: number; kd: number;
  avance: number; fi: number; fd: number; largo: number; suavidad: number;
}

const LARGO = 5.4, ANCHO = 2 * MEDIO_COCHE;
const HOLGURA_LATERAL = 0.10, HOLGURA_LONGITUDINAL = 0.25;
const TIRON = 50; // m/s²: por encima no es un coche frenando ni acelerando
const FILA = 2 * (LARGO + HOLGURA_LONGITUDINAL);
const acotar = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

const porMetro = (a: Pose, b: Pose) => b.metro - a.metro || a.c.id - b.c.id;

// Si la simulación ya ha completado el adelantamiento, abrir la fila para que el coche pueda
// pasar. Sin esta salida, dos rivales lentos podrían bloquear el dibujo durante toda la recta.
function huecoFila(a: Pose, b: Pose, L: number) {
  const d = a.objetivo! - b.objetivo!;
  return 1 - acotar((d - Math.round(d / L) * L - FILA) / FILA, 0, 1);
}

/** Se reutilizan las mismas posiciones y restricciones en todos los fotogramas de la sesión. */
export class Paralelos {
  private filas: Pose[] = [];
  private sitios = new Map<number, Sitio>();
  private pista: Sitio[] = [];
  private parejas: Pareja[] = [];

  /** En la primera frenada pueden llegar muchos coches al mismo metro de golpe. Solo en esos grupos,
   * dibujar al que no cabe detrás de la fila anterior y dejar que recupere esos metros al despejarse. */
  escalonar(T: Pista, coches: Pose[]) {
    const fila = this.filas;
    fila.length = 0;
    for (const p of coches) {
      // el que solo bloquea una rueda sigue en su trazada, y la simulación también lo recoloca al pelear
      if (p.enBoxes || p.c.loc !== "track" || (p.fxK && p.fxK !== "lock") || p.b?.arcen) { p.filaS = undefined; continue; }
      const dt = p.w - (p.filaT ?? -1);
      const objetivo = p.s;
      if (p.filaS !== undefined && dt >= 0 && dt < 0.5 && Math.abs(p.s - p.objetivo!) < 70) {
        // El motor puede recolocar al perseguidor varios metros hacia atrás en un paso.
        // Absorber ese desfase frenando durante unas décimas, sin detenerlo de golpe.
        const previsto = p.filaS + p.vDib * dt, falta = p.s - previsto;
        const anterior = p.filaV ?? p.vDib;
        // También cambia su velocidad de golpe (70 km/h en un paso) al acabar una pelea o cogerlo el grupo.
        if (dt > 0 && (Math.abs(falta) > 3 * dt || Math.abs((p.s - p.filaS) / dt - anterior) > TIRON * dt)) {
          const v = p.vDib + acotar(falta / 0.25, -p.vDib, 9);
          const cambio = dt * (48 + Math.min(60, Math.abs(falta) * 2));
          p.s = p.filaS + acotar(v, anterior - cambio, anterior + cambio) * dt;
        }
      } else p.filaS = undefined;
      p.objetivo = objetivo;
      p.metro = ((p.s % T.L) + T.L) % T.L;
      fila.push(p);
    }
    // Cortar la vuelta por el hueco mayor para que la meta no divida un grupo.
    fila.sort(porMetro);
    const n = fila.length;
    let inicio = 0, mayor = 0;
    for (let i = 0; i < n; i++) {
      const hueco = (i ? fila[i - 1].metro : fila[n - 1].metro + T.L) - fila[i].metro;
      if (hueco > mayor) { inicio = i; mayor = hueco; }
    }
    for (let i = 0; i < n; i++) {
      const j = (inicio + i) % n, p = fila[j];
      if (j < inicio) p.metro -= T.L;
      const ancho = T.medio ? arrAt(T, T.medio, p.s) : T.W_REAL * arrAt(T, T.wr, p.s);
      if (i >= 2) {
        // De tres en fondo a dos de forma progresiva. En las zonas estrechas hay que dejar sitio
        // también para la cola del que ya ha girado y el morro del que llega en la otra dirección.
        const dos = fila[(inicio + i - 2) % n], tres = i >= 3 ? fila[(inicio + i - 3) % n] : null;
        const estrecha = acotar(6.1 - ancho, 0, 1);
        const tope = Math.min(dos.metro - (FILA + ANCHO) * estrecha * huecoFila(p, dos, T.L),
          tres ? tres.metro - FILA * huecoFila(p, tres, T.L) : Infinity);
        if (p.metro > tope) {
          const dtFila = p.w - (p.filaT ?? -1);
          const falta = p.metro - tope;
          const prevV = p.filaV ?? p.vDib;
          const topeEspera = p.filaS !== undefined && dtFila > 0 && dtFila < 0.5
            ? Math.max(0, p.s - (p.filaS + (prevV - 65 * dtFila) * dtFila))
            : Infinity;
          const espera = Math.min(falta, p.s - (p.filaS ?? -Infinity), topeEspera);
          p.s -= espera; p.metro -= espera;
        }
      }
      if (p.filaS === undefined) p.filaV = p.vDib;
      else if (p.w > p.filaT!) p.filaV = (p.s - p.filaS) / (p.w - p.filaT!);
      p.filaT = p.w; p.filaS = p.s;
    }
  }

  colocar(T: Pista, coches: Pose[], W: number, escalaCoche = 1) {
    const escala = W / T.W_REAL, pista = this.pista;
    // En la vista general el coche crece más que la carretera. Reservar también ese ancho
    // en los bordes, sin cambiar los metros longitudinales cuando se acerca la cámara.
    const anchoVisual = Math.max(escala, escalaCoche), extra = MEDIO_COCHE * (anchoVisual - escala);
    pista.length = 0;
    for (const p of coches) {
      if ((p.enBoxes && !p.mezcla) || p.c.loc !== "track" || p.b?.arcen) { this.sitios.delete(p.c.id); continue; }
      let a = this.sitios.get(p.c.id);
      if (!a) {
        a = { p, m: 0, min: 0, max: 0, d: 0, prevD: 0, dt: -1, t: -1, x: 0, z: 0, sx: 0, sz: 0, escala, largo: LARGO, ancho: ANCHO };
        this.sitios.set(p.c.id, a);
      }
      const dt = p.w - a.t;
      a.p = p; a.m = ((p.s % T.L) + T.L) % T.L; a.dt = dt;
      // Si dos se van juntos a la escapatoria, uno puede quedarse más corto, nunca ir más allá.
      // El que se incorpora desde boxes solo cede terreno a medida que se abre la calle.
      const mezcla = p.enBoxes ? p.mezcla! : 1;
      const izq = topeCoche(T, p.s, -1, W) - p.l0;
      const der = topeCoche(T, p.s, 1, W) - p.l0;
      if (p.enBoxes || p.fxK) {
        a.min = Math.min(0, izq) * mezcla; a.max = Math.max(0, der) * mezcla;
      } else {
        const margen = Math.min(extra, (der - izq) / 2);
        a.min = izq + margen; a.max = der - margen;
      }
      const c = Math.abs(Math.cos(p.yaw)), s = Math.abs(Math.sin(p.yaw));
      a.largo = LARGO * c + ANCHO * s; a.ancho = ANCHO * c + LARGO * s;
      if (dt < 0 || dt > 0.5) { a.d = 0; a.t = -1; }
      // Al despejarse el camino se vuelve poco a poco a la trazada.
      const previo = a.d * (escala / a.escala);
      const paso = Math.max(0, dt) * 4 * escala;
      const ret = Math.min(Math.abs(previo) * (1 - Math.exp(-Math.max(0, dt) / 0.35)), Math.max(0, dt) * 3.5 * escala);
      a.d = previo - Math.sign(previo) * ret;
      if (a.t >= 0 && dt > 0 && !p.fxK && !p.enBoxes && escala === a.escala && (previo || p.lat)) {
        // Medir solo el movimiento transversal al rumbo medio. Así, cuando cambia de lado,
        // la vuelta a la trazada y la maniobra del motor no se suman en un solo fotograma.
        const x = p.sx + a.sx, z = p.sz + a.sz;
        const dif = ((p.px - a.x) * x + (p.pz - a.z) * z) / Math.max(1, p.rx * x + p.rz * z);
        a.d = acotar(a.d, -dif - paso, -dif + paso);
      }
      a.d = acotar(a.d, a.min, a.max);
      if (p.libreIzq !== undefined && (p.libreIzq > -Infinity || p.libreDer! < Infinity)) {
        // junto a un coche parado, no meterse en él por hacer sitio a otro (y llegar ahí sin saltos)
        const tope = dt >= 0 && dt < 0.5 ? dt * 5 * escala : Infinity;
        const min = Math.max(a.min, p.libreIzq - p.l0), max = Math.max(min, Math.min(a.max, p.libreDer! - p.l0));
        a.d = previo + acotar(acotar(a.d, min, max) - previo, -tope, tope);
        a.min = Math.min(min, a.d); a.max = Math.max(max, a.d);
      }
      // Base tras absorber dif de la simulación: Fase 1 solo acota el empuje de anticipación añadido.
      a.prevD = a.d;
      pista.push(a);
    }

    let n = 0;
    for (let i = 0; i < pista.length; i++) for (let j = 0; j < i; j++) {
      const a = pista[i], b = pista[j], metros = Math.abs(a.m - b.m);
      // los que se están tocando no se apartan
      if (a.p.tocaCon === b.p.c.id || b.p.tocaCon === a.p.c.id) continue;
      if (Math.min(metros, T.L - metros) > 40) continue;
      const p = a.p, q = b.p;
      // Ejes comunes y proyección de las dos huellas orientadas sobre ellos.
      const dx = q.px - p.px, dz = q.pz - p.pz, x = p.sx + q.sx, z = p.sz + q.sz;
      const h = Math.hypot(x, z);
      if (h < 1) continue;
      const rx = x / h, rz = z / h, cos = h * 0.5, sen = Math.abs(p.sx * rz - p.sz * rx);
      const avance = dx * rz - dz * rx;
      const l = (a.largo + b.largo) / 2, w = (a.ancho + b.ancho) / 2;
      const largo = l * cos + w * sen + HOLGURA_LONGITUDINAL, hueco = Math.abs(avance) - largo;
      const cierre = (p.vDib - q.vDib) * Math.sign(avance);
      const anticipar = 3.0 + acotar(cierre * 0.45, 0, 16);
      if (hueco >= anticipar + 4) continue;
      const f = acotar(hueco / anticipar, 0, 1);
      const enToque = (!!p.c.maneuver?.touch && p.c.maneuver.a === q.c.id)
        || (!!q.c.maneuver?.touch && q.c.maneuver.a === p.c.id);
      const holguraLat = enToque ? 0 : HOLGURA_LATERAL;
      const ancho = (w * cos + l * sen + holguraLat) * anchoVisual;
      // El sentido viene de la posición anterior. Incluso si el motor intercambia los lados en plena
      // maniobra, los coches mantienen el suyo hasta que uno ha rebasado al otro.
      const antes = (b.x - a.x) * (a.sx + b.sx) + (b.z - a.z) * (a.sz + b.sz);
      const dif = dx * rx + dz * rz;
      const orden = Math.abs(antes) > 0.4 && a.t >= 0 && b.t >= 0 ? antes : dif;
      const signo = orden ? Math.sign(orden) : Math.sign(q.c.id - p.c.id);
      const izq = signo > 0 ? a : b, der = signo > 0 ? b : a;
      const r = this.parejas[n++] ??= { izq, der, margen: 0, ki: 0, kd: 0, avance: 0, fi: 0, fd: 0, largo: 0, suavidad: 0 };
      r.avance = signo * avance; r.largo = largo; r.suavidad = a.t === p.w && b.t === q.w ? 0 : 1 - f * f * (3 - 2 * f);
      r.izq = izq; r.der = der; r.margen = ancho - signo * dif;
      r.ki = Math.max(0.5, izq.p.rx * rx + izq.p.rz * rz);
      r.kd = Math.max(0.5, der.p.rx * rx + der.p.rz * rz);
      r.fi = izq.p.rx * rz - izq.p.rz * rx;
      r.fd = der.p.rx * rz - der.p.rz * rx;
    }

    // Fase 1: anticipación suave cuando aún no se solapan, acotando la velocidad lateral por fotograma.
    if (n) {
      for (let j = 0; j < n; j++) {
        const { izq, der, margen, ki, kd, avance, fi, fd, largo, suavidad } = this.parejas[j];
        const distancia = avance + der.d * fd - izq.d * fi;
        const fondo = largo - Math.abs(distancia);
        if (fondo > 0) continue;
        const falta = (margen + izq.d * ki - der.d * kd) * suavidad;
        if (falta < 0.001) continue;
        const li = (izq.d - izq.min) * ki, ld = (der.max - der.d) * kd;
        const a = Math.min(li, Math.max(falta / 2, falta - ld)), b = Math.min(ld, falta - a);
        izq.d -= a / ki; der.d += b / kd;
      }
      for (const a of pista) {
        if (a.t >= 0 && a.dt > 0 && a.dt < 0.5) {
          const tope = a.dt * 4.5 * escala;
          a.d = acotar(a.prevD + acotar(a.d - a.prevD, -tope, tope), a.min, a.max);
        }
      }
    }

    // Fase 2: repartir el espacio que falta cuando ya hay solape físico. Si uno está contra el borde, lo cede el otro.
    // Repetir solo para propagar una corrección al tercero cuando van de tres en fondo.
    for (let k = 0; k < 24 && n; k++) {
      // Si el grupo llena todo el ancho, ceder la holgura antes de que se rocen las carrocerías.
      const justo = k >= 12;
      let cambio = false;
      for (let j = 0; j < n; j++) {
        const { izq, der, margen, ki, kd, avance, fi, fd, largo } = this.parejas[j];
        const distancia = avance + der.d * fd - izq.d * fi;
        const fondo = largo - (justo ? HOLGURA_LONGITUDINAL : 0) - Math.abs(distancia);
        const cerca = fondo > 0;
        if (!cerca) continue;
        const falta = margen + izq.d * ki - der.d * kd - (justo ? HOLGURA_LATERAL * anchoVisual : 0);
        if (falta < 0.001) continue;
        const li = (izq.d - izq.min) * ki, ld = (der.max - der.d) * kd;
        const a = Math.min(li, Math.max(falta / 2, falta - ld)), b = Math.min(ld, falta - a);
        // En una horquilla, al apartarse por su normal también se separan a lo largo.
        // Si un tercero obliga a repetir, parar en cuanto libre el morro para no empujarlo de vuelta.
        const di = a / ki, dd = b / kd, gana = (di * fi + dd * fd) * Math.sign(distancia);
        const parte = k && gana > fondo ? fondo / gana : 1;
        izq.d -= di * parte; der.d += dd * parte;
        if ((a + b) * parte > 0.001) cambio = true;
      }
      if (!cambio || n === 1) break;
    }
    for (const a of pista) {
      const p = a.p;
      p.l0 += a.d; p.px += p.rx * a.d; p.pz += p.rz * a.d;
      p.py += a.d * Math.tan(p.bank);
      a.x = p.px; a.z = p.pz; a.sx = p.sx; a.sz = p.sz; a.t = p.w; a.escala = escala;
    }
  }
}
