/** Selección acotada para las luces que admite el material del asfalto. Reutiliza los registros. */
export class ReflejosCercanos {
  readonly luces: { x: number; y: number; z: number; valor: number; d2: number }[];
  cantidad = 0;
  constructor(limite: number) {
    this.luces = Array.from({ length: limite }, () => ({ x: 0, y: 0, z: 0, valor: 0, d2: 0 }));
  }

  incluir(centro: {x: number; z: number}, x: number, y: number, z: number, valor: number) {
    const d2 = (x - centro.x) ** 2 + (z - centro.z) ** 2;
    const a = this.luces;
    if (this.cantidad === a.length && d2 >= a[this.cantidad - 1].d2) return;
    let i = Math.min(this.cantidad, a.length - 1);
    const libre = a[i];
    while (i > 0 && a[i - 1].d2 > d2) { a[i] = a[i - 1]; i--; }
    libre.x = x; libre.y = y; libre.z = z; libre.valor = valor; libre.d2 = d2;
    a[i] = libre;
    if (this.cantidad < a.length) this.cantidad++;
  }
}

/** Agua en las dos rodadas. Al salirse de la línea seca se alcanza progresivamente el agua del exterior. */
export function aguaBajoCoche(linea: number, exterior: number, desviacion: number) {
  const t = Math.min(1, Math.abs(desviacion) / 0.32);
  return linea + Math.max(0, exterior - linea) * t * t * (3 - 2 * t);
}

/** Las ranuras de los neumáticos de lluvia expulsan más agua hacia los lados. */
export function caudalVisual(compuesto: string, agua: number, velocidad: number) {
  const factor = compuesto === "W" ? 1.16 : compuesto === "I" ? 1.05 : 0.9;
  return Math.min(1, Math.max(0, (agua - 0.025) * 2.4) * factor) * Math.max(0, Math.min(1, (velocidad - 12) / 40));
}

/** Presupuesto de partículas por coche. Las primeras semillas sobreviven al alejar la cámara. */
export function particulasEstela(calidad: number, distancia2: number) {
  if (calidad < 1) return 0;
  if (distancia2 > 260 ** 2) return 4;
  if (distancia2 > 110 ** 2) return 8;
  return calidad === 1 ? 12 : 20;
}

/** La película se forma en segundos. Al salir del chaparrón tarda más en evaporarse. */
export function humedadCarroceria(anterior: number | undefined, lluvia: number, dt: number) {
  const objetivo = Math.min(1, Math.max(0, lluvia / 1.5));
  if (anterior === undefined) return objetivo;
  return anterior + (objetivo - anterior) * (1 - Math.exp(-dt / (objetivo > anterior ? 8 : 120)));
}

/** Deriva lateral por metro de caída. Viento en km/h y caída de referencia de 8 m/s. */
export function inclinacionLluvia(viento: number) {
  return Math.min(0.85, Math.max(0, viento) / (3.6 * 8));
}

/** Misma muestra bilineal que el material del suelo (canal verde, borde extendido). */
export function sombraLocal(datos: Uint8Array, lado: number, radio: number, x: number, z: number) {
  const u = Math.max(0, Math.min(lado - 1, (x / (2 * radio) + .5) * lado - .5));
  const v = Math.max(0, Math.min(lado - 1, (z / (2 * radio) + .5) * lado - .5));
  const i = Math.floor(u), j = Math.floor(v);
  const a = 4 * (j * lado + i) + 1;
  const b = i + 1 < lado ? a + 4 : a;
  const paso = j + 1 < lado ? lado * 4 : 0;
  const superior = datos[a] + (datos[b] - datos[a]) * (u - i);
  const inferior = datos[a + paso] + (datos[b + paso] - datos[a + paso]) * (u - i);
  return (superior + (inferior - superior) * (v - j)) / 255;
}

/** Atenúa solo la luz directa. El cielo cubierto y la lluvia ya tienen luz difusa. */
export function pasoNube(anterior: number, sombra: number, cobertura: number, dt: number) {
  const objetivo = Math.min(1, cobertura * 5, (1 - cobertura) * 4) * sombra;
  return objetivo + (anterior - objetivo) * Math.exp(-dt / .42);
}
