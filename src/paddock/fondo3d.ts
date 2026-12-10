// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// PLAN-PADDOCK-REVISION M2 · Pinta el horizonte de `planificarFondo` (fondo.ts): edificios fusionados en una
// sola malla con ventanas (encendidas de noche), agua, yates y montes. Sin sombras: está lejos y lo tapa la niebla.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rngDe } from "./calle";
import type { PlanFondo } from "./fondo";

/** Metros de fachada que ocupa una repetición de la textura de ventanas (4 × 4 ventanas). */
const TESELA_ANCHO = 16;
const TESELA_ALTO = 14;

/** Textura de ventanas: `dia` = muro blanco con cristal oscuro; `noche` = solo las ventanas encendidas. */
function texturaVentanas(noche: boolean, semilla: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 128;
  const g = cv.getContext("2d");
  if (!g) return null;
  const rnd = rngDe(semilla);
  g.fillStyle = noche ? "#000" : "#fff";
  g.fillRect(0, 0, 128, 128);
  for (let fy = 0; fy < 4; fy++) {
    for (let fx = 0; fx < 4; fx++) {
      const x = fx * 32 + 5;
      const y = fy * 32 + 7;
      if (noche) {
        if (rnd() < 0.42) continue;
        const v = 150 + Math.floor(rnd() * 105);
        g.fillStyle = `rgb(${v},${v},${v})`;
      } else {
        g.fillStyle = rnd() < 0.5 ? "#8794a3" : "#97a3b0";
      }
      g.fillRect(x, y, 22, 19);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Caja de un edificio con color por vértice y UV en metros de fachada (el techo, sin ventanas). */
function cajaEdificio(e: PlanFondo["edificios"][number]): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(e.ancho, e.alto, e.fondo).toNonIndexed();
  const uv = geo.attributes.uv;
  const nor = geo.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    if (ny > 0.5) {
      uv.setXY(i, 0.01, 0.01);
      continue;
    }
    const ancho = nx > 0.5 ? e.fondo : e.ancho;
    uv.setXY(i, (uv.getX(i) * ancho) / TESELA_ANCHO, (uv.getY(i) * e.alto) / TESELA_ALTO);
  }
  geo.translate(0, e.alto / 2, 0);
  geo.rotateY(e.rotY);
  geo.translate(e.x, e.y, e.z);
  const c = new THREE.Color(e.color);
  const col = new Float32Array(geo.attributes.position.count * 3);
  for (let i = 0; i < geo.attributes.position.count; i++) {
    // El techo, algo más oscuro.
    const k = Math.abs(nor.getY(i)) > 0.5 ? 0.78 : 1;
    col.set([c.r * k, c.g * k, c.b * k], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return geo;
}

/** Yate de recreo: casco blanco, cubiertas escalonadas y franja de cristal oscuro (largo 1 en +Z). */
function geometriaYate(): THREE.BufferGeometry {
  const partes: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, color: number, x: number, y: number, z: number) => {
    g.deleteAttribute("uv");
    const ng = g.index ? g.toNonIndexed() : g;
    ng.translate(x, y, z);
    const c = new THREE.Color(color);
    const col = new Float32Array(ng.attributes.position.count * 3);
    for (let i = 0; i < ng.attributes.position.count; i++) col.set([c.r, c.g, c.b], i * 3);
    ng.setAttribute("color", new THREE.BufferAttribute(col, 3));
    partes.push(ng);
  };
  // Casco afilado: una caja con la proa estrechada.
  const casco = new THREE.BoxGeometry(0.22, 0.11, 1, 1, 1, 4);
  const p = casco.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    if (z > 0.2) p.setX(i, p.getX(i) * (1 - (z - 0.2) * 1.6));
    if (p.getY(i) < 0) p.setX(i, p.getX(i) * 0.8);
  }
  casco.computeVertexNormals();
  add(casco, 0xf4f5f7, 0, 0.055, 0);
  add(new THREE.BoxGeometry(0.2, 0.012, 0.95), 0x1d2a3a, 0, 0.004, 0);
  add(new THREE.BoxGeometry(0.17, 0.06, 0.5), 0xeef0f3, 0, 0.14, -0.08);
  add(new THREE.BoxGeometry(0.172, 0.025, 0.42), 0x1e2630, 0, 0.14, -0.04);
  add(new THREE.BoxGeometry(0.13, 0.05, 0.28), 0xf6f7f9, 0, 0.195, -0.1);
  add(new THREE.BoxGeometry(0.132, 0.02, 0.22), 0x1e2630, 0, 0.198, -0.08);
  const g = mergeGeometries(partes, false);
  for (const x of partes) x.dispose();
  return g;
}

export interface FondoMontado {
  grupo: THREE.Group;
  /** De 0 (día) a 1 (noche): enciende las ventanas. */
  aplicarNoche(k: number): void;
  dispose(): void;
}

export function montarFondo(plan: PlanFondo, semilla: number): FondoMontado {
  const grupo = new THREE.Group();
  grupo.name = "paddock_fondo";
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  // 1. Edificios: una sola malla.
  let matEdif: THREE.MeshStandardMaterial | null = null;
  if (plan.edificios.length) {
    const partes = plan.edificios.map(cajaEdificio);
    const geo = mergeGeometries(partes, false);
    for (const p of partes) p.dispose();
    const dia = texturaVentanas(false, semilla);
    const noche = texturaVentanas(true, semilla + 1);
    for (const t of [dia, noche]) if (t) texs.push(t);
    matEdif = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: dia,
      emissive: new THREE.Color(plan.perfil.ventanas),
      emissiveMap: noche,
      emissiveIntensity: 0,
      roughness: plan.perfil.tipo === "rascacielos" ? 0.45 : 0.8,
      metalness: plan.perfil.tipo === "rascacielos" ? 0.25 : 0.02,
    });
    mats.push(matEdif);
    geos.push(geo);
    const malla = new THREE.Mesh(geo, matEdif);
    malla.name = "fondo_edificios";
    malla.matrixAutoUpdate = false;
    grupo.add(malla);
  }

  // 2. Agua (encima del césped de fuera del recinto).
  if (plan.agua) {
    const [x0, z0, x1, z1] = plan.agua;
    const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
    geo.rotateX(-Math.PI / 2);
    geo.translate((x0 + x1) / 2, 0.08, (z0 + z1) / 2);
    const mat = new THREE.MeshStandardMaterial({ color: 0x1f5a78, roughness: 0.18, metalness: 0.3 });
    geos.push(geo);
    mats.push(mat);
    const agua = new THREE.Mesh(geo, mat);
    agua.name = "fondo_agua";
    agua.receiveShadow = true;
    grupo.add(agua);
  }

  // 3. Yates.
  if (plan.yates.length) {
    const geo = geometriaYate();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.1 });
    geos.push(geo);
    mats.push(mat);
    const inst = new THREE.InstancedMesh(geo, mat, plan.yates.length);
    inst.name = "fondo_yates";
    const d = new THREE.Object3D();
    plan.yates.forEach((y, i) => {
      d.position.set(y.x, 0.05, y.z);
      d.rotation.set(0, y.rotY, 0);
      d.scale.setScalar(y.largo);
      d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    grupo.add(inst);
  }

  // 4. Montes de la Costa Azul detrás de Mónaco.
  if (plan.montes.length) {
    const partes = plan.montes.map((m, i) => {
      // Media esfera achatada con algo de relieve: lomas suaves, no picos.
      const g = new THREE.SphereGeometry(1, 18, 7, 0, Math.PI * 2, 0, Math.PI / 2);
      const rnd = rngDe(semilla + i * 31);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const y = p.getY(k);
        const f = 1 + (y > 0.05 && y < 0.98 ? (rnd() - 0.5) * 0.12 : 0);
        p.setXYZ(k, p.getX(k) * f, y * f, p.getZ(k) * f);
      }
      g.scale(m.radio, m.alto, m.radio * 0.55);
      g.translate(m.x, -2, m.z);
      return g.toNonIndexed();
    });
    const geo = mergeGeometries(partes, false);
    for (const p of partes) p.dispose();
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0x7a866a, roughness: 0.95 });
    geos.push(geo);
    mats.push(mat);
    const montes = new THREE.Mesh(geo, mat);
    montes.name = "fondo_montes";
    grupo.add(montes);
  }

  return {
    grupo,
    aplicarNoche(k) {
      if (matEdif) matEdif.emissiveIntensity = k > 0.02 ? 0.15 + k * 0.75 : 0;
    },
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();
    },
  };
}

/**
 * M2 · Lonas con el nombre del GP en la cara interior de los muros del recinto (1 draw call).
 * `texto` sale del nombre del circuito («GP de Mónaco»); `acento` tiñe la franja inferior.
 */
export function montarLonasGP(texto: string, ancho: number, fondo: number, acento = 0xe10600): { malla: THREE.InstancedMesh; dispose(): void } | null {
  if (typeof document === "undefined") return null;
  const cv = document.createElement("canvas");
  cv.width = 1024;
  cv.height = 80;
  const g = cv.getContext("2d");
  if (!g) return null;
  g.fillStyle = "#121722";
  g.fillRect(0, 0, 1024, 80);
  g.fillStyle = `#${acento.toString(16).padStart(6, "0")}`;
  g.fillRect(0, 66, 1024, 14);
  g.fillStyle = "#ffffff";
  g.font = "900 42px system-ui, sans-serif";
  g.textBaseline = "middle";
  const rotulo = `${texto.toUpperCase()} · 2026`;
  // Un número entero de repeticiones, centradas: así ninguna lona corta el texto.
  const w = g.measureText(rotulo).width;
  const n = Math.max(1, Math.floor(1024 / (w + 80)));
  g.textAlign = "center";
  for (let i = 0; i < n; i++) g.fillText(rotulo, (1024 / n) * (i + 0.5), 36);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const LARGO = 12;
  const geo = new THREE.PlaneGeometry(LARGO, 0.94);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 });
  const pos: { x: number; z: number; rotY: number }[] = [];
  // Cada 16 m por los cuatro muros, mirando hacia dentro y separadas 0,3 m del muro.
  for (let x = -ancho / 2 + 12; x <= ancho / 2 - 12; x += 16) {
    pos.push({ x, z: -fondo / 2 + 0.3, rotY: 0 });
    pos.push({ x, z: fondo / 2 - 0.3, rotY: Math.PI });
  }
  for (let z = -fondo / 2 + 12; z <= fondo / 2 - 12; z += 16) {
    pos.push({ x: -ancho / 2 + 0.3, z, rotY: Math.PI / 2 });
    pos.push({ x: ancho / 2 - 0.3, z, rotY: -Math.PI / 2 });
  }
  const malla = new THREE.InstancedMesh(geo, mat, pos.length);
  malla.name = "paddock_lonas_gp";
  malla.receiveShadow = true;
  const d = new THREE.Object3D();
  pos.forEach((p, i) => {
    d.position.set(p.x, 0.58, p.z);
    d.rotation.set(0, p.rotY, 0);
    d.updateMatrix();
    malla.setMatrixAt(i, d.matrix);
  });
  malla.instanceMatrix.needsUpdate = true;
  malla.computeBoundingSphere();
  return {
    malla,
    dispose() {
      geo.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}
