// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Gafas y cascos de los personajes v2, en coordenadas de la cabeza en reposo.
import * as THREE from "three";
import type { Gafas } from "./aspectosV2";

const tubo = (pts: number[][], r: number, cerrado: boolean, n: number, caras = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), cerrado), n, r, caras, cerrado);

/** `ojo`: |x| del iris, altura de los ojos y z del frente del ojo (metros); `k`: tamaño de la cabeza. */
export function hazGafas(tipo: Gafas, ojo: { x: number; y: number; z: number }, k: number, cerca: boolean): THREE.Group {
  const g = new THREE.Group(), sol = tipo === "sol", redonda = tipo === "redondas";
  const montura = new THREE.MeshStandardMaterial({ color: tipo === "finas" ? 0x4a4540 : 0x14110f, roughness: 0.32, metalness: tipo === "finas" ? 0.6 : 0.05 });
  const cristal = new THREE.MeshStandardMaterial(sol ? { color: 0x17120f, roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.93 } : { color: 0xdfe9ee, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.09, depthWrite: false });
  const rx = (redonda ? 0.0215 : sol ? 0.0265 : 0.0245) * k, ry = (redonda ? 0.0200 : sol ? 0.0205 : 0.0165) * k, e = redonda ? 1 : 0.62, grosor = (tipo === "gruesas" ? 0.0019 : sol ? 0.0016 : 0.0012) * k;
  const cx = ojo.x + 0.001 * k, cy = ojo.y - 0.002 * k, cz = ojo.z + 0.0125 * k;
  const forma = (v: number) => Math.sign(v) * Math.abs(v) ** e;
  const pon = (geo: THREE.BufferGeometry, mat: THREE.Material) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cerca && mat === montura; g.add(m); };
  for (const lado of [-1, 1]) {
    // el aro se curva hacia atrás por fuera, como la cara
    const punto = (a: number, r = 1) => { const x = forma(Math.cos(a)) * rx * r, y = forma(Math.sin(a)) * ry * r, fuera = Math.max(0, x / rx + 0.2); return [lado * (cx + x), cy + y, cz - 0.006 * k * fuera * fuera]; };
    const n = cerca ? 28 : 12, aro = Array.from({ length: n }, (_, i) => punto((i / n) * Math.PI * 2));
    pon(tubo(aro, grosor, true, n * 2, cerca ? 6 : 4), montura);
    const pos = [...punto(0, 0), ...aro.flat()], idx: number[] = [];
    for (let i = 0; i < n; i++) { const b = 1 + i, c = 1 + ((i + 1) % n); idx.push(0, lado > 0 ? b : c, lado > 0 ? c : b); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    pon(geo, cristal);
    const [bx, , bz] = punto(0);
    pon(tubo([[bx, cy + ry * 0.45, bz], [lado * 0.0745 * k, cy + ry * 0.45, bz - 0.022 * k], [lado * 0.0775 * k, cy + 0.007 * k, 0.045 * k], [lado * 0.0765 * k, cy + 0.002 * k, 0.018 * k]], grosor, false, cerca ? 14 : 6, 4), montura);
  }
  const px = cx - rx;
  pon(tubo([[-px, cy + ry * 0.25, cz], [0, cy + ry * 0.45, cz + 0.004 * k], [px, cy + ry * 0.25, cz]], grosor, false, 8, 5), montura);
  return g;
}

export function hazCascos(y: number, k: number, cerca: boolean): THREE.Group {
  const g = new THREE.Group(), negro = new THREE.MeshStandardMaterial({ color: 0x16181b, roughness: 0.5 }), goma = new THREE.MeshStandardMaterial({ color: 0x25282d, roughness: 0.85 });
  const pon = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, yy = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, yy, z); o.castShadow = cerca; g.add(o); return o; };
  const arco = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return [0.092 * k * Math.cos(a), y - 0.002 * k + 0.131 * k * Math.sin(a), 0.030 * k]; });
  pon(tubo(arco, 0.0045 * k, false, cerca ? 28 : 12, 6), negro);
  for (const lado of [-1, 1]) {
    const c = pon(new THREE.CylinderGeometry(0.029 * k, 0.032 * k, 0.018 * k, cerca ? 22 : 10), negro, lado * 0.096 * k, y - 0.012 * k, 0.025 * k);
    c.rotation.z = -lado * Math.PI / 2;
    const p = pon(new THREE.TorusGeometry(0.024 * k, 0.0085 * k, cerca ? 8 : 5, cerca ? 20 : 10), goma, lado * 0.086 * k, y - 0.012 * k, 0.025 * k);
    p.rotation.y = Math.PI / 2;
  }
  pon(tubo([[0.098 * k, y - 0.020 * k, 0.035 * k], [0.082 * k, y - 0.055 * k, 0.085 * k], [0.040 * k, y - 0.072 * k, 0.122 * k]], 0.0018 * k, false, 14, 5), negro);
  pon(new THREE.SphereGeometry(0.0075 * k, 10, 8), goma, 0.038 * k, y - 0.072 * k, 0.123 * k);
  return g;
}
