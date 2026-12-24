// @ts-nocheck (Three.js sin declaraciones en este proyecto)
import * as T from "three";
import { retratoDe } from "./retratos";
import type { OpcionesPersonaje } from "./personajes";

// Perfiles estables. El ancho de hombros, cintura y caderas cambia por zonas
// en la pose de reposo y las articulaciones conservan sus pesos originales.
const perfiles = [
  [1, 1, 1, 1],
  [1.09, 0.94, 1, 1.02],
  [1.04, 1.16, 1.09, 1.14],
  [0.94, 0.91, 0.96, 0.93],
  [0.98, 1.03, 1.11, 1.06],
];
export function perfilCuerpo(o: OpcionesPersonaje) {
  if (o.complexion === "ancha") return 2;
  if (o.complexion === "delgada") return 3;
  if (o.rol === "piloto") return 1;
  return (Math.imul(o.semilla ?? 0, 2654435761) >>> 0) % perfiles.length;
}

export function modelarCuerpo(g: T.BufferGeometry, perfil: number) {
  const [hombro, cintura, cadera, fondo] = perfiles[perfil];
  const p = g.attributes.position;
  const suave = T.MathUtils.smoothstep;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const peso = suave(y, 0.33, 0.84) * (1 - suave(y, 1.4, 1.54));
    const arriba = suave(y, 1.12, 1.38);
    const ancho = T.MathUtils.lerp(T.MathUtils.lerp(cadera, cintura, suave(y, 0.9, 1.08)), hombro, arriba);
    const centro = 1 - suave(Math.abs(x), 0.16, 0.27);
    p.setX(i, x * (1 + peso * (ancho - 1)));
    p.setZ(i, z + (z - 0.035) * (fondo - 1) * peso * centro);
  }
  if (perfil) g.computeVertexNormals();
}

// Modelo original en metros, en coordenadas del hueso Head. Anillos desde el
// mentón hasta la coronilla. El frente de la cara es +Z.
export function rostro(o: OpcionesPersonaje, gorra: boolean) {
  const seed = Math.imul(o.semilla ?? 0, 2654435761) >>> 0,
    mujer = o.genero === "mujer";
  const piel = new T.Color(o.piel ?? "#cf9a76"),
    pelo = new T.Color(o.peloColor ?? "#362419");
  const r = mujer ? undefined : retratoDe(o.rol, o.nombre);
  const barba = !mujer && o.barba,
    largo = o.pelo === "largo";
  const mandibula = r?.mandibula ?? ((mujer ? 0.78 : 0.86) + (seed % 6) * 0.039);
  const ancho = r?.ancho ?? (0.94 + ((seed >>> 3) % 5) * 0.03);
  const pos = [],
    rgb = [],
    idx = [];
  function punto(x, y, z, c) {
    pos.push(x, y, z);
    rgb.push(c.r, c.g, c.b);
  }
  function banda(filas, n, crear, polos = false) {
    const base = pos.length / 3;
    for (let j = 0; j < filas; j++)
      for (let i = 0; i < n; i++) {
        crear(j, (2 * Math.PI * i) / n);
        if (!j) continue;
        const a = base + (j - 1) * n + i,
          b = base + (j - 1) * n + ((i + 1) % n);
        if (!polos || j > 1) idx.push(a, b, a + n);
        if (!polos || j < filas - 1) idx.push(b, b + n, a + n);
      }
  }
  function ovalo(x, y, z, w, h, d, c, rot = 0, n = 6) {
    const filas = r ? 5 : 6;
    banda(
      filas,
      n,
      (j, a) => {
        const v = (j * Math.PI) / (filas - 1) - Math.PI / 2;
        const dx = w * Math.cos(v) * Math.sin(a),
          dy = h * Math.sin(v);
        punto(
          x + dx * Math.cos(rot) - dy * Math.sin(rot),
          y + dx * Math.sin(rot) + dy * Math.cos(rot),
          z + d * Math.cos(v) * Math.cos(a),
          c,
        );
      },
      true,
    );
  }
  // Morph de la boca: desplazamientos por vértice (relativos), uno por coordenada.
  const delta: number[] = [];
  const mover = (i: number, dx: number, dy: number, dz: number) => {
    delta[i * 3] = dx;
    delta[i * 3 + 1] = dy;
    delta[i * 3 + 2] = dz;
  };
  const LABIO_SUP = (i: number) => mover(i, 0, 0.0011, 0);
  const LABIO_INF = (i: number) => mover(i, 0, -0.0092, -0.001);
  const MENTON = (i: number) => mover(i, 0, -0.007, -0.0007);
  // Morph «mirar»: iris, pupila y brillo se desplazan hacia +X (la izquierda de la cara) con influencia 1;
  // con −1, hacia la derecha. `inclina` sigue la curvatura del ojo de los retratos (gira con la sien).
  const mirada: number[] = [];
  const IRIS_X = 0.0042;
  const moverIris = (desde: number, hasta: number, inclina = 0) => {
    for (let i = desde; i < hasta; i++) {
      mirada[i * 3] = IRIS_X;
      mirada[i * 3 + 2] = -inclina * IRIS_X;
    }
  };
  /**
   * Interior oscuro y dientes de arriba detrás de los labios. Cerrada, el interior es una raya que tapan
   * los labios; al abrir crece hacia abajo y deja ver la fila de dientes bajo el labio superior.
   */
  function interiorBoca(ancho: number, zLabio: number) {
    const cy = 0.0405;
    let desde = marca();
    ovalo(0, cy, zLabio - 0.0035, ancho, 0.0004, 0.002, new T.Color(0x3b1416), 0, 6);
    tramos.push({ desde, hasta: marca(), mover: (i) => mover(i, 0, (pos[i * 3 + 1] - cy) * 13 - 0.0047, 0) });
    desde = marca();
    ovalo(0, 0.0418, zLabio - 0.0024, ancho * 0.8, 0.0011, 0.0014, new T.Color(0xe9e3d8), 0, 6);
    tramos.push({ desde, hasta: marca(), mover: (i) => mover(i, 0, -0.0005, 0) });
  }
  // El relieve de pómulos, cuencas y mentón cambia con cada identidad.
  const pomulo = r ? 0.006 : 0.003 + ((seed >>> 16) % 6) * 0.0015;
  const menton = r ? r.menton * 0.00045 : 0.004 + ((seed >>> 21) % 5) * 0.002;
  const ojos: number[][] = [];
  // Tramos de vértices que se mueven al abrir la boca (morph «boca»).
  const tramos: { desde: number; hasta: number; mover: (i: number) => void }[] = [];
  const marca = () => pos.length / 3;
  const perfil = [
    [r ? -r.menton / 1000 : -0.016, 0, 0, 0.067],
    [-0.008, 0.044 * mandibula ** (r ? 2 : 1), 0.054, 0.054],
    [0.018, 0.076 * mandibula ** (r ? 1.45 : 1), 0.081, 0.033],
    [0.061, r ? .087 * (1 + (mandibula - 1) * .46) : .087, 0.102, 0.016],
    [0.087, 0.096, 0.113, 0.008],
    [0.11, 0.094, 0.109, 0.005],
    [0.134, 0.096, 0.114, 0.006],
    [0.163, 0.098, 0.117, 0.004],
    [0.204, 0.091, 0.106, -0.002],
    [0.236, 0.066, 0.079, -0.008],
    [0.251, 0.032, 0.038, -0.01],
    [0.255, 0, 0, -0.01],
  ];
  const baseCara = marca();
  banda(perfil.length, 20, (j, a) => {
    const [y, w, d, z] = perfil[j],
      f = Math.cos(a);
    const vello = barba && (j < 2 || (j === 2 && f < 0.85) || (j === 3 && f < 0.55) || (j === 4 && f < 0.22));
    const mejilla = Math.exp(-((f - 0.83) ** 2) / 0.024);
    const centro = Math.max(0, f) ** 8;
    const fondo = j === 4 ? pomulo * mejilla : j < 3 ? menton * centro : 0;
    const tono = piel.clone();
    if (r) {
      // Sombreado continuo de la mandíbula y las patillas sobre la propia piel.
      const borde = [1, 1, f < .84 ? .94 : .38, f < .61 ? .76 : 0, f < .24 ? .5 : 0][j] ?? 0;
      if (r.vello === "barba") tono.lerp(pelo, borde * .92);
      if (r.vello === "sombra") tono.lerp(pelo, borde * .37);
      if (r.vello === "perilla" && j < 3) tono.lerp(pelo, f > .82 ? .94 : .38);
    } else if (vello) tono.lerp(pelo, j < 2 ? 0.92 : 0.72);
    if (j === 4) tono.lerp(new T.Color(0.55, 0.14, 0.08), 0.13 * mejilla);
    if (j === 5) tono.multiplyScalar(1 - 0.27 * Math.max(0, f));
    if (gorra && j >= 6) tono.multiplyScalar(0.72);
    punto(w * ancho * Math.sin(a), y, z + d * f + fondo, tono.multiplyScalar(0.66 + 0.34 * Math.min(1, j / 4)));
  });
  // Cuello, pabellones, párpados, iris y arco de las cejas.
  ovalo(0, -0.041, -0.008, 0.057, 0.091, 0.061, piel);
  const ceja = pelo.clone().multiplyScalar(0.64);
  const labio = piel.clone().multiply(new T.Color(0.52, 0.25, 0.26));
  if (r) {
    // Relieve del puente y las aletas. Las medidas de la ficha están en mm.
    const ala = r.nariz / 1000, punta = .12 + r.punta / 1000;
    const sombra = piel.clone().multiplyScalar(.42);
    const iris = new T.Color(r.iris);
    const boca = r.boca / 1000;
    ovalo(0, .099, .115, ala * .68, .033, r.punta * .00085, piel, 0, 8);
    ovalo(0, .077, punta - .008, ala * .8, .011, .011, piel, 0, 8);
    for (const lado of [-1, 1]) {
      const x = lado * r.ojos / 1000, h = r.apertura / 1000;
      ovalo(lado * .095 * ancho, .088, 0, .014, .028, .018, piel);
      ovalo(lado * .1 * ancho, .09, .012, .007, .016, .006, piel.clone().multiplyScalar(.63));
      ovalo(lado * ala * .73, .072, .122, .007, .006, .008, piel);
      ovalo(lado * ala * .64, .069, .128, .004, .002, .002, sombra, lado * .18, 5);
      const inicio = pos.length / 3;
      ovalo(x, .11, .108, .018, h, .006, new T.Color(0xeee3d7), lado * .07, 8);
      const inicioIris = marca();
      ovalo(x, .11, .113, .0064, h, .003, iris, 0, 8);
      ovalo(x, .11, .116, .0036, .004, .001, new T.Color(0x171719));
      ovalo(x - .002, .112, .117, .0015, .0015, .001, new T.Color(0xffffff), 0, 4);
      moverIris(inicioIris, marca(), .34 * lado);
      ovalo(x, .11 + h * .84, .112, .017, .0016, .002, ceja, lado * .07);
      // Orientar todo el ojo con la curvatura de la sien para que la
      // comisura interior no se hunda en el puente de la nariz.
      for (let i = inicio * 3; i < pos.length; i += 3) {
        const dx = (pos[i] - x) * lado;
        pos[i + 2] += .002 - .34 * dx;
        pos[i + 1] += dx * .06;
      }
      ojos.push([inicio, pos.length / 3]);
      ovalo(x - lado * .004, .129, .115, .022, r.ceja / 1000, .006, ceja, lado * r.arco);
      ovalo(x + lado * .019, .13 + .014 * r.arco, .102, .013, .003, .007, ceja, -lado * .32);
      const labioSuperior = pos.length;
      ovalo(lado * boca * .46, .043, .119, boca * .57, .0036, .005, labio);
      tramos.push({ desde: labioSuperior / 3, hasta: marca(), mover: LABIO_SUP });
      for (let i = labioSuperior; i < pos.length; i += 3) {
        const curva = (pos[i] / boca) ** 2;
        pos[i + 1] += curva * r.sonrisa / 1000;
        pos[i + 2] -= curva * .006;
      }
      const bigote = r.vello === "bigote";
      if (bigote || r.vello === "barba" || r.vello === "perilla") {
        const desde = marca();
        ovalo(lado * .015, .054, .119, bigote ? .022 : .018, bigote ? .009 : .005, .006, pelo, -lado * .22);
        if (bigote) ovalo(lado * .031, .045, .111, .007, .013, .007, pelo, lado * .32, 5);
        tramos.push({ desde, hasta: marca(), mover: LABIO_SUP });
      }
      if (r.peinado === "trenzas") {
        ovalo(lado * .092, .064, .008, .004, .006, .004, new T.Color(0xffdb82));
      }
    }
    let desde = marca();
    ovalo(0, .038, .118, boca * .72, r.vello === "perilla" ? .005 : .003, .004, labio.clone().lerp(piel, .42));
    tramos.push({ desde, hasta: marca(), mover: LABIO_INF });
    desde = marca();
    if (r.vello === "perilla") ovalo(0, .014, .119, .021, .016, .006, pelo);
    tramos.push({ desde, hasta: marca(), mover: MENTON });
    interiorBoca(boca * .75, .119);
  } else {
    const iris = new T.Color([0x30251e, 0x384636, 0x322722, 0x24384a][(seed >>> 7) % 4]);
    const nariz = 0.011 + ((seed >>> 12) % 5) * 0.0014;
    for (const lado of [-1, 1]) {
      ovalo(lado * 0.095 * ancho, 0.088, 0, 0.014, 0.028, 0.018, piel);
      const x = lado * (0.032 + (seed % 4) * 0.0014);
      const inicio = pos.length / 3;
      const ojo = 0.0065 + ((seed >>> 11) % 4) * 0.00065;
      ovalo(x, 0.11, 0.109, 0.018, ojo, 0.006, new T.Color(0xe4d9ca), lado * 0.055);
      const inicioIris = marca();
      ovalo(x, 0.11, 0.114, 0.0068, ojo * 0.97, 0.003, iris);
      ovalo(x - 0.001, 0.111, 0.117, 0.0039, 0.004, 0.0015, new T.Color(0x171719), 0, 5);
      ovalo(x + 0.001, 0.112, 0.1185, 0.0015, 0.0015, 0.001, new T.Color(0xfafafa), 0, 4);
      moverIris(inicioIris, marca());
      ovalo(x, 0.117, 0.112, 0.017, 0.0018, 0.003, ceja, lado * 0.04, 6);
      ojos.push([inicio, pos.length / 3]);
      ovalo(x, 0.13, 0.114, 0.022, 0.0045, 0.007, ceja, lado * (0.04 + 0.045 * (seed % 4)));
      ovalo(x + lado * 0.021, 0.128, 0.103, 0.012, 0.003, 0.006, ceja, -lado * 0.25, 5);
    }
    ovalo(0, 0.098, 0.116, 0.01, 0.031, 0.011, piel);
    ovalo(0, 0.075, 0.124, nariz, 0.011, nariz, piel);
    const sonrisa = 0.045 + menton * 8;
    const frenteBoca = 0.118 + menton * 0.41;
    for (const lado of [-1, 1]) {
      const desde = marca();
      ovalo(lado * 0.012, 0.044, frenteBoca, 0.014, 0.0038, 0.005, labio, lado * sonrisa);
      if (barba) ovalo(lado * 0.014, 0.054, 0.118, 0.018, 0.005, 0.006, pelo, -lado * 0.25, 6);
      tramos.push({ desde, hasta: marca(), mover: LABIO_SUP });
    }
    const desde = marca();
    ovalo(0, 0.038, frenteBoca, 0.019, 0.003, 0.003, labio.clone().lerp(piel, 0.47), 0, 6);
    tramos.push({ desde, hasta: marca(), mover: LABIO_INF });
    interiorBoca(0.017, frenteBoca);
  }
  if (r && !gorra && r.peinado !== "calvo" && o.pelo !== "ninguno") {
    // Seguir el perfil real del cráneo desde la línea del pelo hasta la coronilla.
    const entradas = r.peinado === "entradas";
    const melena = r.peinado === "plata" || r.peinado === "melena";
    const raya = r.peinado === "raya";
    banda(8, 24, (j, a) => {
      const f = Math.cos(a), s = Math.sin(a), t = j / 7;
      const frente = Math.max(0, f);
      const linea = .09 + .104 * f + (entradas ? .046 : 0) * frente
        + .019 * Math.sin(2 * a) ** 2 * frente + (raya ? .013 * s * frente : 0);
      const y = T.MathUtils.lerp(Math.max(.02, linea), .255, t);
      let k = 2;
      while (k < perfil.length - 2 && perfil[k + 1][0] < y) k++;
      const u = (y - perfil[k][0]) / (perfil[k + 1][0] - perfil[k][0]);
      const radio = (i: number) => T.MathUtils.lerp(perfil[k][i], perfil[k + 1][i], u);
      const onda = Math.sin(9 * a + t * 3);
      const volumen = (entradas ? .004 : melena ? .022 : .012) * (1 + .18 * onda);
      const borde = volumen * (1 - t ** 5);
      const tono = pelo.clone().multiplyScalar(.76 + .31 * t + .13 * onda);
      if (r.peinado === "canas" || entradas || r.peinado === "melena")
        tono.lerp(new T.Color(0xc3bdb7), .54 * Math.abs(s) * (1 - t));
      punto((radio(1) * ancho + borde) * s + (raya ? -.016 * t : 0),
        y + t * (entradas ? .003 : melena ? .021 : .012),
        radio(3) + (radio(2) + borde) * f, tono);
    }, false);
    if (melena || raya) {
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3;
        const tono = pelo.clone().multiplyScalar(.81 + .08 * (i % 3));
        if (melena) {
          const lado = i < 3 ? -1 : 1;
          ovalo(lado * (.101 - .014 * (i % 3)), .126 - .021 * (i % 3), -.048 * (i % 3),
            .028, .068, .043, tono, lado * .24);
        } else {
          ovalo(.054 - .022 * i, .223 + .01 * Math.sin(a / 2), .076,
            .026, .026, .042, tono, -.6);
        }
      }
    }
  } else if (o.pelo !== "ninguno" && r?.peinado !== "calvo") {
    const corto = gorra || o.pelo === "rapado";
    const volumen = corto ? 0.004 : 0.013;
    banda(8, 20, (j, a) => {
      const f = Math.cos(a),
        s = Math.sin(a),
        t = j / 7;
      const linea = r && gorra ? .087 + .094 * f : 0.087 + 0.089 * f + 0.009 * Math.sin(3 * a + seed) * Math.max(0, f);
      const v = T.MathUtils.lerp(Math.asin((linea - 0.131) / 0.145), Math.PI / 2, t);
      const mechon = volumen * (1 + 0.2 * Math.sin(9 * a + 3 * t));
      const radio = Math.cos(v);
      punto(
        (0.105 * ancho + mechon) * s * radio,
        0.131 + (0.134 + mechon) * Math.sin(v),
        -0.008 + (0.132 + mechon) * f * radio,
        pelo.clone().multiplyScalar(0.61 + 0.49 * t + 0.19 * Math.sin(a * 10 + 2 * t)),
      );
    });
    if (r && gorra) {
      // Mechones que asoman por debajo de la visera y por la nuca.
      for (const lado of [-1, 1]) {
        const nuca = r.peinado === "nuca" || r.peinado === "melena";
        const trenzas = r.peinado === "trenzas";
        const rizos = r.peinado === "rizos";
        const ondas = r.peinado === "ondas";
        const cantidad = trenzas ? 4 : nuca || rizos ? 5 : ondas ? 3 : 0;
        for (let i = 0; i < cantidad; i++) {
          const a = trenzas ? 1.94 + i * .31 : 1.13 + i * .43;
          const alto = trenzas ? .082 : nuca ? .053 : rizos ? .019 : .029;
          const radio = trenzas ? .008 : rizos ? .022 : .026;
          const y = trenzas ? .045 : .146 - i * .019 - (nuca ? .018 : 0);
          ovalo(lado * .093 * Math.sin(a), y, .115 * Math.cos(a), radio, alto, radio,
            pelo.clone().multiplyScalar(.78 + .13 * (i % 3)), lado * (trenzas ? .07 : .27), 5);
        }
      }
    }
    const estilo = (seed >>> 5) % 3;
    if (largo && estilo === 1 && !gorra && o.rol !== "ingeniero" && o.rol !== "mecanico") {
      // Melena por detrás de las orejas, sin invadir el arco de los cascos.
      for (const lado of [-1, 1]) {
        ovalo(lado * 0.088, 0.064, -0.048, 0.038, 0.132, 0.064, pelo, lado * 0.08);
        ovalo(lado * 0.056, 0.04, -0.094, 0.066, 0.128, 0.06, pelo);
      }
    } else if (largo && estilo === 2) {
      ovalo(0, 0.158, -0.131, 0.068, 0.069, 0.059, pelo);
    } else if (largo) {
      ovalo(0, 0.102, -0.116, 0.081, 0.087, 0.054, pelo);
      ovalo(0, 0.033, -0.135, 0.045, 0.089, 0.041, pelo);
    } else if (!corto && estilo === 1) {
      for (let i = 0; i < 4; i++)
        ovalo(0.016, 0.203 + i * 0.011, 0.094 - i * 0.018, 0.096 - i * 0.006, 0.021, 0.034, pelo, -0.14);
    } else if (!corto && estilo === 2) {
      for (let i = 0; i < 8; i++)
        ovalo(
          (i - 3.5) * 0.021,
          0.209 + 0.014 * Math.sin(i * 2),
          0.077 - 0.002 * (i - 4) ** 2,
          0.035,
          0.038,
          0.045,
          pelo,
          0,
          6,
        );
    } else if (!corto) {
      for (let i = 0; i < 5; i++) {
        const sentido = seed % 2 ? 1 : -1;
        ovalo(
          (i - 2) * 0.025,
          0.218 + 0.009 * Math.sin(i),
          0.063,
          0.053,
          0.029,
          0.053,
          pelo.clone().multiplyScalar(0.96 + 0.04 * i),
          sentido * 0.39,
          6,
        );
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  const parpado = new Uint8Array(pos.length / 3);
  for (const [a, b] of ojos) parpado.fill(1 + (seed % 254), a, b);
  g.setAttribute("parpado", new T.BufferAttribute(parpado, 1, true));
  // La mandíbula baja con la boca: mentón y barbilla de frente (filas 0-2 del perfil).
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 20; i++) {
      const f = Math.cos((2 * Math.PI * i) / 20);
      const frente = T.MathUtils.smoothstep(f, 0.15, 0.85) * (j < 2 ? 1 : 0.75);
      mover(baseCara + j * 20 + i, 0, -0.007 * frente, -0.0007 * frente);
    }
  for (const t of tramos) for (let i = t.desde; i < t.hasta; i++) t.mover(i);
  const boca = new Float32Array(pos.length);
  for (let i = 0; i < delta.length; i++) boca[i] = delta[i] ?? 0;
  g.morphTargetsRelative = true;
  const mirar = new Float32Array(pos.length);
  for (let i = 0; i < mirada.length; i++) mirar[i] = mirada[i] ?? 0;
  // Morphs: 0 «boca» (abre la boca), 1 «mirar» (iris a los lados, de −1 a 1).
  g.morphAttributes.position = [new T.Float32BufferAttribute(boca, 3), new T.Float32BufferAttribute(mirar, 3)];
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Morphs vacíos (boca y mirar) para las piezas que se funden con la cara (gorra, cascos, gafas). */
export function sinBoca(g: T.BufferGeometry) {
  g.morphTargetsRelative = true;
  const n = g.attributes.position.count * 3;
  g.morphAttributes.position = [new T.Float32BufferAttribute(new Float32Array(n), 3), new T.Float32BufferAttribute(new Float32Array(n), 3)];
  return g;
}

// El clip desplaza la cadera hacia -Z. La compensación se aplica en el eje
// local del cuerpo antes de girar la silla, ponderada por la mezcla de clips.
export function apoyoSentado(mujer: boolean, escalaY: number, escalaZ: number, altura: number, peso: number) {
  return { y: peso * (altura - (mujer ? 0.533 : 0.503) * escalaY), z: peso * (mujer ? 0.221 : 0.206) * escalaZ };
}

/** Altura de la pelvis (m) de los cuerpos nuevos en el clip de sentado, y lo que hay de ella al asiento. */
const PELVIS_SENTADA = { hombre: 0.71, mujer: 0.67 }, PELVIS_AL_ASIENTO = 0.155, AL_RESPALDO = 0.09;
/** Cuánto hay que mover un cuerpo nuevo sentado para que apoye en un asiento a `altura`, sin quedarse en el borde. */
export function apoyoSentadoV2(mujer: boolean, escala: number, altura: number, peso: number) {
  return { y: peso * (altura + PELVIS_AL_ASIENTO - (mujer ? PELVIS_SENTADA.mujer : PELVIS_SENTADA.hombre) * escala), z: -peso * AL_RESPALDO };
}

// La mano original mide casi 26 cm extendida. Las falanges no tienen pistas
// propias, por lo que podemos relajar los dedos una vez al vestir el modelo.
export function prepararManos(modelo: T.Object3D, camara: boolean, objeto: boolean) {
  for (const lado of ["R", "L"]) {
    const mano = modelo.getObjectByName("Wrist" + lado);
    if (!mano) continue;
    mano.scale.set(0.93, 0.79, 0.94);
    const cerrar = lado === "R" && (objeto || camara);
    mano.traverse((h) => {
      if (/^(Index|Middle|Ring|Pinky)[234]/.test(h.name)) {
        h.rotateX(cerrar ? -0.82 : -0.21);
      }
    });
  }
  if (!camara) return;
  // Fijar el brazo en el espacio del pecho permite que acompañe el movimiento
  // del hombro al caminar sin que la mano suelte la empuñadura.
  const brazo = modelo.getObjectByName("UpperArmR"),
    ante = modelo.getObjectByName("LowerArmR"),
    mano = modelo.getObjectByName("WristR");
  if (!brazo || !ante || !mano) return;
  const giro = (x, y, z) =>
    new T.Quaternion()
      .setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(x, y, z).normalize())
      .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -Math.PI / 2));
  const b = giro(-0.63, -0.82, -0.21),
    a = giro(0.06, 0.46, 0.91),
    m = giro(0.03, 0.94, 0.13);
  const codo = b.clone().invert().multiply(a),
    muneca = a.clone().invert().multiply(m);
  return () => {
    brazo.quaternion.copy(brazo.parent.quaternion).invert().multiply(b);
    ante.quaternion.copy(codo);
    mano.quaternion.copy(muneca);
  };
}

// La decoración del mono se calcula en la pose de reposo y se deforma junto
// con la tela. Comparte el material de la ropa y su pasada de dibujo.
export function decorarMono(mat: T.MeshStandardMaterial, acento: string) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uVivo = { value: new T.Color(acento) };
    shader.vertexShader =
      "varying vec3 vPrenda;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
   #include <begin_vertex>
   vPrenda = position;
  `,
      );
    shader.fragmentShader =
      "varying vec3 vPrenda; uniform vec3 uVivo;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
   #include <map_fragment>
   vec3 p = vPrenda;
   float x = abs(p.x);
   if(p.y > .87 && p.y < 1.49 && x < .33){
     if(abs(p.y-1.355-.21*x)<.014 || (x>.184 && p.y>1.376)) diffuseColor.rgb=uVivo;
     if(abs(p.y-.94)<.036 && x<.171) diffuseColor.rgb*=.23;
     if(x<.005 && p.z>.065) diffuseColor.rgb*=.26;
     if(abs(x-.085)<.043 && abs(p.y-1.298)<.021 && p.z>.065) diffuseColor.rgb=uVivo;
     if(abs(x-.085)<.026 && abs(p.y-1.298)<.007 && p.z>.065) diffuseColor.rgb*=.23;
   }
   if(x>.145 && x<.22 && p.y>.24 && p.y<.86 && abs(p.z-.04)<.019) diffuseColor.rgb=uVivo;
  `,
      );
  };
}

// El atributo solo marca los vértices de ojo y párpado. Un reloj para toda
// la escena y una fase diferente por cara, sin crear animadores por persona.
export function materialCara(reloj: { value: number }) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.79, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uAhora = reloj;
    shader.vertexShader =
      "uniform float uAhora; attribute float parpado;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
     #include <begin_vertex>
     if(parpado>0. && uAhora>0.){
       float ciclo=3.12+2.35*parpado;
       float fase=mod(uAhora+parpado*7.7,ciclo);
       float cerrado=1.-smoothstep(.012,.098,abs(fase-.11));
       transformed.y=mix(position.y,.109, .94*cerrado);
       transformed.z-=.002*cerrado;
     }
   `,
      );
  };
  return mat;
}
