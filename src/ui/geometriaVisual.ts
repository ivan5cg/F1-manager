// Medidas del escenario. Las distancias longitudinales se refieren al eje de
// pista en metros, también cuando el tramo cruza la línea de meta.
export function escalaMonoplaza(ancho: number, real: number, general: number): number {
  const t = Math.max(0, Math.min(1, (ancho - real) / (general - real)));
  return 1 + t * (general / 2.3 - 1);
}

/** El peralte se mide en el plano horizontal. Fuera del arcén no se prolonga
 * hasta el infinito (en las dunas una escapatoria de 40 m subiría otra planta). */
export function cotaPeralte(lateral: number, semiancho: number, angulo: number): number {
  const limite = semiancho + 3;
  return Math.max(-limite, Math.min(limite, lateral)) * Math.tan(angulo);
}

/** Envuelve las restricciones de espacio por ambos sentidos sin rebasarlas.
 * Dos vueltas por sentido propagan el límite incluso a través de la meta.
 * `pendiente`: metros que se puede abrir la defensa por cada metro de pista. */
export function suavizarMuro(metros: Float32Array, ds: number, pendiente = .72): void {
  const n = metros.length;
  const paso = ds * pendiente;
  for (let i = 0; i < 2 * n; i++) {
    const j = i % n;
    metros[j] = Math.min(metros[j], metros[(j + n - 1) % n] + paso);
  }
  for (let i = 2 * n - 1; i >= 0; i--) {
    const j = i % n;
    metros[j] = Math.min(metros[j], metros[(j + 1) % n] + paso);
  }
  const perfil = metros.slice();
  for (let i = 0; i < n; i++) {
    const anterior = perfil[(i + n - 1) % n], siguiente = perfil[(i + 1) % n];
    metros[i] = Math.min(perfil[i], (anterior + 2 * perfil[i] + siguiente) / 4);
  }
}

/** Proyección continua en la polilínea del pit lane. Evita redondear las
 * paradas al vértice más próximo. En un atajo se prefiere la rama cercana. */
export function fraccionBoxes(s: number, longitud: number, proyeccion: Float32Array, distancia: Float32Array): number {
  const n = proyeccion.length - 1;
  let mejor = 0, coste = Infinity;
  const delta = (a: number) => a - longitud * Math.round(a / longitud);
  for (let i = 0; i < n; i++) {
    const inicio = delta(proyeccion[i] - s);
    const avance = delta(proyeccion[i + 1] - proyeccion[i]);
    const t = Math.abs(avance) > .001 && Math.abs(avance) < 30
      ? Math.max(0, Math.min(1, -inicio / avance))
      : Number(Math.abs(delta(proyeccion[i + 1] - s)) < Math.abs(inicio));
    const d = distancia[i] + t * (distancia[i + 1] - distancia[i]);
    const error = Math.abs(delta(inicio + t * avance)) + 2 * Math.max(0, d - 32);
    if (error < coste) { mejor = (i + t) / n; coste = error; }
  }
  return mejor;
}

/** Radio de la circunferencia tangente al eje en i que toca antes otra
 * muestra. Si la valla se mantiene dentro de este radio, la proyección al
 * eje sigue siendo local. La curvatura suavizada del simulador puede ocultar
 * radios pequeños de una chicane. Se evalúan los dos lados de una vez. */
export function espacioLateral(x: Float32Array, z: Float32Array, ds: number,
  puente?: { sOver: number; sUnder: number }) {
  const n = x.length;
  const izq = new Float32Array(n).fill(100);
  const der = izq.slice();
  const nivel = (i: number) => !puente ? 0 : Math.abs(i * ds - puente.sOver) < 120 ? 1
    : Math.abs(i * ds - puente.sUnder) < 120 ? -1 : 0;
  const pisos = Int8Array.from(x, (_, i) => nivel(i));
  for (let i = 0; i < n; i++) {
    const a = (i + n - 1) % n, b = (i + 1) % n;
    const tx = x[b] - x[a], tz = z[b] - z[a];
    const longitud = Math.hypot(tx, tz) || 1;
    const rx = -tz / longitud, rz = tx / longitud;
    for (let j = 0; j < n; j++) {
      const dx = x[j] - x[i], dz = z[j] - z[i];
      const d2 = dx * dx + dz * dz;
      if (d2 > 40000 || pisos[i] * pisos[j] < 0) continue;
      const lat = dx * rx + dz * rz;
      if (Math.abs(lat) < .001) continue;
      const lado = lat > 0 ? der : izq;
      lado[i] = Math.min(lado[i], d2 / (2 * Math.abs(lat)));
    }
  }
  return { izq, der };
}

/** Sección transversal desde la línea blanca. Cada punto lleva distancia
 * al borde, cota local y coordenada de material (a partir de 1, césped). */
export function perfilPiano(tipo: number, ancho: number, alto: number, cesped: number) {
  const elevado = tipo === 2, plano = tipo === 0;
  const base = .031, cima = base + alto;
  const punta = elevado ? .56 : plano ? .16 : .29;
  const borde = base + alto * (elevado ? .72 : plano ? .98 : .9);
  return [
    [0, base, 0],
    [punta * ancho, cima, punta],
    [.84 * ancho, borde, .84],
    [ancho, .015, 1],
    [ancho, .015, cesped ? 1.001 : 1],
    [ancho + cesped, .015, cesped ? 2 : 1],
  ];
}

const PALABRAS_AJENAS_F1 = ["dugout", "berma", "jardines", "platea", "baseball", "football", "tennis"];

/** Filtra en tiempo de carga las gradas de OSM ajenas al circuito (béisbol, fútbol o tenis). */
export function esGradaOsmValida(distPista: number, angGrados: number, nombre = ""): boolean {
  const nl = nombre.toLowerCase();
  if (PALABRAS_AJENAS_F1.some((p) => nl.includes(p))) return false;
  if (distPista > 125 && angGrados > 50) return false;
  if (distPista > 165) return false;
  return true;
}

/**
 * Altura del muro interior de hormigón del pit-lane sintético.
 * Evita que el muro invada el carril de asfalto en las rampas de entrada y salida.
 */
export function alturaMuroPitSintetico(r: number, pitOff: number, wReal: number, enTunel = false): number {
  if (enTunel) return 0;
  const o = 1.0 + (pitOff - 0.55 - 1.0) * 0.5;
  const bordeInteriorAsfalto = r * pitOff - 0.55;
  return bordeInteriorAsfalto >= o + 0.22 / Math.max(4, wReal) ? 0.96 : 0;
}

/** Planta rectangular: centro, dirección del largo (unitaria) y medidas en metros. */
export interface Planta { x: number; z: number; ux: number; uz: number; largo: number; fondo: number }
/** ¿Se pisan dos plantas? Ejes separadores: basta con que en uno de los cuatro no se solapen. */
export function seTocanPlantas(a: Planta, b: Planta): boolean {
  const dx = b.x - a.x, dz = b.z - a.z;
  return [[a.ux, a.uz], [-a.uz, a.ux], [b.ux, b.uz], [-b.uz, b.ux]].every(([x, z]) => {
    const medio = (p: Planta) => (Math.abs(p.ux * x + p.uz * z) * p.largo + Math.abs(-p.uz * x + p.ux * z) * p.fondo) / 2;
    return Math.abs(dx * x + dz * z) < medio(a) + medio(b);
  });
}
