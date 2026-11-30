// Visor de las piezas de Blender (PLAN-BLENDER.md): las carga con src/ui/kit3d.ts y las pone en cuadrícula.
//   /poc3d/piezas.html?g=paddock&f=interiores   (g = kit | paddock; f = prefijo de la clave; equipo=ff0000)
// Una sola pieza, para las capturas de antes y después:
//   /poc3d/piezas.html?g=paddock&clave=interiores/garaje&cam=arriba   (cam = arriba: la cámara del paddock, a unos
//   45°; entrada: desde su ancla CAM_entrada mirando al centro). marcas=0 quita las marcas de las anclas.
// @ts-nocheck
import * as THREE from "three";
import { cargaManifiesto, cargaPieza, clonaPieza, pintaEquipo, anclas, navDe } from "../src/ui/kit3d";

const P = new URLSearchParams(location.search);
const grupo = (P.get("g") || "paddock") as "kit" | "paddock", filtro = P.get("f") || "";
const sola = P.get("clave"), vista = P.get("cam") || "arriba", marcas = P.get("marcas") !== "0";
const canvas = document.getElementById("c") as HTMLCanvasElement, info = document.getElementById("info")!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc9ced6);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8890a0, 2.2));
const sol = new THREE.DirectionalLight(0xffffff, 2.2);
sol.position.set(-30, 50, 40);
scene.add(sol);
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 2000);

(async () => {
  const man = await cargaManifiesto(grupo);
  const claves = sola ? (man?.piezas?.[sola] ? [sola] : []) : Object.keys(man?.piezas ?? {}).filter((k) => k.startsWith(filtro));
  const piezas = (await Promise.all(claves.map((k) => cargaPieza(grupo, k)))).filter(Boolean);
  const cols = Math.ceil(Math.sqrt(piezas.length)), paso = Math.max(8, ...piezas.map((p) => Math.max(p.entrada.tam[0], p.entrada.tam[2]))) + 4;
  let nAnclas = 0, nNav = 0;
  piezas.forEach((p, i) => {
    const o = clonaPieza(p);
    pintaEquipo(o, P.get("equipo") ? `#${P.get("equipo")}` : 0xe8002d, P.get("equipo2") ? `#${P.get("equipo2")}` : undefined);
    o.position.set((i % cols) * paso, 0, Math.floor(i / cols) * paso);
    scene.add(o);
    nAnclas += anclas(o, "").filter((a) => /^(SIG|PUERTA_|USO_|SITIO_|CAM_|COCHE_)/.test(a.name)).length;
    if (navDe(o)) nNav++;
    // marcas de las anclas: amarillo USO, verde PUERTA, azul SITIO, rojo COCHE
    for (const a of marcas ? anclas(o, "") : []) {
      const c = a.name.startsWith("USO_") ? 0xffcc00 : a.name.startsWith("PUERTA_") ? 0x22aa44 : a.name.startsWith("SITIO_") ? 0x3366ff : a.name.startsWith("COCHE_") ? 0xdd2222 : null;
      if (c === null) continue;
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.8, 8), new THREE.MeshBasicMaterial({ color: c }));
      m.position.y = 0.4;
      a.add(m);
    }
  });
  const w = cols * paso, d = Math.ceil(piezas.length / cols) * paso;
  camera.position.set(w * 0.5 - w * 0.45, Math.max(w, d) * 0.75, d + Math.max(w, d) * 0.35);
  camera.lookAt(w * 0.5 - paso / 2, 0, d * 0.45);
  if (sola && piezas.length) {
    // una sola pieza: la cámara del paddock (src/paddock/escena.ts: azimut 0,38 e inclinación 0,76) o la de CAM_entrada
    const e = piezas[0].entrada, [[x0, , z0], [x1, , z1]] = e.caja, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const o = scene.children[scene.children.length - 1];
    o.updateMatrixWorld(true);
    const cam = vista === "entrada" ? anclas(o, "CAM_entrada")[0] : null;
    if (cam) {
      cam.getWorldPosition(camera.position);
      camera.lookAt(cx, 0.5, cz);
    } else {
      const dist = Math.max(x1 - x0, z1 - z0) * 1.45, inc = 0.76, az = 0.38;
      camera.position.set(cx + dist * Math.cos(inc) * Math.sin(az), dist * Math.sin(inc), cz + dist * Math.cos(inc) * Math.cos(az));
      camera.lookAt(cx, 1.0, cz);
    }
  }
  const fit = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.render(scene, camera); };
  addEventListener("resize", fit);
  fit();
  const res = { piezas: piezas.length, de: claves.length, anclas: nAnclas, nav: nNav };
  info.textContent = `${grupo}${filtro ? `/${filtro}` : ""}: ${res.piezas} de ${res.de} piezas · ${res.anclas} anclas · ${res.nav} con NAV`;
  if (sola) info.style.display = "none";
  document.title = "DONE:" + JSON.stringify(res);
})();
