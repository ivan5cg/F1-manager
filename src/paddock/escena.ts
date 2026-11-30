// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Escena 3D del paddock (bloque 1): recinto de 250 × 120 m, piezas provisionales cargadas con kit3d.ts,
// cámara orbital de estilo Los Sims, tocar para ir por A* con indicador de destino, calidades q0/q1/q2
// y telemetría en vivo para la prueba de carga con hasta 40 personajes animados.
import * as THREE from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { cargaPieza, clonaPieza, pintaEquipo, ancla } from "../ui/kit3d";
import { crearRejilla, bloquearCaja, bloquearPieza, type RejillaNav, type Punto2D } from "./navegacion";
import { GestorPersonajes, TODOS_LOS_ROLES, type AnimacionPersonaje, type PersonajeInstancia, type RolPersonaje } from "./personajes";

export type CalidadPaddock = 0 | 1 | 2;

export const RECINTO_ANCHO = 250;
export const RECINTO_FONDO = 120;
export const LIMITE_POR_CALIDAD: Record<CalidadPaddock, number> = { 0: 12, 1: 25, 2: 40 };

export interface EquipoPaddock {
  id: string;
  nombre: string;
  color: string;
  color2?: string;
}

export interface MetricasPaddock {
  fps: number;
  fpsMedio: number;
  fpsMin: number;
  llamadas: number;
  triangulos: number;
  geometrias: number;
  texturas: number;
  memoriaMb: number | null;
  personajesActivos: number;
  personajesVisibles: number;
  personajesAnimados: number;
  calidad: CalidadPaddock;
  piezasCargadas: number;
  piezasTotal: number;
}

export interface OpcionesEscena {
  contenedor: HTMLElement;
  equipos: EquipoPaddock[];
  equipoJugador: string;
  calidadInicial?: CalidadPaddock;
  cantidadInicial?: number;
  hora?: "dia" | "tarde" | "noche";
  onMetricas?: (m: MetricasPaddock) => void;
}

export interface ControlEscena {
  fijarCalidad(q: CalidadPaddock, ajustarLimite?: boolean): void;
  fijarCantidad(n: number): void;
  centrarAvatar(): void;
  irA(destino: Punto2D): Punto2D[];
  fijarModoMuestra(on: boolean, anim?: AnimacionPersonaje): void;
  fijarAnimacionMuestra(anim: AnimacionPersonaje): void;
  estado(): { calidad: CalidadPaddock; cantidad: number; seguir: boolean; avatar: Punto2D };
  dispose(): void;
}

/** Comprueba si el navegador soporta WebGL2 (necesario para el paddock 3D; sin él se usa respaldo 2D). */
export function soportaWebGL2(): boolean {
  try {
    const cv = document.createElement("canvas");
    return !!cv.getContext("webgl2");
  } catch {
    return false;
  }
}

/** Textura procedural del suelo de 250 × 120 m: asfalto del paddock, calle de boxes y plaza central. */
function texturaSuelo(): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 1024;
  cv.height = 512;
  const g = cv.getContext("2d")!;

  // Asfalto base
  g.fillStyle = "#2b2f36";
  g.fillRect(0, 0, cv.width, cv.height);

  // Grano sutil
  g.fillStyle = "rgba(255,255,255,0.025)";
  for (let i = 0; i < 4000; i++) {
    const x = ((i * 7919) % cv.width);
    const y = ((i * 104729) % cv.height);
    g.fillRect(x, y, 2, 2);
  }

  const toX = (wx: number) => ((wx + RECINTO_ANCHO / 2) / RECINTO_ANCHO) * cv.width;
  const toY = (wz: number) => ((wz + RECINTO_FONDO / 2) / RECINTO_FONDO) * cv.height;

  // Zona de pit lane al norte (z < -48)
  g.fillStyle = "#21252b";
  g.fillRect(0, 0, cv.width, toY(-48));
  g.strokeStyle = "rgba(255,255,255,0.45)";
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, toY(-51));
  g.lineTo(cv.width, toY(-51));
  g.stroke();

  // Paseo principal frente a garajes y plaza central (hormigón claro)
  g.fillStyle = "#3a404a";
  g.fillRect(toX(-105), toY(-29), toX(105) - toX(-105), toY(18) - toY(-29));

  // Plaza central destacada
  g.fillStyle = "#454c58";
  g.fillRect(toX(-32), toY(-18), toX(32) - toX(-32), toY(14) - toY(-18));
  g.strokeStyle = "rgba(255,255,255,0.14)";
  g.lineWidth = 2;
  g.strokeRect(toX(-32), toY(-18), toX(32) - toX(-32), toY(14) - toY(-18));

  // Paso de peatones de entrada desde los torniquetes (sur)
  g.fillStyle = "#4d5460";
  g.fillRect(toX(-5), toY(14), toX(5) - toX(-5), toY(54) - toY(14));

  // Cuadrícula muy suave cada 10 m para leer la escala
  g.strokeStyle = "rgba(255,255,255,0.035)";
  g.lineWidth = 1;
  for (let x = -120; x <= 120; x += 10) {
    const px = toX(x);
    g.beginPath(); g.moveTo(px, 0); g.lineTo(px, cv.height); g.stroke();
  }
  for (let z = -50; z <= 50; z += 10) {
    const py = toY(z);
    g.beginPath(); g.moveTo(0, py); g.lineTo(cv.width, py); g.stroke();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

interface ColocacionPieza {
  clave: string;
  x: number;
  z: number;
  rotY: number;
  color?: string;
  color2?: string;
  /** Caja provisional síncrona (metros locales) para bloquear A* al instante antes de cargar el .glb. */
  cajaFallback: [[number, number, number], [number, number, number]];
}

/** Disposición de prueba del recinto de 250 × 120 m usando las piezas provisionales de public/assets/paddock/. */
function planoDePrueba(equipos: EquipoPaddock[]): ColocacionPieza[] {
  const out: ColocacionPieza[] = [];
  const list = equipos.length ? equipos : [{ id: "muro", nombre: "Equipo", color: "#e3261c", color2: "#f4f4f4" }];

  // 1. Fila de garajes al norte (z = -38, fachada mirando a +Z hacia la plaza)
  const nGarajes = Math.min(11, list.length);
  const xIni = -(4 + nGarajes * 10 + 4) / 2;
  out.push({ clave: "exterior/garaje_extremo_izq", x: xIni, z: -38, rotY: 0, cajaFallback: [[0, 0, -10], [4, 6.6, 10.1]] });
  for (let i = 0; i < nGarajes; i++) {
    const eq = list[i];
    out.push({
      clave: "exterior/garaje_modulo",
      x: xIni + 4 + i * 10,
      z: -38,
      rotY: 0,
      color: eq.color,
      color2: eq.color2 ?? "#f4f4f4",
      cajaFallback: [[0, -0.1, -10], [10, 6, 10.05]],
    });
  }
  out.push({ clave: "exterior/garaje_extremo_der", x: xIni + 4 + nGarajes * 10, z: -38, rotY: 0, cajaFallback: [[0, 0, -10], [4, 6.6, 10.1]] });

  // 2. Dirección de carrera (oeste de los garajes) y centro médico (este de los garajes)
  out.push({ clave: "exterior/direccion_carrera", x: xIni - 12, z: -38, rotY: 0, cajaFallback: [[-5.7, 0, -5.7], [5.7, 13.6, 5.7]] });
  out.push({ clave: "exterior/centro_medico", x: xIni + 4 + nGarajes * 10 + 14, z: -38, rotY: 0, cajaFallback: [[-5, 0, -4], [5, 4, 4.07]] });

  // 3. Sala de prensa al oeste de la plaza (mirando a +X)
  out.push({ clave: "exterior/sala_prensa", x: -92, z: -4, rotY: Math.PI / 2, cajaFallback: [[-7.15, 0, -5.15], [7.15, 5.5, 5.15]] });

  // 4. Fila de hospitalities al sur (z = +26, rotadas π para mirar al norte hacia la plaza)
  const hospSpots: { x: number; clave: string; caja: [[number, number, number], [number, number, number]] }[] = [
    { x: -78, clave: "exterior/hospitality_mediana", caja: [[-9.83, 0, -4.65], [9.83, 7.5, 5.9]] },
    { x: -42, clave: "exterior/hospitality_grande", caja: [[-12.83, 0, -6.15], [12.83, 11.1, 7.4]] },
    { x: 0, clave: "exterior/hospitality_grande", caja: [[-12.83, 0, -6.15], [12.83, 11.1, 7.4]] },
    { x: 42, clave: "exterior/hospitality_mediana", caja: [[-9.83, 0, -4.65], [9.83, 7.5, 5.9]] },
    { x: 76, clave: "exterior/hospitality_pequena", caja: [[-7.83, 0, -4.15], [7.83, 4.05, 5.4]] },
  ];
  hospSpots.forEach((h, i) => {
    const eq = list[i % list.length];
    out.push({ clave: h.clave, x: h.x, z: 26, rotY: Math.PI, color: eq.color, color2: eq.color2, cajaFallback: h.caja });
  });

  // 5. Camiones de equipo (oficina técnica) al fondo sur (z = +46)
  for (let i = 0; i < 4; i++) {
    const eq = list[(i + 5) % list.length];
    out.push({
      clave: "exterior/camion_equipo",
      x: -66 + i * 44,
      z: 46,
      rotY: Math.PI,
      color: eq.color,
      color2: eq.color2 ?? "#f4f4f4",
      cajaFallback: [[-8.2, 0, -1.27], [8.2, 4, 2.1]],
    });
  }

  // 6. Plaza central: pantalla de cronometraje, tablón, quiosco, bancos, farolas y torniquetes
  out.push({ clave: "exterior/pantalla_crono", x: -16, z: -8, rotY: 0.25, cajaFallback: [[-1.5, 0, -0.15], [1.5, 3.8, 0.16]] });
  out.push({ clave: "exterior/tablon", x: 16, z: -8, rotY: -0.25, cajaFallback: [[-1.5, 0, -0.05], [1.5, 2.4, 0.05]] });
  out.push({ clave: "exterior/quiosco", x: 38, z: -2, rotY: -Math.PI / 2, color2: "#ffd84a", cajaFallback: [[-1.8, 0, -1.8], [1.8, 2.8, 1.8]] });
  for (const bx of [-24, -8, 8, 24]) {
    out.push({ clave: "exterior/banco", x: bx, z: 10, rotY: Math.PI, cajaFallback: [[-1, 0, -0.22], [1, 0.5, 0.22]] });
  }
  for (const fx of [-55, -25, 25, 55]) {
    out.push({ clave: "exterior/farola", x: fx, z: -20, rotY: 0, cajaFallback: [[-0.3, 0, -0.08], [0.3, 5.15, 0.35]] });
  }
  out.push({ clave: "exterior/torniquetes", x: 0, z: 54, rotY: Math.PI, cajaFallback: [[-3.1, 0, -0.6], [3.1, 2.9, 0.6]] });

  return out;
}

/** Construye una caja sencilla de respaldo cuando una pieza .glb no está disponible. */
function cajaRespaldo(caja: [[number, number, number], [number, number, number]], color?: string): THREE.Mesh {
  const [lo, hi] = caja;
  const sx = Math.max(0.2, hi[0] - lo[0]);
  const sy = Math.max(0.2, hi[1] - lo[1]);
  const sz = Math.max(0.2, hi[2] - lo[2]);
  const geo = new THREE.BoxGeometry(sx, sy, sz);
  const mat = new THREE.MeshStandardMaterial({ color: color ?? "#6c7380", roughness: 0.78, metalness: 0.12 });
  const m = new THREE.Mesh(geo, mat);
  m.position.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Monta la escena 3D interactiva del paddock en `opts.contenedor`. */
export function crearEscenaPaddock(opts: OpcionesEscena): ControlEscena {
  const { contenedor, equipos, equipoJugador } = opts;
  let calidad: CalidadPaddock = opts.calidadInicial ?? 2;
  let cantidad = opts.cantidadInicial ?? LIMITE_POR_CALIDAD[calidad];
  let vivo = true;

  // 1. Renderizador WebGL
  const renderer = new THREE.WebGLRenderer({ antialias: calidad > 0, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.className = "pdk-canvas";
  renderer.domElement.style.touchAction = "none";
  contenedor.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const skyHex = opts.hora === "noche" ? 0x0c111c : opts.hora === "tarde" ? 0x6f82a3 : 0x7da9d9;
  scene.background = new THREE.Color(skyHex);
  scene.fog = new THREE.Fog(skyHex, 115, 290);

  // 2. Cámara orbital estilo Los Sims (~45°)
  const camera = new THREE.PerspectiveCamera(44, 1, 0.5, 420);
  const camState = {
    objetivo: new THREE.Vector3(0, 0, 4),
    distancia: 34,
    azimut: 0.38,
    inclinacion: 0.76,
    seguir: true,
  };
  const actualizarCamara = () => {
    const d = camState.distancia;
    const h = d * Math.sin(camState.inclinacion);
    const r = d * Math.cos(camState.inclinacion);
    camera.position.set(
      camState.objetivo.x + r * Math.sin(camState.azimut),
      h,
      camState.objetivo.z + r * Math.cos(camState.azimut),
    );
    camera.lookAt(camState.objetivo.x, 1.0, camState.objetivo.z);
  };

  // 3. Iluminación (cielo + sol direccional + HDR opcional en q1/q2)
  const hemi = new THREE.HemisphereLight(opts.hora === "noche" ? 0x455880 : 0xddeeff, 0x3b3d42, opts.hora === "noche" ? 0.55 : 0.95);
  scene.add(hemi);

  const sol = new THREE.DirectionalLight(opts.hora === "tarde" ? 0xffd5a6 : 0xfff8ec, opts.hora === "noche" ? 0.85 : 1.75);
  sol.position.set(55, 82, 48);
  sol.shadow.camera.near = 10;
  sol.shadow.camera.far = 260;
  const sLim = 95;
  sol.shadow.camera.left = -sLim;
  sol.shadow.camera.right = sLim;
  sol.shadow.camera.top = sLim;
  sol.shadow.camera.bottom = -sLim;
  sol.shadow.bias = -0.0005;
  scene.add(sol);
  scene.add(sol.target);

  let envRT: THREE.WebGLRenderTarget | null = null;
  let envCargando = false;
  const asegurarEnvHdr = () => {
    if (envRT || envCargando || !vivo) return;
    envCargando = true;
    const hdrFile = opts.hora === "noche" ? "noche.hdr" : opts.hora === "tarde" ? "tarde.hdr" : "dia.hdr";
    new HDRLoader().load(
      `${import.meta.env.BASE_URL}assets/env/${hdrFile}`,
      (tex: any) => {
        if (!vivo) { tex.dispose(); return; }
        const pmrem = new THREE.PMREMGenerator(renderer);
        envRT = pmrem.fromEquirectangular(tex);
        scene.environment = envRT.texture;
        tex.dispose();
        pmrem.dispose();
      },
      undefined,
      () => { envCargando = false; },
    );
  };

  // 4. Suelo 250 × 120 m y borde del recinto
  const texSuelo = texturaSuelo();
  const sueloGeo = new THREE.PlaneGeometry(RECINTO_ANCHO, RECINTO_FONDO);
  const sueloMat = new THREE.MeshStandardMaterial({ map: texSuelo, roughness: 0.92, metalness: 0.04 });
  const suelo = new THREE.Mesh(sueloGeo, sueloMat);
  suelo.rotation.x = -Math.PI / 2;
  suelo.receiveShadow = true;
  suelo.name = "paddock_suelo";
  scene.add(suelo);

  // Perímetro discreto para delimitar los 250 × 120 m
  const muroMat = new THREE.MeshStandardMaterial({ color: 0x3b404b, roughness: 0.8 });
  const muros = new THREE.Group();
  const addMuro = (w: number, h: number, d: number, x: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), muroMat);
    m.position.set(x, h / 2, z);
    m.receiveShadow = true;
    muros.add(m);
  };
  addMuro(RECINTO_ANCHO, 1.1, 0.5, 0, -RECINTO_FONDO / 2);
  addMuro(RECINTO_ANCHO, 1.1, 0.5, 0, RECINTO_FONDO / 2);
  addMuro(0.5, 1.1, RECINTO_FONDO, -RECINTO_ANCHO / 2, 0);
  addMuro(0.5, 1.1, RECINTO_FONDO, RECINTO_ANCHO / 2, 0);
  scene.add(muros);

  // 5. Rejilla A* (1 m) + colocación de piezas provisionales via kit3d.ts
  const rejilla: RejillaNav = crearRejilla(RECINTO_ANCHO, RECINTO_FONDO, 1);
  // Márgenes exteriores del perímetro (2 m)
  bloquearCaja(rejilla, -RECINTO_ANCHO / 2, -RECINTO_FONDO / 2, RECINTO_ANCHO / 2, -RECINTO_FONDO / 2 + 2, 0);
  bloquearCaja(rejilla, -RECINTO_ANCHO / 2, RECINTO_FONDO / 2 - 2, RECINTO_ANCHO / 2, RECINTO_FONDO / 2, 0);
  bloquearCaja(rejilla, -RECINTO_ANCHO / 2, -RECINTO_FONDO / 2, -RECINTO_ANCHO / 2 + 2, RECINTO_FONDO / 2, 0);
  bloquearCaja(rejilla, RECINTO_ANCHO / 2 - 2, -RECINTO_FONDO / 2, RECINTO_ANCHO / 2, RECINTO_FONDO / 2, 0);

  const plano = planoDePrueba(equipos);
  for (const item of plano) {
    bloquearPieza(rejilla, item.x, item.z, item.cajaFallback, item.rotY, 0.65);
  }

  const grupoEdificios = new THREE.Group();
  grupoEdificios.name = "paddock_edificios";
  scene.add(grupoEdificios);

  let piezasCargadas = 0;
  const piezasTotal = plano.length;

  void (async () => {
    // Cargamos las plantillas únicas en paralelo a través del cargador común kit3d.ts
    const clavesUnicas = [...new Set(plano.map((p) => p.clave))];
    const cargadas = new Map<string, any>();
    await Promise.all(clavesUnicas.map(async (clave) => {
      const p = await cargaPieza("paddock", clave);
      if (p) cargadas.set(clave, p);
    }));
    if (!vivo) return;

    // Encadenamos garajes comprobando el ancla SIG (contrato de módulos)
    let xSigGaraje: number | null = null;
    for (const item of plano) {
      const plantilla = cargadas.get(item.clave);
      let obj: THREE.Object3D;
      if (plantilla) {
        obj = clonaPieza(plantilla);
        if (item.color || item.color2) pintaEquipo(obj, item.color ?? "#888", item.color2);
        if (item.clave === "exterior/garaje_extremo_izq") {
          obj.position.set(item.x, 0, item.z);
          const sig = ancla(obj, "SIG");
          xSigGaraje = item.x + (sig ? sig.position.x : 4);
        } else if ((item.clave === "exterior/garaje_modulo" || item.clave === "exterior/garaje_extremo_der") && xSigGaraje !== null) {
          obj.position.set(xSigGaraje, 0, item.z);
          const sig = ancla(obj, "SIG");
          xSigGaraje = sig ? xSigGaraje + sig.position.x : null;
        } else {
          obj.position.set(item.x, 0, item.z);
        }
        obj.rotation.y = item.rotY;
      } else {
        obj = cajaRespaldo(item.cajaFallback, item.color);
        obj.position.set(item.x, 0, item.z);
        obj.rotation.y = item.rotY;
      }
      grupoEdificios.add(obj);
      piezasCargadas++;
    }
    aplicarSombrasEdificios(calidad > 0);
  })();

  const aplicarSombrasEdificios = (on: boolean) => {
    grupoEdificios.traverse((o: any) => {
      if (o.isMesh && o.name !== "NAV") {
        o.castShadow = on;
        o.receiveShadow = true;
      }
    });
  };

  // 6. Indicador visual de destino (anillo pulsante + línea del camino A*)
  const destinoGrupo = new THREE.Group();
  destinoGrupo.visible = false;
  const destAro = new THREE.Mesh(
    new THREE.RingGeometry(0.35, 0.56, 28),
    new THREE.MeshBasicMaterial({ color: 0xffd84a, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }),
  );
  destAro.rotation.x = -Math.PI / 2;
  destAro.position.y = 0.06;
  const destPulso = new THREE.Mesh(
    new THREE.RingGeometry(0.58, 0.72, 28),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.65 }),
  );
  destPulso.rotation.x = -Math.PI / 2;
  destPulso.position.y = 0.05;
  destinoGrupo.add(destAro, destPulso);
  scene.add(destinoGrupo);

  const lineaMat = new THREE.LineBasicMaterial({ color: 0xffd84a, transparent: true, opacity: 0.55 });
  const lineaGeo = new THREE.BufferGeometry();
  const lineaCamino = new THREE.Line(lineaGeo, lineaMat);
  lineaCamino.visible = false;
  scene.add(lineaCamino);

  const mostrarCamino = (camino: Punto2D[]) => {
    if (!camino.length) {
      destinoGrupo.visible = false;
      lineaCamino.visible = false;
      return;
    }
    const fin = camino[camino.length - 1];
    destinoGrupo.position.set(fin.x, 0, fin.z);
    destinoGrupo.visible = true;
    const pts = [new THREE.Vector3(personajes.avatar.pos.x, 0.12, personajes.avatar.pos.z)];
    for (const p of camino) pts.push(new THREE.Vector3(p.x, 0.12, p.z));
    lineaCamino.geometry.dispose();
    lineaCamino.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    lineaCamino.visible = true;
  };

  // 7. Personajes (avatar del jugador + hasta 40 personajes andando por A*)
  const miEquipo = equipos.find((e) => e.id === equipoJugador) ?? equipos[0] ?? { id: "muro", nombre: "Equipo", color: "#e3261c", color2: "#ffffff" };
  const rolesCiclo: readonly RolPersonaje[] = TODOS_LOS_ROLES;
  const paletas = equipos.flatMap((e, i) => [
    { color: e.color, color2: e.color2 ?? "#f4f4f4", rol: rolesCiclo[i % rolesCiclo.length] },
    { color: e.color, color2: e.color2 ?? "#ffffff", rol: rolesCiclo[(i + 4) % rolesCiclo.length] },
  ]);
  const personajes = new GestorPersonajes(
    rejilla,
    { color: miEquipo.color, color2: miEquipo.color2 ?? "#ffd84a", rol: "jefe", esJugador: true },
    paletas,
    2026,
  );
  scene.add(personajes.raiz);
  personajes.fijarCantidad(cantidad);

  let modoMuestra = false;
  let muestraRoles: PersonajeInstancia[] = [];
  let animMuestra: AnimacionPersonaje = "parado";

  // 8. Calidad q0 / q1 / q2
  const aplicarCalidad = (q: CalidadPaddock) => {
    calidad = q;
    const dprMax = q === 0 ? 1 : q === 1 ? 1.5 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprMax));
    const shadows = q > 0;
    renderer.shadowMap.enabled = shadows;
    sol.castShadow = shadows;
    if (shadows) {
      const sz = q === 2 ? 2048 : 1024;
      if (sol.shadow.mapSize.width !== sz) {
        sol.shadow.mapSize.set(sz, sz);
        if (sol.shadow.map) { sol.shadow.map.dispose(); sol.shadow.map = null; }
      }
    }
    personajes.fijarSombras(shadows);
    aplicarSombrasEdificios(shadows);
    if (q >= 1) asegurarEnvHdr();
    else scene.environment = null;
    redimensionar();
  };

  // 9. Redimensionado adaptable (móvil vertical, horizontal y escritorio)
  const redimensionar = () => {
    if (!vivo) return;
    const w = Math.max(1, contenedor.clientWidth);
    const h = Math.max(1, contenedor.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };
  const ro = new ResizeObserver(redimensionar);
  ro.observe(contenedor);
  aplicarCalidad(calidad);
  actualizarCamara();

  // 10. Interacción táctil y de ratón (estilo Los Sims)
  const raycaster = new THREE.Raycaster();
  const planoSuelo = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ndc = new THREE.Vector2();
  const hitPt = new THREE.Vector3();

  const punteros = new Map<number, { x: number; y: number }>();
  let tapCandidato: { id: number; x0: number; y0: number; t0: number; boton: number } | null = null;
  let lastPinchDist = 0;
  let lastPinchAngle = 0;
  let lastMidX = 0;
  let lastMidY = 0;

  const clampObjetivo = () => {
    const mx = RECINTO_ANCHO / 2 - 8;
    const mz = RECINTO_FONDO / 2 - 8;
    camState.objetivo.x = Math.max(-mx, Math.min(mx, camState.objetivo.x));
    camState.objetivo.z = Math.max(-mz, Math.min(mz, camState.objetivo.z));
  };

  const panPantalla = (dxPx: number, dyPx: number) => {
    const escala = (camState.distancia * 1.15) / Math.max(300, contenedor.clientHeight);
    const cos = Math.cos(camState.azimut), sin = Math.sin(camState.azimut);
    // Derecha en pantalla = (cos, -sin); Arriba en pantalla = (-sin, -cos)
    camState.objetivo.x -= (dxPx * cos + dyPx * sin) * escala;
    camState.objetivo.z -= (-dxPx * sin + dyPx * cos) * escala;
    clampObjetivo();
    camState.seguir = false;
  };

  const dom = renderer.domElement;

  const onPointerDown = (e: PointerEvent) => {
    dom.setPointerCapture?.(e.pointerId);
    punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (punteros.size === 1) {
      tapCandidato = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), boton: e.button };
    } else if (punteros.size === 2) {
      tapCandidato = null;
      const [a, b] = [...punteros.values()];
      lastPinchDist = Math.hypot(b.x - a.x, b.y - a.y);
      lastPinchAngle = Math.atan2(b.y - a.y, b.x - a.x);
      lastMidX = (a.x + b.x) / 2;
      lastMidY = (a.y + b.y) / 2;
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    const prev = punteros.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    prev.x = e.clientX;
    prev.y = e.clientY;

    if (punteros.size === 1) {
      if (tapCandidato && Math.hypot(e.clientX - tapCandidato.x0, e.clientY - tapCandidato.y0) > 10) {
        tapCandidato = null;
      }
      if (!tapCandidato) {
        if (e.buttons === 2 || e.shiftKey) {
          camState.azimut -= dx * 0.007;
          camState.inclinacion = Math.max(0.48, Math.min(1.18, camState.inclinacion + dy * 0.005));
        } else {
          panPantalla(dx, dy);
        }
      }
    } else if (punteros.size === 2) {
      const [a, b] = [...punteros.values()];
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      if (lastPinchDist > 10 && dist > 10) {
        camState.distancia = Math.max(13, Math.min(95, camState.distancia * (lastPinchDist / dist)));
      }
      let dAng = ang - lastPinchAngle;
      while (dAng > Math.PI) dAng -= Math.PI * 2;
      while (dAng < -Math.PI) dAng += Math.PI * 2;
      if (Math.abs(dAng) < 0.4) camState.azimut -= dAng * 0.8;
      panPantalla(midX - lastMidX, midY - lastMidY);
      lastPinchDist = dist;
      lastPinchAngle = ang;
      lastMidX = midX;
      lastMidY = midY;
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    punteros.delete(e.pointerId);
    if (tapCandidato && tapCandidato.id === e.pointerId && tapCandidato.boton === 0 && performance.now() - tapCandidato.t0 < 380) {
      const rect = dom.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      if (raycaster.ray.intersectPlane(planoSuelo, hitPt)) {
        const camino = personajes.irA({ x: hitPt.x, z: hitPt.z });
        mostrarCamino(camino);
        camState.seguir = true;
      }
    }
    if (punteros.size < 2) lastPinchDist = 0;
    if (punteros.size === 0) tapCandidato = null;
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const k = e.deltaY > 0 ? 1.1 : 0.91;
    camState.distancia = Math.max(13, Math.min(95, camState.distancia * k));
  };

  const onContext = (e: MouseEvent) => e.preventDefault();

  dom.addEventListener("pointerdown", onPointerDown);
  dom.addEventListener("pointermove", onPointerMove);
  dom.addEventListener("pointerup", onPointerUp);
  dom.addEventListener("pointercancel", onPointerUp);
  dom.addEventListener("wheel", onWheel, { passive: false });
  dom.addEventListener("contextmenu", onContext);

  // 11. Bucle de animación + telemetría de rendimiento (FPS, draws, triángulos, memoria)
  const frustum = new THREE.Frustum();
  const projScreen = new THREE.Matrix4();
  const dts: number[] = [];
  let prevT = performance.now();
  let lastReport = prevT;
  let raf = 0;

  const dispose = () => {
    if (!vivo) return;
    vivo = false;
    cancelAnimationFrame(raf);
    ro.disconnect();
    dom.removeEventListener("pointerdown", onPointerDown);
    dom.removeEventListener("pointermove", onPointerMove);
    dom.removeEventListener("pointerup", onPointerUp);
    dom.removeEventListener("pointercancel", onPointerUp);
    dom.removeEventListener("wheel", onWheel);
    dom.removeEventListener("contextmenu", onContext);
    personajes.dispose();
    sueloGeo.dispose();
    sueloMat.dispose();
    texSuelo.dispose();
    muros.traverse((o: any) => { if (o.isMesh) o.geometry?.dispose(); });
    muroMat.dispose();
    destAro.geometry.dispose();
    destAro.material.dispose();
    destPulso.geometry.dispose();
    destPulso.material.dispose();
    lineaCamino.geometry.dispose();
    lineaMat.dispose();
    if (envRT) envRT.dispose();
    renderer.dispose();
    dom.remove();
  };

  const bucle = (now: number) => {
    if (!vivo) return;
    if (!contenedor.isConnected) { dispose(); return; }
    raf = requestAnimationFrame(bucle);
    const dt = Math.min(0.1, Math.max(0.001, (now - prevT) / 1000));
    prevT = now;

    dts.push(dt);
    if (dts.length > 60) dts.shift();

    // Seguimiento suave del avatar cuando está activo
    if (camState.seguir) {
      const k = 1 - Math.exp(-dt * 4.5);
      camState.objetivo.x += (personajes.avatar.pos.x - camState.objetivo.x) * k;
      camState.objetivo.z += (personajes.avatar.pos.z - camState.objetivo.z) * k;
      clampObjetivo();
    }
    actualizarCamara();

    // Centrar el volumen de sombras cerca de la cámara para mantener nitidez en q1/q2
    if (sol.castShadow) {
      sol.target.position.set(camState.objetivo.x, 0, camState.objetivo.z);
      sol.position.set(camState.objetivo.x + 55, 82, camState.objetivo.z + 48);
    }

    camera.updateMatrixWorld();
    projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projScreen);

    personajes.actualizar(dt, camera, frustum, modoMuestra);

    // Animar el marcador de destino y ocultarlo cuando el avatar llega
    if (destinoGrupo.visible) {
      if (personajes.avatar.camino.length === 0) {
        destinoGrupo.visible = false;
        lineaCamino.visible = false;
      } else {
        const s = 1 + 0.28 * Math.sin(now * 0.007);
        destPulso.scale.set(s, s, 1);
        (destPulso.material as THREE.MeshBasicMaterial).opacity = 0.65 - 0.35 * Math.sin(now * 0.007);
      }
    }

    renderer.render(scene, camera);

    if (opts.onMetricas && now - lastReport >= 250) {
      lastReport = now;
      const sum = dts.reduce((a, b) => a + b, 0);
      const avgDt = sum / dts.length;
      const maxDt = Math.max(...dts);
      const st = personajes.estadisticas();
      const mem = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
      opts.onMetricas({
        fps: Math.round(1 / dt),
        fpsMedio: Math.round(1 / avgDt),
        fpsMin: Math.round(1 / maxDt),
        llamadas: renderer.info.render.calls,
        triangulos: renderer.info.render.triangles,
        geometrias: renderer.info.memory.geometries,
        texturas: renderer.info.memory.textures,
        memoriaMb: mem ? Math.round((mem.usedJSHeapSize / 1048576) * 10) / 10 : null,
        personajesActivos: st.activos,
        personajesVisibles: st.visibles,
        personajesAnimados: st.animados,
        calidad,
        piezasCargadas,
        piezasTotal,
      });
    }
  };
  raf = requestAnimationFrame(bucle);

  return {
    fijarCalidad(q, ajustarLimite = false) {
      aplicarCalidad(q);
      if (ajustarLimite) {
        cantidad = LIMITE_POR_CALIDAD[q];
        personajes.fijarCantidad(cantidad);
      }
    },
    fijarCantidad(n) {
      cantidad = Math.max(1, Math.min(40, Math.round(n)));
      personajes.fijarCantidad(cantidad);
    },
    centrarAvatar() {
      camState.seguir = true;
    },
    irA(destino) {
      const c = personajes.irA(destino);
      mostrarCamino(c);
      camState.seguir = true;
      return c;
    },
    fijarModoMuestra(on, anim) {
      modoMuestra = on;
      if (on) {
        if (!muestraRoles.length) {
          muestraRoles = personajes.crearMuestraRoles(miEquipo.color, miEquipo.color2 ?? "#f4f4f4", { x: 0, z: -2 });
        }
        for (const m of muestraRoles) m.grupo.visible = true;
        if (anim) animMuestra = anim;
        for (const m of muestraRoles) personajes.reproducirAnimacion(m, animMuestra);
        camState.seguir = false;
        camState.objetivo.set(0, 0, -2);
        camState.distancia = 14;
        camState.azimut = 0;
        camState.inclinacion = 0.32;
      } else {
        for (const m of muestraRoles) m.grupo.visible = false;
        personajes.fijarCantidad(cantidad);
        camState.seguir = true;
        camState.distancia = 34;
        camState.azimut = 0.38;
        camState.inclinacion = 0.76;
      }
    },
    fijarAnimacionMuestra(anim) {
      animMuestra = anim;
      for (const m of muestraRoles) personajes.reproducirAnimacion(m, anim);
    },
    estado() {
      return {
        calidad,
        cantidad,
        seguir: camState.seguir,
        avatar: { x: personajes.avatar.pos.x, z: personajes.avatar.pos.z },
      };
    },
    dispose,
  };
}
