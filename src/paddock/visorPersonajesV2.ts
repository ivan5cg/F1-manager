// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto)
// Visor interactivo de Personajes v2 (PLAN-PERSONAJES-V2.md, fase 1): ?personajes=v2
// Muestra el cuerpo humano MPFB2 + ropa, calzado y peinados reales CC0 de MakeHuman (HI/LO)
// y el encaje de cabezas con foto de pilotos/jefes/periodistas sobre el cuello anatómico real.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { getSharedDracoGltfLoader } from "../ui/car3d";
import { TEAMS } from "../ui/data";
import { esc } from "../ui/common";
import { geometriaRostro, modeloRostro, rutaRostro } from "./rostrosPaddock";
import { materialCabeza } from "./cabezaPaddock3d";

const TRAJES_POR_SEXO: Record<string, string[]> = {
  hombre: ["Traje_casual", "Traje_polo", "Traje_chaqueta", "Traje_mono", "Traje_elegante"],
  mujer: ["Traje_casual", "Traje_chaqueta", "Traje_mono", "Traje_elegante"],
};
const CALZADOS = ["Calzado_zapatilla", "Calzado_zapato", "Calzado_bota"];
const PELOS_POR_SEXO: Record<string, string[]> = {
  hombre: ["Pelo_corto", "Pelo_medio", "Pelo_despeinado", "Foto_piloto"],
  mujer: ["Pelo_corto", "Pelo_coleta", "Pelo_largo", "Foto_piloto"],
};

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
    <div class="pdk-dlg-wrap" style="pointer-events:auto">
      <div class="pdk-dlg" style="max-width:680px;width:100%;display:grid;gap:6px">
        <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
          <select id="pv2-sexo"><option value="hombre">Hombre</option><option value="mujer">Mujer</option></select>
          <select id="pv2-lod"><option value="hi">HI (~11k tris)</option><option value="lo">LO (~2,8k tris)</option></select>
          <select id="pv2-equipo">${TEAMS.map((t) => `<option value="${t.id}">${esc(t.nombre)}</option>`).join("")}</select>
          <select id="pv2-traje"></select>
          <select id="pv2-calzado">${CALZADOS.map((c) => `<option value="${c}">${c.replace("Calzado_", "")}</option>`).join("")}</select>
          <select id="pv2-cabeza"></select>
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
    sCab.innerHTML = PELOS_POR_SEXO[sx].map((p) => `<option value="${p}">${p === "Foto_piloto" ? "Foto (Leclerc)" : p.replace("Pelo_", "Pelo: ")}</option>`).join("");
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
  let cabezaFoto: THREE.Object3D | null = null;
  let vivo = true;

  /** Proyecta la foto del piloto sobre los vértices frontales de `Cabeza_base` (MPFB2) con fundido suave al cuello/lados. */
  const aplicarFotoSobreCabezaMPFB2 = (mesh: any, ficha: any, imgUrl: string) => {
    const geo = mesh.geometry;
    if (!geo.userData.origUv && geo.attributes.uv) {
      geo.userData.origUv = geo.attributes.uv.clone();
    }
    const pos = geo.attributes.position;
    let yMin = Infinity, yMax = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < yMin) yMin = y;
      if (y > yMax) yMax = y;
    }
    // Hitos faciales reales medidos sobre la malla MPFB2 (desde la coronilla yMax)
    const yMenton = yMax - 0.238;
    const yLabios = yMax - 0.186;
    const yNariz = yMax - 0.158;
    const yOjos = yMax - 0.116;
    const yFrente = yMax - 0.052;
    const hitosY = [yMenton, yLabios, yNariz, yOjos, yFrente];
    const hitosV = [
      1 - ficha.menton / 768,
      1 - ficha.labios / 768,
      1 - ficha.nariz / 768,
      1 - ficha.iris[1] / 768,
      1 - ficha.frente / 768,
    ];
    const uvs = new Float32Array(pos.count * 2);
    const cols = new Float32Array(pos.count * 3);

    const eje = ficha.eje / 768;
    const dxIris = Math.abs(ficha.iris[0] - ficha.eje) / 768;
    const escalaX = dxIris / 0.0312; // distancia exacta eje-pupila en MPFB2

    const mapV = (y: number) => {
      if (y <= hitosY[0]) return hitosV[0];
      for (let k = 0; k < hitosY.length - 1; k++) {
        if (y <= hitosY[k + 1]) {
          const t = (y - hitosY[k]) / Math.max(1e-4, hitosY[k + 1] - hitosY[k]);
          return hitosV[k] + t * (hitosV[k + 1] - hitosV[k]);
        }
      }
      return hitosV[hitosV.length - 1];
    };

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const u = THREE.MathUtils.clamp(eje + x * escalaX, 0.02, 0.98);
      uvs[i * 2] = u;
      uvs[i * 2 + 1] = THREE.MathUtils.clamp(mapV(y), 0.02, 0.98);
      // Máscara frontal suave: funde mandíbula, laterales y justo encima de las cejas (sin flequillo fantasma en la frente)
      const front = THREE.MathUtils.smoothstep(z, 0.018, 0.068);
      const ancho = 1 - THREE.MathUtils.smoothstep(Math.abs(x), 0.052, 0.084);
      const yFinCejas = yOjos + 0.026;
      const alto = THREE.MathUtils.smoothstep(y, yMenton - 0.005, yMenton + 0.025) * (1 - THREE.MathUtils.smoothstep(y, yFinCejas, yFinCejas + 0.022));
      const m = THREE.MathUtils.clamp(front * ancho * alto, 0, 1);
      cols[i * 3] = m;
      cols[i * 3 + 1] = m;
      cols[i * 3 + 2] = m;
    }
    geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));

    const tex = texLoader.load(imgUrl);
    tex.colorSpace = THREE.SRGBColorSpace;
    const baseCol = new THREE.Color(ficha.tono);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.62,
      metalness: 0.0,
      map: tex,
      vertexColors: false,
    });
    // Shader ligero: mezcla la foto facial con el color de piel continuo en mandíbula/cuello/lados (cero borde de careta!)
    mat.onBeforeCompile = (sh: any) => {
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec3 color;\nvarying float vMask;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMask = color.r;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying float vMask;\nconst vec3 uSkin = vec3(${baseCol.r.toFixed(4)}, ${baseCol.g.toFixed(4)}, ${baseCol.b.toFixed(4)});`)
        .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb = mix(uSkin, diffuseColor.rgb, vMask);");
    };
    mesh.material = mat;
  };

  const pintar = (grupo: THREE.Group) => {
    const eq = TEAMS.find((t) => t.id === sel("pv2-equipo")) ?? TEAMS[0];
    const eqCol = new THREE.Color(eq.color);
    const traje = sel("pv2-traje"), calzado = sel("pv2-calzado"), cabeza = sel("pv2-cabeza");
    const usarFoto = cabeza === "Foto_piloto";
    const peloActivo = usarFoto ? "Pelo_corto" : cabeza;
    let tris = 0;

    if (cabezaFoto) { cabezaFoto.removeFromParent(); cabezaFoto = null; }

    const modFoto = usarFoto ? (modeloRostro("piloto", "Charles Leclerc") ?? modeloRostro("piloto", "Max Verstappen")) : null;
    const tonoPiel = modFoto?.ficha?.tono ?? "#d8a888";
    const mangaCorta = traje === "Traje_mono";

    grupo.traverse((obj: any) => {
      if (!obj.isMesh) return;
      const pName: string = obj.parent?.name ?? "";
      const n: string = /^(Cuerpo_|Brazos_|Cabeza_|Ojos_|Casquete_|Traje_|Calzado_|Pelo_)/.test(pName) ? pName : String(obj.name).replace(/_\d+$/, "");
      const vis =
        n === "Cuerpo_base" ||
        (mangaCorta && n === "Brazos_corta") ||
        n === "Cabeza_base" ||
        (!usarFoto && n === "Ojos_base") ||
        n === "Casquete_pelo" ||
        n === peloActivo ||
        n === traje ||
        n === calzado;
      obj.visible = vis;
      if (!vis) return;
      const idx = obj.geometry.index;
      tris += idx ? idx.count / 3 : obj.geometry.attributes.position.count / 3;

      if (n === "Cabeza_base") {
        if (!obj.userData.origMat) obj.userData.origMat = obj.material;
        if (usarFoto && modFoto?.ficha) {
          aplicarFotoSobreCabezaMPFB2(obj, modFoto.ficha, rutaRostro(modFoto, true));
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
        if (m.name === "Piel") { m.color.set(tonoPiel); m.needsUpdate = true; }
        // Tinte de equipo sobre la textura PBR de ropa (conserva botones, pliegues y normal maps; sin teñir traje formal)
        if (m.name.startsWith("Mat_Traje_") && m.name !== "Mat_Traje_elegante") {
          const tinte = eqCol.clone().lerp(new THREE.Color(0xffffff), 0.32);
          m.color.copy(tinte);
          m.needsUpdate = true;
        }
        if (m.name.startsWith("Mat_Pelo_")) {
          m.side = THREE.DoubleSide;
          m.alphaTest = 0.35;
          m.transparent = false;
          m.depthWrite = true;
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
      if (actual) actual.removeFromParent();
      actual = g;
      scene.add(actual);
      pintar(actual);
    } catch (err: any) {
      stats.textContent = `Error: ${err?.message ?? err}`;
      console.error(err);
    }
  };

  root.querySelector<HTMLSelectElement>("#pv2-sexo")!.onchange = () => { rellenarSelects(); void cargar(); };
  root.querySelector<HTMLSelectElement>("#pv2-lod")!.onchange = () => void cargar();
  for (const id of ["pv2-equipo", "pv2-traje", "pv2-calzado", "pv2-cabeza"]) {
    root.querySelector<HTMLSelectElement>(`#${id}`)!.onchange = () => { if (actual) pintar(actual); };
  }

  let raf = 0;
  const bucle = () => {
    if (!vivo) return;
    raf = requestAnimationFrame(bucle);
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
