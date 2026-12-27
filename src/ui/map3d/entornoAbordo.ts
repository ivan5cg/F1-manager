const unidad = (x: number) => Math.min(1, Math.max(0, x));

/** Distancia hacia atrás y desplazamiento a la derecha, en metros del coche que mira. */
export function enEspejo(atras: number, lado: number, derecha: boolean) {
  const exterior = derecha ? lado : -lado;
  return atras > 0.6 && atras < 42 && exterior >= -0.55 - atras * 0.065 && exterior <= 3.8 + atras * 0.32;
}

/** Intensidad al atravesar una estela que se ensancha y pierde densidad. */
export function rocio(delante: number, lado: number, caudal: number) {
  if (delante < 1 || delante >= 40) return 0;
  const centro = unidad(1 - Math.abs(lado) / (1.65 + delante * 0.095));
  return caudal * centro * (2 - centro) * unidad((40 - delante) / 34);
}

export function nivelLente(previo: number, objetivo: number, velocidad: number, dt: number) {
  const tau = objetivo > previo ? 0.16 : 2.4 / (1 + velocidad / 35);
  return previo + (objetivo - previo) * (1 - Math.exp(-dt / tau));
}

export function suciedad(previa: number, tierra: number, agua: number, v: number, dt: number) {
  const entrada = unidad(tierra) * 1.8;
  const limpieza = 0.055 + unidad(agua) * 0.65;
  const tasa = entrada + limpieza;
  return previa + (entrada / tasa - previa) * (1 - Math.exp(-dt * unidad(v / 24) * tasa));
}

/** La atenuación se desvanece antes del límite de voces a bordo. */
export function volumenRival(metros: number) {
  const x = unidad((42 - metros) / 39);
  return 0.44 * x * x;
}
