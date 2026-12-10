// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto)
// V4 · Capa de nubes sobre el paddock: un disco grande a 150 m con una textura de nubes que se repite y se mueve con el
// viento, y un fundido radial para que se pierda antes del horizonte. Una llamada de dibujo. El color sigue a la hora
// (blancas de día, doradas y rosadas al atardecer, gris azulado de noche) y la densidad a la nubosidad.
import * as THREE from "three";

export interface CapaNubes {
  malla: THREE.Mesh;
  aplicar(opts: { nubosidad: number; llueve: boolean; esNoche: boolean; atardecer: boolean; horizonte: number }): void;
  actualizar(dt: number, vientoKmh: number): void;
  dispose(): void;
}

function rng(semilla: number) {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function texturaNubes(semilla: number): THREE.CanvasTexture {
  const N = 512;
  const cv = document.createElement("canvas");
  cv.width = cv.height = N;
  const g = cv.getContext("2d")!;
  g.clearRect(0, 0, N, N);
  const r = rng(semilla);
  // Cúmulos: grupos de manchas suaves; se dibujan también desplazadas para que la textura se repita sin costura
  for (let c = 0; c < 34; c++) {
    const cx = r() * N;
    const cy = r() * N;
    const tam = 30 + r() * 70;
    const piezas = 5 + Math.floor(r() * 8);
    for (let k = 0; k < piezas; k++) {
      const x = cx + (r() - 0.5) * tam * 1.8;
      const y = cy + (r() - 0.5) * tam * 0.8;
      const rad = tam * (0.35 + r() * 0.5);
      for (const dx of [-N, 0, N]) {
        for (const dy of [-N, 0, N]) {
          const grad = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
          grad.addColorStop(0, "rgba(255,255,255,0.55)");
          grad.addColorStop(0.55, "rgba(255,255,255,0.22)");
          grad.addColorStop(1, "rgba(255,255,255,0)");
          g.fillStyle = grad;
          g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
        }
      }
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function texturaFundido(): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const g = cv.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.55, "#ffffff");
  grad.addColorStop(1, "#000000");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}

export function montarNubes(semilla: number): CapaNubes | null {
  if (typeof document === "undefined") return null;
  const map = texturaNubes(semilla);
  const alphaMap = texturaFundido();
  const geo = new THREE.CircleGeometry(560, 48);
  geo.rotateX(Math.PI / 2); // mira hacia abajo
  const mat = new THREE.MeshBasicMaterial({
    map,
    alphaMap,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });
  const malla = new THREE.Mesh(geo, mat);
  malla.name = "paddock_nubes";
  malla.position.y = 150;
  malla.renderOrder = -1;
  malla.frustumCulled = false;
  const col = new THREE.Color();
  const tmp = new THREE.Color();

  return {
    malla,
    aplicar({ nubosidad, llueve, esNoche, atardecer, horizonte }) {
      const dens = Math.max(0, Math.min(1, nubosidad));
      mat.opacity = llueve ? 0.92 : 0.28 + dens * 0.6;
      if (esNoche) col.setHex(0x2a3344);
      else if (llueve) col.setHex(0x8a919b);
      else if (atardecer) col.setHex(0xffd2b0).lerp(tmp.setHex(horizonte), 0.25);
      else col.setHex(0xffffff).lerp(tmp.setHex(0xb8c4d4), dens * 0.55);
      mat.color.copy(col);
    },
    actualizar(dt, vientoKmh) {
      const v = 0.0012 + Math.min(60, vientoKmh) * 0.00008;
      map.offset.x = (map.offset.x + dt * v) % 1;
      map.offset.y = (map.offset.y + dt * v * 0.35) % 1;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      map.dispose();
      alphaMap.dispose();
    },
  };
}
