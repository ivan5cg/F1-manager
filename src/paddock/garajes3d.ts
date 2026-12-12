// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Coches estacionados sin piloto y mecánicos de los equipos rivales.
import { carGeometry, wheelGeometry, makeCarMaterial, makeWheelMaterial, liveryTexture, SECOND, MATTE_TEAMS } from "../ui/car3d";
import type { EquipoPaddock } from "./escena";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rngDe } from "./calle";
import { crearSombrasContacto } from "./calle3d";

/** Pieza con color de vértice, sin UV, para fusionar. */
function pieza(g: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  g.deleteAttribute("uv");
  const ng = g.index ? g.toNonIndexed() : g;
  if (rx || ry || rz) ng.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  ng.translate(x, y, z);
  const c = new THREE.Color(color);
  const col = new Float32Array(ng.attributes.position.count * 3);
  for (let i = 0; i < ng.attributes.position.count; i++) col.set([c.r, c.g, c.b], i * 3);
  ng.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return ng;
}

function fusion(partes: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(partes, false);
  for (const p of partes) p.dispose();
  return g;
}

const B = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

/** Dos lotes para todo el pit lane. El coche de exposición usa la malla fina. */
export function monoplazasEstaticos(coches: CocheGaraje[], detalle = false) {
  const equipos = coches.map(c => c.equipo ?? { id: c.color, color: c.color });
  const unicos = [...new Map(equipos.map(e => [e.id, e])).values()];
  const tex = liveryTexture(unicos, 1024);
  const geo = carGeometry(detalle, false);
  const n = coches.length;
  for (const [nombre, tam] of [["aCol2", 3], ["aCarData", 4], ["aHelm", 3], ["aHelm2", 3]]) {
    geo.setAttribute(nombre, new THREE.InstancedBufferAttribute(new Float32Array(tam * n), tam));
  }
  const carrocerias = new THREE.InstancedMesh(geo, makeCarMaterial(tex, { uFlood: { value: 0 }, uLight: { value: 0 } }), n);
  const ruedas = new THREE.InstancedMesh(wheelGeometry(detalle), makeWheelMaterial(), n * 4);
  carrocerias.name = "monoplazas_garaje";
  ruedas.name = "ruedas_garaje";
  const anclajes = [[1.8, .83, .92], [1.8, -.83, .92], [-1.7, .82, 1.18], [-1.7, -.82, 1.18]];
  coches.forEach((c, i) => {
    const eq = equipos[i];
    const m = new THREE.Matrix4().makeRotationY(c.rotY - Math.PI / 2).setPosition(c.pos.x, c.pos.y, c.pos.z);
    const color2 = new THREE.Color(eq.librea?.color2 ?? eq.color2 ?? SECOND[eq.id] ?? "#eff2f5");
    geo.attributes.aCol2.setXYZ(i, color2.r, color2.g, color2.b);
    const indice = unicos.findIndex(e => e.id === eq.id);
    geo.attributes.aCarData.setX(i, indice + (MATTE_TEAMS.has(eq.id) ? .1 : 0) + (i % 2) * .25);
    carrocerias.setMatrixAt(i, m);
    carrocerias.setColorAt(i, new THREE.Color(eq.color));
    anclajes.forEach(([x, z, w], j) => {
      ruedas.setMatrixAt(i * 4 + j, new THREE.Matrix4().makeScale(1, 1, w).setPosition(x, .36, z).premultiply(m));
      ruedas.setColorAt(i * 4 + j, new THREE.Color(i % 2 ? 0xf2c230 : 0xe8452c));
    });
  });
  const mallas = [carrocerias, ruedas];
  for (const m of mallas) m.receiveShadow = true;
  return { mallas, dispose() {
    tex.dispose();
    for (const m of mallas) { m.dispose(); m.material.dispose(); m.geometry.dispose(); }
  } };
}

/** Mecánico: `ropa` (mono del equipo, se tiñe por instancia) o `resto` (cara, pantalón, botas y cascos). */
function geometriaMecanico(postura: "de_pie" | "agachado", parte: "ropa" | "resto"): THREE.BufferGeometry {
  const PIEL = 0xc99a78;
  const OSC = 0x23262c;
  const NE = 0x121316;
  const ropa: THREE.BufferGeometry[] = [];
  const resto: THREE.BufferGeometry[] = [];
  if (postura === "de_pie") {
    ropa.push(pieza(B(0.42, 0.58, 0.24), 0xffffff, 0, 1.2, 0));
    ropa.push(pieza(B(0.11, 0.56, 0.12), 0xffffff, 0.27, 1.17, 0.02, 0.15));
    ropa.push(pieza(B(0.11, 0.56, 0.12), 0xffffff, -0.27, 1.17, 0.02, 0.15));
    resto.push(pieza(B(0.15, 0.84, 0.18), OSC, 0.1, 0.46, 0));
    resto.push(pieza(B(0.15, 0.84, 0.18), OSC, -0.1, 0.46, 0));
    resto.push(pieza(B(0.16, 0.08, 0.28), NE, 0.1, 0.04, 0.04));
    resto.push(pieza(B(0.16, 0.08, 0.28), NE, -0.1, 0.04, 0.04));
    resto.push(pieza(new THREE.SphereGeometry(0.12, 8, 6), PIEL, 0, 1.63, 0));
    resto.push(pieza(B(0.27, 0.07, 0.27), NE, 0, 1.74, 0)); // gorra / cascos
    resto.push(pieza(B(0.08, 0.08, 0.1), PIEL, 0.27, 0.86, 0.05)); // manos
    resto.push(pieza(B(0.08, 0.08, 0.1), PIEL, -0.27, 0.86, 0.05));
  } else {
    // Rodilla en el suelo, mirando a la rueda (+Z), con los brazos hacia delante.
    ropa.push(pieza(B(0.42, 0.55, 0.24), 0xffffff, 0, 0.83, -0.05, 0.25));
    ropa.push(pieza(B(0.11, 0.5, 0.12), 0xffffff, 0.24, 0.78, 0.2, -1.0));
    ropa.push(pieza(B(0.11, 0.5, 0.12), 0xffffff, -0.24, 0.78, 0.2, -1.0));
    resto.push(pieza(B(0.15, 0.16, 0.5), OSC, -0.11, 0.09, -0.2)); // espinilla en el suelo
    resto.push(pieza(B(0.15, 0.45, 0.17), OSC, -0.11, 0.38, 0.03)); // muslo vertical
    resto.push(pieza(B(0.15, 0.15, 0.45), OSC, 0.11, 0.5, 0.18)); // muslo horizontal
    resto.push(pieza(B(0.15, 0.48, 0.16), OSC, 0.11, 0.25, 0.4)); // espinilla vertical
    resto.push(pieza(B(0.16, 0.08, 0.28), NE, 0.11, 0.04, 0.46));
    resto.push(pieza(new THREE.SphereGeometry(0.12, 8, 6), PIEL, 0, 1.22, 0.06));
    resto.push(pieza(B(0.27, 0.07, 0.27), NE, 0, 1.33, 0.06));
    resto.push(pieza(B(0.08, 0.08, 0.1), PIEL, 0.24, 0.6, 0.42));
    resto.push(pieza(B(0.08, 0.08, 0.1), PIEL, -0.24, 0.6, 0.42));
  }
  if (parte === "ropa") {
    for (const g of resto) g.dispose();
    return fusion(ropa);
  }
  for (const g of ropa) g.dispose();
  return fusion(resto);
}

export interface CocheGaraje {
  equipo?: EquipoPaddock;
  pos: { x: number; y: number; z: number };
  rotY: number;
  color: string;
  /** Garaje del jugador: sin mecánicos estáticos (ahí trabaja tu gente animada). */
  esJugador?: boolean;
}

interface Mecanico {
  x: number;
  z: number;
  rotY: number;
  postura: "de_pie" | "agachado";
  color: string;
  fase: number;
  ritmo: number;
}

/** Coloca 1-2 mecánicos junto a cada coche rival: agachados en una rueda o de pie a un lado. */
export function colocarMecanicos(coches: CocheGaraje[], semilla: number): Mecanico[] {
  const rnd = rngDe((semilla ^ 0x2545f491) >>> 0);
  const out: Mecanico[] = [];
  for (const c of coches) {
    if (c.esJugador) continue;
    const n = rnd() < 0.55 ? 2 : 1;
    const huecos = [
      { lx: 1.35, lz: 1.6, ry: -Math.PI / 2, p: "agachado" as const },
      { lx: -1.35, lz: -1.6, ry: Math.PI / 2, p: "agachado" as const },
      { lx: 1.45, lz: -0.4, ry: -Math.PI / 2 - 0.4, p: "de_pie" as const },
      { lx: -0.4, lz: 3.2, ry: Math.PI + 0.3, p: "de_pie" as const },
    ];
    for (let k = 0; k < n; k++) {
      const h = huecos.splice(Math.floor(rnd() * huecos.length), 1)[0];
      const cs = Math.cos(c.rotY);
      const sn = Math.sin(c.rotY);
      out.push({
        x: c.pos.x + h.lx * cs + h.lz * sn,
        z: c.pos.z - h.lx * sn + h.lz * cs,
        rotY: c.rotY + h.ry + (rnd() - 0.5) * 0.3,
        postura: h.p,
        color: c.color,
        fase: rnd() * Math.PI * 2,
        ritmo: 0.7 + rnd() * 0.7,
      });
    }
  }
  return out;
}

export interface GarajesVivos {
  grupo: THREE.Group;
  /** Movimiento de trabajo de los mecánicos (t en segundos); desfasado para que no vayan a la vez. */
  actualizar(t: number): void;
  fijarSombras(on: boolean): void;
  dispose(): void;
}

export function construirGarajesVivos(coches: CocheGaraje[], semilla: number, sombras: boolean): GarajesVivos {
  const grupo = new THREE.Group();
  grupo.name = "coches_garaje";
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const conSombra: THREE.InstancedMesh[] = [];
  const d = new THREE.Object3D();
  const col = new THREE.Color();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25 });
  mats.push(mat);

  const parque = coches.length ? monoplazasEstaticos(coches.map(c => ({ ...c, pos: { ...c.pos, y: c.pos.y + .032 } }))) : null;
  if (parque) {
    grupo.add(...parque.mallas);
    conSombra.push(...parque.mallas);
  }

  // M5: sombra de contacto bajo cada coche (el suelo del garaje está 2 cm por encima del asfalto).
  const contacto = crearSombrasContacto(
    coches.map((c) => ({ x: c.pos.x, y: c.pos.y + 0.022, z: c.pos.z, rotY: c.rotY, ancho: 3.1, fondo: 6.6 })),
    "monoplazas_sombra_contacto",
    0.7,
  );
  if (contacto) grupo.add(contacto.malla);

  const mecanicos = colocarMecanicos(coches, semilla);
  const matRopa = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 });
  mats.push(matRopa);
  const capas: { inst: THREE.InstancedMesh; lista: Mecanico[] }[] = [];
  for (const postura of ["de_pie", "agachado"] as const) {
    const lista = mecanicos.filter((m) => m.postura === postura);
    if (!lista.length) continue;
    for (const parte of ["ropa", "resto"] as const) {
      const geo = geometriaMecanico(postura, parte);
      geos.push(geo);
      const inst = new THREE.InstancedMesh(geo, parte === "ropa" ? matRopa : mat, lista.length);
      inst.name = `mecanicos_${postura}_${parte}`;
      inst.receiveShadow = true;
      if (parte === "ropa") {
        lista.forEach((m, i) => inst.setColorAt(i, col.set(m.color)));
        inst.instanceColor.needsUpdate = true;
      }
      conSombra.push(inst);
      grupo.add(inst);
      capas.push({ inst, lista });
    }
  }

  const colocar = (t: number) => {
    for (const { inst, lista } of capas) {
      lista.forEach((m, i) => {
        const s = Math.sin(t * m.ritmo + m.fase);
        // De pie: gira un poco el cuerpo como quien mira el coche y la tablet; agachado: se inclina sobre la rueda.
        d.position.set(m.x, 0, m.z);
        if (m.postura === "de_pie") d.rotation.set(0, m.rotY + s * 0.35, 0);
        else d.rotation.set(Math.max(0, s) * 0.12, m.rotY + s * 0.08, 0);
        d.updateMatrix();
        inst.setMatrixAt(i, d.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
    }
  };
  colocar(0);
  for (const { inst } of capas) inst.computeBoundingSphere();

  const fijarSombras = (on: boolean) => {
    for (const i of conSombra) i.castShadow = on;
  };
  fijarSombras(sombras);

  let ultimo = -1;
  return {
    grupo,
    actualizar(t) {
      // A 10 Hz basta: es un balanceo lento.
      if (t - ultimo < 0.1) return;
      ultimo = t;
      colocar(t);
    },
    fijarSombras,
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      parque?.dispose();
      contacto?.dispose();
    },
  };
}
