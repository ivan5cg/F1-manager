// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Coches estacionados sin piloto y mecánicos de los equipos rivales.
import { llantasEstaticas, loadCarAssets, carGeometry, wheelGeometry, makeCarMaterial, makeWheelMaterial, liveryTexture, SECOND, MATTE_TEAMS } from "../ui/car3d";
import type { EquipoPaddock } from "./escena";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rngDe } from "./calle";
import { crearSombrasContacto } from "./calle3d";
import { equipacionDe } from "./equipaciones";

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

/** Dos lotes (carrocerías y ruedas). Con `detalle`, el monoplaza fino (f1.glb); si no, su versión ligera (f1_lo.glb). */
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
  llantasEstaticas(ruedas.geometry, equipos);
  carrocerias.name = "monoplazas_garaje";
  ruedas.name = "ruedas_garaje";
  const anclajes = [[1.8, .83, .92], [1.8, -.83, .92], [-1.7, .82, 1.18], [-1.7, -.82, 1.18]];
  coches.forEach((c, i) => {
    const eq = equipos[i];
    const m = new THREE.Matrix4().makeRotationY(c.rotY - Math.PI / 2).setPosition(c.pos.x, c.pos.y, c.pos.z);
    const color2 = new THREE.Color(eq.librea?.color2 ?? eq.color2 ?? SECOND[eq.id] ?? "#eff2f5");
    geo.attributes.aCol2.setXYZ(i, color2.r, color2.g, color2.b);
    const indice = unicos.findIndex(e => e.id === eq.id);
    geo.attributes.aCarData.setX(i, indice + (MATTE_TEAMS.has(eq.id) ? .125 : 0) + (i % 2) * .25);
    carrocerias.setMatrixAt(i, m);
    carrocerias.setColorAt(i, new THREE.Color(eq.color));
    anclajes.forEach(([x, z, w], j) => {
      ruedas.setMatrixAt(i * 4 + j, new THREE.Matrix4().makeScale(1, 1, w).setPosition(x, .36, z).premultiply(m));
      ruedas.setColorAt(i * 4 + j, new THREE.Color(i % 2 ? 0xf2c230 : 0xe8452c));
    });
  });
  const mallas = [carrocerias, ruedas];
  for (const m of mallas) m.receiveShadow = true;
  // La malla generada por código solo se ve mientras llega el .glb, o si falla.
  let vivo = true;
  if (typeof document !== "undefined") loadCarAssets((piezas) => {
    const carGeo = detalle ? piezas.carGeo : piezas.carLoGeo;
    // Las ruedas del .glb son las finas: en los coches ligeros se quedan las integradas.
    const wheelGeo = detalle ? piezas.wheelGeo : null;
    for (const g of [piezas.carGeo, piezas.carLoGeo, piezas.wheelGeo]) if (g !== carGeo && g !== wheelGeo) g?.dispose();
    if (!vivo) { carGeo?.dispose(); wheelGeo?.dispose(); return; }
    if (carGeo) {
      // La geometría extraída del GLB es una lista de triángulos sin índices.
      // Los coches estacionados no llevan el casco del piloto.
      const color = carGeo.attributes.color, indices = [];
      for (let i = 0; i < color.count; i += 3) {
        const zona = color.getY(i);
        if (zona < 1.5 || zona > 4.5) indices.push(i, i + 1, i + 2);
      }
      carGeo.setIndex(indices);
      for (const nombre of ["aCol2", "aCarData", "aHelm", "aHelm2"]) carGeo.setAttribute(nombre, geo.attributes[nombre]);
      carrocerias.geometry = carGeo;
      geo.dispose();
    }
    if (wheelGeo) { llantasEstaticas(wheelGeo, equipos); ruedas.geometry.dispose(); ruedas.geometry = wheelGeo; }
  });
  return { mallas, dispose() {
    vivo = false;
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
  const pie = postura === "de_pie";
  const esfera = (x, y, z) => new THREE.SphereGeometry(1, 10, 7).scale(x, y, z);
  const miembro = (a, b, radio, color, piezas) => {
    const inicio = new THREE.Vector3(...a);
    const dir = new THREE.Vector3(...b).sub(inicio);
    const g = new THREE.CapsuleGeometry(radio, dir.length(), 2, 7);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
    piezas.push(pieza(g, color, ...inicio.lerp(new THREE.Vector3(...b), .5).toArray()));
  };
  const y = pie ? 1.63 : 1.21;
  const z = pie ? .035 : .15;
  ropa.push(pieza(new THREE.CapsuleGeometry(.195, .26, 3, 10).scale(1.09, 1, .68),
    0xffffff, 0, y - .43, z - .05, pie ? .07 : .34));
  resto.push(pieza(esfera(.108, .146, .12), PIEL, 0, y, z, .28));
  resto.push(pieza(esfera(.119, .091, .124), NE, 0, y + .074, z - .017));
  ropa.push(pieza(B(.18, .016, .108), 0xffffff, 0, y + .062, z + .119, .28));
  for (const lado of [-1, 1]) {
    const x = .105 * lado;
    resto.push(pieza(esfera(.037, .069, .058), OSC, lado * .114, y, z));
    const rodilla = pie ? [x, .48, .02] : lado < 0 ? [x, .096, .075] : [x, .48, .45];
    const tobillo = pie ? [x, .105, x * .58] : lado < 0 ? [x, .095, -.32] : [x, .105, .425];
    miembro([x, pie ? .91 : .56, pie ? -.03 : .01], rodilla, .098, OSC, resto);
    miembro(rodilla, tobillo, .079, OSC, resto);
    resto.push(pieza(esfera(.088, .065, .154), NE, x, .065, tobillo[2] + .04));
    const codo = [lado * .231, y - .54, z + .085];
    const mano = [lado * (pie ? .138 : .068), pie ? 1.13 : .476, pie ? .35 : .41];
    miembro([lado * .181, y - .24, z], codo, .071, 0xffffff, ropa);
    miembro(codo, mano, .055, 0xffffff, ropa);
    resto.push(pieza(esfera(.053, .049, .072), NE, ...mano));
  }
  if (pie) {
    resto.push(pieza(B(.305, .205, .022), NE, 0, 1.145, .35, 1));
    resto.push(pieza(B(.273, .175, .006), 0x4583a6, 0, 1.158, .342, 1));
  } else {
    resto.push(pieza(B(.116, .114, .235), OSC, 0, .466, .46));
    resto.push(pieza(B(.065, .17, .071), NE, 0, .383, .408));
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
        color: equipacionDe(c.equipo?.id, c.color, c.equipo?.color2, c.equipo?.nombre).ropa.base,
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

  // Los del jugador, con el modelo fino: es el garaje que más se mira de cerca.
  const elevados = coches.map(c => ({ ...c, pos: { ...c.pos, y: c.pos.y + .032 } }));
  const parques = [];
  for (const propio of [false, true]) {
    const lista = elevados.filter(c => !!c.esJugador === propio);
    if (!lista.length) continue;
    const parque = monoplazasEstaticos(lista, propio);
    parques.push(parque);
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
  // Una sola actualización por fotograma. La flexión empieza en la cadera
  // y conserva el contacto de botas y rodillas con el suelo.
  const reloj = { value: 0 };
  for (const material of [mat, matRopa]) {
    material.onBeforeCompile = shader => {
      shader.uniforms.uTrabajo = reloj;
      shader.vertexShader = "attribute vec3 aTrabajo; uniform float uTrabajo;\n" +
        shader.vertexShader.replace("#include <begin_vertex>", `
          #include <begin_vertex>
          float fase = uTrabajo * aTrabajo.y + aTrabajo.z;
          float altura = position.y - aTrabajo.x;
          float pie = step(.8, aTrabajo.x);
          float accion = smoothstep(-.15,.85,sin(fase));
          float giro = smoothstep(-.06,.14,altura) * mix(.14*accion,.04+.037*sin(fase),pie);
          transformed.yz = mat2(cos(giro),sin(giro),-sin(giro),cos(giro)) *
            vec2(altura, position.z) + vec2(aTrabajo.x,0.);
          float mirar = pie * smoothstep(.49,.65,altura) * .46 * accion;
          transformed.xz = mat2(cos(mirar),-sin(mirar),sin(mirar),cos(mirar)) * transformed.xz;
        `);
    };
  }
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
      const trabajo = new THREE.InstancedBufferAttribute(new Float32Array(lista.length * 3), 3);
      lista.forEach((m, i) => {
        trabajo.setXYZ(i, postura === "de_pie" ? .92 : .55, m.ritmo, m.fase);
        d.position.set(m.x, 0, m.z);
        d.rotation.set(0, m.rotY, 0);
        d.updateMatrix();
        inst.setMatrixAt(i, d.matrix);
      });
      geo.setAttribute("aTrabajo", trabajo);
      inst.computeBoundingSphere();
      inst.boundingSphere.radius += .18;
    }
  }

  const fijarSombras = (on: boolean) => {
    for (const i of conSombra) i.castShadow = on;
  };
  fijarSombras(sombras);


  return {
    grupo,
    actualizar(t) {
      reloj.value = t;
    },
    fijarSombras,
    dispose() {
      for (const m of grupo.children) if (m.name.startsWith("mecanicos_")) m.dispose();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const p of parques) p.dispose();
      contacto?.dispose();
    },
  };
}
