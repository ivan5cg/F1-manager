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
  HITOS_MPFB2,
  aplicarTinteEquipoPBR,
  cuelloMono,
  estiloPeloMPFB2,
  listarRostrosV2,
  pielNatural,
  proyectarRostroGenericoMPFB2,
  proyectarRostroMPFB2,
  sinTrapecios,
} from "./rostroMPFB2";
import { aspectoDe } from "./aspectosV2";
import { equipacionDe, type TipoPrendaV2 } from "./equipaciones";
import { marcasEquipo } from "./marcasV2";
import { ESCALA_V2 } from "./personajesV2";
import { cargarAnimacionesV2, prepararClipsV2, CLIPS_V2 } from "./animacionesV2";
import { aplicarExpresionMPFB2, calcularEstadoFacialV2, type EmocionFacialV2 } from "./expresionesV2";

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
          <select id="pv2-prenda">
            <option value="mono">Mono de piloto</option>
            <option value="polo">Polo de equipo</option>
            <option value="chaqueta">Chaqueta softshell</option>
            <option value="chaleco">Chaleco acolchado</option>
            <option value="camisa">Camisa ejecutiva</option>
            <option value="mecanico">Mecánico boxes</option>
          </select>
          <select id="pv2-traje"></select>
          <select id="pv2-calzado">${CALZADOS.map((c) => `<option value="${c}">${c.replace("Calzado_", "")}</option>`).join("")}</select>
          <select id="pv2-cabeza"></select>
          <select id="pv2-anim">${CLIPS_V2.map((c) => `<option value="${c}">${c.replace(/_/g, " ")}</option>`).join("")}<option value="reposo">pose reposo (A)</option></select>
          <select id="pv2-expr">
            <option value="neutra">Expresión: neutra</option>
            <option value="sonrisa">Expresión: sonrisa</option>
            <option value="seriedad">Expresión: seriedad</option>
            <option value="enfado">Expresión: enfado</option>
            <option value="hablando">Expresión: hablando (visemas)</option>
          </select>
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
    const matCuerpo = new THREE.MeshStandardMaterial({ color: 0x2b323d, roughness: 0.42, metalness: 0.35 });
    const matOsc = new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.45, metalness: 0.3 });
    const matEq = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4, metalness: 0.15 });
    const matLente = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.85 });
    const matCristal = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.08, metalness: 0.9 });

    if (nombreClip.startsWith("micro_")) {
      const mango = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.013, 0.22, 12), matCuerpo);
      mango.position.y = 0.03;
      const cubo = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.056, 0.056), matEq);
      cubo.position.y = 0.11;
      const espuma = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), matOsc);
      espuma.position.y = 0.165;
      g.add(mango, cubo, espuma);
      g.userData.tipoProp = "micro";
      return g;
    }
    if (nombreClip.startsWith("paraguas_")) {
      const palo = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.88, 10), matOsc);
      palo.position.y = 0.40;
      const tela = new THREE.Mesh(new THREE.ConeGeometry(0.54, 0.20, 16, 1, true), matEq);
      tela.material.side = THREE.DoubleSide;
      tela.position.y = 0.82;
      g.add(palo, tela);
      g.userData.tipoProp = "paraguas";
      return g;
    }
    if (nombreClip.startsWith("camara_tv")) {
      const cuerpo = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.17, 0.34), matCuerpo);
      const lente = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.17, 14), matLente);
      lente.rotation.x = Math.PI / 2;
      lente.position.set(0, 0.01, 0.23);
      const cristal = new THREE.Mesh(new THREE.CircleGeometry(0.045, 14), matCristal);
      cristal.position.set(0, 0.01, 0.316);
      const rec = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 8), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      rec.position.set(0.05, 0.06, 0.172);
      g.add(cuerpo, lente, cristal, rec);
      g.userData.tipoProp = "camara_tv";
      return g;
    }
    if (nombreClip.startsWith("foto_")) {
      const cuerpo = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.095, 0.075), matCuerpo);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.032, 0.055), matOsc);
      visor.position.set(0, 0.06, -0.005);
      const lente = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.036, 0.095, 14), matLente);
      lente.rotation.x = Math.PI / 2;
      lente.position.set(0, -0.005, 0.075);
      const cristal = new THREE.Mesh(new THREE.CircleGeometry(0.03, 14), matCristal);
      cristal.position.set(0, -0.005, 0.123);
      g.add(cuerpo, visor, lente, cristal);
      g.userData.tipoProp = "foto";
      return g;
    }
    if (nombreClip.startsWith("movil_")) {
      const tel = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.145, 0.009), matCuerpo);
      const pant = new THREE.Mesh(new THREE.PlaneGeometry(0.064, 0.132), new THREE.MeshBasicMaterial({ color: 0x6ec6ff }));
      pant.position.z = -0.0055;
      pant.rotation.y = Math.PI;
      g.add(tel, pant);
      g.userData.tipoProp = nombreClip === "movil_llamar" ? "movil_llamar" : "movil_mirar";
      return g;
    }
    return null;
  };

  const _vR = new THREE.Vector3();
  const _vL = new THREE.Vector3();
  const _vMid = new THREE.Vector3();
  const _vPalma = new THREE.Vector3();
  const _vNud = new THREE.Vector3();
  const _vFal = new THREE.Vector3();

  /** Calcula el hueco exacto de la palma derecha rodeado por los dedos cerrados (no la muñeca). */
  const centroPalmaDerecha = (destino: THREE.Vector3): boolean => {
    if (!actual) return false;
    const manoR = actual.getObjectByName("hand_r");
    if (!manoR) return false;
    manoR.getWorldPosition(_vR);
    const nud = actual.getObjectByName("middle_01_r");
    const fal = actual.getObjectByName("middle_02_r");
    const pul = actual.getObjectByName("thumb_02_r");
    if (nud && fal) {
      nud.getWorldPosition(_vNud);
      fal.getWorldPosition(_vFal);
      // Promedio entre nudillo, falange media y pulgar -> centro real del agarre
      destino.addVectors(_vNud, _vFal).multiplyScalar(0.5);
      if (pul) {
        pul.getWorldPosition(_vMid);
        destino.lerp(_vMid, 0.35);
      }
      return true;
    }
    destino.copy(_vR);
    return true;
  };

  const actualizarAccesorio = () => {
    if (!actual || !accesorioActual) return;
    if (!centroPalmaDerecha(_vPalma)) return;
    const tipo = accesorioActual.userData.tipoProp as string;
    if (tipo === "paraguas") {
      accesorioActual.position.copy(_vPalma);
      accesorioActual.rotation.set(-0.04, 0, -0.04);
    } else if (tipo === "micro") {
      accesorioActual.position.copy(_vPalma);
      accesorioActual.rotation.set(0.28, 0, 0.06);
    } else if (tipo === "camara_tv") {
      accesorioActual.position.set(_vPalma.x + 0.02, _vPalma.y + 0.09, _vPalma.z - 0.04);
      accesorioActual.rotation.set(0, 0, 0);
    } else if (tipo === "foto") {
      const manoL = actual.getObjectByName("middle_01_l") ?? actual.getObjectByName("hand_l");
      if (manoL) {
        manoL.getWorldPosition(_vL);
        _vMid.addVectors(_vPalma, _vL).multiplyScalar(0.5);
        accesorioActual.position.set(_vMid.x, _vMid.y + 0.01, _vMid.z + 0.03);
      } else {
        accesorioActual.position.copy(_vPalma);
      }
      accesorioActual.rotation.set(0, 0, 0);
    } else if (tipo === "movil_mirar") {
      accesorioActual.position.set(_vPalma.x, _vPalma.y + 0.025, _vPalma.z + 0.01);
      accesorioActual.rotation.set(-0.65, 0, 0);
    } else if (tipo === "movil_llamar") {
      accesorioActual.position.set(_vPalma.x + 0.015, _vPalma.y + 0.015, _vPalma.z);
      accesorioActual.rotation.set(0.08, -Math.PI / 2, 0.12);
    }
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
    const nueva = mixer.clipAction(baseClip);
    nueva.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).setLoop(THREE.LoopRepeat, Infinity).play();
    accionActual = nueva;
    const eq = TEAMS.find((t) => t.id === sel("pv2-equipo")) ?? TEAMS[0];
    const prop = crearAccesorioPreview(nombre, eq.color);
    if (prop) {
      scene.add(prop);
      accesorioActual = prop;
      actualizarAccesorio();
    }
  };

  const pintar = (grupo: THREE.Group) => {
    const eqTeam = TEAMS.find((t) => t.id === sel("pv2-equipo")) ?? TEAMS[0];
    const eq = equipacionDe(eqTeam.id, eqTeam.color, eqTeam.librea?.color2, eqTeam.nombre);
    const prenda = sel("pv2-prenda") as TipoPrendaV2;
    const esMono = prenda === "mono";
    const traje = sel("pv2-traje"), calzado = sel("pv2-calzado"), cabeza = sel("pv2-cabeza");
    const rostroSel = ROSTROS_V2.find((r) => r.clave === cabeza);
    const usarFoto = !!rostroSel;
    const estiloPelo = rostroSel
      ? estiloPeloMPFB2(rostroSel.ficha)
      : { malla: cabeza, mostrarCasquete: cabeza !== "Pelo_calvo", tintePelo: "#ffffff" };
    const peloActivo = estiloPelo.malla;
    let tris = 0;

    if (cabezaFoto) { cabezaFoto.removeFromParent(); cabezaFoto = null; }
    // Limpiar cuello de mono previo antes de re-evaluar
    const cuelloPrev = grupo.getObjectByName("Cuello_mono");
    if (cuelloPrev) cuelloPrev.removeFromParent();

    const tonoPiel = rostroSel ? pielNatural(rostroSel.ficha.tono) : "#c89578";
    const esMujer = sel("pv2-sexo") === "mujer";
    const mangaCorta = false;
    const cinturaY = traje === "Traje_chaqueta" ? (esMujer ? 0.68 : 0.84) : (esMujer ? 0.845 : 1.045);

    grupo.traverse((obj: any) => {
      if (!obj.isMesh) return;
      obj.frustumCulled = false;
      const pName: string = obj.parent?.name ?? "";
      const n: string = /^(Cuerpo_|Brazos_|Cabeza_|Ojos_|Casquete_|Traje_|Calzado_|Pelo_)/.test(pName) ? pName : String(obj.name).replace(/_\d+$/, "");
      const vis =
        n === "Cuerpo_base" ||
        (mangaCorta && n === "Brazos_corta") ||
        n === "Cabeza_base" ||
        n === "Ojos_base" ||
        (estiloPelo.mostrarCasquete && n === "Casquete_pelo") ||
        (peloActivo !== "Pelo_calvo" && n === peloActivo) ||
        n === traje ||
        n === calzado;
      obj.visible = vis;
      obj.morphTargetInfluences?.fill(0);
      if (!vis) return;
      const idx = obj.geometry.index;
      tris += idx ? idx.count / 3 : obj.geometry.attributes.position.count / 3;

      if (n === "Cabeza_base") {
        if (!obj.userData.origGeo) obj.userData.origGeo = obj.geometry.clone();
        obj.geometry = obj.userData.origGeo.clone();
        if (esMono) obj.geometry = sinTrapecios(obj.geometry, esMujer ? 1.246 : 1.542);
        if (usarFoto && rostroSel) {
          const asp = aspectoDe(rostroSel.ficha, HITOS_MPFB2.dxIris);
          proyectarRostroMPFB2(obj, rostroSel.ficha, texLoader, asp, { value: new THREE.Color(asp.pelo) });
        } else {
          proyectarRostroGenericoMPFB2(obj, {
            tonoPiel,
            peloColor: "#261e1a",
            barba: !esMujer,
            genero: esMujer ? "mujer" : "hombre",
          });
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
          if (m.name === "Mat_Calzado_zapato") { m.color.setScalar(0.18); m.roughness = 0.44; }
          else if (m.name === "Mat_Calzado_zapatilla") { m.color.setScalar(0.24); m.roughness = 0.78; }
          else if (m.name === "Mat_Calzado_bota") { m.color.set(esMono ? eq.mono.bota : "#1d2028"); m.roughness = 0.76; }
          if (m.name.startsWith("Mat_Traje_") && m.name !== "Mat_Traje_elegante") {
            aplicarTinteEquipoPBR(
              m,
              esMono ? eq.mono.base : (prenda === "camisa" ? eq.ropa.camisa : eq.ropa.base),
              {
                todoMono: esMono,
                prenda,
                patron: esMono ? eq.mono.patron : eq.ropa.patron,
                colorPantalonHex: esMono ? eq.mono.base : eq.ropa.pantalon,
                cinturaY,
                escala: esMujer ? 0.808 : 1,
                color2Hex: esMono ? eq.mono.panel : eq.ropa.panel,
                acentoHex: esMono ? eq.mono.acento : eq.ropa.acento,
                cinturonHex: eq.mono.cinturon,
                punoHex: eq.mono.puno,
                marcas: marcasEquipo(eq.nombre, {
                  equipoId: eq.id,
                  color: eqTeam.color,
                  color2: eqTeam.librea?.color2,
                  prenda,
                  piloto: esMono ? (rostroSel?.ficha.nombre ?? eqTeam.pilotos?.[0]?.nombre) : undefined,
                }),
              },
            );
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
        if (m.name === "Pelo_base") {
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

    if (esMono) {
      let malla: any = null;
      grupo.traverse((m: any) => { if (m.isSkinnedMesh && !malla) malla = m; });
      const k = malla?.skeleton.bones.findIndex((b: any) => b.name === "spine_03") ?? -1;
      if (k >= 0) {
        const cuello = cuelloMono(eq.mono.cuello, eq.mono.acento, eq.mono), s = esMujer ? 0.808 : 1;
        cuello.matrixAutoUpdate = false;
        cuello.matrix.copy(malla.skeleton.boneInverses[k]).multiply(new THREE.Matrix4().makeScale(s, s, s));
        malla.skeleton.bones[k].add(cuello);
      }
    }

    stats.textContent = `${Math.round(tris)} tris · ${sel("pv2-lod").toUpperCase()}`;
  };

  const clipsPorCuerpo = new Map<string, Map<string, THREE.AnimationClip>>();
  const cargar = async () => {
    try {
      const clave = `${sel("pv2-sexo")}_${sel("pv2-lod")}`;
      stats.textContent = "Cargando…";
      let g = cache.get(clave);
      if (!g) {
        const loader = await getSharedDracoGltfLoader();
        const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}assets/paddock/personajes/v2/${clave}.glb`);
        g = gltf.scene;
        const sexo = sel("pv2-sexo") as "hombre" | "mujer";
        clipsPorCuerpo.set(clave, prepararClipsV2(await cargarAnimacionesV2(), g, sexo === "mujer" ? 0.67 / ESCALA_V2.mujer : undefined));
        g.scale.setScalar(ESCALA_V2[sexo]);
        cache.set(clave, g);
      }
      if (!vivo) return;
      clipsMapa = clipsPorCuerpo.get(clave)!;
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
  for (const id of ["pv2-equipo", "pv2-prenda", "pv2-traje", "pv2-calzado", "pv2-cabeza"]) {
    root.querySelector<HTMLSelectElement>(`#${id}`)!.onchange = () => {
      if (id === "pv2-prenda") {
        const p = sel("pv2-prenda");
        const sTraje = root.querySelector<HTMLSelectElement>("#pv2-traje")!;
        const sCalz = root.querySelector<HTMLSelectElement>("#pv2-calzado")!;
        sTraje.value = p === "chaqueta" || p === "chaleco" ? "Traje_chaqueta" : "Traje_casual";
        sCalz.value = p === "mono" ? "Calzado_bota" : (p === "camisa" || p === "chaqueta" || p === "chaleco" ? "Calzado_zapato" : "Calzado_zapatilla");
      }
      if (actual) pintar(actual);
    };
  }

  const reloj = new THREE.Clock();
  let tiempoExpr = 0;
  let raf = 0;
  const TEXTO_DEMO_VISEMAS = "Hemos trabajado muy duro en el ritmo de carrera y la estrategia de neumáticos para mañana.";
  const bucle = () => {
    if (!vivo) return;
    raf = requestAnimationFrame(bucle);
    const dt = Math.min(reloj.getDelta(), 0.05);
    tiempoExpr += dt;
    if (mixer) mixer.update(dt);
    actualizarAccesorio();
    if (actual) {
      const cab = actual.getObjectByName("Cabeza_base") as THREE.Mesh | undefined;
      if (cab?.morphTargetInfluences) {
        const exprSel = sel("pv2-expr");
        const animSel = sel("pv2-anim");
        const habla = exprSel === "hablando" || animSel === "hablar" || animSel === "sentado_hablar" || animSel === "micro_hablar";
        const emocion: EmocionFacialV2 = exprSel === "sonrisa" || exprSel === "seriedad" || exprSel === "enfado" ? exprSel : "neutra";
        const estado = calcularEstadoFacialV2({
          tiempo: tiempoExpr,
          semilla: 17,
          habla,
          apertura: habla ? 0.92 : 0,
          texto: habla ? TEXTO_DEMO_VISEMAS : undefined,
          emocion,
        });
        aplicarExpresionMPFB2(cab, estado, Math.min(1, dt * 18));
      }
    }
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
