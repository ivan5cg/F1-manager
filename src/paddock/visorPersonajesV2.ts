// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto)
// Visor interactivo de Personajes v2 (PLAN-PERSONAJES-V2.md, fase 1): ?personajes=v2
// Muestra el cuerpo humano MPFB2 + ropa, calzado y peinados reales CC0 de MakeHuman (HI/LO)
// y el encaje de cabezas con foto de pilotos/jefes/periodistas sobre el cuello anatómico real.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { getSharedDracoGltfLoader } from "../ui/car3d";
import { TEAMS } from "../ui/data";
import { esc } from "../ui/common";
import {
  aplicarTinteEquipoPBR,
  estiloPeloMPFB2,
  listarRostrosV2,
  proyectarRostroMPFB2,
} from "./rostroMPFB2";
import { adaptarClipAEsqueleto, cargarAnimacionesV2, CLIPS_V2 } from "./animacionesV2";

const TRAJES_POR_SEXO: Record<string, string[]> = {
  hombre: ["Traje_casual", "Traje_polo", "Traje_chaqueta", "Traje_mono", "Traje_elegante"],
  mujer: ["Traje_casual", "Traje_chaqueta", "Traje_mono", "Traje_elegante"],
};
const CALZADOS = ["Calzado_zapatilla", "Calzado_zapato", "Calzado_bota"];
const PELOS_POR_SEXO: Record<string, string[]> = {
  hombre: ["Pelo_calvo", "Pelo_corto", "Pelo_medio", "Pelo_despeinado"],
  mujer: ["Pelo_calvo", "Pelo_corto", "Pelo_coleta", "Pelo_largo"],
};
const ROSTROS_V2 = listarRostrosV2();

export function abrirVisorPersonajesV2(onVolver: () => void) {
  const root = document.getElementById("app")!;
  root.innerHTML = `
  <div class="pdk-screen reu-screen">
    <div class="pdk-stage" id="pv2-stage"></div>
    <div class="pdk-top">
      <button id="pv2-back">← Volver</button>
      <div class="pdk-title">🧍 Personajes v2 · MPFB2 + Ropa CC0</div>
      <span class="small" id="pv2-stats" style="color:#fff">Cargando…</span>
    </div>
    <div class="pdk-dlg-wrap" style="pointer-events:none">
      <div class="pdk-dlg" style="pointer-events:auto;max-width:680px;width:100%;display:grid;gap:6px">
        <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
          <select id="pv2-sexo"><option value="hombre">Hombre</option><option value="mujer">Mujer</option></select>
          <select id="pv2-lod"><option value="hi">HI (~11k tris)</option><option value="lo">LO (~2,8k tris)</option></select>
          <select id="pv2-equipo">${TEAMS.map((t) => `<option value="${t.id}">${esc(t.nombre)}</option>`).join("")}</select>
          <select id="pv2-traje"></select>
          <select id="pv2-calzado">${CALZADOS.map((c) => `<option value="${c}">${c.replace("Calzado_", "")}</option>`).join("")}</select>
          <select id="pv2-cabeza"></select>
          <select id="pv2-anim">${CLIPS_V2.map((c) => `<option value="${c}">${c.replace(/_/g, " ")}</option>`).join("")}<option value="reposo">pose reposo (A)</option></select>
        </div>
        <div class="small dim">Arrastra para rotar 360° · rueda/pellizco para acercar a cara, cuello, ropa y manos.</div>
      </div>
    </div>
  </div>`;

  const stage = root.querySelector<HTMLElement>("#pv2-stage")!;
  const stats = root.querySelector<HTMLElement>("#pv2-stats")!;
  root.querySelector<HTMLButtonElement>("#pv2-back")!.onclick = () => { dispose(); onVolver(); };

  const sel = (id: string) => root.querySelector<HTMLSelectElement>(`#${id}`)!.value;
  const rellenarSelects = () => {
    const sx = sel("pv2-sexo");
    const sTraje = root.querySelector<HTMLSelectElement>("#pv2-traje")!;
    sTraje.innerHTML = TRAJES_POR_SEXO[sx].map((t) => `<option value="${t}">${t.replace("Traje_", "")}</option>`).join("");
    const sCab = root.querySelector<HTMLSelectElement>("#pv2-cabeza")!;
    sCab.innerHTML = [
      ...ROSTROS_V2.map((r) => `<option value="${r.clave}">${esc(r.etiqueta)}</option>`),
      ...PELOS_POR_SEXO[sx].map((p) => `<option value="${p}">Genérico · ${p.replace("Pelo_", "")}</option>`),
    ].join("");
    // Seleccionar Leclerc por defecto si existe
    const def = ROSTROS_V2.find((r) => r.ficha.id === "leclerc");
    if (def) sCab.value = def.clave;
  };
  rellenarSelects();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#1a202c");
  scene.add(new THREE.HemisphereLight(0xf0f4ff, 0x3a4050, 1.35));
  const key = new THREE.DirectionalLight(0xfff5e8, 1.65);
  key.position.set(2.5, 4.0, 3.2);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9ec5ff, 0.7);
  rim.position.set(-2.5, 2.5, -2.5);
  scene.add(rim);

  const suelo = new THREE.Mesh(
    new THREE.CircleGeometry(2.2, 48),
    new THREE.MeshStandardMaterial({ color: 0x262f3f, roughness: 0.85 }),
  );
  suelo.rotation.x = -Math.PI / 2;
  scene.add(suelo);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.className = "pdk-canvas";
  stage.appendChild(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 50);
  camera.position.set(0.35, 1.4, 2.75);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.08, 0);
  controls.enableDamping = true;
  controls.update();

  const redimensionar = () => {
    const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(redimensionar);
  ro.observe(stage);
  redimensionar();

  const texLoader = new THREE.TextureLoader();
  const cache = new Map<string, THREE.Group>();
  let actual: THREE.Group | null = null;
  let mixer: THREE.AnimationMixer | null = null;
  let accionActual: THREE.AnimationAction | null = null;
  let clipsMapa: Map<string, THREE.AnimationClip> | null = null;
  let accesorioActual: THREE.Object3D | null = null;
  let cabezaFoto: THREE.Object3D | null = null;
  let vivo = true;

  const crearAccesorioPreview = (nombreClip: string, colorHex: string): THREE.Group | null => {
    const g = new THREE.Group();
    const matOsc = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.45, metalness: 0.35 });
    const matEq = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4, metalness: 0.15 });
    const matLente = new THREE.MeshStandardMaterial({ color: 0x101828, roughness: 0.12, metalness: 0.85 });
    if (nombreClip.startsWith("micro_")) {
      const mango = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.013, 0.22, 12), matOsc);
      const cubo = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.055), matEq);
      cubo.position.y = 0.07;
      const espuma = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), matOsc);
      espuma.position.y = 0.13;
      g.add(mango, cubo, espuma);
      g.position.set(0.01, 0.06, 0.02);
      g.rotation.set(0.15, 0, -0.15);
      return g;
    }
    if (nombreClip.startsWith("paraguas_")) {
      const palo = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.92, 10), matOsc);
      palo.position.y = 0.38;
      const tela = new THREE.Mesh(new THREE.ConeGeometry(0.54, 0.20, 16, 1, true), matEq);
      tela.material.side = THREE.DoubleSide;
      tela.position.y = 0.80;
      g.add(palo, tela);
      g.position.set(0, 0.05, 0.02);
      g.rotation.set(-1.15, 0, 0);
      return g;
    }
    if (nombreClip.startsWith("camara_tv")) {
      const cuerpo = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.34), matOsc);
      const lente = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.18, 14), matLente);
      lente.rotation.x = Math.PI / 2;
      lente.position.set(0, 0.01, 0.24);
      g.add(cuerpo, lente);
      g.position.set(0.04, 0.10, -0.02);
      g.rotation.set(-0.2, 0, 0);
      return g;
    }
    if (nombreClip.startsWith("foto_")) {
      const cuerpo = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.10, 0.09), matOsc);
      const lente = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.10, 14), matLente);
      lente.rotation.x = Math.PI / 2;
      lente.position.set(0, 0, 0.08);
      g.add(cuerpo, lente);
      g.position.set(0.08, 0.06, 0.04);
      return g;
    }
    if (nombreClip.startsWith("movil_")) {
      const tel = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.145, 0.009), matOsc);
      const pant = new THREE.Mesh(new THREE.PlaneGeometry(0.064, 0.132), new THREE.MeshBasicMaterial({ color: 0x6ec6ff }));
      pant.position.z = 0.0055;
      g.add(tel, pant);
      g.position.set(0.01, 0.07, 0.02);
      g.rotation.set(0.2, 0, 0);
      return g;
    }
    return null;
  };

  const aplicarAnimacion = () => {
    if (!actual) return;
    const nombre = sel("pv2-anim");
    if (mixer) mixer.stopAllAction();
    accionActual = null;
    if (accesorioActual) { accesorioActual.removeFromParent(); accesorioActual = null; }
    if (nombre === "reposo" || !clipsMapa) return;
    const baseClip = clipsMapa.get(nombre);
    if (!baseClip) return;
    if (!mixer) mixer = new THREE.AnimationMixer(actual);
    const clip = adaptarClipAEsqueleto(baseClip, actual);
    const nueva = mixer.clipAction(clip);
    nueva.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).setLoop(THREE.LoopRepeat, Infinity).play();
    accionActual = nueva;
    const manoR = actual.getObjectByName("hand_r");
    if (manoR) {
      const eq = TEAMS.find((t) => t.id === sel("pv2-equipo")) ?? TEAMS[0];
      const prop = crearAccesorioPreview(nombre, eq.color);
      if (prop) {
        manoR.add(prop);
        accesorioActual = prop;
      }
    }
  };

  const pintar = (grupo: THREE.Group) => {
    const eq = TEAMS.find((t) => t.id === sel("pv2-equipo")) ?? TEAMS[0];
    const traje = sel("pv2-traje"), calzado = sel("pv2-calzado"), cabeza = sel("pv2-cabeza");
    const rostroSel = ROSTROS_V2.find((r) => r.clave === cabeza);
    const usarFoto = !!rostroSel;
    const estiloPelo = rostroSel
      ? estiloPeloMPFB2(rostroSel.ficha)
      : { malla: cabeza, mostrarCasquete: cabeza !== "Pelo_calvo", tintePelo: "#ffffff" };
    const peloActivo = estiloPelo.malla;
    let tris = 0;

    if (cabezaFoto) { cabezaFoto.removeFromParent(); cabezaFoto = null; }

    const tonoPiel = rostroSel?.ficha.tono ?? "#d8a888";
    const esMujer = sel("pv2-sexo") === "mujer";
    const mangaCorta = traje === "Traje_mono" || (esMujer && traje === "Traje_casual");
    const cinturaY = esMujer ? (traje === "Traje_casual" ? 0.80 : 0.94) : 1.045;

    grupo.traverse((obj: any) => {
      if (!obj.isMesh) return;
      obj.frustumCulled = false;
      const pName: string = obj.parent?.name ?? "";
      const n: string = /^(Cuerpo_|Brazos_|Cabeza_|Ojos_|Casquete_|Traje_|Calzado_|Pelo_)/.test(pName) ? pName : String(obj.name).replace(/_\d+$/, "");
      const vis =
        n === "Cuerpo_base" ||
        (mangaCorta && n === "Brazos_corta") ||
        n === "Cabeza_base" ||
        (!usarFoto && n === "Ojos_base") ||
        (estiloPelo.mostrarCasquete && n === "Casquete_pelo") ||
        (peloActivo !== "Pelo_calvo" && n === peloActivo) ||
        n === traje ||
        n === calzado;
      obj.visible = vis;
      if (!vis) return;
      const idx = obj.geometry.index;
      tris += idx ? idx.count / 3 : obj.geometry.attributes.position.count / 3;

      if (n === "Cabeza_base") {
        if (!obj.userData.origMat) obj.userData.origMat = obj.material;
        if (usarFoto && rostroSel) {
          proyectarRostroMPFB2(obj, rostroSel.ficha, texLoader);
        } else {
          if (obj.geometry.userData.origUv) obj.geometry.setAttribute("uv", obj.geometry.userData.origUv);
          obj.material = obj.userData.origMat;
          obj.material.color.set(tonoPiel);
          obj.material.needsUpdate = true;
        }
        return;
      }

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m?.name) continue;
        if (m.name === "Piel") { m.color.set(tonoPiel); m.transparent = false; m.depthWrite = true; m.needsUpdate = true; }
        if (m.name.startsWith("Mat_Traje_") || m.name.startsWith("Mat_Calzado_")) {
          m.transparent = false;
          m.depthWrite = true;
          m.depthTest = true;
          m.opacity = 1;
          if (m.name.startsWith("Mat_Traje_") && m.name !== "Mat_Traje_elegante") {
            aplicarTinteEquipoPBR(m, eq.color, {
              todoMono: m.name === "Mat_Traje_mono",
              cinturaY,
            });
          } else {
            m.needsUpdate = true;
          }
        }
        if (m.name.startsWith("Mat_Pelo_")) {
          m.side = THREE.DoubleSide;
          m.alphaTest = 0.35;
          m.transparent = false;
          m.depthWrite = true;
          m.color.set(estiloPelo.tintePelo);
          m.needsUpdate = true;
        }
        if (m.name === "Mat_Casquete") {
          m.color.set(estiloPelo.tintePelo === "#ffffff" ? "#1c1714" : estiloPelo.tintePelo);
          m.needsUpdate = true;
        }
        if (m.name === "Mat_Ojos") {
          m.transparent = false;
          m.opacity = 1;
          m.needsUpdate = true;
        }
      }
    });

    stats.textContent = `${Math.round(tris)} tris · ${sel("pv2-lod").toUpperCase()}`;
  };

  const cargar = async () => {
    try {
      const clave = `${sel("pv2-sexo")}_${sel("pv2-lod")}`;
      stats.textContent = "Cargando…";
      let g = cache.get(clave);
      if (!g) {
        const loader = await getSharedDracoGltfLoader();
        const gltf = await loader.loadAsync(`/assets/paddock/personajes/v2/${clave}.glb`);
        g = gltf.scene;
        cache.set(clave, g);
      }
      if (!vivo) return;
      if (!clipsMapa) clipsMapa = await cargarAnimacionesV2();
      if (!vivo) return;
      if (actual) actual.removeFromParent();
      if (mixer) { mixer.stopAllAction(); mixer = null; accionActual = null; }
      actual = g;
      scene.add(actual);
      pintar(actual);
      aplicarAnimacion();
    } catch (err: any) {
      stats.textContent = `Error: ${err?.message ?? err}`;
      console.error(err);
    }
  };

  root.querySelector<HTMLSelectElement>("#pv2-sexo")!.onchange = () => { rellenarSelects(); void cargar(); };
  root.querySelector<HTMLSelectElement>("#pv2-lod")!.onchange = () => void cargar();
  root.querySelector<HTMLSelectElement>("#pv2-anim")!.onchange = () => aplicarAnimacion();
  for (const id of ["pv2-equipo", "pv2-traje", "pv2-calzado", "pv2-cabeza"]) {
    root.querySelector<HTMLSelectElement>(`#${id}`)!.onchange = () => { if (actual) pintar(actual); };
  }

  const reloj = new THREE.Clock();
  let raf = 0;
  const bucle = () => {
    if (!vivo) return;
    raf = requestAnimationFrame(bucle);
    const dt = Math.min(reloj.getDelta(), 0.05);
    if (mixer) mixer.update(dt);
    controls.update();
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(bucle);
  void cargar();

  const dispose = () => {
    vivo = false;
    cancelAnimationFrame(raf);
    ro.disconnect();
    controls.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
