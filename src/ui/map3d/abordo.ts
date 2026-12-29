const unidad = (x: number) => Math.min(1, Math.max(0, x));

/** Curva sin cambios bruscos de pendiente en los dos extremos. Velocidad en m/s. */
export function velocidadVisual(v: number, inicio = 12, fin = 94) {
  const x = unidad((v - inicio) / (fin - inicio));
  return x * x * (3 - 2 * x);
}

/** Filtro crítico exacto para un objetivo constante durante el fotograma. */
export class Amortiguador {
  valor = 0;
  private velocidad = 0;
  mover(objetivo: number, dt: number, frecuencia: number, reinicio = false) {
    if (reinicio) {
      this.velocidad = 0;
      return this.valor = objetivo;
    }
    const error = this.valor - objetivo;
    const pendiente = this.velocidad + frecuencia * error;
    const peso = Math.exp(-frecuencia * dt);
    this.velocidad = (this.velocidad - frecuencia * pendiente * dt) * peso;
    return this.valor = objetivo + (error + pendiente * dt) * peso;
  }
}

/** Desplazamientos en metros. Las fases recorren el asfalto con el coche. */
export class Vibracion {
  vertical = 0;
  lateral = 0;
  private fase = 0;
  private suspension = new Amortiguador();
  actualizar(v: number, del: number, tras: number, tierra: number, dt: number, reinicio: boolean) {
    if (reinicio) this.fase = 0;
    this.fase = (this.fase + v * dt) % (Math.PI * 200);
    const x = this.fase;
    const marcha = velocidadVisual(v, 0, 24);
    const piano = unidad(Math.max(Math.abs(del), Math.abs(tras)) / 0.075);
    const carga = this.suspension.mover(Math.min(0.014, (Math.abs(del) + Math.abs(tras)) * 0.11), dt, 28, reinicio);
    const firme = 0.001 + 0.003 * velocidadVisual(v) + 0.009 * tierra;
    this.vertical = marcha * (carga + firme * (0.65 * Math.sin(x * 0.57) + 0.35 * Math.sin(x * 0.91)) + piano * 0.008 * Math.sin(x * 1.21));
    this.lateral = marcha * (firme * 0.55 * Math.sin(x * 0.43) + (del + tras) * 0.032);
  }
}

/** A bordo se reserva el presupuesto de detalle para el piloto y los rivales próximos. */
export function alcanceCabina(calidad: number, volante: boolean) {
  return volante ? (calidad < 2 ? 10 : 16) : (calidad < 2 ? 18 : 28);
}

/** En la bajada desde la vista general, conservar precisión de profundidad mientras
 * la cámara está alta. Los últimos cinco metros usan el recorte de la cabina. */
export function recorteCabina(piloto: boolean, alturaRestante: number) {
  return Math.max(piloto ? 0.14 : 0.22, alturaRestante * 0.025);
}
