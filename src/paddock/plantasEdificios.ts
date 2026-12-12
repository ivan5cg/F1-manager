// @ts-nocheck (Three.js sin declaraciones en este proyecto)
import * as T from "three";

// Las plantas de cada edificio vienen fundidas en una sola malla. Recuperamos
// cada volumen por conectividad, uniendo las aristas con normales separadas.
export function volumenesPlanta(g: T.BufferGeometry) {
  const pos = g.attributes.position,
    indice = g.index;
  const padres = Array.from({ length: pos.count }, (_, i) => i);
  const raiz = (i: number) => {
    while (padres[i] !== i) i = padres[i];
    return i;
  };
  const vistos = new Map();
  const v = new T.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = [v.x, v.y, v.z].map((x) => Math.round(x * 1000)).join(",");
    if (vistos.has(key)) padres[i] = vistos.get(key);
    else vistos.set(key, i);
  }
  for (let i = 0; i < (indice?.count ?? pos.count); i += 3) {
    const a = raiz(indice ? indice.getX(i) : i);
    for (let j = i + 1; j <= i + 2; j++) padres[raiz(indice ? indice.getX(j) : j)] = a;
  }
  const cajas = new Map<number, T.Box3>();
  for (let i = 0; i < pos.count; i++) {
    const id = raiz(i);
    if (!cajas.has(id)) cajas.set(id, new T.Box3());
    cajas.get(id).expandByPoint(v.fromBufferAttribute(pos, i));
  }
  return [...cajas.values()].filter((b) => b.max.y - b.min.y > 0.15);
}

// Hojas arqueadas con nervio central, luz en las puntas y sombra en la base.
// Un único lote por edificio, conservando macetas, ubicación y colisiones.
export function follajeInterior(cajas: T.Box3[], exterior: boolean) {
  const puntos = [],
    colores = [],
    indices = [];
  const tonos = [0x336239, 0x598042, 0x69914c, 0x426e34, 0x375733].map((c) => new T.Color(c));
  cajas.forEach((b, k) => {
    const p = b.getCenter(new T.Vector3()),
      h = b.max.y - b.min.y;
    const bajo = h < 0.6,
      y = bajo ? b.min.y - 0.02 : exterior ? 0.53 : 0.43;
    const alto = b.max.y - y,
      radio = (b.max.x - b.min.x) * 0.55;
    const n = bajo ? 28 : exterior ? 78 : 45;
    for (let j = 0; j < n; j++) {
      const a = 2.4 * j + k * 1.7,
        u = (j + 0.5) / n;
      const dx = Math.cos(a),
        dz = Math.sin(a);
      const largo = radio * (0.22 + 0.84 * Math.sqrt(u)) * (0.9 + 0.13 * Math.cos(a * 4));
      const cima = alto * (1 - 0.66 * u) * (0.94 + 0.08 * Math.sin(a * 3));
      const ancho = radio * (exterior ? 0.16 : 0.23) * (0.8 + 0.22 * Math.cos(a * 7));
      const color = tonos[(j + k) % tonos.length];
      for (let l = 0; l <= 5; l++) {
        const t = l / 5,
          d = largo * (0.05 + t * t * 0.95);
        const r = ancho * (0.012 + Math.pow(Math.sin(Math.PI * t), 0.76));
        const z = p.z + dz * d,
          x = p.x + dx * d;
        const base = y + cima * t * (1 + 0.87 * (1 - t)) - 0.24 * alto * u * t * t * t;
        const i = puntos.length / 3;
        for (const s of [-1, 0, 1]) {
          puntos.push(x - dz * r * s, base + (s === 0 ? r * 0.38 : 0), z + dx * r * s);
          const lum = (0.32 + 0.83 * t) * (s === 0 ? 1.19 : 1 + 0.16 * s);
          colores.push(color.r * lum, color.g * lum, color.b * lum);
        }
        if (l) for (const q of [i, i + 1]) indices.push(q - 3, q - 2, q, q, q - 2, q + 1);
      }
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(puntos, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colores, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function renovarPlantas(malla: T.Mesh, clave: string) {
  if (malla.material?.name !== "PLANTA" || clave === "exterior/macetero") return;
  const original = malla.geometry;
  const cajas = volumenesPlanta(original);
  if (!cajas.length) return;
  malla.geometry = follajeInterior(cajas, clave.startsWith("exterior/"));
  malla.material = new T.MeshStandardMaterial({
    name: "PLANTA",
    roughness: 0.82,
    vertexColors: true,
    side: T.DoubleSide,
  });
  original.dispose();
}
