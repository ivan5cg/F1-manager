// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto)
// V3 · Vida en los garajes vistos desde la calle, todo instanciado (una llamada de dibujo por tipo):
//  - Monitores con telemetría (trazas de velocidad, acelerador y freno, y sectores) sobre los cuatro monitores del
//    módulo. La textura se desplaza despacio para que parezca en directo.
//  - Tira LED con el color del equipo bajo el dintel del portón.
// Coordenadas locales del módulo de garaje (exterior/garaje_modulo): x de 0 a 10, z de -10 (fondo) a +10 (portón).
import { montarFachadas } from "./fachada3d";
import * as THREE from "three";

export interface ModuloGaraje {
  matriz: THREE.Matrix4;
  color: string;
  esJugador?: boolean;
}

export interface DetalleGarajes {
  grupo: THREE.Group;
  actualizar(t: number): void;
  dispose(): void;
}

/** Monitores del módulo: [x0, x1, y0, y1, z] de su cara delantera. */
const MONITORES: [number, number, number, number, number][] = [
  [2.45, 3.55, 3.03, 3.68, 1.036],
  [6.45, 7.55, 3.03, 3.68, 1.036],
  [2.45, 3.95, 2.0, 2.85, -3.936],
  [6.05, 7.55, 2.0, 2.85, -3.936],
];

function texturaTelemetria(): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#06101c";
  g.fillRect(0, 0, W, H);
  // Rejilla
  g.strokeStyle = "rgba(90,140,200,0.18)";
  g.lineWidth = 1;
  for (let x = 0; x <= W; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = 0; y <= H; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  // Trazas de velocidad, acelerador y freno (se repiten en horizontal para que el desplazamiento no tenga costura)
  const traza = (color: string, y0: number, amp: number, f: number, fase: number) => {
    g.strokeStyle = color;
    g.lineWidth = 2;
    g.beginPath();
    for (let x = 0; x <= W; x += 4) {
      const t = (x / W) * Math.PI * 2;
      const y = y0 - amp * (0.6 * Math.sin(t * f + fase) + 0.4 * Math.sin(t * f * 2.3 + fase * 1.7));
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  };
  traza("#38e07b", 70, 34, 3, 0.4);
  traza("#ffd23f", 140, 22, 5, 1.2);
  traza("#ff4a4a", 205, 18, 4, 2.1);
  // Sectores
  ["#b06cff", "#38e07b", "#ffd23f", "#38e07b"].forEach((c, i) => {
    g.fillStyle = c;
    g.fillRect(8 + i * 128, H - 22, 116, 10);
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export function montarDetalleGarajes(modulos: ModuloGaraje[]): DetalleGarajes | null {
  if (!modulos.length || typeof document === "undefined") return null;
  const grupo = new THREE.Group();
  grupo.name = "garajes_detalle";
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const local = new THREE.Matrix4();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();

  const fachadas = montarFachadas(modulos);
  grupo.add(fachadas.grupo);

  // 1. Monitores
  const texTel = texturaTelemetria();
  texs.push(texTel);
  const geoMon = new THREE.PlaneGeometry(1, 1);
  geos.push(geoMon);
  // Un poco por encima de 1 para que el resplandor del posprocesado los recoja de noche y en interiores oscuros
  const matMon = new THREE.MeshBasicMaterial({ map: texTel, color: new THREE.Color(1.35, 1.35, 1.35) });
  mats.push(matMon);
  const monitores = new THREE.InstancedMesh(geoMon, matMon, modulos.length * MONITORES.length);
  monitores.name = "garajes_monitores";
  let k = 0;
  for (const mod of modulos) {
    for (const [x0, x1, y0, y1, z] of MONITORES) {
      p.set((x0 + x1) / 2, (y0 + y1) / 2, z);
      s.set(x1 - x0 - 0.06, y1 - y0 - 0.06, 1);
      local.compose(p, q.identity(), s);
      m.multiplyMatrices(mod.matriz, local);
      monitores.setMatrixAt(k++, m);
    }
  }
  monitores.instanceMatrix.needsUpdate = true;
  grupo.add(monitores);

  // 2. Tira LED del color del equipo en el borde inferior del dintel, por fuera
  const geoLed = new THREE.BoxGeometry(9.4, 0.09, 0.09);
  geos.push(geoLed);
  const matLed = new THREE.MeshBasicMaterial({ color: 0xffffff });
  mats.push(matLed);
  const leds = new THREE.InstancedMesh(geoLed, matLed, modulos.length);
  leds.name = "garajes_led";
  const col = new THREE.Color();
  modulos.forEach((mod, i) => {
    local.makeTranslation(5, 4.6, 10.1);
    m.multiplyMatrices(mod.matriz, local);
    leds.setMatrixAt(i, m);
    // Más intenso que 1 para que resplandezca; el del jugador, algo más
    col.set(mod.color).multiplyScalar(mod.esJugador ? 2.6 : 1.9);
    leds.setColorAt(i, col);
  });
  leds.instanceMatrix.needsUpdate = true;
  if (leds.instanceColor) leds.instanceColor.needsUpdate = true;
  grupo.add(leds);

  // 3. R1: cartel «PIT LANE» sobre cada pasillo entre garajes, en la fachada que da al paddock
  const traseras = modulos
    .map((mod) => {
      const c = new THREE.Vector3(5, 0, -10.05).applyMatrix4(mod.matriz);
      const n = new THREE.Vector3(0, 0, -1).transformDirection(mod.matriz);
      return { c, n };
    })
    .sort((a, b) => a.c.x - b.c.x);
  const huecos: { x: number; z: number; n: THREE.Vector3 }[] = [];
  for (let i = 0; i + 1 < traseras.length; i++) {
    const a = traseras[i];
    const b = traseras[i + 1];
    const hueco = b.c.x - a.c.x - 10;
    if (hueco > 1.5) huecos.push({ x: (a.c.x + b.c.x) / 2, z: (a.c.z + b.c.z) / 2, n: a.n });
  }
  if (huecos.length) {
    const cv = document.createElement("canvas");
    cv.width = 256;
    cv.height = 64;
    const g = cv.getContext("2d")!;
    g.fillStyle = "#14171d";
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = "#ffd84a";
    g.fillRect(0, 56, 256, 8);
    g.fillStyle = "#ffffff";
    g.font = "900 34px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("PIT LANE  ↑", 128, 30);
    const texCartel = new THREE.CanvasTexture(cv);
    texCartel.colorSpace = THREE.SRGBColorSpace;
    texs.push(texCartel);
    const geoCartel = new THREE.PlaneGeometry(2.6, 0.65);
    geos.push(geoCartel);
    const matCartel = new THREE.MeshBasicMaterial({ map: texCartel, color: new THREE.Color(1.15, 1.15, 1.15), side: THREE.DoubleSide });
    mats.push(matCartel);
    const carteles = new THREE.InstancedMesh(geoCartel, matCartel, huecos.length);
    carteles.name = "garajes_carteles_pitlane";
    const d = new THREE.Object3D();
    huecos.forEach((h, i) => {
      d.position.set(h.x, 3.4, h.z + h.n.z * 0.05);
      d.rotation.set(0, Math.atan2(h.n.x, h.n.z), 0);
      d.updateMatrix();
      carteles.setMatrixAt(i, d.matrix);
    });
    carteles.instanceMatrix.needsUpdate = true;
    grupo.add(carteles);
  }

  return {
    grupo,
    actualizar(t: number) {
      texTel.offset.x = (t * 0.035) % 1;
    },
    dispose() {
      fachadas.dispose();
      for (const g of geos) g.dispose();
      for (const mt of mats) mt.dispose();
      for (const tx of texs) tx.dispose();
    },
  };
}
