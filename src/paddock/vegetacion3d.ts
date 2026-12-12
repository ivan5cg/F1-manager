// @ts-nocheck (Three.js sin declaraciones en este proyecto)
// Mallas compartidas de vegetación. Una instancia incluye tronco y copa,
// de modo que el recorte por calidad nunca separa las dos partes.
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { PosicionArbol } from "./entorno";
import { rngDe } from "./calle";

type Tipo = PosicionArbol["especie"] | "olivo";
const V = T.Vector3;
const polar = (a, r, h) => new V(Math.cos(a) * r, h, Math.sin(a) * r);

export function geometriaVegetal(tipo: Tipo) {
  const partes = [];
  const rnd = rngDe(237);
  const maceta = tipo === "olivo";
  const sumar = (geo, color) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute("uv");
    const c = new T.Color(color);
    const n = g.attributes.position.count;
    const rgb = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) c.toArray(rgb, 3 * i);
    g.setAttribute("color", new T.BufferAttribute(rgb, 3));
    partes.push(g);
    if (g !== geo) geo.dispose();
  };
  const rama = (a, b, r, s) => {
    const d = b.clone().sub(a);
    const g = new T.CylinderGeometry(s, r, d.length(), 6, 1, true);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), d.normalize()));
    g.translate(...a.clone().lerp(b, 0.5).toArray());
    sumar(g, 0x71503a);
  };
  const pos = [],
    colores = [];
  // Hojas plegadas con dos planos iluminados de manera distinta.
  const hoja = (origen, extremo, normal, tono) => {
    const centro = origen.clone().lerp(extremo, 0.46);
    centro.y += normal.length() * 0.38;
    for (const signo of [-1, 1]) {
      pos.push(...origen.toArray(), ...centro.clone().addScaledVector(normal, signo).toArray(), ...extremo.toArray());
      for (const k of [0.52, 0.83 + 0.14 * signo, 1.12]) colores.push(...tono.clone().multiplyScalar(k).toArray());
    }
  };
  if (maceta) {
    const caja = (w, h, d, x, y, z, c) => sumar(new T.BoxGeometry(w, h, d).translate(x, y, z), c);
    caja(1.13, 0.58, 1.13, 0, 0.33, 0, 0x30363c);
    caja(1.04, 0.09, 1.04, 0, 0.045, 0, 0x15191c);
    caja(1.17, 0.045, 1.17, 0, 0.635, 0, 0x788087);
    caja(1.08, 0.025, 1.08, 0, 0.664, 0, 0x493d32);
    for (let i = -6; i <= 6; i++)
      for (const s of [-1, 1]) {
        caja(0.06, 0.49, 0.024, i * 0.085, 0.335, 0.57 * s, 0x885e42);
        caja(0.024, 0.49, 0.06, 0.57 * s, 0.335, i * 0.085, 0x885e42);
      }
    for (let j = 0; j < 85; j++) {
      const a = j * 2.4,
        r = 0.14 + rnd() * 0.36;
      hoja(
        polar(a, r, 0.67),
        polar(a, r + 0.15, 0.81 + rnd() * 0.21),
        polar(a + 1.57, 0.032, 0),
        new T.Color(0x899751),
      );
    }
  }
  const alto = tipo === "palm" ? 5.7 : tipo === "pine" ? 8.3 : maceta ? 1.65 : 4.65;
  rama(new V(0, maceta ? 0.64 : 0, 0), new V(0, alto, 0), maceta ? 0.065 : 0.235, maceta ? 0.032 : 0.09);
  if (tipo === "palm") {
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4,
        l = 1.65 + rnd() * 1.55,
        subida = 1.1 + rnd() * 2.2;
      const punto = (t) => polar(a, l * t, alto + subida * t - 2.65 * t * t);
      const c = new T.Color(i % 2 ? 0x728932 : 0x47632c);
      for (let j = 0; j < 14; j++) {
        const t = j / 14,
          base = punto(t);
        hoja(base, punto(t + 0.09), polar(a + 1.57, 0.052, 0), c);
        for (const s of [-1, 1]) {
          const ancho = 0.16 + 0.39 * Math.sin(Math.PI * t);
          const fin = punto(t + 0.13).add(polar(a + s * 1.57, ancho, -ancho * 0.5));
          hoja(base, fin, polar(a, 0.105, 0.02), c);
        }
      }
    }
  } else if (tipo === "pine") {
    for (let j = 0; j < 104; j++) {
      const a = j * 2.4,
        t = j / 104,
        r = (1 - t) * 1.95 + 0.19,
        y = 2 + t * 6.25;
      const c = new T.Color(0x355d37).multiplyScalar(0.55 + rnd() * 0.62 + t * 0.4);
      for (const s of [-1, 0, 1])
        hoja(
          new V(0, y, 0),
          polar(a + s * 0.3, r * (0.83 + rnd() * 0.28), y + 0.32 - r * 0.46),
          polar(a + 1.57, r * 0.31, 0.18),
          c,
        );
    }
  } else {
    const escala = maceta ? 0.35 : 1;
    for (let i = 0; i < 17; i++) {
      const a = i * 2.4,
        f = i / 17,
        r = (0.24 + 1.62 * Math.sqrt(1 - f)) * (0.75 + rnd() * 0.32);
      const centro = polar(a, r * escala, alto + (-1.28 + f * 2.88) * escala);
      rama(new V(0, alto - (2.3 - f * 1.8) * escala, 0), centro, 0.095 * escala, 0.027 * escala);
      const c = new T.Color(maceta ? 0x698449 : 0x52733a).multiplyScalar(0.69 + f * 0.42 + rnd() * 0.32);
      if (!maceta)
        sumar(
          new T.IcosahedronGeometry(0.94, 0).scale(1, 0.83, 1).translate(...centro.toArray()),
          c.clone().multiplyScalar(0.62),
        );
      for (let j = 0; j < (maceta ? 72 : 19); j++) {
        const b = j * 2.4,
          u = rnd() * 2 - 1;
        const v = polar(b, Math.sqrt(1 - u * u), u).multiplyScalar(escala * (0.76 + rnd() * 0.65));
        const inicio = centro.clone().addScaledVector(v, maceta ? rnd() * 0.85 : 0.45);
        const extremo = inicio.clone().addScaledVector(v, maceta ? 0.49 : 0.65);
        hoja(
          inicio,
          extremo,
          polar(b + 1.57, maceta ? 0.067 : 0.4, (rnd() - 0.5) * escala * 0.4),
          c.clone().multiplyScalar(0.85 + rnd() * 0.7),
        );
      }
    }
  }
  const hojas = new T.BufferGeometry();
  hojas.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  hojas.setAttribute("color", new T.Float32BufferAttribute(colores, 3));
  hojas.computeVertexNormals();
  partes.push(hojas);
  const geo = mergeGeometries(partes);
  partes.forEach((g) => g.dispose());
  return geo;
}

export function plantar(tipo: Tipo, lista: PosicionArbol[], viento = { value: 0 }) {
  const mat = new T.MeshStandardMaterial({ roughness: 0.92, vertexColors: true, side: T.DoubleSide });
  const m = new T.InstancedMesh(geometriaVegetal(tipo), mat, lista.length);
  m.name = "vegetacion_" + tipo;
  const obj = new T.Object3D();
  lista.forEach((p, i) => {
    obj.position.set(p.x, tipo === "olivo" ? 0 : -0.15, p.z);
    obj.rotation.y = tipo === "olivo" ? Math.round(p.rot / (Math.PI / 2)) * (Math.PI / 2) : p.rot;
    obj.scale.set(p.escala, p.escala * (0.93 + 0.14 * p.tono), p.escala);
    obj.updateMatrix();
    m.setMatrixAt(i, obj.matrix);
    m.setColorAt(i, new T.Color(0.85 + 0.28 * p.tono, 0.88 + 0.19 * p.tono, 0.86 + 0.18 * p.tono));
  });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBrisa = viento;
    sh.vertexShader =
      "uniform float uBrisa;\n" +
      sh.vertexShader.replace(
        "#include <begin_vertex>",
        `
      #include <begin_vertex>
      float fase = dot(instanceMatrix[3].xz,vec2(.17,.26)) + position.y*.48;
      float peso = min(1.,pow(max(position.y-.9,0.)*.16,2.));
      transformed.x += peso*(.105*sin(uBrisa+fase)+.035*sin(2.6*uBrisa+position.z));
    `,
      );
  };
  return m;
}
