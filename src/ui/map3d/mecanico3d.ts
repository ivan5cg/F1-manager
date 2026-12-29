// @ts-nocheck
// Geometría anatómica y articulación en GPU de los mecánicos de boxes, pistola neumática y semáforo de salida del pit-lane.
// Todo instanciado en una sola llamada de dibujo para mantener el rendimiento en móvil.
import * as THREE from "three";
import type { Mecanico } from "./parada";

// Índices de hueso (aBone):
// 0: torso/pelvis, 1: cabeza/casco, 2: brazo izq, 3: antebrazo izq, 4: brazo der, 5: antebrazo der,
// 6: muslo izq, 7: pierna izq, 8: muslo der, 9: pierna der., 10 y 11: botas.
interface Parte { g: THREE.BufferGeometry; col: [number, number, number]; hueso: number }

function juntarPartes(partes: Parte[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], bon: number[] = [];
  for (const p of partes) {
    const g = p.g.index ? p.g.toNonIndexed() : p.g;
    if (!g.attributes.normal) g.computeVertexNormals();
    const P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i));
      nor.push(N.getX(i), N.getY(i), N.getZ(i));
      col.push(p.col[0], p.col[1], p.col[2]);
      bon.push(p.hueso);
    }
    p.g.dispose();
    if (g !== p.g) g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  out.setAttribute("aBone", new THREE.Float32BufferAttribute(bon, 1));
  return out;
}

/**
 * Mecánico de F1 esculpido con proporciones humanas de bajo coste, mirando hacia +x:
 * r = color principal del equipo (mono ignífugo), b = segundo color (casco, hombreras, franjas), g = gris oscuro fijo (visera, botas, guantes, cinturón).
 */
export function crearGeometriaMecanico(): THREE.BufferGeometry {
  const T1: [number, number, number] = [1, 0, 0];
  const T2: [number, number, number] = [0, 0, 1];
  const BLK: [number, number, number] = [0, 0.06, 0];
  const VIS: [number, number, number] = [0, 0.025, 0];
  const GRY: [number, number, number] = [0, 0.16, 0];
  const p: Parte[] = [];
  const add = (g: THREE.BufferGeometry, col: [number, number, number], hueso: number) => p.push({ g, col, hueso });

  // Pelvis y cintura
  add(new THREE.CylinderGeometry(0.145, 0.155, 0.2, 8).scale(0.85, 1, 1.18).translate(0, 0.94, 0), T1, 0);
  add(new THREE.CylinderGeometry(0.152, 0.152, 0.055, 8).scale(0.88, 1, 1.2).translate(0, 1.03, 0), BLK, 0); // cinturón
  // Torso atlético (pecho más ancho que cintura)
  add(new THREE.CylinderGeometry(0.185, 0.142, 0.44, 8).scale(0.78, 1, 1.18).translate(0.01, 1.25, 0), T1, 0);
  // Hombreras y cuello ignífugo (segundo color)
  add(new THREE.CylinderGeometry(0.165, 0.19, 0.1, 8).scale(0.76, 1, 1.24).translate(0.01, 1.47, 0), T2, 0);
  add(new THREE.CylinderGeometry(0.068, 0.085, 0.09, 8).translate(0.01, 1.54, 0), BLK, 0);
  // Protector dorsal / petaca de radio en la espalda
  add(new THREE.BoxGeometry(0.06, 0.2, 0.16).translate(-0.13, 1.32, 0), GRY, 0);

  // Cabeza: casco integral de mecánico F1 + mentonera + visera curva oscura + auriculares
  add(new THREE.SphereGeometry(0.135, 10, 6).scale(1.08, 1.04, 0.96).translate(0.02, 1.69, 0), T2, 1);
  add(new THREE.CylinderGeometry(0.115, 0.125, 0.09, 8).scale(1.12, 1, 0.94).translate(0.045, 1.63, 0), T2, 1); // mentonera
  add(new THREE.CylinderGeometry(0.146, 0.146, 0.066, 10, 1, false, -Math.PI * 0.34, Math.PI * 0.68).rotateY(Math.PI / 2).translate(0.032, 1.7, 0), VIS, 1);
  for (const s of [1, -1]) add(new THREE.CylinderGeometry(0.042, 0.042, 0.035, 6).rotateX(Math.PI / 2).translate(0.01, 1.67, s * 0.135), BLK, 1);

  // Reflejo en la visera y ventilación de la mentonera.
  add(new THREE.CylinderGeometry(0.148, 0.148, 0.008, 6, 1, true, -0.85, 1.26).rotateY(Math.PI / 2).translate(0.032, 1.722, 0), [0, 0.45, 0], 1);
  add(new THREE.BoxGeometry(0.018, 0.023, 0.086).translate(0.176, 1.621, 0), BLK, 1);

  // Banda superior del visor y cierre del mono
  add(new THREE.CylinderGeometry(0.147, 0.147, 0.014, 10, 1, true, -1.08, 2.16).rotateY(Math.PI / 2).translate(0.032, 1.74, 0), T1, 1);
  add(new THREE.BoxGeometry(0.014, 0.36, 0.016).rotateZ(-0.075).translate(0.137, 1.25, 0), BLK, 0);

  // Ribetes en V sobre el pecho, siguiendo la curvatura del mono.
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.009, 0.026, 0.195).rotateX(-s * 0.21).rotateY(-s * 0.27).translate(0.127, 1.365, s * 0.094), T2, 0);
  }

  // Brazos: hombro en y=1.44, codo en y=1.16, mano en y=0.90
  for (const [s, hUp, hLo] of [[1, 2, 3], [-1, 4, 5]] as const) {
    const z = s * 0.245;
    add(new THREE.SphereGeometry(0.076, 6, 4).translate(0.01, 1.44, z), T2, hUp);
    add(new THREE.CylinderGeometry(0.071, 0.054, 0.28, 7, 1, true).translate(0.02, 1.3, z), T1, hUp);
    // Las mangas abiertas terminan dentro del hombro, la codera y el puño.
    add(new THREE.SphereGeometry(0.057, 6, 4).translate(0.02, 1.16, z), T1, hLo);
    add(new THREE.CylinderGeometry(0.056, 0.042, 0.25, 7, 1, true).translate(0.03, 1.04, z), T1, hLo);
    // Puño de contraste y guante ignífugo
    add(new THREE.CylinderGeometry(0.048, 0.047, 0.045, 7).translate(0.03, 0.95, z), T2, hLo);
    add(new THREE.SphereGeometry(0.048, 6, 5).scale(1.12, 1.42, 0.88).translate(0.04, 0.89, z), BLK, hLo);
  }

  // Piernas: cadera en y=0.90, rodilla en y=0.49, tobillo en y=0.10
  for (const [s, hUp, hLo] of [[1, 6, 7], [-1, 8, 9]] as const) {
    const z = s * 0.105;
    add(new THREE.CylinderGeometry(0.088, 0.072, 0.42, 7).translate(0, 0.7, z), T1, hUp);
    add(new THREE.BoxGeometry(0.04, 0.34, 0.025).translate(0, 0.7, z + s * 0.075), T2, hUp); // franja lateral
    add(new THREE.SphereGeometry(0.074, 6, 4).translate(0.01, 0.49, z), GRY, hLo); // rodillera
    add(new THREE.CylinderGeometry(0.066, 0.052, 0.39, 7).translate(0, 0.29, z), T1, hLo);
    // Bota de competición
    add(new THREE.BoxGeometry(0.24, 0.095, 0.115).translate(0.055, 0.048, z), BLK, s > 0 ? 10 : 11);
  }

  return juntarPartes(p);
}

/** Pistola neumática de F1 (en ejes del mecánico agachado): cuerpo, empuñadura, boquilla y toma de aire. */
export function crearGeometriaPistola(): THREE.BufferGeometry {
  const p: Parte[] = [];
  const K: [number, number, number] = [0.08, 0.08, 0.09];
  const M: [number, number, number] = [0.55, 0.58, 0.62];
  const R: [number, number, number] = [0.85, 0.14, 0.1];
  p.push({ g: new THREE.CylinderGeometry(0.055, 0.062, 0.34, 8).rotateZ(Math.PI / 2).translate(0.46, 0.66, 0), col: K, hueso: 0 });
  p.push({ g: new THREE.CylinderGeometry(0.032, 0.042, 0.14, 8).rotateZ(Math.PI / 2).translate(0.68, 0.66, 0), col: M, hueso: 0 });
  p.push({ g: new THREE.BoxGeometry(0.08, 0.16, 0.06).rotateZ(0.25).translate(0.38, 0.55, 0), col: R, hueso: 0 });
  p.push({ g: new THREE.BoxGeometry(0.14, 0.04, 0.16).translate(0.42, 0.72, 0), col: R, hueso: 0 });
  return juntarPartes(p);
}

// Variación estable por coche y puesto, independiente del orden de dibujo y de la cámara.
// Mantener la longitud de los brazos en el eje de trabajo y la suela a ras de suelo.
const tallas = [
  [1, 0.96, 1.06], [1, 1.035, 0.96], [1, 0.99, 0.93],
  [1, 1.015, 1.08], [1, 0.975, 0.98], [1, 1.045, 1.03], [1, 1, 1],
].map(([x, y, z]) => new THREE.Vector3(x, y, z));
export function tallaMecanico(coche: number, puesto: number) {
  return tallas[(coche * 3 + puesto) % tallas.length];
}

// Cuerpo y sombras comparten los ángulos y la altura de apoyo de cada pierna.
const POSE_MECANICO = `
  float pose = aPose.x;
  float ph = aPose.y;
  float act = aPose.z;
  float lean = aPose.w;

  float torsoPitch = 0.0;
  float headPitch = 0.0, headYaw = 0.0;
  float lArm = 0.0, lFore = 0.0, lArmOut = 0.0;
  float rArm = 0.0, rFore = 0.0, rArmOut = 0.0;
  float lThigh = 0.0, lKnee = 0.0;
  float rThigh = 0.0, rKnee = 0.0;
  float vib = 0.0;

  if (pose < 0.5) {
    // 0: Parado / spotter (al dar paso, levanta el brazo derecho)
    torsoPitch = -0.04 + 0.012 * sin(ph * 0.21);
    // Mira hacia el carril, vuelve al coche y al dar paso fija la mirada.
    float espera = 1.0 - act;
    headYaw = 0.48 * espera * smoothstep(0.35, 0.92, sin(ph * 0.49));
    headPitch = -0.08 * act - 0.10 * espera * sin(ph * 0.31);
    lThigh = 0.09; lKnee = -0.12;
    rThigh = -0.04; rKnee = -0.06;
    lArm = -0.12;
    lFore = 0.36 + 0.06 * sin(ph * 0.4);
    rArm = mix(0.12, 2.35, act);
    rFore = 0.12 + 0.35 * sin(act * 3.14159);
  } else if (pose < 1.5) {
    // 1: Corriendo / trotando con zancada real
    float st = sin(ph), ct = cos(ph);
    float k = clamp(lean, 0.35, 1.0);
    torsoPitch = -0.22 * k;
    headPitch = 0.15 * k;
    lThigh = st * 0.62 * k;
    lKnee = -max(0.0, ct) * 0.75 * k;
    rThigh = -st * 0.62 * k;
    rKnee = -max(0.0, -ct) * 0.75 * k;
    lArm = -st * 0.58 * k;
    lFore = 0.44 + 0.51 * k + 0.12 * st;
    rArm = st * 0.58 * k;
    rFore = 0.44 + 0.51 * k - 0.12 * st;
  } else if (pose < 2.5) {
    // 2: Pistola agachado (rodilla flexionada, torso inclinado, brazos al frente con vibración de impacto)
    float listo = max(0.0, -act);
    torsoPitch = -0.81 * lean;
    headPitch = 0.37 * lean + 0.24 * listo;
    lThigh = 1.545 * lean; lKnee = -1.60 * lean;
    rThigh = 0.39 * lean; rKnee = -1.93 * lean;
    // Ambas manos convergen en la herramienta. La izquierda sostiene al dar el visto bueno.
    lArm = 0.35 * lean; lFore = 1.015 * lean; lArmOut = 0.595 * lean;
    rArm = mix(0.49 * lean, 3.04, listo);
    rFore = mix(0.28 * lean, 0.18, listo);
    rArmOut = mix(-0.66 * lean, 0.35, listo);
    vib = sin(ph * 6.0) * 0.006 * max(0.0, act);
  } else if (pose < 3.5) {
    // 3: el peso pasa a la pierna adelantada al bajar el neumático.
    float paso = sin(ph) * max(0.0, lean) * 0.42;
    float baja = max(0.0, -lean);
    torsoPitch = -0.12 - 0.24 * act - 0.28 * baja;
    headPitch = 0.13 + 0.19 * baja;
    lThigh = 0.23 + 0.36 * act + 0.49 * baja + paso;
    rThigh = 0.17 + 0.28 * act + 0.36 * baja - paso;
    lKnee = -0.42 - 0.62 * act - 0.53 * baja;
    rKnee = -0.38 - 0.61 * act - 0.59 * baja;
    lArm = 0.16 + 0.24 * act + 0.38 * baja;
    rArm = lArm;
    lFore = 0.2 + 0.29 * act; rFore = lFore;
    lArmOut = -0.17 * act; rArmOut = -lArmOut;
  } else if (pose < 4.5) {
    // 4: Operador de gato (baja el cuerpo y brazos al hacer palanca)
    torsoPitch = -0.18 - 0.32 * act;
    headPitch = 0.18 + 0.2 * act;
    lThigh = 0.22 + 0.32 * act; lKnee = -0.35 - 0.45 * act;
    rThigh = -0.12; rKnee = -0.25 - 0.25 * act;
    lArm = 0.95 - 0.35 * act; lFore = 0.3; lArmOut = 0.32;
    rArm = 0.95 - 0.35 * act; rFore = 0.3; rArmOut = -0.32;
  } else if (pose < 5.5) {
    // 5: Estabilizador lateral / cambio de morro (brazos extendidos sujetando el coche)
    torsoPitch = -0.22 - 0.24 * act;
    headPitch = 0.18;
    lThigh = 0.25 * act; lKnee = -0.42 * act;
    rThigh = 0.15 * act; rKnee = -0.30 * act;
    lArm = 0.45 + 0.95 * act; lFore = 0.18;
    rArm = 0.45 + 0.95 * act; rFore = 0.18;
  } else if (pose < 6.5) {
    // 6: Empujador de garaje (inclinado hacia delante, manos sobre el coche, paso sincronizado)
    // Primero buscan el apoyo con las manos. Las piernas arrancan al moverse el coche.
    float marcha = smoothstep(0.5, 1.0, act);
    float st = sin(ph) * marcha;
    float ct = cos(ph) * marcha;
    float apoyo = smoothstep(0.0, 0.6, act);
    torsoPitch = -0.19 - 0.26 * apoyo - 0.025 * ct * st;
    headPitch = 0.11 + 0.12 * apoyo;
    headYaw = 0.15 * sin(ph * 0.36) * (1.0 - marcha);
    lThigh = st * 0.46 + 0.12; lKnee = -max(0.0, ct) * 0.55 - 0.15;
    rThigh = -st * 0.46 + 0.12; rKnee = -max(0.0, -ct) * 0.55 - 0.15;
    lArm = 0.71 + 0.67 * apoyo - 0.055 * st; lArmOut = -0.08;
    rArm = 0.71 + 0.67 * apoyo + 0.055 * st; rArmOut = 0.08;
    lFore = 0.54 - 0.36 * apoyo + 0.10 * st;
    rFore = 0.54 - 0.36 * apoyo - 0.10 * st;
    // El guía mira al piloto y marca el retroceso con la mano derecha.
    if (lean > 0.5) {
      torsoPitch = -0.09;
      headPitch = -0.07;
      lArm = 0.05;
      lFore = 0.42;
      rArm = 1.12;
      rFore = 1.25 + 0.42 * sin(ph) * act;
      rArmOut = -0.32;
    }
  } else {
    // 7: intervención en pista. El paso depende del camino recorrido y se apaga al llegar.
    float paso = 0.39 * sin(ph) * act;
    float revisar = max(0.0, lean);
    float avisar = max(0.0, -lean);
    lThigh = paso + 0.34 * revisar;
    rThigh = -paso + 0.12 * revisar;
    lKnee = -0.46 * max(0.0, cos(ph)) * act - 0.56 * revisar;
    rKnee = -0.46 * max(0.0, -cos(ph)) * act - 0.28 * revisar;
    torsoPitch = -0.04 - 0.10 * act - 0.42 * revisar;
    headPitch = 0.07 * act + 0.16 * revisar;
    lArm = 0.09 - 0.84 * paso + 0.35 * revisar;
    rArm = 0.09 + 0.84 * paso + 0.28 * revisar + 2.20 * avisar;
    lFore = 0.20 + 0.30 * revisar;
    rFore = 0.19 + 0.44 * revisar + 0.27 * avisar;
    rArmOut = -0.26 * avisar;
  }

  // Altura de la cadera según la pierna de apoyo. Las botas compensan el ángulo de la tibia.
  float apoyoL = 0.41 * cos(lThigh) + 0.39 * cos(lThigh + lKnee);
  float apoyoR = 0.41 * cos(rThigh) + 0.39 * cos(rThigh + rKnee);
  float hipY = max(apoyoL, apoyoR) - 0.8;
`;

/** Dos manchas por instancia. En las herramientas, la segunda cubre el mango. */
export function crearContactosBoxes(capacidad: number) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute([
    -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1,
    -1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1,
  ], 3));
  geo.setIndex([0, 2, 1, 0, 3, 2, 4, 6, 5, 4, 7, 6]);
  const poses = new THREE.InstancedBufferAttribute(new Float32Array(capacidad * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("aPose", poses);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -0.26, polygonOffsetUnits: -10,
    vertexShader: `
      attribute vec4 aPose;
      varying vec2 disco;
      varying float fuerza;
      void main() {
        disco = position.xy;
        float lado = position.z;
        bool izq = lado > 0.0;
        vec2 centro, radio;
        if (aPose.x >= 0.0) {
          ${POSE_MECANICO}
          float muslo = izq ? lThigh : rThigh;
          float rodilla = izq ? lKnee : rKnee;
          float altura = max(apoyoL, apoyoR) - (izq ? apoyoL : apoyoR);
          centro = vec2(0.055 + 0.41 * sin(muslo) + 0.39 * sin(muslo + rodilla), 0.105 * lado);
          radio = vec2(0.26, 0.145) + min(altura, 0.16) * 0.55;
          fuerza = 0.64 * (1.0 - smoothstep(0.0, 0.25, altura));
        } else if (aPose.x == -1.0) {
          // Pistola en el marco del operario. Se difumina al levantarla.
          centro = vec2(izq ? 0.33 : 0.52, 0.0);
          radio = vec2(izq ? 0.28 : 0.19, 0.15) + 0.10 * aPose.y;
          fuerza = (izq ? 0.30 : 0.16) * (1.0 - smoothstep(0.36, 0.95, aPose.y));
        } else {
          centro = vec2(izq ? 0.05 : 0.59, 0.0);
          radio = izq ? vec2(0.33, 0.41) : vec2(0.74, 0.18);
          fuerza = izq ? 0.71 : 0.23;
        }
        vec2 suelo = centro + radio * disco;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(suelo.x, 0.012, suelo.y, 1.0);
      }`,
    fragmentShader: `
      varying vec2 disco;
      varying float fuerza;
      void main() {
        float borde = max(0.0, 1.0 - dot(disco, disco));
        gl_FragColor = vec4(0.0, 0.0, 0.0, fuerza * borde * borde);
      }`,
  });
  const malla = new THREE.InstancedMesh(geo, mat, capacidad);
  malla.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  malla.count = 0;
  malla.renderOrder = 6;
  malla.frustumCulled = false;
  return malla;
}

/** Las herramientas ocupan las primeras posiciones. A continuación van las poses visibles. */
export function completarContactosBoxes(sombras: THREE.InstancedMesh, equipo: THREE.InstancedMesh) {
  const poses = sombras.geometry.attributes.aPose;
  const n = equipo.count;
  if (n) {
    sombras.instanceMatrix.array.set(equipo.instanceMatrix.array.subarray(0, n * 16), sombras.count * 16);
    poses.array.set(equipo.geometry.attributes.aPose.array.subarray(0, n * 4), sombras.count * 4);
    sombras.count += n;
  }
  sombras.visible = sombras.count > 0;
  if (!sombras.visible) return;
  for (const atributo of [sombras.instanceMatrix, poses]) {
    atributo.clearUpdateRanges();
    atributo.addUpdateRange(0, sombras.count * atributo.itemSize);
    atributo.needsUpdate = true;
  }
}

/**
 * Material PBR de los mecánicos con articulación esquelética en el vertex shader (12 huesos) y doble color de equipo.
 * Atributos por instancia: `instanceColor` (color 1), `aCrew2` (color 2), `aPose` = (poseId, fase, accion, lean).
 */
export function crearMaterialMecanico(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.06 });
  mat.userData.uWet = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWet = mat.userData.uWet;
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute float aBone;
varying vec4 vMono;
attribute vec3 aCrew2;
attribute vec4 aPose;
vec3 rotZAt(vec3 p, vec3 piv, float a) {
  float c = cos(a), s = sin(a);
  vec2 d = p.xy - piv.xy;
  return vec3(piv.x + d.x * c - d.y * s, piv.y + d.x * s + d.y * c, p.z);
}
vec3 rotXAt(vec3 p, vec3 piv, float a) {
  float c = cos(a), s = sin(a);
  vec2 d = p.yz - piv.yz;
  return vec3(p.x, piv.y + d.x * c - d.y * s, piv.z + d.x * s + d.y * c);
}
vec3 rotYAt(vec3 p, vec3 piv, float a) {
  float c = cos(a), s = sin(a);
  vec2 d = p.xz - piv.xz;
  return vec3(piv.x + d.x * c + d.y * s, p.y, piv.z - d.x * s + d.y * c);
}`
      )
      .replace(
        "#include <color_vertex>",
        `vColor = vec4(instanceColor.rgb * pow(color.r, 2.2) + aCrew2 * pow(color.b, 2.2) + vec3(pow(color.g, 2.2)), 1.0);`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
{
  float b = aBone;
  vMono = vec4(position, color.r * (1.0 - step(9.5, b)));
  ${POSE_MECANICO}
  if (b > 9.5) {
    bool izq = b < 10.5;
    float tobillo = izq ? lThigh + lKnee : rThigh + rKnee;
    transformed = rotZAt(transformed, vec3(0.0, 0.10, 0.0), -tobillo);
    b = izq ? 7.0 : 9.0;
  }
  // Articulación jerárquica de extremidades y torso
  if (b > 5.5 && b < 7.5) {
    // Pierna izquierda
    if (b > 6.5) transformed = rotZAt(transformed, vec3(0.0, 0.49, 0.105), lKnee);
    transformed = rotZAt(transformed, vec3(0.0, 0.90, 0.105), lThigh);
  } else if (b > 7.5) {
    // Pierna derecha
    if (b > 8.5) transformed = rotZAt(transformed, vec3(0.0, 0.49, -0.105), rKnee);
    transformed = rotZAt(transformed, vec3(0.0, 0.90, -0.105), rThigh);
  } else {
    // Brazos y cabeza respecto a hombros/cuello, luego torso desde la pelvis
    if (b > 1.5 && b < 3.5) {
      if (b > 2.5) transformed = rotZAt(transformed, vec3(0.02, 1.16, 0.245), lFore);
      transformed = rotZAt(transformed, vec3(0.01, 1.44, 0.245), lArm);
      transformed = rotYAt(transformed, vec3(0.01, 1.44, 0.245), lArmOut);
      transformed.x += vib;
    } else if (b > 3.5 && b < 5.5) {
      if (b > 4.5) transformed = rotZAt(transformed, vec3(0.02, 1.16, -0.245), rFore);
      transformed = rotZAt(transformed, vec3(0.01, 1.44, -0.245), rArm);
      transformed = rotYAt(transformed, vec3(0.01, 1.44, -0.245), rArmOut);
      transformed.x += vib;
    } else if (b > 0.5 && b < 1.5) {
      transformed = rotYAt(transformed, vec3(0.01, 1.56, 0.0), headYaw);
      transformed = rotZAt(transformed, vec3(0.01, 1.56, 0.0), headPitch);
    }
    transformed = rotZAt(transformed, vec3(0.0, 0.94, 0.0), torsoPitch);
  }
  transformed.y += hipY;
}`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uWet; varying vec4 vMono;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        // Pliegues en la cintura, codos y rodillas, en coordenadas del tejido sin articular.
        float pixelMono = length(fwidth(vMono.xyz));
        float cercaMono = vMono.w * (1.0 - smoothstep(0.007, 0.025, pixelMono));
        if (cercaMono > 0.0) {
          float y = vMono.y, z = abs(vMono.z);
          float articulacion = min(abs(y - 0.49), abs(y - (z > 0.19 ? 1.16 : 1.08)));
          float doblez = 1.0 - smoothstep(0.025, 0.135, articulacion);
          float onda = sin(114.0 * y + 24.0 * z + 1.8 * sin(28.0 * vMono.x + y * 42.0));
          float costura = 1.0 - smoothstep(0.002, 0.005 + pixelMono, abs(vMono.x + 0.013));
          diffuseColor.rgb *= 1.0 + cercaMono * (doblez * (0.18 * onda - 0.08) - 0.30 * costura);
        }`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.26, clamp(uWet, 0.0, 1.0));");
  };
  mat.customProgramCacheKey = () => "crew-articulado-v5";
  return mat;
}

/** Convierte un Mecanico de parada.ts en los 4 parámetros de `aPose` del shader: [poseId, fase, accion, lean]. */
export function poseDeMecanico(m: Mecanico): [number, number, number, number] {
  const portador = m.rol === "vieja" || m.rol === "nueva";
  if (m.corre && (!portador || !m.accion)) return [1, m.fase, 1, Math.min(1, m.v / 3.8)];
  if (portador) {
    // El cuarto canal distingue transporte (positivo) de flexión junto al buje (negativo).
    return [3, m.fase, m.accion, m.flexion ? -m.flexion : Math.min(1, m.v / 3.5)];
  }
  switch (m.rol) {
    case "pistola": return m.agachado ? [2, m.fase, m.accion, m.flexion ?? 1] : [0, m.fase, 0, 0];
    case "gato_del":
    case "gato_tras": return [4, m.fase, m.accion, 0];
    case "estabilizador":
    case "morro": return [5, m.fase, m.accion, 0];
    case "empujador": return [6, m.fase, m.accion, 0];
    case "guia": return [6, m.fase, m.accion, 1];
    case "spotter":
    default: return [0, m.fase, m.accion, 0];
  }
}

/**
 * Pórtico en voladizo del semáforo de salida del pit-lane (en x = 0, el coche viene desde x < 0 hacia x > 0).
 * Poste en el lado interior (z = 2.6), brazo sobre el carril y carcasa con 3 ópticas (roja, verde, azul) + viseras.
 */
export function crearGeometriaSemaforoSalida(): THREE.BufferGeometry {
  const p: Parte[] = [];
  const D: [number, number, number] = [0.16, 0.17, 0.19];
  const K: [number, number, number] = [0.04, 0.04, 0.05];
  const Y: [number, number, number] = [0.82, 0.64, 0.08];
  // Base y mástil
  p.push({ g: new THREE.BoxGeometry(0.55, 0.14, 0.55).translate(0, 0.07, 2.7), col: Y, hueso: 0 });
  p.push({ g: new THREE.CylinderGeometry(0.11, 0.13, 4.4, 8).translate(0, 2.2, 2.7), col: D, hueso: 0 });
  // Protector de impacto y dos bandas reflectantes a la altura de los pilotos.
  p.push({ g: new THREE.CylinderGeometry(.19, .19, 1, 8).translate(0, .64, 2.7), col: K, hueso: 0 });
  for (const y of [.38, .92]) p.push({ g: new THREE.CylinderGeometry(.195, .195, .16, 8).translate(0, y, 2.7), col: Y, hueso: 0 });
  // Brazo en voladizo + tirante diagonal
  p.push({ g: new THREE.BoxGeometry(0.18, 0.18, 3.1).translate(0, 4.3, 1.25), col: D, hueso: 0 });
  p.push({ g: new THREE.BoxGeometry(0.1, 0.1, 1.55).rotateX(0.65).translate(0, 3.85, 2.15), col: D, hueso: 0 });
  // Carcasa vertical del semáforo (3 ópticas mirando hacia -x, de donde llegan los coches)
  p.push({ g: new THREE.BoxGeometry(0.32, 1.28, 0.46).translate(0, 3.56, 0), col: K, hueso: 0 });
  p.push({ g: new THREE.BoxGeometry(0.08, 0.14, 0.08).translate(0, 4.22, 0), col: D, hueso: 0 });
  // Tres viseras inclinadas hacia los pilotos que esperan en la cola
  for (const y of [3.94, 3.56, 3.18]) {
    p.push({ g: new THREE.CylinderGeometry(.168, .18, .04, 12).rotateZ(Math.PI / 2).translate(-.18, y, 0), col: D, hueso: 0 });
    p.push({ g: new THREE.BoxGeometry(0.26, 0.035, 0.42).rotateZ(-0.28).translate(-0.26, y + 0.16, 0), col: K, hueso: 0 });
  }
  return juntarPartes(p);
}

/** Las tres lentes del semáforo de salida del pit-lane (0 = roja, 1 = verde, 2 = azul), mirando hacia -x. */
export function crearGeometriaLucesSalida(): THREE.BufferGeometry {
  const P: number[] = [], UV: number[] = [], L: number[] = [];
  [3.94, 3.56, 3.18].forEach((y, k) => {
    const r = 0.24;
    for (const [z, yy, u, v] of [
      [-r, y - r, 0, 0], [r, y - r, 1, 0], [r, y + r, 1, 1],
      [-r, y - r, 0, 0], [r, y + r, 1, 1], [-r, y + r, 0, 1],
    ]) {
      P.push(-0.205, yy, z); UV.push(u, v); L.push(k);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2));
  g.setAttribute("aLens", new THREE.Float32BufferAttribute(L, 1));
  return g;
}

/** Material aditivo con halo luminoso para el semáforo de salida del pit-lane: uEstado = (rojo, verde, azul). */
export function crearMaterialLucesSalida(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uEstado: { value: new THREE.Vector3(0, 1, 0) } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    side: THREE.DoubleSide,
    vertexShader: `
      attribute float aLens;
      varying float vLens;
      varying vec2 vQ;
      void main() {
        vLens = aLens;
        vQ = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uEstado;
      varying float vLens;
      varying vec2 vQ;
      void main() {
        float d = length(vQ);
        if (d > 1.0) discard;
        vec3 hue = vLens < 0.5 ? vec3(1.0, 0.06, 0.02) : vLens < 1.5 ? vec3(0.025, 1.0, 0.065) : vec3(0.12, 0.55, 1.0);
        float on = vLens < 0.5 ? uEstado.x : vLens < 1.5 ? uEstado.y : uEstado.z;
        float core = 1.0 - smoothstep(0.51, 0.58, d);
        float detalle = 1.0 - smoothstep(.014,.055,fwidth(d));
        vec2 celda = fract(vQ * 6.5 + .5) - .5;
        core *= mix(1.,1. - .43 * smoothstep(.28,.49,length(celda)),detalle);
        float halo = exp(-d * d * 5.2) * (1.0 - core);
        vec3 col = hue * (core * (0.07 + on * 3.4) + halo * 1.05 * on);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

/** Textura circular de señal FIA de límite de velocidad («60» / «80») o fin de límite (barras diagonales). */
function texturaSenalPit(kmh: number | null): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const g = cv.getContext("2d")!;
  g.clearRect(0, 0, 128, 128);
  g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2);
  g.fillStyle = "#f4f6f8"; g.fill();
  if (kmh !== null) {
    g.lineWidth = 14; g.strokeStyle = "#d92222"; g.stroke();
    g.fillStyle = "#111318";
    g.font = "900 61px sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(String(kmh), 64, 68);
  } else {
    g.lineWidth = 8; g.strokeStyle = "#22262e"; g.stroke();
    g.save();
    g.beginPath(); g.arc(64, 64, 54, 0, Math.PI * 2); g.clip();
    g.strokeStyle = "#15181e"; g.lineWidth = 9;
    for (const off of [-14, 0, 14]) {
      g.beginPath(); g.moveTo(12 + off, 116 + off); g.lineTo(116 + off, 12 + off); g.stroke();
    }
    g.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Señal física de límite de velocidad de boxes (entrada: `kmh`, salida: `null` = fin de límite), mirando hacia -x. */
export function crearSenalPit(kmh: number | null): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const postGeo = new THREE.CylinderGeometry(0.055, 0.065, 2.28, 7).translate(.068, 1.14, 0);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x3a3f48, roughness: 0.55, metalness: 0.45 });
  const discGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.04, 18).rotateZ(Math.PI / 2).translate(0, 2.25, 0);
  const faceGeo = new THREE.CircleGeometry(0.45, 20).rotateY(-Math.PI / 2).translate(-0.025, 2.25, 0);
  const tex = texturaSenalPit(kmh);
  const faceMat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0x929292, roughness: 0.45, metalness: 0.05 });
  const post = new THREE.Mesh(postGeo, postMat);
  const disc = new THREE.Mesh(discGeo, postMat);
  const face = new THREE.Mesh(faceGeo, faceMat);
  post.castShadow = disc.castShadow = true;
  post.frustumCulled = disc.frustumCulled = face.frustumCulled = false;
  group.add(post, disc, face);
  return {
    group,
    dispose: () => { postGeo.dispose(); postMat.dispose(); discGeo.dispose(); faceGeo.dispose(); faceMat.dispose(); tex.dispose(); },
  };
}

/** Carrito de neumáticos con mantas térmicas para las dobles paradas (double stack), en ejes del cajón. */
export function crearGeometriaCarrito(): THREE.BufferGeometry {
  const p: Parte[] = [];
  const D: [number, number, number] = [0.14, 0.15, 0.17];
  const K: [number, number, number] = [0.05, 0.05, 0.06];
  const T1: [number, number, number] = [1, 0, 0];
  // Base tubular + barras laterales + asa
  p.push({ g: new THREE.BoxGeometry(1.55, 0.06, 0.72).translate(0, 0.14, 0), col: D, hueso: 0 });
  for (const x of [-0.74, 0.74]) p.push({ g: new THREE.BoxGeometry(0.05, 0.92, 0.05).translate(x, 0.6, 0.34), col: D, hueso: 0 });
  p.push({ g: new THREE.BoxGeometry(1.55, 0.05, 0.05).translate(0, 1.05, 0.34), col: D, hueso: 0 });
  // Cuatro ruedas con manta térmica negra y franja de color de equipo
  for (const x of [-0.48, -0.16, 0.16, 0.48]) {
    p.push({ g: new THREE.CylinderGeometry(0.35, 0.35, 0.28, 12).rotateZ(Math.PI / 2).translate(x, 0.52, 0), col: K, hueso: 0 });
    p.push({ g: new THREE.CylinderGeometry(0.355, 0.355, 0.08, 12).rotateZ(Math.PI / 2).translate(x, 0.52, 0), col: T1, hueso: 0 });
  }
  return juntarPartes(p);
}

/** Pizarra luminosa del muro de boxes que se saca al paso del coche por meta (en ejes del muro). */
export function crearGeometriaPizarra(): THREE.BufferGeometry {
  const p: Parte[] = [];
  const K: [number, number, number] = [0.04, 0.04, 0.05];
  const Y: [number, number, number] = [0.92, 0.95, 0.18];
  const G: [number, number, number] = [0.22, 0.92, 0.38];
  // Marco y brazo extensible
  p.push({ g: new THREE.BoxGeometry(0.06, 0.92, 1.12).translate(0, 1.55, 0), col: K, hueso: 0 });
  p.push({ g: new THREE.CylinderGeometry(0.025, 0.025, 0.75, 6).rotateX(Math.PI / 2).translate(0, 1.55, 0.85), col: K, hueso: 0 });
  // Tres filas de dígitos/datos de alto contraste mirando hacia los coches (-x)
  p.push({ g: new THREE.BoxGeometry(0.02, 0.18, 0.88).translate(-0.04, 1.82, 0), col: Y, hueso: 0 });
  p.push({ g: new THREE.BoxGeometry(0.02, 0.16, 0.76).translate(-0.04, 1.55, 0), col: G, hueso: 0 });
  p.push({ g: new THREE.BoxGeometry(0.02, 0.16, 0.64).translate(-0.04, 1.28, 0), col: Y, hueso: 0 });
  return juntarPartes(p);
}

/** Textura FIA de cartel de Parc Fermé (1, 2 o 3) con franja superior oro/plata/bronce y dorsal grande blanco. */
function texturaParcFerme(pos: 1 | 2 | 3): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 128; cv.height = 192;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#101318";
  g.fillRect(0, 0, 128, 192);
  // Franja superior de podio (oro, plata, bronce) y borde rojo FIA
  const acento = pos === 1 ? "#f2c12e" : pos === 2 ? "#cfd6df" : "#d4844a";
  g.fillStyle = acento;
  g.fillRect(0, 0, 128, 22);
  g.fillStyle = "#d92222";
  g.fillRect(0, 174, 128, 18);
  g.strokeStyle = "#f4f6f8";
  g.lineWidth = 5;
  g.strokeRect(4, 4, 120, 184);
  g.fillStyle = "#101318";
  g.font = "900 14px sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(`P${pos} · PARC FERMÉ`, 64, 12);
  g.fillStyle = "#ffffff";
  g.font = "900 116px sans-serif";
  g.fillText(String(pos), 64, 108);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Cartel 3D de Parc Fermé (1, 2 o 3) que se coloca delante del morro de los tres primeros al acabar qualy o carrera. */
export function crearCartelParcFerme(pos: 1 | 2 | 3): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const baseGeo = new THREE.BoxGeometry(0.46, 0.08, 0.86).translate(0, 0.04, 0);
  const bodyGeo = new THREE.BoxGeometry(0.08, 1.08, 0.78).translate(0, 0.62, 0);
  const faceGeo = new THREE.PlaneGeometry(0.76, 1.04);
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.55, metalness: 0.35 });
  const tex = texturaParcFerme(pos);
  const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, metalness: 0.05 });
  const base = new THREE.Mesh(baseGeo, darkMat);
  const body = new THREE.Mesh(bodyGeo, darkMat);
  const front = new THREE.Mesh(faceGeo, faceMat);
  front.rotation.y = Math.PI / 2; front.position.set(0.044, 0.62, 0);
  const back = new THREE.Mesh(faceGeo, faceMat);
  back.rotation.y = -Math.PI / 2; back.position.set(-0.044, 0.62, 0);
  for (const m of [base, body, front, back]) { m.castShadow = true; m.frustumCulled = false; }
  group.add(base, body, front, back);
  return {
    group,
    dispose: () => { baseGeo.dispose(); bodyGeo.dispose(); faceGeo.dispose(); darkMat.dispose(); faceMat.dispose(); tex.dispose(); },
  };
}

/**
 * Equipamiento de garaje alrededor de un coche aparcado (en ejes del coche, x hacia el morro):
 * caballetes delantero y trasero, sopladores de pontones y frenos, soporte de telemetría y carro de herramientas.
 * Usa el mismo esquema de color por vértice que CREW_MAT (r = color del equipo, g = gris/negro fijo).
 */
export function crearGeometriaEquipoGaraje(): THREE.BufferGeometry {
  const p: Parte[] = [];
  const T1: [number, number, number] = [1, 0, 0];
  const D: [number, number, number] = [0, 0.14, 0];
  const K: [number, number, number] = [0, 0.05, 0];
  const OR: [number, number, number] = [0, 0.42, 0];

  // Caballete delantero (bajo el splitter) y trasero (bajo la estructura de impacto)
  for (const x of [1.85, -2.05]) {
    p.push({ g: new THREE.BoxGeometry(0.14, 0.06, 0.92).translate(x, 0.03, 0), col: D, hueso: 0 });
    for (const z of [-0.34, 0.34]) p.push({ g: new THREE.BoxGeometry(0.08, 0.2, 0.08).translate(x, 0.12, z), col: T1, hueso: 0 });
    p.push({ g: new THREE.BoxGeometry(0.16, 0.05, 0.78).translate(x, 0.21, 0), col: T1, hueso: 0 });
  }

  // Sopladores de refrigeración apuntando a los pontones (izquierda y derecha)
  for (const s of [1, -1]) {
    // Carcasa del soplador + tobera inclinada hacia la toma del pontón
    p.push({ g: new THREE.CylinderGeometry(0.14, 0.16, 0.38, 8).rotateX(Math.PI / 2).translate(0.55, 0.56, s * 1.18), col: T1, hueso: 0 });
    p.push({ g: new THREE.CylinderGeometry(0.075, 0.12, 0.36, 8).rotateX(Math.PI / 2).translate(0.55, 0.56, s * 0.88), col: K, hueso: 0 });
    p.push({ g: new THREE.BoxGeometry(0.1, 0.54, 0.1).translate(0.55, 0.27, s * 1.24), col: D, hueso: 0 });
    p.push({ g: new THREE.BoxGeometry(0.32, 0.04, 0.32).translate(0.55, 0.02, s * 1.24), col: D, hueso: 0 });
    // Sopladores bajos de frenos delanteros
    p.push({ g: new THREE.CylinderGeometry(0.08, 0.1, 0.32, 7).rotateX(Math.PI / 2).translate(1.82, 0.34, s * 1.22), col: OR, hueso: 0 });
    p.push({ g: new THREE.BoxGeometry(0.24, 0.08, 0.24).translate(1.82, 0.04, s * 1.32), col: K, hueso: 0 });
  }

  // Soporte de pantallas de telemetría delante/lateral del morro
  p.push({ g: new THREE.BoxGeometry(0.45, 0.05, 0.45).translate(2.9, 0.025, -1.15), col: D, hueso: 0 });
  p.push({ g: new THREE.CylinderGeometry(0.04, 0.045, 1.55, 6).translate(2.9, 0.8, -1.15), col: D, hueso: 0 });
  p.push({ g: new THREE.BoxGeometry(0.08, 0.56, 0.92).rotateY(0.45).translate(2.86, 1.48, -1.12), col: K, hueso: 0 });

  // Carro de herramientas del equipo en el lateral trasero
  p.push({ g: new THREE.BoxGeometry(0.86, 0.88, 0.5).translate(-1.35, 0.46, 1.72), col: T1, hueso: 0 });
  p.push({ g: new THREE.BoxGeometry(0.88, 0.05, 0.52).translate(-1.35, 0.92, 1.72), col: K, hueso: 0 });

  return juntarPartes(p);
}

/** Textura emisiva de pantalla de telemetría F1 (trazas de velocidad/acelerador, sectores y temperaturas). */
export function crearPantallaTelemetriaGaraje(): { geo: THREE.BufferGeometry; mat: THREE.MeshBasicMaterial; dispose: () => void } {
  const cv = document.createElement("canvas");
  cv.width = 128; cv.height = 80;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#08121c";
  g.fillRect(0, 0, 128, 80);
  // Cuadrícula sutil
  g.strokeStyle = "rgba(60, 180, 230, 0.22)";
  g.lineWidth = 1;
  for (let y = 16; y < 80; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); }
  // Traza de telemetría (cian y verde)
  g.strokeStyle = "#36e3ff"; g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(4, 48); g.lineTo(24, 24); g.lineTo(42, 22); g.lineTo(54, 58); g.lineTo(76, 18); g.lineTo(96, 36); g.lineTo(124, 20);
  g.stroke();
  g.strokeStyle = "#42f578"; g.lineWidth = 2;
  g.beginPath();
  g.moveTo(4, 62); g.lineTo(28, 56); g.lineTo(50, 68); g.lineTo(74, 46); g.lineTo(100, 52); g.lineTo(124, 42);
  g.stroke();
  // Bloques de temperatura de neumáticos y sectores
  const cols = ["#33e05f", "#ffd84a", "#33e05f", "#ff5a50"];
  cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(6 + i * 16, 4, 12, 7); });
  g.fillStyle = "#b74cff"; g.fillRect(78, 4, 44, 7);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(0.84, 0.48).rotateY(Math.PI / 2 + 0.45).translate(2.81, 1.48, -1.08);
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
  return { geo, mat, dispose: () => { geo.dispose(); mat.dispose(); tex.dispose(); } };
}
