// Coreografía de la parada, en segundos desde que el coche se detiene en el cajón. Solo dibujo y sin three.js: dice
// dónde está cada mecánico, cómo va cada rueda, el gato y el semáforo; map3d.ts lo coloca. Se prueba en
// tests/boxes-3d.test.ts.
// Ejes del cajón: x hacia delante del coche, z a su derecha (m).
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Centro de cada rueda (x, z), en el orden de WHEELS. */
export const RUEDAS: [number, number][] = [[1.8, 0.83], [1.8, -0.83], [-1.7, 0.82], [-1.7, -0.82]];
const PIE = 0.35;            // s que tarda en bajar de los gatos y salir
export const T_SALEN = -6, T_VUELVEN = 5; // desde y hasta cuándo hay alguien en el cajón

export interface TiemposParada {
  dura: number;              // s parado
  empieza: number;           // cuándo pueden tocar el coche (después de cumplir la sanción)
  sube: number; baja: number; // cuándo empieza a subir y a bajar de los gatos
  /** Por rueda: aflojar, fuera la vieja, entra la nueva, asentada y apretada. */
  ruedas: [number, number, number, number, number][];
  morro: [number, number] | null; // sin alerón delantero, de cuándo a cuándo
}
/** Reparte los `dura` s de la parada. Las ruedas se cambian siempre a su ritmo; lo que sobra es una que se atasca. */
export function tiemposParada(dura: number, sancion = 0, morro = false, azar = 0): TiemposParada {
  const empieza = Math.min(sancion, Math.max(0, dura - 1.2)), libre = dura - PIE - empieza;
  const k = Math.min(1, libre / 1.55), atasco = !morro && libre > 2.6 ? Math.floor(azar * 4) % 4 : -1;
  const ruedas = RUEDAS.map((_, i) => {
    const a = empieza + (0.3 + 0.04 * i) * k, r = [a, a + 0.25 * k, a + 0.5 * k, a + 0.8 * k, a + 1.1 * k] as [number, number, number, number, number];
    if (i === atasco) { const d = dura - PIE - r[4]; r[1] += d; r[2] += d; r[3] += d; r[4] += d; } // la tuerca no sale
    return r;
  });
  return { dura, empieza, sube: empieza + 0.03, baja: dura - PIE, ruedas, morro: morro ? [empieza + 0.6 * k, dura - PIE - 0.6 * k] : null };
}
/** Altura en los gatos: 0 en el suelo, 1 arriba. */
export const enGatos = (T: TiemposParada, t: number) => sstep(T.sube, T.sube + 0.22, t) * (1 - sstep(T.baja, T.baja + 0.2, t));
export const sinMorro = (T: TiemposParada, t: number) => !!T.morro && t > T.morro[0] && t < T.morro[1];
/** Semáforo: rojo mientras trabajan, ámbar al bajar el coche y verde para soltarlo. */
export const semaforo = (T: TiemposParada, t: number): "rojo" | "ambar" | "verde" => (t >= T.dura - 0.08 && t < T.dura + 2.5 ? "verde" : t >= T.baja && t < T.dura ? "ambar" : "rojo");

/** Cuánto ha salido del garaje cada uno: 0 dentro, 1 en su sitio. */
function fuera(T: TiemposParada, t: number, turno: number, quedan: boolean, estaban: boolean): number {
  return (estaban ? 1 : sstep(T_SALEN + turno, T_SALEN + 2 + turno, t)) * (quedan ? 1 : 1 - sstep(T.dura + 1.1 + turno, T.dura + 3 + turno, t));
}
export interface RuedaParada { puesta: boolean; vieja: [number, number] | null; nueva: [number, number] | null }
/** Dónde están la rueda montada, la que se quita y la que llega (x, z). */
export function ruedaEn(T: TiemposParada, i: number, t: number, lado: number, boca = lado * 7, quedan = false, estaban = false): RuedaParada {
  const [, b, c, d] = T.ruedas[i], [x, z] = RUEDAS[i], sg = Math.sign(z);
  const sale = sstep(b, c, t), aparta = sstep(c - 0.05, c + 0.35, t), entra = sstep(c, d, t);
  // van con su mecánico: la nueva sale del garaje y la vieja vuelve a él
  const f = fuera(T, t, 0.06 * i + (t < d ? 0.2 : 0.1), quedan, estaban), con = (z: number) => boca + (z - boca) * f;
  return {
    puesta: t < b || t >= d,
    vieja: t >= b && f > 0.02 ? [x - 0.85 * aparta, con(z + sg * (0.7 * sale + 0.4 * aparta + Math.max(0, atras(T, t, sg, lado)) * sstep(T.baja - 0.2, T.baja, t)))] : null,
    nueva: t < d && f > 0.02 ? [x + 0.85 * (1 - entra), con(z + sg * (1.15 * (1 - entra) + atras(T, t, sg, lado)))] : null,
  };
}
/** Los del lado de la calle esperan un paso atrás a que el coche se pare, y se apartan antes de que salga. */
function atras(T: TiemposParada, t: number, sg: number, lado: number): number {
  const calle = sg !== lado ? 1.05 : 0.35;
  return calle * (1 - sstep(-0.3, 0.12, t) * (1 - sstep(T.baja - 0.15, T.baja + 0.25, t)));
}

export interface Mecanico { x: number; z: number; giro: number; agachado: boolean; corre: boolean }
const NADA = -99;
/**
 * Los mecánicos en el instante `t`. `lado`: 1 si el garaje queda a la derecha del coche. `boca`: z de la puerta del
 * garaje. `quedan`: no vuelven al garaje, porque el compañero espera detrás; `estaban`: ya estaban fuera.
 */
export function mecanicos(T: TiemposParada, t: number, lado: number, boca: number, quedan = false, estaban = false): Mecanico[] {
  const r: Mecanico[] = [];
  const pon = (sitio: (t: number) => [number, number], mira: number, agachado: boolean, turno: number) => {
    const en = (t: number): [number, number] => {
      const [x, z] = sitio(t);
      return [x, boca + (z - boca) * fuera(T, t, turno, quedan, estaban)];
    };
    const [x, z] = en(t), [x0, z0] = en(t - 0.05), v = Math.hypot(x - x0, z - z0) / 0.05, corre = v > 1.2;
    const dentro = Math.abs(z - boca) < 0.05;
    r.push({ x: dentro ? NADA : x, z, giro: corre ? Math.atan2(-(z - z0), x - x0) : mira, agachado: agachado && !corre && t > 0 && t < T.baja, corre });
  };
  // gato delantero: aguanta delante y se quita hacia el garaje en cuanto baja el coche
  pon((t) => [4.25, lado * 2.3 * sstep(T.baja + 0.08, T.dura + 0.12, t)], Math.PI, false, 0);
  // gato trasero: entra cuando el coche ya ha pasado
  pon((t) => [-3.9, lado * 2.2 * (1 - sstep(-0.35, 0.02, t))], 0, false, 0.1);
  if (T.morro) for (const s of [1, -1]) pon((t) => [3.4 + 0.4 * (1 - sstep(0, 0.3, t)), s * (1.2 + (s === lado ? 1 : 1.2) * (1 - sstep(0, 0.4, t) * (1 - sstep(T.baja - 0.3, T.baja + 0.1, t))))], s * Math.PI * 0.75, false, 0.2);
  RUEDAS.forEach(([x, z], i) => {
    const sg = Math.sign(z), mira = (sg * Math.PI) / 2, turno = 0.06 * i;
    pon((t) => [x, z + sg * (0.62 + atras(T, t, sg, lado))], mira, true, turno);            // pistola
    pon((t) => [x - 0.85, z + sg * (1.4 + atras(T, t, sg, lado))], mira, false, turno + 0.1); // se lleva la vieja
    pon((t) => [x + 0.85, z + sg * (1.4 + atras(T, t, sg, lado))], mira, false, turno + 0.2); // trae la nueva
  });
  return r.filter((m) => m.x !== NADA);
}
/** Avance de la parada que espera el sonido (audio.ts): pistolas al aflojar (0,12) y al apretar (0,52). */
export function avanceSonido(T: TiemposParada, t: number): number {
  const r = T.ruedas[0];
  return t < 0 ? -0.1 : t < r[0] ? 0.05 : t < r[3] ? 0.3 : t < T.dura ? 0.56 : 1;
}

/**
 * Los que meten el coche en el garaje marcha atrás, en los ejes del coche: `t`, segundos desde que ha parado delante;
 * `espera`, lo que tarda en empezar a moverse.
 */
export function empujadores(t: number, espera: number, lado: number, mueve: boolean): Mecanico[] {
  const r: Mecanico[] = [];
  [[2.25, 1], [2.25, -1], [-0.35, 1], [-0.35, -1]].forEach(([x, s], i) => {
    const en = (t: number): [number, number] => {
      const e = sstep(-0.6 + 0.08 * i, espera - 0.1, t), z = s * 1.32, lejos = s !== lado;
      // los del otro lado rodean el coche por delante
      return lejos ? (e < 0.5 ? [x + (4.3 - x) * sstep(0, 0.5, e), lado * 9 * (1 - 2 * e)] : [4.3 + (x - 4.3) * sstep(0.5, 1, e), z * (2 * e - 1)]) : [x, lado * 9 + (z - lado * 9) * e];
    };
    const [a, b] = en(t), [a0, b0] = en(t - 0.05), corre = Math.hypot(a - a0, b - b0) / 0.05 > 1.2;
    r.push({ x: a, z: b, giro: corre ? Math.atan2(-(b - b0), a - a0) : Math.PI, agachado: false, corre: corre || mueve });
  });
  return r;
}
