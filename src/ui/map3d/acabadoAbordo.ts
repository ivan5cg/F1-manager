// Filtros exclusivamente visuales. Los intervalos se expresan en segundos de simulación.
const uno = (n: number) => Math.min(1, Math.max(0, n));

export function calorDisco(anterior: number, freno: number, velocidad: number, agua: number, dt: number) {
  const aire = uno(velocidad / 85);
  const objetivo = uno(freno) * (0.32 + 0.68 * Math.sqrt(aire));
  const tau = objetivo > anterior ? 0.36 : 3.8 / (1 + 1.5 * aire + 2.4 * uno(agua));
  return anterior + (objetivo - anterior) * (1 - Math.exp(-Math.max(0, dt) / tau));
}

export function residuos(anterior: number, fuera: number, velocidad: number, lluvia: number, dt: number) {
  // La captación se satura. La lluvia limpia gradualmente incluso con el coche parado.
  const entrada = uno(velocidad / 35) * (0.00052 + 0.13 * uno(fuera));
  const tasa = entrada + 0.085 * uno(lluvia / 2);
  if (!tasa) return anterior;
  return anterior + (entrada / tasa - anterior) * (1 - Math.exp(-Math.max(0, dt) * tasa));
}

// Atenuación continua antes de salir del radio de influencia del foco.
export function pesoFoco(distancia2: number) {
  const x = uno(1 - distancia2 / 1600);
  return x * x;
}
