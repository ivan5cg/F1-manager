// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// PLAN-PADDOCK-REVISION M1 · Montaje 3D de la vida en la calle que decide `planificarCalle` (calle.ts).
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CAJAS_CALLE, FRACCION_MARCAS, rngDe, type ObjetoCalle, type PlanCalle, type TipoMarcaSuelo, type TipoObjetoCalle } from "./calle";

/** Pinta una geometría de un color (color de vértice) y la mueve; quita las UV para poder fusionarla. */
function pieza(geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  const g = geo;
  g.deleteAttribute("uv");
  if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  g.translate(x, y, z);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

const fusion = (partes: THREE.BufferGeometry[]) => {
  const g = mergeGeometries(partes.map((p) => (p.index ? p.toNonIndexed() : p)), false)!;
  for (const p of partes) p.dispose();
  return g;
};

function geometriaDe(tipo: TipoObjetoCalle): THREE.BufferGeometry {
  const B = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  const C = (rt: number, rb: number, h: number, s = 10) => new THREE.CylinderGeometry(rt, rb, h, s);
  switch (tipo) {
    case "maleta": {
      // Cuerpo claro (el color de equipo lo tiñe por instancia) con cantoneras oscuras y asas.
      return fusion([
        pieza(B(1.0, 0.66, 0.62), 0xeeeeee, 0, 0.37, 0),
        pieza(B(1.04, 0.06, 0.66), 0x2a2e35, 0, 0.04, 0),
        pieza(B(1.04, 0.05, 0.66), 0x2a2e35, 0, 0.71, 0),
        pieza(B(0.07, 0.66, 0.66), 0x2a2e35, -0.5, 0.37, 0),
        pieza(B(0.07, 0.66, 0.66), 0x2a2e35, 0.5, 0.37, 0),
        pieza(B(0.32, 0.05, 0.05), 0x15181d, 0, 0.45, 0.33),
      ]);
    }
    case "carro": {
      const partes = [
        pieza(B(1.3, 0.05, 0.66), 0x9aa3ad, 0, 0.3, 0),
        pieza(B(1.3, 0.05, 0.66), 0x9aa3ad, 0, 0.72, 0),
        pieza(B(0.9, 0.36, 0.5), 0xeeeeee, -0.12, 0.92, 0),
        pieza(B(0.34, 0.24, 0.4), 0x262b33, 0.38, 0.45, 0),
        pieza(B(0.04, 0.5, 0.6), 0x8a929c, 0.68, 0.98, 0),
      ];
      for (const [px, pz] of [[-0.6, -0.28], [0.6, -0.28], [-0.6, 0.28], [0.6, 0.28]]) {
        partes.push(pieza(B(0.04, 0.72, 0.04), 0x8a929c, px, 0.48, pz));
        partes.push(pieza(C(0.07, 0.07, 0.05, 8), 0x14161a, px, 0.08, pz, Math.PI / 2));
      }
      return fusion(partes);
    }
    case "valla": {
      // Valla metálica de control de público: marco, barrotes y patas.
      const partes = [
        pieza(B(2.3, 0.05, 0.05), 0xb8bec6, 0, 1.05, 0),
        pieza(B(2.3, 0.05, 0.05), 0xb8bec6, 0, 0.18, 0),
        pieza(B(0.05, 0.92, 0.05), 0xb8bec6, -1.13, 0.6, 0),
        pieza(B(0.05, 0.92, 0.05), 0xb8bec6, 1.13, 0.6, 0),
        pieza(B(0.06, 0.04, 0.6), 0x8e959e, -0.95, 0.02, 0),
        pieza(B(0.06, 0.04, 0.6), 0x8e959e, 0.95, 0.02, 0),
        pieza(B(1.2, 0.3, 0.02), 0x1d2a44, 0, 0.75, 0.03),
      ];
      for (let i = 0; i < 9; i++) partes.push(pieza(B(0.025, 0.86, 0.025), 0xaab0b8, -1.0 + i * 0.25, 0.61, 0));
      return fusion(partes);
    }
    case "cono":
      return fusion([
        pieza(B(0.4, 0.04, 0.4), 0x1a1a1a, 0, 0.02, 0),
        pieza(C(0.03, 0.15, 0.66, 12), 0xff5a12, 0, 0.37, 0),
        pieza(C(0.09, 0.115, 0.13, 12), 0xf2f2f2, 0, 0.42, 0),
      ]);
    case "palet": {
      const partes = [
        pieza(B(1.2, 0.12, 1.0), 0x9c7a4f, 0, 0.06, 0),
        pieza(B(0.62, 0.48, 0.46), 0xc9a777, -0.28, 0.36, -0.24),
        pieza(B(0.5, 0.42, 0.44), 0xbf9c6a, 0.3, 0.33, -0.22),
        pieza(B(0.56, 0.4, 0.42), 0xd0b083, -0.2, 0.32, 0.26),
        pieza(B(0.44, 0.36, 0.4), 0xc29f6e, -0.24, 0.78, -0.2),
        pieza(B(0.3, 0.5, 0.36), 0x3a6fb6, 0.36, 0.37, 0.27),
      ];
      return fusion(partes);
    }
    case "scooter": {
      return fusion([
        pieza(B(1.15, 0.16, 0.3), 0xf0f2f5, 0, 0.32, 0),
        pieza(B(0.5, 0.36, 0.34), 0xf0f2f5, -0.36, 0.52, 0),
        pieza(B(0.55, 0.12, 0.3), 0x15181d, -0.3, 0.76, 0),
        pieza(B(0.08, 0.7, 0.08), 0x2a2e35, 0.5, 0.68, 0, 0, 0, 0.3),
        pieza(B(0.06, 0.06, 0.62), 0x15181d, 0.62, 1.03, 0),
        pieza(C(0.22, 0.22, 0.1, 12), 0x14161a, -0.52, 0.22, 0, Math.PI / 2),
        pieza(C(0.22, 0.22, 0.1, 12), 0x14161a, 0.6, 0.22, 0, Math.PI / 2),
      ]);
    }
    case "cable": {
      // Cable que sale del garaje serpenteando por el suelo (largo 1 en +Z; se escala por instancia).
      const puntos: THREE.Vector3[] = [];
      for (let i = 0; i <= 8; i++) puntos.push(new THREE.Vector3(Math.sin(i * 1.3) * 0.09 + (i > 5 ? (i - 5) * 0.05 : 0), 0.025, i / 8));
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(puntos), 28, 0.026, 5, false);
      return pieza(g, 0xffffff);
    }
  }
}

/** Textura procedural de una marca del suelo (canal alfa con bordes suaves). */
function texturaMarca(tipo: TipoMarcaSuelo): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const cv = document.createElement("canvas");
  cv.width = tipo === "goma" ? 64 : 128;
  cv.height = tipo === "goma" ? 256 : 128;
  const g = cv.getContext("2d");
  if (!g) return null;
  const rnd = rngDe(tipo.length * 7919);
  const W = cv.width;
  const H = cv.height;
  if (tipo === "goma") {
    // Dos rodadas paralelas que se desvanecen por los extremos.
    for (const cx of [W * 0.25, W * 0.75]) {
      const grad = g.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "rgba(10,10,12,0)");
      grad.addColorStop(0.2, "rgba(10,10,12,0.3)");
      grad.addColorStop(0.8, "rgba(10,10,12,0.24)");
      grad.addColorStop(1, "rgba(10,10,12,0)");
      g.fillStyle = grad;
      g.fillRect(cx - W * 0.15, 0, W * 0.3, H);
    }
  } else if (tipo === "mancha") {
    for (let i = 0; i < 9; i++) {
      const x = W / 2 + (rnd() - 0.5) * W * 0.4;
      const y = H / 2 + (rnd() - 0.5) * H * 0.4;
      const r = W * (0.12 + rnd() * 0.2);
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, "rgba(8,8,10,0.42)");
      grad.addColorStop(1, "rgba(8,8,10,0)");
      g.fillStyle = grad;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  } else {
    // Parche de asfalto: algo más oscuro, con la junta marcada.
    g.fillStyle = "rgba(20,22,26,0.14)";
    g.fillRect(4, 4, W - 8, H - 8);
    g.strokeStyle = "rgba(8,8,10,0.4)";
    g.lineWidth = 3;
    g.strokeRect(4, 4, W - 8, H - 8);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(${rnd() < 0.5 ? "0,0,0" : "90,94,100"},${0.08 + rnd() * 0.12})`;
      g.fillRect(4 + rnd() * (W - 10), 4 + rnd() * (H - 10), 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}


/**
 * M5 · Sombras de contacto falsas: una mancha difusa bajo cada objeto (1 draw call). Asientan los objetos en el
 * suelo también en q0, que va sin mapa de sombras.
 */
export function crearSombrasContacto(
  huellas: { x: number; y?: number; z: number; rotY: number; ancho: number; fondo: number }[],
  nombre: string,
  opacidad = 0.55,
) {
  if (!huellas.length || typeof document === "undefined") return null;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const g = cv.getContext("2d");
  if (!g) return null;
  const grad = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  grad.addColorStop(0, `rgba(0,0,0,${opacidad})`);
  grad.addColorStop(0.6, `rgba(0,0,0,${(opacidad * 0.45).toFixed(3)})`);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(cv);
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const inst = new THREE.InstancedMesh(geo, mat, huellas.length);
  inst.name = nombre;
  inst.renderOrder = -1;
  const d = new THREE.Object3D();
  huellas.forEach((h, i) => {
    d.position.set(h.x, (h.y ?? 0) + 0.014, h.z);
    d.rotation.set(0, h.rotY, 0);
    d.scale.set(h.ancho, 1, h.fondo);
    d.updateMatrix();
    inst.setMatrixAt(i, d.matrix);
  });
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  return {
    malla: inst,
    dispose() {
      geo.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}

export interface CalleMontada {
  grupo: THREE.Group;
  /** Draw calls que añade (sin contar sombras). */
  drawCalls: number;
  fijarCalidad(q: 0 | 1 | 2): void;
  fijarSombras(on: boolean): void;
  dispose(): void;
}

export function montarCalle(plan: PlanCalle, calidad: 0 | 1 | 2, sombras: boolean): CalleMontada {
  const grupo = new THREE.Group();
  grupo.name = "paddock_calle";
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const conSombra: THREE.InstancedMesh[] = [];

  const matObjetos = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.08 });
  mats.push(matObjetos);
  const porTipo = new Map<TipoObjetoCalle, ObjetoCalle[]>();
  for (const o of plan.objetos) {
    const l = porTipo.get(o.tipo);
    if (l) l.push(o);
    else porTipo.set(o.tipo, [o]);
  }
  for (const [tipo, lista] of porTipo) {
    const geo = geometriaDe(tipo);
    geos.push(geo);
    const inst = new THREE.InstancedMesh(geo, matObjetos, lista.length);
    inst.name = `calle_${tipo}`;
    inst.receiveShadow = true;
    if (tipo !== "cable") conSombra.push(inst);
    lista.forEach((o, i) => {
      dummy.position.set(o.x, o.y, o.z);
      dummy.rotation.set(0, o.rotY, 0);
      dummy.scale.set(1, 1, o.largo ?? 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      if (tipo === "cable") col.set(i % 3 === 0 ? 0xd8a417 : i % 3 === 1 ? 0x16181c : 0x2b4f8a);
      else if (o.color) col.set(o.color).lerp(new THREE.Color(0xffffff), tipo === "carro" ? 0.35 : 0.1);
      else col.set(tipo === "maleta" ? 0x30353d : 0xffffff);
      inst.setColorAt(i, col);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    grupo.add(inst);
  }

  // Marcas del suelo: un plano por instancia, sin sombra, justo por debajo de las líneas viales.
  const marcasInst: { inst: THREE.InstancedMesh; total: number }[] = [];
  const plano = new THREE.PlaneGeometry(1, 1);
  plano.rotateX(-Math.PI / 2);
  geos.push(plano);
  for (const tipo of ["goma", "mancha", "parche"] as TipoMarcaSuelo[]) {
    const lista = plan.marcas.filter((m) => m.tipo === tipo);
    if (!lista.length) continue;
    const tex = texturaMarca(tipo);
    if (tex) texs.push(tex);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      color: tex ? 0xffffff : 0x111214,
      transparent: true,
      opacity: tex ? 1 : 0.25,
      depthWrite: false,
      roughness: tipo === "mancha" ? 0.35 : 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    mats.push(mat);
    const inst = new THREE.InstancedMesh(plano, mat, lista.length);
    inst.name = `calle_marcas_${tipo}`;
    inst.receiveShadow = true;
    inst.renderOrder = -1;
    lista.forEach((m, i) => {
      dummy.position.set(m.x, 0.012, m.z);
      dummy.rotation.set(0, m.rotY, 0);
      dummy.scale.set(m.ancho, 1, m.fondo);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    grupo.add(inst);
    marcasInst.push({ inst, total: lista.length });
  }

  const huellas = plan.objetos
    .filter((o) => o.y === 0 && CAJAS_CALLE[o.tipo])
    .map((o) => {
      const c = CAJAS_CALLE[o.tipo]!;
      return { x: o.x, z: o.z, rotY: o.rotY, ancho: (c[1][0] - c[0][0]) * 1.5, fondo: (c[1][2] - c[0][2]) * 1.6 };
    });
  const contacto = crearSombrasContacto(huellas, "calle_sombras_contacto");
  if (contacto) grupo.add(contacto.malla);

  const fijarCalidad = (q: 0 | 1 | 2) => {
    for (const { inst, total } of marcasInst) inst.count = Math.max(1, Math.round(total * FRACCION_MARCAS[q]));
  };
  const fijarSombras = (on: boolean) => {
    for (const i of conSombra) i.castShadow = on;
  };
  fijarCalidad(calidad);
  fijarSombras(sombras);

  return {
    grupo,
    drawCalls: grupo.children.length,
    fijarCalidad,
    fijarSombras,
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();
      contacto?.dispose();
    },
  };
}
