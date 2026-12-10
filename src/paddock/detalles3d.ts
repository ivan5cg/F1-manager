// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto)
// Detalles y vida del recinto (bloques D1-D4), todo con pocas llamadas de dibujo:
//  - D1: coche de exposición del equipo del jugador en una peana giratoria tras los torniquetes, con anillo LED y placa.
//  - D2: banderas de los equipos ondeando con el viento a ambos lados del acceso (InstancedMesh con onda en el
//    sombreador de vértices: una llamada para las once telas).
//  - D3: carritos eléctricos con conductor que recorren el carril de servicio, a los lados de la plaza, y frenan si
//    alguien se les cruza.
//  - D4: arco de entrada sobre los torniquetes con el nombre del GP.
// Las piezas que ocupan suelo se bloquean en la rejilla de navegación.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { geometriaMonoplaza } from "./garajes3d";
import { bloquearPieza, type RejillaNav, type Punto2D } from "./navegacion";

export interface EquipoDetalle {
  id: string;
  nombre: string;
  color: string;
  color2?: string;
}

export interface DetallesRecinto {
  grupo: THREE.Group;
  /** `gente`: posiciones de todas las personas (avatar incluido); los carritos frenan ante cualquiera. */
  actualizar(t: number, dt: number, gente: readonly Punto2D[], vientoKmh: number, movimiento: boolean): void;
  fijarSombras(on: boolean): void;
  dispose(): void;
}

/** Pieza con color de vértice, sin UV, para fusionar. */
function pieza(g: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
  g.deleteAttribute("uv");
  const ng = g.index ? g.toNonIndexed() : g;
  if (rx || ry || rz) ng.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  ng.translate(x, y, z);
  const c = new THREE.Color(color);
  const n = ng.attributes.position.count;
  const cols = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) cols.set([c.r, c.g, c.b], i * 3);
  ng.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  return ng;
}
const B = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

function lienzoTexto(lineas: { texto: string; px: number; color: string }[], ancho: number, alto: number, fondo: string, franja?: string) {
  const cv = document.createElement("canvas");
  cv.width = ancho;
  cv.height = alto;
  const g = cv.getContext("2d")!;
  g.fillStyle = fondo;
  g.fillRect(0, 0, ancho, alto);
  if (franja) {
    g.fillStyle = franja;
    g.fillRect(0, alto - alto * 0.12, ancho, alto * 0.12);
  }
  const total = lineas.reduce((s, l) => s + l.px * 1.15, 0);
  let y = (alto - total) / 2;
  for (const l of lineas) {
    g.font = `800 ${l.px}px "Titillium Web", "Arial Black", sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "top";
    g.fillStyle = l.color;
    g.fillText(l.texto, ancho / 2, y, ancho * 0.94);
    y += l.px * 1.15;
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const PEANA = { x: 0, z: 50.2, r: 2.7 };
const ARCO = { z: 44, x: 5.3, alto: 6.2 };
/** Mástiles de las banderas, a ambos lados del acceso (uno por equipo, hasta 11). */
const PUESTOS_BANDERA: Punto2D[] = [
  ...[37.6, 40.2, 46.6, 49.2, 51.8].map((z) => ({ x: -10.8, z })),
  ...[37.6, 40.2, 46.6, 49.2, 51.8, 54.0].map((z) => ({ x: 10.8, z })),
];

/** Marca en la rejilla de navegación lo que ocupa suelo: peana, placa, mástiles y pilares del arco. */
export function bloquearDetalles(rejilla: RejillaNav, nEquipos: number) {
  bloquearPieza(rejilla, PEANA.x, PEANA.z, [[-PEANA.r, 0, -PEANA.r], [PEANA.r, 1, PEANA.r]], 0, 0.3);
  bloquearPieza(rejilla, PEANA.x, PEANA.z - PEANA.r - 0.45, [[-1.1, 0, -0.2], [1.1, 1, 0.2]], 0, 0.2);
  for (const p of PUESTOS_BANDERA.slice(0, nEquipos)) bloquearPieza(rejilla, p.x, p.z, [[-0.3, 0, -0.3], [0.3, 1, 0.3]], 0, 0.15);
  for (const x of [ARCO.x, -ARCO.x]) bloquearPieza(rejilla, x, ARCO.z, [[-0.35, 0, -0.35], [0.35, 1, 0.35]], 0, 0.2);
}

export function montarDetalles(opts: {
  equipos: EquipoDetalle[];
  equipoJugador: EquipoDetalle;
  gpNombre: string;
  rejilla: RejillaNav;
  sombras: boolean;
}): DetallesRecinto | null {
  if (typeof document === "undefined") return null;
  const { equipos, equipoJugador, rejilla } = opts;
  const grupo = new THREE.Group();
  grupo.name = "paddock_detalles";
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const conSombra: THREE.Object3D[] = [];

  bloquearDetalles(rejilla, equipos.length);

  // ---------------------------------------------------------------- D1 · coche de exposición
  const geoPeana = mergeGeometries([
    pieza(new THREE.CylinderGeometry(PEANA.r, PEANA.r + 0.15, 0.32, 40), 0x22262e, 0, 0.16, 0),
    pieza(new THREE.CylinderGeometry(PEANA.r - 0.25, PEANA.r - 0.25, 0.04, 40), 0x3a3f49, 0, 0.34, 0),
  ]);
  geos.push(geoPeana);
  const matPeana = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.4 });
  mats.push(matPeana);
  const peana = new THREE.Mesh(geoPeana, matPeana);
  peana.position.set(PEANA.x, 0, PEANA.z);
  peana.receiveShadow = true;
  grupo.add(peana);
  conSombra.push(peana);

  // Anillo LED del color del equipo
  const geoAnillo = new THREE.TorusGeometry(PEANA.r + 0.02, 0.035, 6, 64);
  geoAnillo.rotateX(Math.PI / 2);
  geos.push(geoAnillo);
  const matAnillo = new THREE.MeshBasicMaterial({ color: new THREE.Color(equipoJugador.color).multiplyScalar(2.2) });
  mats.push(matAnillo);
  const anillo = new THREE.Mesh(geoAnillo, matAnillo);
  anillo.position.set(PEANA.x, 0.3, PEANA.z);
  grupo.add(anillo);

  const geoCoche = geometriaMonoplaza();
  geos.push(geoCoche);
  const matCoche = new THREE.MeshStandardMaterial({ vertexColors: true, color: equipoJugador.color, roughness: 0.28, metalness: 0.35 });
  mats.push(matCoche);
  const coche = new THREE.Mesh(geoCoche, matCoche);
  coche.position.set(PEANA.x, 0.36, PEANA.z);
  coche.scale.setScalar(1.05);
  grupo.add(coche);
  conSombra.push(coche);

  // Placa delante de la peana, mirando al paddock (al norte)
  const texPlaca = lienzoTexto(
    [
      { texto: equipoJugador.nombre.toUpperCase(), px: 64, color: "#ffffff" },
      { texto: `MONOPLAZA 2026 · ${opts.gpNombre.toUpperCase()}`, px: 28, color: "#c9d2de" },
    ],
    512,
    160,
    "#14171d",
    equipoJugador.color,
  );
  texs.push(texPlaca);
  const geoPlaca = new THREE.PlaneGeometry(2.2, 0.69);
  geos.push(geoPlaca);
  const matPlaca = new THREE.MeshStandardMaterial({ map: texPlaca, roughness: 0.5, emissive: 0xffffff, emissiveMap: texPlaca, emissiveIntensity: 0.25 });
  mats.push(matPlaca);
  const placa = new THREE.Mesh(geoPlaca, matPlaca);
  placa.position.set(PEANA.x, 0.95, PEANA.z - PEANA.r - 0.5);
  placa.rotation.set(-0.35, Math.PI, 0);
  grupo.add(placa);
  const geoPie = new THREE.BoxGeometry(0.12, 0.8, 0.12);
  geos.push(geoPie);
  const pie = new THREE.Mesh(geoPie, matPeana);
  pie.position.set(PEANA.x, 0.4, PEANA.z - PEANA.r - 0.42);
  grupo.add(pie);

  // ---------------------------------------------------------------- D2 · banderas de los equipos
  const MASTIL = 7.2;
  const puestos = PUESTOS_BANDERA;
  const banderas = equipos.slice(0, puestos.length);
  const geoMastil = mergeGeometries([
    pieza(new THREE.CylinderGeometry(0.05, 0.07, MASTIL, 8), 0xd9dde3, 0, MASTIL / 2, 0),
    pieza(new THREE.SphereGeometry(0.1, 8, 6), 0xd9dde3, 0, MASTIL + 0.05, 0),
    pieza(new THREE.CylinderGeometry(0.22, 0.26, 0.18, 10), 0x3a3f49, 0, 0.09, 0),
  ]);
  geos.push(geoMastil);
  const matMastil = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.6 });
  mats.push(matMastil);
  const mastiles = new THREE.InstancedMesh(geoMastil, matMastil, Math.max(1, banderas.length));
  mastiles.name = "detalles_mastiles";
  mastiles.count = banderas.length;

  // Tela: 2,4 × 1,5 m, con el mástil en x = 0; el blanco se tiñe con el color del equipo y queda una franja clara
  const cvTela = document.createElement("canvas");
  cvTela.width = 256;
  cvTela.height = 160;
  const gt = cvTela.getContext("2d")!;
  gt.fillStyle = "#ffffff";
  gt.fillRect(0, 0, 256, 160);
  gt.fillStyle = "rgba(0,0,0,0.28)";
  gt.beginPath();
  gt.moveTo(150, 0); gt.lineTo(205, 0); gt.lineTo(120, 160); gt.lineTo(65, 160);
  gt.fill();
  gt.fillStyle = "rgba(255,255,255,0.0)";
  const texTela = new THREE.CanvasTexture(cvTela);
  texTela.colorSpace = THREE.SRGBColorSpace;
  texs.push(texTela);
  const geoTela = new THREE.PlaneGeometry(2.4, 1.5, 14, 4);
  geoTela.translate(1.2, 0, 0);
  geos.push(geoTela);
  const uTiempo = { value: 0 };
  const uViento = { value: 1 };
  const matTela = new THREE.MeshStandardMaterial({ map: texTela, side: THREE.DoubleSide, roughness: 0.8 });
  matTela.onBeforeCompile = (sh) => {
    sh.uniforms.uTiempo = uTiempo;
    sh.uniforms.uViento = uViento;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTiempo;\nuniform float uViento;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float uu = clamp(position.x / 2.4, 0.0, 1.0);
        float fase = float(gl_InstanceID) * 1.37;
        float vel = 2.2 + 3.0 * uViento;
        transformed.z += uu * (0.22 + 0.18 * uViento) * sin(uTiempo * vel - uu * 6.5 + fase)
          + uu * 0.06 * sin(uTiempo * vel * 1.9 - uu * 13.0 + position.y * 3.0 + fase);
        transformed.y -= uu * uu * 0.25 * (1.0 - uViento);`,
      );
  };
  mats.push(matTela);
  const telas = new THREE.InstancedMesh(geoTela, matTela, Math.max(1, banderas.length));
  telas.name = "detalles_banderas";
  telas.count = banderas.length;
  const d = new THREE.Object3D();
  const col = new THREE.Color();
  // Todas al mismo viento: ondean hacia el este
  const rumbo = -0.35;
  banderas.forEach((e, i) => {
    const p = puestos[i];
    d.position.set(p.x, 0, p.z);
    d.rotation.set(0, 0, 0);
    d.scale.set(1, 1, 1);
    d.updateMatrix();
    mastiles.setMatrixAt(i, d.matrix);
    d.position.set(p.x, MASTIL - 0.85, p.z);
    d.rotation.set(0, rumbo, 0);
    d.updateMatrix();
    telas.setMatrixAt(i, d.matrix);
    telas.setColorAt(i, col.set(e.color));
  });
  mastiles.instanceMatrix.needsUpdate = true;
  telas.instanceMatrix.needsUpdate = true;
  if (telas.instanceColor) telas.instanceColor.needsUpdate = true;
  grupo.add(mastiles, telas);
  conSombra.push(mastiles, telas);

  // ---------------------------------------------------------------- D3 · carritos eléctricos
  const geoCarro = mergeGeometries([
    pieza(B(1.25, 0.5, 2.3), 0xffffff, 0, 0.55, 0), // carrocería (se tiñe)
    pieza(B(1.2, 0.08, 1.7), 0xffffff, 0, 1.95, -0.1), // techo (se tiñe)
    pieza(B(0.06, 1.1, 0.06), 0x2a2d33, 0.55, 1.35, 0.65),
    pieza(B(0.06, 1.1, 0.06), 0x2a2d33, -0.55, 1.35, 0.65),
    pieza(B(0.06, 1.1, 0.06), 0x2a2d33, 0.55, 1.35, -0.85),
    pieza(B(0.06, 1.1, 0.06), 0x2a2d33, -0.55, 1.35, -0.85),
    pieza(B(1.1, 0.45, 0.12), 0x1d2026, 0, 1.0, -0.25), // respaldo
    pieza(B(1.1, 0.12, 0.5), 0x1d2026, 0, 0.85, -0.05), // asiento
    pieza(B(1.0, 0.5, 0.04), 0x9fc3e6, 0, 1.45, 0.68), // parabrisas
    // Conductor sentado a la izquierda: piernas, torso con polo oscuro, brazos al volante y cabeza
    pieza(B(0.3, 0.16, 0.5), 0x23262d, 0.27, 0.98, 0.2),
    pieza(B(0.38, 0.5, 0.24), 0x2d3a52, 0.27, 1.25, -0.1),
    pieza(B(0.1, 0.1, 0.42), 0x2d3a52, 0.1, 1.3, 0.15),
    pieza(B(0.1, 0.1, 0.42), 0x2d3a52, 0.44, 1.3, 0.15),
    pieza(new THREE.SphereGeometry(0.13, 10, 8), 0xc99a78, 0.27, 1.64, -0.08),
    pieza(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 12), 0x15171b, 0.27, 1.25, 0.42, Math.PI / 2.6),
    ...[[0.6, 0.75], [-0.6, 0.75], [0.6, -0.75], [-0.6, -0.75]].map(([x, z]) =>
      pieza(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 10), 0x15171b, x, 0.24, z, 0, 0, Math.PI / 2)),
  ]);
  geos.push(geoCarro);
  const matCarro = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.1 });
  mats.push(matCarro);
  const N_CARROS = 3;
  const carros = new THREE.InstancedMesh(geoCarro, matCarro, N_CARROS);
  carros.name = "detalles_carritos";
  carros.frustumCulled = false;
  const tonos = [equipoJugador.color, equipos[1]?.color ?? "#3d6fd1", equipos[3]?.color ?? "#e8e8e8"];
  for (let i = 0; i < N_CARROS; i++) carros.setColorAt(i, col.set(tonos[i]).lerp(new THREE.Color(0xffffff), 0.45));
  if (carros.instanceColor) carros.instanceColor.needsUpdate = true;
  grupo.add(carros);
  conSombra.push(carros);

  // Dos bucles por el carril de servicio, uno a cada lado de la plaza (allí la gente se para a charlar):
  // hacia el este por z = -15,2, curva, hacia el oeste por z = -8,4, curva
  const ZA = -15.2;
  const ZB = -8.4;
  const R = (ZB - ZA) / 2;
  const curva = Math.PI * R;
  const BUCLES = [{ x0: -92, x1: -32 }, { x0: 32, x1: 92 }].map((b) => ({ ...b, largo: 2 * (b.x1 - b.x0) + 2 * curva }));
  const posEn = (bucle: { x0: number; x1: number; largo: number }, s: number, out: { x: number; z: number; rumbo: number }) => {
    const { x0: X0, x1: X1, largo } = bucle;
    const recta = X1 - X0;
    s = ((s % largo) + largo) % largo;
    if (s < recta) { out.x = X0 + s; out.z = ZA; out.rumbo = Math.PI / 2; return out; }
    s -= recta;
    if (s < curva) {
      const a = -Math.PI / 2 + s / R;
      out.x = X1 + Math.cos(a) * R; out.z = ZA + R + Math.sin(a) * R; out.rumbo = Math.PI / 2 - s / R;
      return out;
    }
    s -= curva;
    if (s < recta) { out.x = X1 - s; out.z = ZB; out.rumbo = -Math.PI / 2; return out; }
    s -= recta;
    const a = Math.PI / 2 + s / R;
    out.x = X0 + Math.cos(a) * R; out.z = ZA + R + Math.sin(a) * R; out.rumbo = -Math.PI / 2 - s / R;
    return out;
  };
  // Carrito 0 al oeste; 1 y 2 al este, en lados opuestos del bucle
  const bucleDe = (i: number) => BUCLES[i === 0 ? 0 : 1];
  const sCarro = Array.from({ length: N_CARROS }, (_, i) => (i === 2 ? bucleDe(i).largo / 2 : 0) + 11);
  const velCarro = Array.from({ length: N_CARROS }, () => 0);
  const tmpPos = { x: 0, z: 0, rumbo: 0 };
  const colocarCarros = () => {
    for (let i = 0; i < N_CARROS; i++) {
      posEn(bucleDe(i), sCarro[i], tmpPos);
      d.position.set(tmpPos.x, 0, tmpPos.z);
      d.rotation.set(0, tmpPos.rumbo, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      carros.setMatrixAt(i, d.matrix);
    }
    carros.instanceMatrix.needsUpdate = true;
  };
  colocarCarros();

  // ---------------------------------------------------------------- D4 · arco de entrada
  const geoArco = mergeGeometries([
    pieza(B(0.7, ARCO.alto, 0.7), 0x23272f, ARCO.x, ARCO.alto / 2, 0),
    pieza(B(0.7, ARCO.alto, 0.7), 0x23272f, -ARCO.x, ARCO.alto / 2, 0),
    pieza(B(ARCO.x * 2 + 0.7, 1.25, 0.6), 0x23272f, 0, ARCO.alto - 0.1, 0),
  ]);
  geos.push(geoArco);
  const matArco = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3 });
  mats.push(matArco);
  const arco = new THREE.Mesh(geoArco, matArco);
  arco.position.set(0, 0, ARCO.z);
  grupo.add(arco);
  conSombra.push(arco);
  const texArco = lienzoTexto(
    [{ texto: `${opts.gpNombre.toUpperCase()} · PADDOCK`, px: 72, color: "#ffffff" }],
    1024,
    112,
    "#e3261c",
  );
  texs.push(texArco);
  const geoRotulo = new THREE.PlaneGeometry(ARCO.x * 2 + 0.4, 1.05);
  geos.push(geoRotulo);
  const matRotulo = new THREE.MeshStandardMaterial({ map: texArco, emissive: 0xffffff, emissiveMap: texArco, emissiveIntensity: 0.45, roughness: 0.5 });
  mats.push(matRotulo);
  for (const lado of [-1, 1]) {
    const r = new THREE.Mesh(geoRotulo, matRotulo);
    r.position.set(0, ARCO.alto - 0.1, ARCO.z + lado * 0.31);
    if (lado < 0) r.rotation.y = Math.PI;
    grupo.add(r);
  }

  const fijarSombras = (on: boolean) => {
    for (const o of conSombra) {
      o.castShadow = on;
      o.receiveShadow = true;
    }
  };
  fijarSombras(opts.sombras);

  return {
    grupo,
    actualizar(t, dt, gente, vientoKmh, movimiento) {
      uTiempo.value = movimiento ? t : 0;
      uViento.value = Math.min(1, Math.max(0.15, vientoKmh / 35));
      if (movimiento) coche.rotation.y = t * 0.25;
      // Carritos: avanzan a 3,6 m/s y frenan si hay alguien delante a menos de 4,5 m (o de lado, muy cerca)
      if (!movimiento) return;
      const paso = Math.min(0.1, dt);
      for (let i = 0; i < N_CARROS; i++) {
        posEn(bucleDe(i), sCarro[i], tmpPos);
        let objetivo = 3.6;
        const fx = Math.sin(tmpPos.rumbo);
        const fz = Math.cos(tmpPos.rumbo);
        for (const g of gente) {
          const dx = g.x - tmpPos.x;
          const dz = g.z - tmpPos.z;
          if (dx * dx + dz * dz > 30) continue;
          const delante = dx * fx + dz * fz;
          const lado = Math.abs(dx * fz - dz * fx);
          if (delante > -0.5 && delante < 4.5 && lado < 1.7) {
            objetivo = 0;
            break;
          }
        }
        // Tampoco se echa encima del carrito de delante
        for (let j = 0; j < N_CARROS; j++) {
          if (j === i || bucleDe(j) !== bucleDe(i)) continue;
          const L = bucleDe(i).largo;
          const dd = (((sCarro[j] - sCarro[i]) % L) + L) % L;
          if (dd < 5) objetivo = 0;
        }
        velCarro[i] += (objetivo - velCarro[i]) * Math.min(1, paso * 3);
        sCarro[i] += velCarro[i] * paso;
      }
      colocarCarros();
    },
    fijarSombras,
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const tx of texs) tx.dispose();
    },
  };
}
