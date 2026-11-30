// Visor de las piezas de Blender (PLAN-BLENDER.md): las carga con src/ui/kit3d.ts y las pone en cuadrícula.
//   /poc3d/piezas.html?g=paddock&f=interiores   (g = kit | paddock; f = prefijo de la clave; equipo=ff0000)
// @ts-nocheck
import * as THREE from "three";
import { cargaManifiesto, cargaPieza, clonaPieza, pintaEquipo, anclas, navDe } from "../src/ui/kit3d";

const P = new URLSearchParams(location.search);
const grupo = (P.get("g") || "paddock") as "kit" | "paddock", filtro = P.get("f") || "";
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
  const claves = Object.keys(man?.piezas ?? {}).filter((k) => k.startsWith(filtro));
  const piezas = (await Promise.all(claves.map((k) => cargaPieza(grupo, k)))).filter(Boolean);
  const cols = Math.ceil(Math.sqrt(piezas.length)), paso = Math.max(8, ...piezas.map((p) => Math.max(p.entrada.tam[0], p.entrada.tam[2]))) + 4;
  let nAnclas = 0, nNav = 0;
  piezas.forEach((p, i) => {
    const o = clonaPieza(p);
    pintaEquipo(o, P.get("equipo") ? `#${P.get("equipo")}` : 0xe8002d, 0x1c1c24);
    o.position.set((i % cols) * paso, 0, Math.floor(i / cols) * paso);
    scene.add(o);
    nAnclas += anclas(o, "").filter((a) => /^(SIG|PUERTA_|USO_|SITIO_|CAM_|COCHE_)/.test(a.name)).length;
    if (navDe(o)) nNav++;
    // marcas de las anclas: amarillo USO, verde PUERTA, azul SITIO, rojo COCHE
    for (const a of anclas(o, "")) {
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
  const fit = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  addEventListener("resize", fit);
  fit();
  renderer.render(scene, camera);
  const res = { piezas: piezas.length, de: claves.length, anclas: nAnclas, nav: nNav };
  info.textContent = `${grupo}${filtro ? `/${filtro}` : ""}: ${res.piezas} de ${res.de} piezas · ${res.anclas} anclas · ${res.nav} con NAV`;
  document.title = "DONE:" + JSON.stringify(res);
})();
