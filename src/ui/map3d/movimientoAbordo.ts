// Respuesta exacta de un muelle amortiguado con objetivo constante entre muestras.
// Cuatro posiciones y cuatro velocidades, una pareja por rueda.
export function muelle(estado: Float32Array, rueda: number, objetivo: number, dt: number) {
  if (dt <= 0) return estado[rueda];
  const x = estado[rueda] - objetivo, v = estado[rueda + 4];
  const e = Math.exp(-19 * dt), c = Math.cos(24 * dt), s = Math.sin(24 * dt) / 24;
  estado[rueda + 4] = e * (v * c - (937 * x + 19 * v) * s);
  estado[rueda] = objetivo + e * (x * c + (v + 19 * x) * s);
  return estado[rueda];
}

// Carga aerodinámica normalizada. Solo afecta a la presentación.
export function cargaAero(v: number) {
  return Math.min(1, Math.max(0, v) / 90) ** 2;
}

export function latigazo(edad: number) {
  if (edad <= 0 || edad >= 1.1) return 0;
  return Math.sin(edad * 20) * Math.exp(-5.4 * edad) * Math.min(1, (1.1 - edad) * 5);
}

// Trayectoria balística y dos rebotes con pérdida de velocidad en cada contacto.
export function alturaResto(t: number, vuelo: number) {
  if (t <= 0) return 0.28;
  if (t < vuelo) return (1 - t / vuelo) * 0.28 + 4.905 * t * (vuelo - t);
  t -= vuelo;
  for (let i = 0; i < 2; i++) {
    vuelo *= 0.42;
    if (t < vuelo) return 4.905 * t * (vuelo - t);
    t -= vuelo;
  }
  return 0;
}
