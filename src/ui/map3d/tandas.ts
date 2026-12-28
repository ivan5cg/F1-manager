export function completar<T>(pasos: Generator<unknown, T>): T {
  for (;;) {
    const paso = pasos.next();
    if (paso.done) return paso.value;
  }
}

// Una microtarea no deja pintar ni procesar toques. Usamos mensajes normales:
// las continuaciones prioritarias de scheduler.yield desplazan fotogramas
// y los temporizadores encadenados añaden una espera a cada tanda.
export function respirar(): Promise<void> {
  return new Promise(resolve => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      port2.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

// Revisar el presupuesto después de cada paso. Una operación indivisible
// (por ejemplo, pedir el contexto WebGL) puede durar más de 7 ms por sí sola.
export async function porTandas<T>(pasos: Generator<unknown, T>, cancelada: () => boolean): Promise<T | null> {
  try {
    while (!cancelada()) {
      const fin = performance.now() + 7;
      do {
        const paso = pasos.next();
        if (paso.done) return paso.value;
      } while (performance.now() < fin);
      await respirar();
    }
    return null;
  } finally {
    // Cerrar el generador ejecuta también la limpieza del montaje incompleto.
    pasos.return(undefined as T);
  }
}
