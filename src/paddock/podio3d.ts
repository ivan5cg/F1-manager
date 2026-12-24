// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Podio en 3D tras la carrera o la sprint: los tres primeros en sus cajones con el trofeo, el champán y el confeti, y la
// gente del equipo celebrando abajo. Va dentro de la pantalla de resultados (podium.ts), que conserva el podio dibujado
// si esto no se puede montar. Todo se construye por código: no descarga nada más que los personajes del paddock.
import * as THREE from "three";
import { esperaGpu, esperaShaders } from "../ui/precompila";
import { BRANDS, FONT } from "../ui/livery";
import { reducedMotion } from "../ui/visual";
import { entornoDeSala, sueltaEntornoDeSala } from "./luzSala3d";
import { crearRejilla } from "./navegacion";
import { GestorPersonajes, type AnimacionPersonaje } from "./personajes";
import { cargarRecursosV2 } from "./personajesV2";
import { opcionesDePiloto } from "./pilotos";

export interface EquipoPodio { id: string; nombre: string; color: string; color2?: string }

export interface OpcionesPodio3D {
  contenedor: HTMLElement;
  /** Primero, segundo y tercero. */
  pilotos: { nombre: string; equipo: EquipoPodio }[];
  /** De qué equipo es la gente de abajo. */
  aficion: EquipoPodio;
  /** Rótulo del fondo: «GP de Italia». */
  titulo: string;
  calidad: 0 | 1 | 2;
  semilla: number;
}

/** Cajones del 1.º, 2.º y 3.º vistos de frente: el segundo a la izquierda de la imagen. */
const CAJONES = [{ x: 0, alto: 0.78 }, { x: -1.75, alto: 0.5 }, { x: 1.75, alto: 0.32 }];
const METALES = [0xe8b530, 0xc9d0d8, 0xb87333];
const FONDO_Z = -1.9, SUELO = -1.7;
/** Segundos de cada parte: aplausos, trofeos (primero el ganador), champán y otra vez trofeos. */
const T_GANADOR = 1.6, T_SEGUNDO = 3.4, T_TERCERO = 4.8, T_CHAMPAN = 9.5, T_FIN_CHAMPAN = 16.5, T_CICLO = 24;

function lienzo(w: number, h: number, pinta: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  pinta(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Copa por revolución, con el agarre a media altura en el origen. */
function geoCopa(): THREE.BufferGeometry {
  const p = [[0, -0.17], [0.075, -0.17], [0.075, -0.14], [0.03, -0.12], [0.018, -0.07], [0.022, -0.03], [0.07, 0.01], [0.1, 0.07], [0.108, 0.15], [0.118, 0.2], [0.108, 0.2], [0.09, 0.09], [0, 0.03]];
  return new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), 20);
}
function geoBotella(): THREE.BufferGeometry {
  const p = [[0, -0.13], [0.047, -0.13], [0.05, -0.11], [0.05, 0.05], [0.04, 0.1], [0.018, 0.15], [0.016, 0.22], [0.02, 0.225], [0.02, 0.24], [0, 0.24]];
  return new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), 14);
}

export async function montarPodio3D(o: OpcionesPodio3D): Promise<{ dispose(): void } | null> {
  if (o.pilotos.length < 3) return null;
  const recursos = await cargarRecursosV2();
  if (!o.contenedor.isConnected) return null;
  const quieto = reducedMotion(), sombras = o.calidad > 0;
  let vivo = true;
  const sueltos: { dispose(): void }[] = [];
  const guarda = <T extends { dispose(): void }>(x: T): T => { sueltos.push(x); return x; };

  const renderer = new THREE.WebGLRenderer({ antialias: o.calidad > 0, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = sombras;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, [1, 1.5, 2][o.calidad]));
  renderer.domElement.className = "podio3d-lienzo";
  o.contenedor.appendChild(renderer.domElement);

  // ---------------------------------------------------------------- luz y cielo
  const scene = new THREE.Scene();
  scene.background = guarda(lienzo(8, 256, (g) => {
    const d = g.createLinearGradient(0, 0, 0, 256);
    d.addColorStop(0, "#3f7fc4"); d.addColorStop(0.6, "#a9cdea"); d.addColorStop(1, "#dfeaf2");
    g.fillStyle = d; g.fillRect(0, 0, 8, 256);
  }));
  if (o.calidad > 0) { scene.environment = entornoDeSala(renderer); scene.environmentIntensity = 0.5; }
  scene.add(new THREE.HemisphereLight(0xe6f1ff, 0x5a5f66, o.calidad > 0 ? 1.1 : 2.2));
  const sol = new THREE.DirectionalLight(0xfff2dc, 1.9);
  sol.position.set(-5, 8, 9);
  sol.castShadow = sombras;
  Object.assign(sol.shadow.camera, { left: -6, right: 6, top: 6, bottom: -5, near: 1, far: 26 });
  sol.shadow.mapSize.set(o.calidad === 2 ? 2048 : 1024, o.calidad === 2 ? 2048 : 1024);
  sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.03;
  scene.add(sol, sol.target);

  // ---------------------------------------------------------------- tarima, cajones y fondo
  const caja = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material | THREE.Material[]) => {
    const m = new THREE.Mesh(guarda(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y + h / 2, z);
    m.castShadow = m.receiveShadow = sombras;
    scene.add(m);
    return m;
  };
  const liso = (color: THREE.ColorRepresentation, rug = 0.8) => guarda(new THREE.MeshStandardMaterial({ color, roughness: rug }));
  const oscuro = liso(0x191d25), gris = liso(0x59606b);
  const ganador = o.pilotos[0].equipo;
  caja(9.4, 0.12, 4, 0, -0.12, 0, liso(0x2b303a, 0.6));
  // frente de la tarima, con el rótulo del gran premio
  const frente = guarda(new THREE.MeshStandardMaterial({ roughness: 0.7, map: guarda(lienzo(1024, 176, (g) => {
    g.fillStyle = "#11151c"; g.fillRect(0, 0, 1024, 176);
    g.fillStyle = ganador.color; g.fillRect(0, 0, 1024, 14);
    g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `italic 900 92px ${FONT}`;
    g.fillText(o.titulo.toUpperCase(), 512, 100, 960);
  })) }));
  caja(9.4, 1.55, 0.1, 0, -1.67, 1.98, [oscuro, oscuro, oscuro, oscuro, frente, oscuro]);
  CAJONES.forEach((c, i) => {
    const eq = o.pilotos[i].equipo;
    const h = Math.round((256 * c.alto) / 1.6); // el lienzo tiene la forma del cajón, para no deformar el número
    const cara = guarda(new THREE.MeshStandardMaterial({ roughness: 0.6, map: guarda(lienzo(256, h, (g) => {
      g.fillStyle = "#f4f6f9"; g.fillRect(0, 0, 256, h);
      g.fillStyle = eq.color; g.fillRect(0, 0, 256, 11);
      g.fillStyle = "#11151c"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `900 ${Math.round((h - 11) * 0.98)}px ${FONT}`;
      g.fillText(String(i + 1), 128, 11 + (h - 11) * 0.54);
    })) }));
    const blanco = liso(0xe9edf2, 0.6);
    caja(1.6, c.alto, 1.25, c.x, 0, -0.35, [blanco, blanco, liso(0x343a45), blanco, cara, blanco]);
  });
  // fondo: patrocinadores (los inventados de las libreas) y un estandarte del color de cada equipo
  const fondo = guarda(new THREE.MeshStandardMaterial({ roughness: 0.9, map: guarda(lienzo(1024, 512, (g) => {
    g.fillStyle = "#0f1a2e"; g.fillRect(0, 0, 1024, 512);
    g.textAlign = "center"; g.textBaseline = "middle"; g.font = `italic 900 44px ${FONT}`;
    for (let f = 0; f < 5; f++) for (let c = 0; c < 5; c++) {
      g.fillStyle = (f + c) % 3 === 0 ? "#ffd84a" : "#c9d6ea";
      g.fillText(BRANDS[(f * 3 + c * 5) % BRANDS.length][0], c * 205 + 102, f * 102 + 52, 180);
    }
  })) }));
  caja(9.2, 4.3, 0.12, 0, 0, FONDO_Z, [oscuro, oscuro, oscuro, oscuro, fondo, oscuro]);
  for (const x of [-4.75, 4.75]) caja(0.16, 4.7, 0.16, x, -0.1, FONDO_Z + 0.1, gris);
  caja(9.8, 0.2, 0.9, 0, 4.4, FONDO_Z + 0.35, oscuro);
  // asfalto de abajo
  const asfalto = new THREE.Mesh(guarda(new THREE.PlaneGeometry(40, 24)), liso(0x44484f, 0.95));
  asfalto.rotation.x = -Math.PI / 2; asfalto.position.set(0, SUELO, 6); asfalto.receiveShadow = sombras;
  scene.add(asfalto);

  // ---------------------------------------------------------------- gente
  const equipos = [...o.pilotos.map((p) => p.equipo), o.aficion];
  const gente = new GestorPersonajes(crearRejilla(40, 40, 1), { color: o.aficion.color, rol: "jefe", esJugador: true, equipoId: o.aficion.id }, [], o.semilla, { x: 0, z: 18 },
    undefined, new Map(equipos.map((e) => [e.id, e.nombre])));
  gente.avatar.grupo.visible = false;
  gente.fijarSombras(sombras);
  scene.add(gente.raiz);
  await Promise.resolve(); // que el gestor recoja los modelos ya cargados
  const abajo = [0, 5, 9][o.calidad];
  gente.colocarEnSitios([
    ...o.pilotos.slice(0, 3).map((p, i) => ({
      x: CAJONES[i].x, y: CAJONES[i].alto, z: -0.3, yaw: 0, rol: "piloto" as const, animacion: "celebrar" as AnimacionPersonaje, color: p.equipo.color, color2: p.equipo.color2,
      opciones: opcionesDePiloto(p.nombre, p.equipo.color, p.equipo.color2 ?? "#f4f4f4", { equipoId: p.equipo.id }),
    })),
    ...Array.from({ length: abajo }, (_, i) => ({
      x: (i - (abajo - 1) / 2) * (6.6 / abajo) + (i % 2 ? 0.16 : -0.1), y: SUELO, z: 4.1 + (i % 3) * 0.62, yaw: Math.PI + (((i * 37) % 11) - 5) * 0.05,
      rol: i % 4 === 1 ? "ingeniero" as const : "mecanico" as const, genero: i % 3 === 1 ? "mujer" as const : "hombre" as const,
      animacion: "celebrar" as AnimacionPersonaje, color: o.aficion.color, color2: o.aficion.color2, opciones: { equipoId: o.aficion.id, semilla: o.semilla + i * 17 },
    })),
  ]);
  const nuevos = gente.tieneClip(0, "trofeo");
  /** Clip del podio o, con los personajes antiguos, el de celebrar. */
  const clip = (c: AnimacionPersonaje): AnimacionPersonaje => (nuevos ? c : "celebrar");

  // trofeos y botellas en la mano; con los personajes antiguos, el trofeo se queda en el cajón
  const copa = guarda(geoCopa()), botella = guarda(geoBotella()), vidrio = guarda(new THREE.MeshStandardMaterial({ color: 0x1d4a2c, roughness: 0.18, metalness: 0.1 }));
  const copas: THREE.Mesh[] = [], botellas: THREE.Mesh[] = [];
  const sitios = recursos?.accesorios.hombre;
  for (let i = 0; i < 3; i++) {
    const metal = guarda(new THREE.MeshStandardMaterial({ color: METALES[i], roughness: 0.25, metalness: o.calidad > 0 ? 0.85 : 0.2 }));
    const c = new THREE.Mesh(copa, metal), b = new THREE.Mesh(botella, vidrio);
    c.scale.setScalar(i === 0 ? 1.25 : 1);
    c.castShadow = b.castShadow = sombras;
    if (nuevos && sitios) { botellas.push(b); b.visible = false; }
    else { c.position.set(CAJONES[i].x + 0.55, CAJONES[i].alto + 0.17 * c.scale.x, 0.05); scene.add(c); }
    copas.push(c);
  }
  // el gestor cambia el modelo al variar el detalle (en calidad baja, nada más empezar): se cuelgan otra vez del nuevo
  const colgados: (THREE.Object3D | undefined)[] = [];
  const cuelga = () => {
    if (!botellas.length) return;
    for (let i = 0; i < 3; i++) {
      const modelo = gente.modeloDeSitio(i);
      if (!modelo || modelo === colgados[i]) continue;
      colgados[i] = modelo;
      for (const [malla, nombre] of [[copas[i], "trofeo"], [botellas[i], "botella"]] as const) {
        const sitio = sitios.get(nombre), g = new THREE.Group();
        g.matrixAutoUpdate = false; g.matrix.copy(sitio.matriz); g.add(malla);
        modelo.getObjectByName(sitio.hueso)?.add(g);
      }
    }
  };

  // ---------------------------------------------------------------- confeti y champán
  const rnd = ((h) => () => ((h = (h * 1103515245 + 12345) >>> 0) / 4294967296))(o.semilla + 11);
  const nConf = quieto ? 0 : [60, 140, 240][o.calidad];
  const confMat = guarda(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6 }));
  const confeti = new THREE.InstancedMesh(guarda(new THREE.PlaneGeometry(0.05, 0.08)), confMat, Math.max(1, nConf));
  confeti.count = nConf; confeti.frustumCulled = false;
  const trozos = Array.from({ length: nConf }, () => ({ x: (rnd() - 0.5) * 9, y: rnd() * 6 + 0.4, z: (rnd() - 0.4) * 5, v: 0.5 + rnd() * 0.6, f: rnd() * 7, g: 2 + rnd() * 4 }));
  const tonos = [ganador.color, "#ffd84a", "#ffffff", ganador.color2 ?? ganador.color];
  trozos.forEach((_, i) => confeti.setColorAt(i, new THREE.Color(tonos[i % tonos.length])));
  scene.add(confeti);
  const nGotas = quieto || !botellas.length ? 0 : [120, 260, 440][o.calidad];
  const gotas = Array.from({ length: nGotas }, () => ({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), t: 0 }));
  const espuma = new THREE.InstancedMesh(guarda(new THREE.IcosahedronGeometry(0.022, 0)), guarda(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, transparent: true, opacity: 0.85 })), Math.max(1, nGotas));
  espuma.count = nGotas; espuma.frustumCulled = false;
  scene.add(espuma);
  const pieza = new THREE.Object3D(), boca = new THREE.Vector3(), giroB = new THREE.Quaternion();
  let siguiente = 0;
  const mueveParticulas = (dt: number, t: number, champan: boolean) => {
    trozos.forEach((c, i) => {
      c.y -= c.v * dt;
      if (c.y < -1.4) { c.y = 5.6; c.x = (rnd() - 0.5) * 9; }
      pieza.position.set(c.x + Math.sin(t * 1.3 + c.f) * 0.18, c.y, c.z);
      pieza.rotation.set(t * c.g, t * c.g * 0.7 + c.f, 0);
      pieza.scale.setScalar(1);
      pieza.updateMatrix();
      confeti.setMatrixAt(i, pieza.matrix);
    });
    confeti.instanceMatrix.needsUpdate = true;
    if (!nGotas) return;
    if (champan) for (let k = 0; k < Math.ceil(nGotas * dt * 0.95); k++) {
      const b = botellas[siguiente % botellas.length], q = gotas[siguiente++ % nGotas];
      b.localToWorld(boca.set(0, 0.24, 0));
      b.getWorldQuaternion(giroB);
      q.p.copy(boca); q.t = 1.25;
      q.v.set((rnd() - 0.5) * 0.28, 1, (rnd() - 0.5) * 0.28).applyQuaternion(giroB).multiplyScalar(3.4 + rnd() * 1.8);
    }
    gotas.forEach((q, i) => {
      if (q.t > 0) { q.t -= dt; q.v.y -= 7.5 * dt; q.p.addScaledVector(q.v, dt); }
      pieza.position.copy(q.p); pieza.rotation.set(0, 0, 0);
      pieza.scale.setScalar(q.t > 0 ? 0.3 + (1.25 - q.t) * 0.35 : 0.0001);
      pieza.updateMatrix();
      espuma.setMatrixAt(i, pieza.matrix);
    });
    espuma.instanceMatrix.needsUpdate = true;
  };

  // ---------------------------------------------------------------- cámara y guion
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);
  const redimensionar = () => {
    const w = o.contenedor.clientWidth || 1, h = o.contenedor.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
  };
  const ro = new ResizeObserver(redimensionar);
  ro.observe(o.contenedor);
  redimensionar();
  let visible = true;
  const io = new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; });
  io.observe(o.contenedor);
  const mira = new THREE.Vector3(), destino = new THREE.Vector3(), objetivo = new THREE.Vector3(0, 1.35, 0);
  /** Plano general que respira despacio; cuando el ganador levanta la copa, se acerca a él. */
  const planifica = (t: number, k: number) => {
    const cerca = !quieto && t > T_GANADOR + 0.5 && t < T_SEGUNDO + 0.6;
    const ancho = cerca ? 2.6 : 5.9, alto = cerca ? 2.7 : 4.1; // metros que tienen que caber
    const tg = Math.tan((camera.fov * Math.PI) / 360), d = Math.max(alto / 2 / tg, ancho / 2 / (tg * camera.aspect));
    const giro = quieto ? 0 : Math.sin(t * 0.26) * 0.16;
    mira.set(0, cerca ? 1.95 : 1.3, 0);
    destino.set(Math.sin(giro) * d, mira.y + (cerca ? 0.1 : 0.35), Math.cos(giro) * d);
    camera.position.lerp(destino, k);
    objetivo.lerp(mira, k);
    camera.lookAt(objetivo);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };
  const estados: (AnimacionPersonaje | null)[] = [];
  const pon = (i: number, c: AnimacionPersonaje) => { if (estados[i] !== c) { estados[i] = c; gente.animarNpc(i, clip(c)); } };
  const guion = (t: number) => {
    const champan = !quieto && t >= T_CHAMPAN && t < T_FIN_CHAMPAN;
    [T_GANADOR, T_SEGUNDO, T_TERCERO].forEach((t0, i) => {
      const c = champan ? "champan" : quieto || t >= t0 ? "trofeo" : "celebrar";
      pon(i, c);
      if (nuevos) { copas[i].visible = c === "trofeo"; if (botellas[i]) botellas[i].visible = c === "champan"; }
    });
    for (let i = 0; i < abajo; i++) pon(3 + i, (i + Math.floor(t / 5)) % 4 === 0 ? "celebrar" : "festeja");
    return champan && t > T_CHAMPAN + 0.7;
  };

  const frustum = new THREE.Frustum(), m4 = new THREE.Matrix4();
  let t = 0, ultimo = performance.now(), raf = 0;
  const avanza = (dt: number, k: number) => {
    t += dt;
    if (t > T_CICLO) t = T_SEGUNDO + 1; // a partir de la segunda vuelta no se repiten los aplausos
    const champan = guion(t);
    planifica(t, k);
    m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(m4);
    gente.actualizar(quieto ? 0.0001 : dt, camera, frustum, false);
    cuelga();
    scene.updateMatrixWorld();
    mueveParticulas(dt, t, champan);
  };
  const dispose = () => {
    if (!vivo) return;
    vivo = false;
    cancelAnimationFrame(raf);
    ro.disconnect(); io.disconnect();
    gente.dispose();
    confeti.dispose(); espuma.dispose();
    for (const x of sueltos) x.dispose();
    sol.shadow.map?.dispose();
    sueltaEntornoDeSala(renderer);
    renderer.dispose(); renderer.forceContextLoss();
    renderer.domElement.remove();
  };
  const bucle = (ahora: number) => {
    if (!vivo) return;
    // la pantalla de resultados se cambia por otra sin avisar
    if (!o.contenedor.isConnected) { dispose(); return; }
    raf = requestAnimationFrame(bucle);
    const dt = Math.min(0.1, Math.max(0, (ahora - ultimo) / 1000));
    ultimo = ahora;
    if (!visible || document.visibilityState !== "visible") return;
    avanza(dt, 1 - Math.exp(-dt * 2.2));
    renderer.render(scene, camera);
  };
  cuelga();
  avanza(0, 1);
  const sigue = await esperaShaders(renderer, () => renderer.compile(scene, camera), () => vivo && o.contenedor.isConnected, 8000);
  if (!sigue) { dispose(); return null; }
  renderer.render(scene, camera);
  await esperaGpu(renderer, () => vivo && o.contenedor.isConnected, 5000);
  ultimo = performance.now();
  raf = requestAnimationFrame(bucle);
  return { dispose };
}
