/** Oclusión estática del terreno. Un canal de 256 KiB por escena, sin pasadas de dibujo. */
export function creaContacto(extension: number) {
  const n = 512, escala = n / (extension * 1.25);
  const datos = new Uint8Array(n * n);

  // Distancia a una planta rectangular girada. Para un árbol se usa un punto con
  // penumbra circular. El máximo evita ennegrecer las uniones entre módulos.
  function marca(x: number, z: number, ancho: number, fondo: number, giro: number, borde: number, fuerza: number) {
    const cx = n / 2 + x * escala, cz = n / 2 + z * escala;
    const a = ancho * escala / 2, b = fondo * escala / 2;
    const r = Math.max(1.6, borde * escala), radio = Math.hypot(a, b) + r;
    const c = Math.cos(giro), s = Math.sin(giro);
    // Un margen negro evita prolongar las manchas fuera del mapa al fijar las UV al borde.
    const finX = Math.min(n - 1, cx + radio), finZ = Math.min(n - 1, cz + radio);
    for (let j = Math.max(1, Math.floor(cz - radio)); j < finZ; j++) {
      for (let i = Math.max(1, Math.floor(cx - radio)); i < finX; i++) {
        const dx = i + 0.5 - cx, dz = j + 0.5 - cz;
        const u = Math.max(0, Math.abs(dx * c - dz * s) - a);
        const v = Math.max(0, Math.abs(dx * s + dz * c) - b);
        const peso = Math.max(0, 1 - (u * u + v * v) / (r * r));
        const k = j * n + i;
        datos[k] = Math.max(datos[k], Math.round(255 * fuerza * peso * peso));
      }
    }
  }
  return { datos, lado: n, escalaUV: escala / n, marca };
}
