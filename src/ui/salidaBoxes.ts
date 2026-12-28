/** Inicio de la curva en metros de pista y longitudes de sus dos tangentes en metros. */
export type SalidaInterior = readonly [number, number, number];
type Muestra = { x: number; y: number; tx: number; ty: number; rx: number; ry: number; hw: number };

/** Eje libre de la salida, en el plano del circuito. Conserva la dirección del carril y la de la pista al volver. */
export function salidaInterior([inicio, a, b]: SalidaInterior, fin: number, lado: number, separacion: number, muestra: (s: number) => Muestra) {
  const p = muestra(inicio), q = muestra(fin), lat = lado * separacion * p.hw;
  const x = p.x + p.rx * lat, y = p.y + p.ry * lat;
  const n = Math.max(12, Math.ceil((Math.hypot(q.x - x, q.y - y) + a + b) / 3));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, u = 1 - t;
    const coord = (v: number, w: number, dv: number, dw: number) =>
      u ** 3 * v + 3 * t * u * u * (v + a * dv) + 3 * t * t * u * (w - b * dw) + t ** 3 * w;
    return [coord(x, q.x, p.tx, q.tx), coord(y, q.y, p.ty, q.ty)] as const;
  });
}
