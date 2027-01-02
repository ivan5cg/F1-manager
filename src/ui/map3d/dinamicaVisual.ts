// Distancias en metros del coche real. El signo del apoyo indica el lado derecho (+) o izquierdo (−).
const limita = (x: number) => Math.min(1, Math.max(0, x));

/** Aproximación continua a la sección de perfilPiano, con transición por la huella de la goma. */
export function apoyoPiano(lateral: number, borde: number, viaMedia: number, ancho: number, alto: number, tipo: number) {
  if (ancho <= 0.02 || alto <= 0) return 0;
  const d = Math.abs(lateral) + viaMedia - borde;
  if (d < -0.12 || d > ancho + 0.12) return 0;
  const cima = tipo === 2 ? 0.56 : tipo === 0 ? 0.16 : 0.29;
  const subida = limita((d + 0.12) / (ancho * cima + 0.12));
  const salida = limita((ancho + 0.12 - d) / (0.16 * ancho + 0.12));
  return Math.sign(lateral) * alto * subida * salida;
}

/** Compensa solo el movimiento de la carrocería. El peralte y la elevación en boxes se conservan. */
export function recorridoBuje(x: number, z: number, apoyo: number, subida: number, cabeceo: number, balanceo: number) {
  return Math.max(0, Math.sign(z) * apoyo) - subida - x * cabeceo + z * balanceo;
}

/** Semialtura del plano de TV. Reserva sitio para los dos coches según la anchura disponible en pantalla. */
export function planoDuelo(distancia: number, separacion: number, aspecto: number) {
  const individual = 6.2 + 2.2 * limita((distancia - 40) / 80);
  return Math.max(individual, (4.4 + separacion * 0.55) / Math.max(0.5, Math.min(1.6, aspecto)));
}

/** Interpolación de una rueda que puede cruzar el final de una vuelta entre dos muestras. */
export function giroGrabado(a: number, b: number, t: number) {
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
}

/** En un bloqueo solo deja de girar el neumático que deja la marca de frenada. */
export function avanzaRueda(angulo: number, paso: number, rueda: number, bloqueada: number) {
  return rueda === bloqueada ? angulo : (angulo + paso) % (2 * Math.PI);
}

/** Ángulo de deriva visual (rad, derecha +) según la velocidad lateral y longitudinal en pista. */
export function rumboDesplazamiento(vLat: number, vLon: number, enBoxes: boolean, fxK: string | null, kap = 0): number {
  if (enBoxes || (fxK && fxK !== "lock")) return 0;
  const t = limita((vLon - 3) / 9);
  const peso = t * t * (3 - 2 * t);
  const enCurva = 1 / (1 + Math.abs(kap) * 55);
  const ang = Math.atan2(vLat, Math.max(vLon, 18)) * peso * enCurva;
  return Math.max(-0.14, Math.min(0.14, ang));
}

/** Giro objetivo de ruedas delanteras y volante (rad, izquierda +) combinando curvatura y cambio de carril (deriva: derecha +). */
export function giroDireccion(kap: number, deriva: number, dDeriva = 0): number {
  return Math.max(-0.55, Math.min(0.55, Math.atan(3.5 * kap) * 1.6 - deriva * 0.75 - dDeriva * 0.05));
}

