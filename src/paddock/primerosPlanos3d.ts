// @ts-nocheck (Three.js sin declaraciones en este proyecto)
import * as T from "three";
import { bajaMandibula } from "./gestos";

// Milímetros en el espacio del hueso Head. Cada sección indica altura,
// semiancho, frente, nuca y semiancho útil del retrato en píxeles.
const secciones = [
  [-4, 1, 84, 82, 2], [0, 29, 96, 48, 108], [7, 42, 101, 19, 201],
  [17, 54, 102, -12, 274], [27, 60, 98, -36, 321], [36, 63, 99, -55, 345],
  [49, 66, 101, -73, 363], [66, 69, 100, -87, 381], [81, 72, 98, -96, 391],
  [96, 74, 97, -102, 397], [111, 73, 96, -105, 398], [123, 74, 101, -106, 406],
  [139, 75, 100, -104, 418], [162, 74, 96, -99, 411], [180, 69, 86, -90, 384],
  [196, 57, 68, -76, 321], [207, 39, 45, -54, 215], [214, 18, 19, -31, 100], [216, 0, -6, -6, 0],
];
export function seccion(y: number) {
  let i = 1;
  while (i < secciones.length - 1 && y > secciones[i][0]) i++;
  const a = secciones[i - 1], b = secciones[i];
  return a.map((v, k) => T.MathUtils.lerp(v, b[k], (y - a[0]) / (b[0] - a[0])));
}
const campana = (x: number) => Math.exp(-x * x);
const suave = T.MathUtils.smoothstep;

export const primerosPlanos = new Map([
  ["Max Verstappen", "max"], ["Fernando Alonso", "alonso"], ["Lewis Hamilton", "hamilton"],
] as const);
export type Retrato = "max" | "alonso" | "hamilton";

export function cabezaPiloto(id: Retrato, cerca = true) {
  const fernando = id === "alonso", lewis = id === "hamilton";
  const eje = fernando ? 645 : 635;
  const lateralUV: number[] = [];
  const pos: number[] = [], uv: number[] = [], color: number[] = [], indices: number[] = [];
  const parpado: number[] = [], gesto: number[] = [], boca: number[] = [];
  function punto(x, y, z, u, v, luz = 1, cierre = 0, sonrisa = 0, mezcla = 0, vello = 0) {
    lateralUV.push(mezcla, vello);
    pos.push(x / 1000, y / 1000, z / 1000);
    uv.push(u / 1254, 1 - v / 1254);
    color.push(luz, luz, luz);
    parpado.push(0, cierre / 1000, 0);
    gesto.push(Math.sign(x) * sonrisa * .0004, sonrisa * .001, -sonrisa * .00045);
    boca.push(...bajaMandibula(x, y, z, 49));
  }
  function superficie(n, m, crear) {
    const base = pos.length / 3;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      crear(i / n, j / m);
      if (!i || !j) continue;
      const k = base + j * (n + 1) + i;
      indices.push(k - n - 2, k - n - 1, k - 1, k - 1, k - n - 1, k);
    }
  }
  // Más vértices en el centro del rostro y entre la boca y las cejas.
  superficie(cerca ? (id === "max" ? 100 : 92) : 36, cerca ? (id === "max" ? 66 : 62) : 20, (s, t) => {
    const q = 2 * s - 1;
    const a = Math.PI * (.36 * q + .64 * q ** 3);
    const y = t < .75 ? -4 + 192 * t : 140 + (t - .75) * 304;
    const [, w, frente, nuca, anchoUV] = seccion(y);
    const mandibula = 1 - suave(y, 30, 94);
    const escala = fernando ? 1 + .095 * mandibula : lewis ? 1 - .085 * mandibula : 1;
    const f = Math.cos(a), x = escala * w * Math.sin(a), d = Math.abs(x);
    const centro = (frente + nuca) / 2;
    let z = centro + (frente - centro) * (f > 0 ? f ** .76 : f);
    const ojo = campana((d - 32) / 17);
    const bulto = (cx, cy, rx, ry) => campana((d - cx) / rx) * campana((y - cy) / ry);
    if (f > 0) {
      z += suave(f, 0, .55) * (
        6 * bulto(43, 91, 22, 16) - 6 * ojo * campana((y - 111) / 11)
        + 4 * bulto(32, 111, 15, 5) + 4 * bulto(29, 124, 22, 7)
        + 12 * bulto(0, 95, 10, 26) + 10 * bulto(0, 82, 12, 9)
        + 8 * bulto(11, 77, 6, 5) - 3 * bulto(9, 74, 4, 2)
        + 4 * bulto(6, 53, 17, 4) + 5 * bulto(0, 44, 20, 5)
        - 2 * bulto(0, 49, 25, 1.8) - 3 * bulto(24, 49, 5, 6)
        + 3 * bulto(0, 15, 25, 10) - 3 * bulto(55, 62, 15, 20));
    }
    const lateral = suave(Math.abs(a), .98, 2.65);
    if (f > 0 && fernando) z += 5 * bulto(0, 88, 12, 21) + 4 * bulto(0, 16, 33, 17) + 2 * bulto(30, 124, 19, 7);
    if (f > 0 && lewis) z += 5 * bulto(14, 76, 8, 6) - 4 * bulto(0, 97, 11, 20) + 4 * bulto(0, 47, 21, 9);
    const ancho = fernando ? Math.min(332, anchoUV * (.84 + .14 * mandibula)) :
      lewis ? Math.min(347, anchoUV * (.86 + .05 * mandibula)) : anchoUV;
    const u = eje + Math.sign(x) * ancho * ((Math.abs(a) < .96 ? Math.abs(Math.sin(a)) : .8192 + .159 * Math.sin((Math.abs(a) - .96) * 2.45)));
    const v = T.MathUtils.lerp(T.MathUtils.clamp(id === "max" ? 1173 - y * 5.57 : 1177 - y * 5.73, 0, 1162), 831 - 1.7 * y + 15 * Math.cos(a * 2), lateral);
    // Desvanecer la proyección frontal en las sienes y prolongar la barba
    // por debajo de los pómulos sin volver a proyectar los ojos en la nuca.
    const mezcla = id === "max" ? 0 : suave(Math.abs(a), .86, 1.35);
    const patilla = suave(y, 33, 54) * campana((Math.abs(a) - 1.38) / .13);
    const arco = 23 + 31 * campana((Math.abs(a) - 1.33) / .38);
    const barba = (1 - suave(y, arco - 7, arco + 7)) * (1 - suave(Math.abs(a), 1.37, 1.6));
    const cierre = f > 0 ? (109 - y) * (1 - suave(Math.abs(y - 111), 5, 13)) * (1 - suave(Math.abs(d - 32), 12, 19)) : 0;
    punto(x, lewis && y < 28 ? y - 9 * (1 - suave(y, -4, 28)) : y, z, u, v, .84 + .16 * Math.max(0, f), cierre, f > 0 ? 2.6 * bulto(25, 49, 11, 12) : 0, mezcla, .78 * Math.max(patilla, barba));
  });

  // Cuello inclinado hacia la base del cráneo, con sombra bajo la mandíbula.
  superficie(24, 6, (s, t) => {
    const a = s * 2 * Math.PI, r = 46 + 10 * (1 - t) ** 3;
    punto(r * Math.sin(a), -110 + 160 * t, -14 + 9 * t + (r + 4) * Math.cos(a),
      386 + 39 * Math.sin(a), 1202 + 34 * t, .85 - .44 * t);
  });
  for (const lado of [-1, 1]) {
    superficie(cerca ? 24 : 12, cerca ? 16 : 8, (s, t) => {
      const a = 2 * Math.PI * s, b = Math.PI * (t - .5);
      const h = Math.sin(b), l = Math.sin(a) * Math.cos(b);
      const x = 76 + 11 * l + 3 * h;
      const pliegue = 3 * campana((Math.hypot(l, h) - .73) / .16);
      punto(lado * x, 88 + 28 * h, -4 - 6 * h - 6 * l + lado * Math.cos(a) * Math.cos(b) * (10 + pliegue),
        fernando ? 626 + lado * (373 + 24 * l) : lewis ? 628 + lado * (390 + 37 * l) : (lado > 0 ? 1072 : 192) + lado * 48 * l,
        fernando ? 661 - 91 * h : lewis ? 621 - 108 * h : 675 - 149 * h, .9);
    });
  }

  // Degradado en las sienes, nuca redondeada y volumen peinado hacia un lado.
  superficie(cerca ? 64 : 32, cerca ? 16 : 8, (s, t) => {
    const a = (2 * s - 1) * Math.PI, f = Math.cos(a), l = Math.sin(a);
    const linea = lewis ? 119 + 75 * f + 2 * Math.sin(13 * a) : fernando ? 101 + 72 * f + 4 * Math.sin(4 * a) + 2 * Math.sin(16 * a) : 106 + 62 * f + 1.1 * Math.sin(17 * a) + .6 * Math.sin(31 * a) + 11 * campana((Math.abs(a) - .67) / .33) - 12 * campana((Math.abs(a) - 1.31) / .1);
    const y = linea + (216 - linea) * t;
    const [, w, frente, nuca] = seccion(y);
    const onda = Math.sin(24 * a + 5 * t) + .5 * Math.sin(39 * a + 8 * t);
    if (lewis) {
      // Surcos de las trenzas desde las entradas hasta la nuca.
      const relieve = (.5 + .5 * Math.cos(14 * a + 1.4 * Math.sin(4 * t))) ** 2;
      const r = (1 + 7 * relieve * suave(t, 0, .21)) * (1 - t ** 5);
      punto((w + r) * l, y + t * (4 + 3 * relieve * (1 - t)),
        (frente + nuca) / 2 + ((frente - nuca) / 2 + r) * (f > 0 ? f ** .76 : f),
        491 + 27 * l + 9 * Math.sin(12 * a), 45 + 14 * Math.sin(19 * t), .29 + .48 * relieve);
      return;
    }
    const extra = (fernando ? 1 + 13 * Math.sin(Math.PI * t) + 3 * onda * t : 1 + 8 * t + Math.max(f, 0) * t * 9 + onda * t * 2) * (1 - t ** 6);
    const z = (frente + nuca) / 2 + ((frente - nuca) / 2 + extra) * (f > 0 ? f ** .76 : f);
    punto((w + extra) * l - 7 * t, y + 8 * t + t * (1 - t) * (10 * f + onda * 6), z,
      615 + 335 * Math.asin(Math.sin(2.4 * a)) / 1.571 + 35 * t, fernando ? 133 - 115 * t : 177 - 153 * t, .54 + .34 * t + .06 * onda);
  });
  // Mechones con sección elíptica y puntas desiguales sobre la frente.
  if (cerca && !lewis) for (let i = 0; i < 21; i++) {
    const k = (i - 10) / 10;
    const raiz = 57 * k;
    const largo = (fernando ? 41 : 40) + 4 * Math.sin(i * 7) - 9 * k * k;
    superficie(7, 7, (s, t) => {
      const a = 2 * Math.PI * s, radio = Math.sin(Math.PI * t) ** .68;
      const x = raiz + (19 - 12 * k + 5 * Math.sin(i * 3)) * t + 10 * radio * Math.sin(a);
      const y = (fernando ? 178 : 172) + 5 * k * k + largo * t + 4 * Math.sin(t * Math.PI);
      const z = (fernando ? 85 : 94) - .0068 * x * x - 31 * t * t + 6 * Math.sin(t * Math.PI) + 6 * radio * Math.cos(a);
      punto(x, y, z, 581 + raiz * 4 + 30 * Math.sin(a) + 60 * t, fernando ? 133 - t * 120 : 185 - t * 155, .58 + .28 * t);
    });
  }
  if (fernando && cerca) {
    for (const lado of [-1, 1]) for (let i = 0; i < 9; i++) {
      const angulo = 1.85 + i * .14;
      superficie(7, 7, (s, t) => {
        const a = 2 * Math.PI * s, radio = Math.sin(t * Math.PI) ** .55;
        const r = 77 + 7 * Math.sin(7 * t + i) + 17 * radio * Math.sin(a);
        punto(lado * r * Math.sin(angulo), 43 + 104 * t + 10 * Math.cos(i),
          103 * Math.cos(angulo) + lado * 21 * radio * Math.cos(a),
          615 + lado * (426 + 24 * Math.sin(a)), 480 - 205 * t, .85);
      });
    }
  }
  if (lewis) {
    for (const lado of [-1, 1]) {
      superficie(8, 5, (s, t) => {
        const a = s * 2 * Math.PI, b = (t - .5) * Math.PI;
        punto(lado * 77 + 4 * Math.sin(a) * Math.cos(b), 67 + 5 * Math.sin(b), 8 + 4 * Math.cos(a) * Math.cos(b),
          633 + lado * 369 + 9 * Math.sin(a), 759 - 12 * Math.sin(b), 1.6);
      });
    }
    // Cordones curvos que siguen la bóveda desde las sienes hasta la nuca.
    if (cerca) for (const lado of [-1, 1]) for (let i = 0; i < 4; i++) {
      superficie(7, 28, (s, t) => {
        const a = lado * 2 * Math.PI * s;
        const ang = lado * (.27 + .34 * i + t * (2.65 - .36 * i));
        const f = Math.cos(ang);
        const base = 119 + 75 * f + 2 * Math.sin(13 * ang);
        const altura = base + (211 - base) * Math.sin(Math.PI * t) * (1 - .17 * i);
        const [, w, frente, nuca] = seccion(altura);
        const r = (4 + Math.sin(69 * t)) * Math.sin(t * Math.PI) ** .35;
        const y = altura + r * Math.sin(a);
        const extra = (5 + r * Math.cos(a)) * suave(t, 0, .13) * (1 - suave(t, .84, 1));
        const x = (w + extra) * Math.sin(ang);
        const z = (frente + nuca) / 2 + ((frente - nuca) / 2 + extra) * (f > 0 ? f ** .76 : f);
        punto(x, y, z, 496 + 24 * Math.sin(a), 40 + 12 * Math.sin(49 * t), .64);
      });
    }
    // Recogido bajo de trenzas.
    superficie(cerca ? 32 : 12, cerca ? 12 : 5, (s, t) => {
      const a = 2 * Math.PI * s, b = Math.PI * (t - .5);
      const r = (27 + 2 * Math.sin(a * 12 + b)) * Math.cos(b);
      punto(r * Math.sin(a), 78 + 23 * Math.sin(b), -99 + r * Math.cos(a),
        490 + 14 * Math.sin(a), 47 + 17 * Math.sin(b), .48);
    });
  }
  const g = new T.BufferGeometry();
  const atributo = (valores, n = 3) => new T.Float32BufferAttribute(valores, n);
  g.setAttribute("position", atributo(pos));
  g.setAttribute("lateral", atributo(lateralUV, 2));
  g.setAttribute("uv", atributo(uv, 2));
  g.setAttribute("color", atributo(color));
  g.morphTargetsRelative = true;
  g.morphAttributes.position = [atributo(parpado), atributo(gesto), atributo(boca)];
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/**
 * Parpadeo, gesto de las comisuras y boca. `habla` puede ser la apertura de la boca (0-1) de quien está
 * hablando en este instante; `true` mantiene el gesto de conversación con la boca cerrada.
 */
export function animarRetrato(malla: T.Mesh, tiempo: number, habla: boolean | number) {
  const pesos = malla.morphTargetInfluences;
  const fase = tiempo % 4.13;
  pesos[0] = 1 - suave(Math.abs(fase - 2.73), .015, .096);
  const charla = habla !== false;
  pesos[1] = charla ? .65 + .25 * Math.sin(tiempo * 4) : .15;
  if (pesos.length > 2) pesos[2] = typeof habla === "number" ? habla : 0;
}

// Relleno difuso para mantener legibles los ojos a contraluz.
export function materialRetrato(mapa: T.Texture) {
  mapa.colorSpace = T.SRGBColorSpace;
  const material = new T.MeshStandardMaterial({
    map: mapa, vertexColors: true, roughness: .94,
    emissive: 0xfff4ef, emissiveIntensity: .16,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = "attribute vec2 lateral; varying vec2 vLateral;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvLateral = lateral;");
    shader.fragmentShader = "varying vec2 vLateral;\n" + shader.fragmentShader
      .replace("#include <map_fragment>", `
        #include <map_fragment>
        vec3 piel = texture2D(map, vec2(.304, .034)).rgb;
        diffuseColor.rgb = mix(diffuseColor.rgb, piel * (1. - vLateral.y), vLateral.x);
        totalEmissiveRadiance *= diffuseColor.rgb;
      `);
  };
  return material;
}
