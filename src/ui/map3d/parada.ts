// Coreografía de la parada, en segundos desde que el coche se detiene en el cajón. Solo dibujo y sin three.js: dice
// dónde está cada mecánico, su rol y pose, cómo va cada rueda, el gato y el semáforo; map3d.ts lo coloca. Se prueba
// en tests/boxes-3d.test.ts.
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

/** Giro (rad) del gato delantero al apartarse tras bajar el coche (swivel jack) y ángulo de la palanca. */
export function estadoGato(T: TiemposParada, t: number, lado: number): { palanca: number; giroDel: number; retiroDel: number } {
  const palanca = enGatos(T, t);
  const retiroDel = sstep(T.baja + 0.06, T.dura + 0.14, t);
  return { palanca, giroDel: lado * retiroDel * 1.15, retiroDel };
}

/** Cuánto ha salido del garaje cada uno: 0 dentro, 1 en su sitio. */
function fuera(T: TiemposParada, t: number, turno: number, quedan: boolean, estaban: boolean): number {
  return (estaban ? 1 : sstep(T_SALEN + turno, T_SALEN + 2 + turno, t)) * (quedan ? 1 : 1 - sstep(T.dura + 1.1 + turno, T.dura + 3 + turno, t));
}
export interface RuedaParada { puesta: boolean; vieja: [number, number] | null; nueva: [number, number] | null; yVieja: number; yNueva: number }
/** Dónde están la rueda montada, la que se quita y la que llega (x, z) y su altura al llevarla en brazos. */
export function ruedaEn(T: TiemposParada, i: number, t: number, lado: number, boca = lado * 7, quedan = false, estaban = false): RuedaParada {
  const [, b, c, d] = T.ruedas[i], [x, z] = RUEDAS[i], sg = Math.sign(z);
  const sale = sstep(b, c, t), aparta = sstep(c - 0.05, c + 0.35, t), entra = sstep(c, d, t);
  // van con su mecánico: la nueva sale del garaje y la vieja vuelve a él
  const f = fuera(T, t, 0.06 * i + (t < d ? 0.2 : 0.1), quedan, estaban), con = (zz: number) => boca + (zz - boca) * f;
  // al llevarla en brazos va algo levantada (0,55 m) y baja a 0,36 m al encajarla en el buje
  const yVieja = 0.36 + 0.22 * aparta;
  const yNueva = 0.36 + 0.22 * (1 - entra);
  return {
    puesta: t < b || t >= d,
    vieja: t >= b && f > 0.02 ? [x - 0.82 * aparta, con(z + sg * (0.68 * sale + 0.42 * aparta + Math.max(0, atras(T, t, sg, lado)) * sstep(T.baja - 0.2, T.baja, t)))] : null,
    nueva: t < d && f > 0.02 ? [x + 0.82 * (1 - entra), con(z + sg * (1.1 * (1 - entra) + atras(T, t, sg, lado)))] : null,
    yVieja,
    yNueva,
  };
}
/** Los del lado de la calle esperan un paso atrás a que el coche se pare, y se apartan antes de que salga. */
function atras(T: TiemposParada, t: number, sg: number, lado: number): number {
  const calle = sg !== lado ? 1.05 : 0.35;
  return calle * (1 - sstep(-0.3, 0.12, t) * (1 - sstep(T.baja - 0.15, T.baja + 0.25, t)));
}

export type RolMecanico = "pistola" | "vieja" | "nueva" | "gato_del" | "gato_tras" | "estabilizador" | "morro" | "empujador" | "guia" | "spotter";

export interface Mecanico {
  x: number; z: number; giro: number;
  agachado: boolean; corre: boolean;
  rol: RolMecanico;
  /** Intensidad de la acción (0..1): apretar pistola, hacer palanca en gato, sujetar rueda, empujar, dar paso. */
  accion: number;
  /** Fase continua para ciclos de paso o vibración de la pistola. */
  fase: number;
  /** Velocidad de desplazamiento (m/s) para que la zancada acompañe al movimiento sin deslizar. */
  v: number;
  /** Flexión al arrodillarse o al acercar el neumático al buje. */
  flexion?: number;
}
const NADA = -99;
/**
 * Los mecánicos en el instante `t`. `lado`: 1 si el garaje queda a la derecha del coche. `boca`: z de la puerta del
 * garaje. `quedan`: no vuelven al garaje, porque el compañero espera detrás; `estaban`: ya estaban fuera.
 */
export function mecanicos(T: TiemposParada, t: number, lado: number, boca: number, quedan = false, estaban = false): Mecanico[] {
  const r: Mecanico[] = [];
  const lift = enGatos(T, t);
  const pon = (
    sitio: (t: number) => [number, number],
    mira: number,
    agachado: boolean,
    turno: number,
    rol: RolMecanico,
    accion: number,
    faseExtra = 0,
    flexion = 0
  ) => {
    const en = (tt: number): [number, number] => {
      const [x, z] = sitio(tt);
      return [x, boca + (z - boca) * fuera(T, tt, turno, quedan, estaban)];
    };
    const [x, z] = en(t), [x0, z0] = en(t - 0.05), v = Math.hypot(x - x0, z - z0) / 0.05;
    // Un paso lateral en el puesto no debe interrumpir el trabajo de las manos.
    const viaje = fuera(T, t, turno, quedan, estaban);
    const corre = viaje < 1 && v > 0.65;
    const carga = (rol === "vieja" || rol === "nueva") && accion > 0;
    const recorrido = Math.abs(z - boca);
    const rodilla = agachado ? sstep(-0.32, 0.12, t) * (1 - sstep(T.baja, T.baja + 0.4, t)) : 0;
    const dentro = Math.abs(z - boca) < 0.05;
    r.push({
      x: dentro ? NADA : x,
      z,
      giro: corre && !carga ? Math.atan2(-(z - z0), x - x0) : mira,
      agachado: rodilla > 0,
      flexion: agachado ? rodilla : flexion,
      corre,
      rol,
      accion: corre && !carga ? 0 : accion,
      fase: (corre || carga ? recorrido * 3.8 : t * 10) + turno * 11 + faseExtra,
      v,
    });
  };
  // gato delantero: aguanta delante, hace palanca al subir el coche y se aparta hacia el garaje en cuanto baja
  pon((tt) => [4.25, lado * 2.3 * sstep(T.baja + 0.08, T.dura + 0.12, tt)], Math.PI, false, 0, "gato_del", lift, 1);
  // gato trasero: entra cuando el coche ya ha pasado y levanta el difusor
  pon((tt) => [-3.9, lado * 2.2 * (1 - sstep(-0.35, 0.02, tt))], 0, false, 0.1, "gato_tras", lift, 2);
  // dos estabilizadores laterales junto a los pontones: se acercan cuando para el coche y lo sujetan en los gatos
  for (const s of [1, -1]) {
    const sep = s !== lado ? 1.15 : 0.45;
    const acer = sstep(-0.25, 0.15, t) * (1 - sstep(T.baja - 0.1, T.baja + 0.25, t));
    pon((tt) => {
      const a = sstep(-0.25, 0.15, tt) * (1 - sstep(T.baja - 0.1, T.baja + 0.25, tt));
      return [0.2, s * (1.28 + sep * (1 - a))];
    }, (s * Math.PI) / 2, false, s === lado ? 0.14 : 0.18, "estabilizador", acer, s + 3);
  }
  // jefe de parada / spotter junto al pórtico: vigila la calle y levanta la mano al dar verde
  const daPaso = sstep(T.dura - 0.26, T.dura - 0.08, t) * (1 - sstep(T.dura + 0.65, T.dura + 1, t));
  // Mira hacia el tráfico y da un paso atrás al liberar el cajón.
  const vigila = sstep(T.baja - .55, T.baja, t) * (1 - sstep(T.baja, T.dura, t));
  pon(tt => [2.55, lado * (2.25 + .48 * sstep(T.baja, T.dura + .22, tt))],
    Math.PI * lado * (.72 + .19 * vigila - .15 * daPaso), false, .05, "spotter", daPaso, 5);
  // cambio de morro (solo si hay alerón dañado)
  if (T.morro) {
    const enMorro = sstep(T.morro[0] - 0.25, T.morro[0] + 0.1, t) * (1 - sstep(T.morro[1] - 0.1, T.morro[1] + 0.25, t));
    for (const s of [1, -1]) pon((tt) => [3.4 + 0.4 * (1 - sstep(0, 0.3, tt)), s * (1.2 + (s === lado ? 1 : 1.2) * (1 - sstep(0, 0.4, tt) * (1 - sstep(T.baja - 0.3, T.baja + 0.1, tt))))], s * Math.PI * 0.75, false, 0.2, "morro", enMorro, s + 7);
  }
  // cuatro estaciones de rueda: pistola, rueda vieja y rueda nueva
  RUEDAS.forEach(([x, z], i) => {
    const sg = Math.sign(z), mira = (sg * Math.PI) / 2, turno = 0.06 * i;
    const [r0, r1, r2, r3, r4] = T.ruedas[i];
    // pistola: vibra al aflojar [r0..r1] y al apretar [r3..r4]; al terminar [r4..T.dura] levanta la mano
    const dispara = (t >= r0 && t <= r1 + 0.08) || (t >= r3 - 0.04 && t <= r4 + 0.06) ? 1 : 0;
    const listo = -sstep(r4 + 0.06, r4 + 0.22, t) * (1 - sstep(T.baja, T.baja + 0.25, t));
    pon((tt) => [x, z + sg * (0.62 + atras(T, tt, sg, lado))], mira, true, turno, "pistola", dispara || listo, i * 2.3);
    // se lleva la vieja: sujeta la rueda desde que se desacopla (r1) y se aparta hacia atrás
    const llevaVieja = sstep(r1 - 0.22, r1, t);
    pon((tt) => {
      const pasoIn = sstep(r1 - 0.15, r1 + 0.15, tt) * (1 - sstep(r2, r2 + 0.3, tt));
      return [x - 0.82 + 0.32 * pasoIn, z + sg * (1.36 - 0.28 * pasoIn + atras(T, tt, sg, lado))];
    }, mira, false, turno + 0.1, "vieja", llevaVieja, i * 3.1, llevaVieja * (1 - sstep(r2, r2 + 0.35, t)));
    // trae la nueva: la lleva en brazos hasta que queda asentada (r3) y da un paso hacia el buje al montarla
    const llevaNueva = 1 - sstep(r3, r3 + 0.24, t);
    pon((tt) => {
      const pasoIn = sstep(r2 - 0.1, r2 + 0.18, tt) * (1 - sstep(r3, r3 + 0.28, tt));
      return [x + 0.82 - 0.32 * pasoIn, z + sg * (1.36 - 0.28 * pasoIn + atras(T, tt, sg, lado))];
    }, mira, false, turno + 0.2, "nueva", llevaNueva, i * 4.7, sstep(r2, r3, t) * llevaNueva);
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
 * `espera`, lo que tarda en empezar a moverse. Cuatro empujadores apoyados en pontones y eje delantero + un guía delante
 * del morro: caminan al ritmo real de empuje sin deslizarse.
 */
export function empujadores(t: number, espera: number, lado: number, mueve: boolean, metros = Math.max(0, t - espera) * 2.1): Mecanico[] {
  const r: Mecanico[] = [];
  const puestos: [number, number, RolMecanico][] = [
    [2.35, 1, "empujador"],
    [2.35, -1, "empujador"],
    [0.15, 1, "empujador"],
    [0.15, -1, "empujador"],
    [3.85, 0, "guia"],
  ];
  puestos.forEach(([x, s, rol], i) => {
    const en = (tt: number): [number, number] => {
      const e = sstep(-0.6 + 0.07 * i, espera - 0.08, tt);
      if (s === 0) {
        // el guía del morro viene desde el lado del garaje hasta ponerse delante del alerón
        return [x, lado * 8.5 * (1 - e)];
      }
      const z = s * 1.16, lejos = s !== lado;
      // los del otro lado rodean el coche por delante
      return lejos
        ? (e < 0.5 ? [x + (4.35 - x) * sstep(0, 0.5, e), lado * 8.5 * (1 - 2 * e)] : [4.35 + (x - 4.35) * sstep(0.5, 1, e), z * (2 * e - 1)])
        : [x, lado * 8.5 + (z - lado * 8.5) * e];
    };
    const [a, b] = en(t), [a0, b0] = en(t - 0.05), vAprox = Math.hypot(a - a0, b - b0) / 0.05;
    const llegando = vAprox > 0.45;
    const v = llegando ? vAprox : mueve ? 2.1 : 0;
    // al empujar miran hacia atrás del coche (Math.PI), ligeramente girados hacia la carrocería donde apoyan las manos
    // El ciclo de dos pasos cubre 1,44 m. El guía camina hacia atrás.
    const paso = (s === 0 ? -1 : 1) * metros * (2 * Math.PI / 1.44);
    const giroEmpuje = s === 0 ? Math.PI : Math.PI - s * 0.24;
    r.push({
      x: a,
      z: b,
      giro: llegando ? Math.atan2(-(b - b0), a - a0) : giroEmpuje,
      agachado: false,
      corre: llegando,
      rol,
      accion: llegando ? 0 : mueve ? 0.5 + 0.5 * sstep(0, 0.18, metros) : 0.5 * sstep(espera - 0.25, espera, t),
      fase: (llegando ? t * Math.max(6, v * 3.4) : paso + Math.min(t, espera) * 1.6) + i * 1.4,
      v,
    });
  });
  return r;
}

/**
 * Mecánicos e ingeniero trabajando alrededor de un coche aparcado dentro del garaje (en ejes del coche).
 * `t`: reloj continuo para animaciones suaves; `semilla`: id del coche para variar ligeramente las posiciones.
 */
export function mecanicosGaraje(t: number, lado: number, semilla: number, completo = true): Mecanico[] {
  const s = (semilla % 2 ? 1 : -1);
  const pulso = 0.5 + 0.5 * Math.sin(t * 1.4 + semilla * 1.7);
  const r: Mecanico[] = [
    // Mecánico agachado revisando suspensión / alerón delantero
    {
      x: 1.65,
      z: s * 1.38,
      giro: (s * Math.PI) / 2,
      agachado: true,
      corre: false,
      rol: "pistola",
      accion: 0.6 * sstep(0.68, 0.90, pulso),
      flexion: 0.92 + 0.08 * pulso,
      fase: t * 2.2 + semilla,
      v: 0,
    },
    // Mecánico junto al pontón / tapa motor revisando refrigeración y reglaje
    {
      x: -0.35,
      z: -s * 1.36,
      giro: (-s * Math.PI) / 2,
      agachado: false,
      corre: false,
      rol: "estabilizador",
      accion: 0.45 + 0.35 * pulso,
      fase: t * 1.6 + semilla * 2,
      v: 0,
    },
  ];
  if (completo) {
    // Ingeniero de pista junto a la pantalla de telemetría frente al morro
    r.push({
      x: 2.35,
      z: -lado * 1.18,
      giro: Math.PI * 0.78 * -lado,
      agachado: false,
      corre: false,
      rol: "spotter",
      accion: 0,
      fase: t * 1.2 + semilla * 3,
      v: 0,
    });
  }
  return r;
}
