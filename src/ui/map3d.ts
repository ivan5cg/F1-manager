// @ts-nocheck
// Mapa 3D de la sesión (WebGL, three.js). Se carga solo cuando el jugador pulsa «3D» en el mapa.
// Nació como prueba de concepto (poc3d/) y está portado casi tal cual, por eso va sin comprobación
// de tipos: quien lo use solo necesita createMap3d() y lo que devuelve.
//
// Qué sale de la simulación y qué es solo dibujo:
//  · de la simulación: posiciones, paradas, compuesto, agua en la trazada y fuera de ella, lluvia, nubes, hora y
//    percances (trompos, salidas de pista, bloqueos y accidentes, marcados en car.fx);
//  · de los datos del circuito: altitud («relieve»), anchura («ancho»), lado de los boxes («boxes.lado») y, en los
//    urbanos, el terreno de alrededor («entorno»: mar, puertos, ladera y altura de las torres);
//  · de la simulación también: bandera (amarilla, coche de seguridad, VSC, roja), líder y el estado de cada coche en
//    garaje y calle de boxes;
//  · solo dibujo: la trazada, el cabeceo y el balanceo, la parada (gatos, mecánicos, cambio de ruedas), cómo se ve cada
//    percance (humo, polvo, giro), escapatorias, árboles, edificios, gradas, libreas y patrocinadores de los coches
//    (marcas inventadas, BRANDS de livery.ts). La publicidad de pista, puentes y fachadas lleva NOMBRES DE MARCAS REALES
//    (F1_TRACK_ADS, más abajo), por decisión del proyecto.
import { enEspejo, rocio, nivelLente, suciedad } from "./map3d/entornoAbordo";
import { Amortiguador, Vibracion, velocidadVisual, alcanceCabina, recorteCabina } from "./map3d/abordo";
import { ReflejosCercanos, aguaBajoCoche, caudalVisual, humedadCarroceria, particulasEstela, inclinacionLluvia, sombraLocal, pasoNube } from "./map3d/climaVisual";
import { apoyoPiano, avanzaRueda, giroDireccion, giroGrabado, planoDuelo, recorridoBuje, rumboDesplazamiento } from "./map3d/dinamicaVisual";
import { fovDrsVisual, inerciaSeguir, puntuacionDueloTv } from "./map3d/camaraVisual";
import { escalaMonoplaza, cotaPeralte, perfilPiano, fraccionBoxes, esGradaOsmValida, alturaMuroPitSintetico, seTocanPlantas } from "./geometriaVisual";
import * as THREE from "three";
import { hundirTerreno } from "./map3d/hundirTerreno";
import { abrirHuecos, intervalos, relieveComun, apoyosSalida, repartirPuente, sitioProtegido, distanciaDefensa, lateralLibre } from "./map3d/conjunto";
import { reajustesPuente } from "./map3d/conjunto";
import { completar, porTandas, respirar } from "./map3d/tandas";
import { compilaEfectos, esperaGpu, esperaShaders } from "./precompila";
import { crearRuidoNubes, LADO_NUBES, VERTICE_CIELO, VOLUMEN_NUBES } from "./nubes3d";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { TexturePass } from "three/addons/postprocessing/TexturePass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { rainAt, cellCloud } from "../sim/weather";
import { SC_HUECO } from "../sim/cocheSeguridad";
import { aroEquipo, BRANDS, FONT, SECOND, MATTE_TEAMS, collect, skin, carGeometry, carMinGeometry, piezaCoche, wheelGeometry, steerGeometry, driverTorsoGeometry, driverBodyGeometry, dibujaSerigrafia, SERIGRAFIA, liveryTexture, makeCarMaterial, makeWheelMaterial, loadCarAssets } from "./car3d";
import { gearFor, rpmFor } from "./audio";
import { helmetDesign } from "./visual";
import { getTrackVisual } from "./trackVisuals";
import { alturaResto, cargaAero, latigazo, muelle } from "./map3d/movimientoAbordo";
import { calorDisco, pesoFoco, residuos } from "./map3d/acabadoAbordo";
import { avisoCoche, cargaRueda, estadoGoma, pulsacionLeva } from "./map3d/detalleAbordo";
import { aficiones, animacionGrada, avanceComisario, exposicion, puestoAsistencia, sombraEn } from "./map3d/ambienteCircuito";
import { tuneles } from "./trackVisualsSchema";
import { LANDMARKS, buildLandmarkPlaceholder } from "./landmarks";
import { createTrackKit } from "./trackKit";
import { equipo2 } from "./kit3d";
import {
  ASSET, loadTrackEnv as cargaEntorno, KIT_TPL, CITY_TPL, CITY_FAR, HITO_TPL, esferaMat, llamasMat, kitGeo,
  modLoadLandmarkGlb, modLoadKitGlb, modLoadSafetyCar, modLoadEnvTree, modLoadCrewModels,
  modLoadYachtModel, modLoadTexImage, modLoadHdriRaw, cloneTemplateTex,
} from "./map3d/recursos";
import { ejesBarrio, SUELO_URBANO } from "./map3d/barrio";
import { creaContacto } from "./map3d/contacto";
import { centroTela, pancartas } from "./map3d/aficion";
import { HD } from "./map3d/hd/circuitos";
import { BIOMES, F1_TRACK_ADS, drawF1AdPanel, hash2, vnoise, detailTex, blur } from "./map3d/biomas";
import { GLSL_NOISE, createRibbonMatFactory, DOF_SHADER, GRADE_SHADER, deLenteTv, salidaHDR } from "./map3d/shaders";
import { RUEDAS, T_SALEN, T_VUELVEN, avanceSonido, empujadores, enGatos, estadoGato, mecanicos, mecanicosGaraje, ruedaEn, semaforo, sinMorro, tiemposParada } from "./map3d/parada";
import { PasoBoxes, T_ESPERA, alzaCalle, ejeInterior, calleReal, calleSintetica, crearRecorrido, distanciaCalle, estadoSemaforoSalida, parcFermeActivo, plazasParcFerme, planoBoxes, proyectado, puntoDe, recorridoDe, top3ParcFerme } from "./map3d/boxes";
import { completarContactosBoxes, crearContactosBoxes, crearCartelParcFerme, crearGeometriaCarrito, crearGeometriaEquipoGaraje, crearGeometriaLucesSalida, crearGeometriaMecanico, crearGeometriaPistola, crearGeometriaPizarra, crearGeometriaSemaforoSalida, crearMaterialLucesSalida, crearMaterialMecanico, crearPantallaTelemetriaGaraje, crearSenalPit, tallaMecanico, poseDeMecanico } from "./map3d/mecanico3d";
import { equipacionDe } from "../paddock/equipaciones";
import { Paralelos } from "./map3d/paralelos";
import { chispasFondo, esIncidenteVisual, DURA_TOQUE, papelToque, puntoDeToque, reaccionToque, ruedaPinchada } from "./map3d/danos";
import { contenerEnMuro, duraPerdida, esquiva, marchaPercance, trompo, limiteMuro, margenCocheMuro, objetivoPercance, perfilSalida, rumboSalida, suavizarLateral } from "./map3d/percances";
import { HOLGURA_GOLPE, calculaAccidente, danoAccidente, piezasAccidente } from "./map3d/accidente";
import { RelojVisual } from "./map3d/relojVisual";
import { CLIP_POST, MAX_CLIPS, REC_T, interpolarFrame, recortarClip, resolverPuntoDesdeRec, ventanaReplay } from "./map3d/repeticion";
import { arrSuave as arrSuaveDe, lateralTrazada, buildTrackData, sampleTrack, lateralDe, pitCorridoOf, sitioCoche, suavizaLado, arrAt as arrAtTrack, pitRampOf, pitBoxRampOf, pitLaneOffOf, pitCocheOf, pitDesnivelOf, pitTunnelYOf, pitCruceOf, pitLadoOf, scEnBoxes } from "./map3d/trazado";
import { variacionTrazada } from "./map3d/trazada";
import { compuestoActual, desgasteMax as desgasteMaxCoche, enCalleBoxesVisual, enGarajeVisual, enPistaVisual } from "./map3d/estadoVisual";
import { PASO, Obra, lineas, lienzoMuro, lienzoFachadas } from "./map3d/frentes";
import { muelles, cruzaPista } from "./map3d/puerto";
import * as decorado from "./map3d/decorado";
import { cargaTramos, tramosCargados } from "./map3d/tramosCircuito";
import { pideTramos } from "./map3d/reconstruidos";
import { Sectores, lejosDe } from "./map3d/sectores";
import { cuentaGpu } from "./map3d/diagnostico";

const escalaMonoplazaAerea1a1 = (visualW, wReal, wOv) => {
  const denom = wOv - wReal;
  if (!(denom > 1e-6)) return 1;
  const t = Math.max(0, Math.min(1, (visualW - wReal) / denom));
  return 1 + t * Math.max(0, wOv / 3.1 - 1);
};

// Una única tanda de mipmaps comprimidos en CPU para todas las sesiones del GP.
// Cada renderer recibe sus propias texturas y libera su memoria de GPU al salir.
let detallesKtx;
async function detallesCompartidos(renderer, claves) {
  const { KTX2Loader } = await import("three/addons/loaders/KTX2Loader.js");
  const ld = new KTX2Loader().setTranscoderPath(ASSET("tex-alta/")).detectSupport(renderer);
  const soporte = JSON.stringify(ld.workerConfig);
  if (detallesKtx?.soporte === soporte) return detallesKtx.carga;
  const carga = Promise.allSettled(claves.map(k => ld.loadAsync(ASSET(`tex-alta/${k}.ktx2`))))
    .then(resultados => {
      const fallo = resultados.find(r => r.status === "rejected");
      if (fallo) throw fallo.reason;
      const texturas = resultados.map(r => r.value);
      if (texturas.some(t => !t.isCompressedTexture || t.format === THREE.RGBAFormat)) {
        throw new Error("La GPU no admite el formato comprimido");
      }
      return texturas;
    }).finally(() => ld.dispose());
  detallesKtx = { soporte, carga };
  carga.catch(() => { if (detallesKtx?.carga === carga) detallesKtx = null; });
  return carga;
}

/** Lo que hay que descargar antes de createMap3d: el entorno del circuito (es lo que devuelve) y, si se piden, sus tramos. */
export const loadTrackEnv = async (id) => (await Promise.all([cargaEntorno(id), cargaTramos(id)]))[0];

// las cuatro del botón (se van rotando) y las de «Más cámaras» (manteniendo pulsado el botón)
const CAMS = ["circuito", "seguir", "tele", "abordo"];
const MORE_CAMS = ["piloto", "heli", "boxes", "trasera", "grua"];
const CAM_NAME = { circuito: "Circuito", seguir: "Seguir", tele: "Tele", abordo: "A bordo", piloto: "Piloto / Halo", heli: "Helicóptero", boxes: "Pit-lane", trasera: "Alerón trasero", grua: "Grúa de meta" };
const COMPOUND = { S: "#e8452c", M: "#f2d23c", H: "#f2f2f2", I: "#3cc35a", W: "#3a7be8" };
const PIT_OFF = 2.15;
const mod = (a, n) => ((a % n) + n) % n;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/**
 * opt: { canvas, labels, box, sess, env?, mine(), selId(), alpha(), paused(), speed(), ghosts(), quality?, hd?, targetFps?, autoTv?, imagenTv?, onContextLost?, onContextRestored? }
 *  · alpha(): cuánto del paso de simulación en curso ha pasado ya (0..1), para interpolar posiciones;
 *  · ghosts(): [{ s, text, color }] con los fantasmas de parada;
 *  · quality (opcional): calidad fija de 0 a 3, sin memoria y sin bajar sola (pruebas, o fijada a mano en Ajustes);
 *  · autoTv (opcional): realiza la cámara Tele con dirección automática (salida, boxes, incidentes, batallas);
 *  · medirGpu (opcional): cuenta la memoria de GPU que se reserva, para el diagnóstico;
 *  · debug (opcional, solo pruebas): { view: { pos, look, fov, s? } } pone la cámara a mano, relativa al coche seguido
 *    (o al punto s de la pista); en el mismo objeto se dejan algunos datos internos para comprobarlos.
 * Devuelve { beforeStep, draw, idle, audioView, stats, setQuality, moving, lastIncident, replay, stopReplay, replaying,
 *   photos, resize, cycleCam, camList, setCamera, cam, canOrbit, orbit, zoomBy, resetOrbit, orbitState, tvState, resetAutoTv,
 *   pick, selChanged, dispose }.
 */
// El editor necesita el mapa inmediatamente. En una sesión se recorre el mismo
// montaje por tandas, conservando el orden de las operaciones y del azar visual.
export function createMap3d(opt) {
  return completar(montarMapa(opt));
}

export function crearMapaPorTandas(opt, cancelada = () => false) {
  return porTandas(montarMapa(opt), cancelada, opt.enPaddock);
}

function* montarMapa(opt) {
let sess = opt.sess;
const track = sess.track;
const aficion = aficiones[track.id] ?? [0x2f5fb0, 0xc8102e];
const activar=pideTramos(track.id);
const plan=activar&&track.id!=="monza"&&!!tramosCargados(track.id);
const perfilesLocales = tramosCargados(track.id) ??
  opt.tramosLocales ?? (opt.tramoLocal ? [opt.tramoLocal] : []);
const { lista: tramos, ocupados } = intervalos(perfilesLocales, track.id, track.xs.length, track.ds);
// Mantener en el mismo sistema el carril, los cajones y el recorrido visual.
const pitCalibrado = activar ? perfilesLocales.find(p=>p.desplazamientoBoxes)?.desplazamientoBoxes : undefined;
// Los tramos van siempre a su tamaño. Jugando, de lejos se les pone encima un trazado que engorda con la distancia, como
// el de los demás circuitos: sin él la pista no se ve en la vista general de un móvil. En el editor no.
const trazadoLejano = perfilesLocales.length > 0 && !opt.scale1a1 ? { uW: { value: 1 }, uS: { value: 0.01 }, malla: null } : null;
if (perfilesLocales.length) opt.scale1a1=true;
// Defensas medidas sobre la foto, en las coordenadas de la escena: los coches en boxes se apartan de ellas.
const defensasLocales = perfilesLocales.flatMap(p => p.vallado.flatMap(l => l.slice(1).map((q, i) => [l[i][0], -l[i][1], q[0], -q[1]])));
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const hourMode = "sesion", qMode = "auto";
let W_REAL = 6.5; // media anchura media de la pista (m); cada circuito pone la suya
// Calidad: 0 baja … 3 máxima. Baja sola si el dispositivo no puede y lo que aguantó se recuerda una semana, para
// no repetir los tirones en cada sesión. Los táctiles empiezan en 2: la oclusión ambiental a pantalla completa les pesa.
const Q_KEY = "muro-mapa3d-calidad";
let fixedQ = opt.quality; // calidad puesta a mano (undefined: automática)
function startQuality() {
  if (fixedQ !== undefined) return fixedQ;
  let q0 = matchMedia("(pointer: coarse)").matches ? 2 : 3;
  try { const m = JSON.parse(localStorage.getItem(Q_KEY) || "null"); if (m && Date.now() - m.t < 7 * 864e5) q0 = Math.min(q0, m.q); } catch (e) { /* sin memoria */ }
  return q0;
}
let T, camMode = "circuito", q = startQuality(), prScale = 1;
let prevSc = null, scRepetido = null; // coche de seguridad: dónde estaba en el paso anterior y el de la repetición
const prevS = new Map(), prevV = new Map(), prevL = new Map(), prevPsi = new Map(), labels = new Map();

// ------------------------------------------------------------------ escena
const glc = opt.canvas;
const Q_PR = [1, 1.5, 2, 2];
const prInicial = Math.min(devicePixelRatio || 1, Q_PR[q]);
const anchoInicial = opt.box.clientWidth, altoInicial = opt.box.clientHeight;
// Pedir WebGL con el tamaño final evita que el navegador reserve primero
// el lienzo por defecto y tenga que sustituirlo al presentar el mapa.
glc.width = Math.floor(anchoInicial * prInicial);
glc.height = Math.floor(altoInicial * prInicial);
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: true, powerPreference: "high-performance" }); }
catch (e) { throw new Error("sin WebGL"); }
let alive3d = true, terminado = false;
try {
renderer.setDrawingBufferSize(anchoInicial, altoInicial, prInicial);
yield;
const gpu = opt.medirGpu ? cuentaGpu(renderer.getContext()) : null;
// La escena se calcula en luz lineal y con valores por encima de 1 (el sol, los focos); la curva de tonos
// la lleva a pantalla. La «neutra» comprime solo los brillos: los colores de los equipos salen como son.
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 0.94;
const scene = new THREE.Scene();
const fog = new THREE.FogExp2(0xc3d8ea, 0.00042);
scene.fog = fog;
// el sol da la luz directa y la sombra; la luz ambiente sale del propio cielo (scene.environment, más abajo)
const isDesktop = !matchMedia("(pointer: coarse)").matches;
const sun = new THREE.DirectionalLight(0xfff3dd, 3);
scene.add(sun, sun.target);
sun.shadow.bias = -0.00025;
sun.shadow.radius = 1.8;
sun.shadow.camera.layers.enable(1); // la sombra ve también la capa 1: cosas que solo dan sombra (manzanas cercanas)
// segunda cascada de sombra (solo calidad 3 en escritorio, fuera de vista general): cubre planos medios y lejanos
const sunFar = new THREE.DirectionalLight(0xfff3dd, 0);
sunFar.visible = false;
sunFar.castShadow = false;
sunFar.shadow.bias = -0.00035;
sunFar.shadow.radius = 2.6;
sunFar.shadow.camera.layers.enable(1);
scene.add(sunFar, sunFar.target);
let csmActive = false;
const camera = new THREE.PerspectiveCamera(36, 1, 5, 16000);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
// cielo: degradado del horizonte al cénit, bruma hacia el sol, nubes con volumen que se mueven y el disco del sol.
// El mismo material pinta el entorno que reflejan los coches y el asfalto mojado (uEnv = 1: sin disco, con suelo).
yield;
const ruidoNubes = new THREE.Data3DTexture(crearRuidoNubes(), LADO_NUBES, LADO_NUBES, LADO_NUBES);
ruidoNubes.format = THREE.RedFormat;
ruidoNubes.minFilter = ruidoNubes.magFilter = THREE.LinearFilter;
ruidoNubes.wrapS = ruidoNubes.wrapT = ruidoNubes.wrapR = THREE.RepeatWrapping;
ruidoNubes.needsUpdate = true;
const skyU = { uRuido: { value: ruidoNubes }, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() },
  uCloudCol: { value: new THREE.Color() }, uGround: { value: new THREE.Color() }, uOcaso: { value: 0 }, uNight: { value: 0 }, uCity: { value: 0 }, uFlash: { value: 0 },
  uWx: { value: null }, uWxR: { value: 40000 }, uCam: { value: new THREE.Vector2() }, uWind: { value: new THREE.Vector2() },
  uVol: { value: 4 } }; // Número de muestras de densidad a lo largo de cada rayo.
const _dummyTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
_dummyTex.needsUpdate = true;
const envHdriU = { uHdriA: { value: _dummyTex }, uHdriB: { value: _dummyTex }, uHdriMix: { value: 1 }, uHdriHas: { value: 0 } };
const skyMat = (env) => new THREE.ShaderMaterial({
  uniforms: { ...skyU, ...envHdriU, uEnv: { value: env } }, precision: "highp", fog: false, depthWrite: false,
  vertexShader: VERTICE_CIELO,
  fragmentShader: `uniform vec3 uZen, uHor, uSun, uSunCol, uCloudCol, uGround; uniform float uEnv, uNight, uOcaso, uWxR, uCity, uFlash, uVol, uHdriMix, uHdriHas; uniform vec2 uCam, uWind; uniform sampler2D uWx, uHdriA, uHdriB; varying highp vec3 vDir;` + GLSL_NOISE + VOLUMEN_NUBES + `
    void main(){
      vec3 d = normalize(vDir);
      float up = max(d.y, 0.0);
      vec3 col = mix(uHor, uZen, 1.0 - exp(-3.1 * up));
      // Franja ámbar hacia el sol y anticrepúsculo rosado en la dirección opuesta.
      float rumbo = dot(d.xz, uSun.xz);
      float aureola = exp(-abs(up - .065) * 8.) * uOcaso;
      col += mix(vec3(.21,.045,.065), vec3(.82,.265,.045), smoothstep(-.4,.95,rumbo)) * aureola;
      float s = clamp(dot(d, uSun), 0.0, 1.0);
      // bruma: el cielo se aclara hacia el sol, sobre todo cerca del horizonte
      col += uSunCol * (pow(s, 6.0) * 0.10 + pow(s, 40.0) * 0.22) * (1.0 - 0.6 * up);
      float disc = smoothstep(0.99955, 0.9998, s) * 30.0 + pow(s, 900.0) * 3.0;
      // relámpago: todo el cielo se ilumina un instante (más hacia el horizonte, bajo la tormenta)
      col += vec3(0.75, 0.8, 1.0) * uFlash * (0.35 + 0.65 * (1.0 - up));
      // de noche, el resplandor anaranjado de la ciudad sobre el horizonte (más en los urbanos)
      col += vec3(1.0, 0.55, 0.25) * uCity * uNight * exp(-up * 9.0) * 0.12;
      // estrellas
      if (uNight > 0.01 && uEnv < 0.5 && d.y > .03) {
        vec2 sq = d.xz / (d.y + 0.35) * 150.0; float st = h21(floor(sq));
        col += vec3(0.8, 0.86, 1.0) * step(0.9972, st) * (1.-smoothstep(0.1, 0.5, length(fract(sq) - 0.5))) * smoothstep(.64,1.,uNight) * smoothstep(0.03, 0.3, d.y) * (0.032 + 0.17 * fract(st * 91.7)) * (1.0 - 0.85 * uCity);
      }
      float c = 0.0;
      if (d.y > 0.0) {
        vec2 pw = uCam + d.xz * (1600.0 / sqrt(d.y*d.y+.0049));
        vec2 wx = texture2D(uWx, pw / (2.0 * uWxR) + 0.5).rg;
        // Cirros altos con deriva distinta. Reutilizan el volumen de ruido del cielo.
        if (uVol >= 5. && wx.g < .85 && d.y > .035) {
          vec2 alto = (uCam + d.xz * (5400. / (d.y + .09))) / 2600. + 1.6 * uWind;
          vec2 eje = mat2(.8,.6,-.6,.8) * alto;
          float velo = ruido(vec3(eje * vec2(.042,.20), .74));
          float hilo = ruido(vec3(eje * vec2(.09,.65), .36));
          float cirro = smoothstep(.53,.77,.72*velo+.28*hilo) * smoothstep(.035,.19,d.y)
            * smoothstep(.0,.16,wx.g) * (1.-smoothstep(.52,.85,wx.g));
          col = mix(col, uCloudCol + vec3(.53,.14,.02)*uOcaso, .27*cirro);
        }
        vec4 nube = integrarNubes(d, s, wx);
        c = nube.a;
        col = col*(1.-c) + nube.rgb;
        // Jirones de lluvia en coordenadas cartesianas para cerrar los 360° sin costura.
        if (wx.r > .001 && d.y < .24) {
          float fall = smoothstep(0.,.04,d.y)*(1.-smoothstep(.04,.24,d.y));
          vec2 frente = d.xz + uWind*.035;
          float streak = ruido(vec3(frente*3.4,d.y*.65));
          float bandas = ruido(vec3(frente*16.,d.y*1.6));
          float cortina = smoothstep(.22,.74,.73*streak+.27*bandas);
          vec3 agua = uCloudCol * mix(vec3(.48,.56,.67),vec3(.15,.21,.32),cortina);
          col = mix(col, agua, fall * min(.9,wx.r*1.36) * (.44+.56*cortina));
        }
      }
      col += uSunCol * disc * (1.0 - c) * (1.0 - uEnv);
      // por debajo del horizonte: lo que hay de verdad es suelo (solo importa en los reflejos)
      col = mix(col, mix(uHor, uGround, uEnv), 1.0 - smoothstep(-0.06, 0.0, d.y));
      // en el cubemap de entorno (uEnv = 1), mezcla el cielo vivo con el HDRI (y su fundido cruzado entre presets)
      if (uEnv > 0.5 && uHdriHas > 0.5) {
        vec2 eqUv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
        vec3 hCol = mix(texture2D(uHdriA, eqUv).rgb, texture2D(uHdriB, eqUv).rgb, uHdriMix);
        col = mix(col, hCol, 0.52);
      }
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
// Al final de los opacos la prueba de profundidad evita calcular las nubes
// detrás de la pista, edificios y coches. Los transparentes se dibujan después.
const trianguloCielo = new THREE.BufferGeometry();
trianguloCielo.setAttribute("position", new THREE.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0],3));
const sky = new THREE.Mesh(trianguloCielo, skyMat(0));
sky.renderOrder = 100; sky.frustumCulled = false; scene.add(sky);
// entorno: el cielo vivo de este momento mezclado con el HDRI en un cubemap ligero (64×64) y filtrado por rugosidad (PMREM).
// Así los reflejos en carrocería y charcos siempre coinciden con el cielo actual y los cambios de HDRI se funden sin cortes.
const envScene = new THREE.Scene();
const cieloEntorno = new THREE.Mesh(trianguloCielo, skyMat(1));
cieloEntorno.frustumCulled = false; envScene.add(cieloEntorno);
const envCube = new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType });
const envCam = new THREE.CubeCamera(0.1, 10, envCube);
yield;
const pmrem = new THREE.PMREMGenerator(renderer);
// La GPU puede adelantar el cielo y los reflejos mientras se construye el circuito.
pmrem.compileCubemapShader();
renderer.setRenderTarget(envCube);
try { renderer.compile(envScene, envCam.children[0]); }
finally { renderer.setRenderTarget(null); }
renderer.getContext().flush();
yield;
let envRT = null, envT = -1e9, envSig = "", hdriBlendStart = -1e9;
function updateEnv(now, zen, hor, cloud) {
  let blending = false;
  if (envHdriU.uHdriMix.value < 1) {
    envHdriU.uHdriMix.value = clamp((now - hdriBlendStart) / 2200, 0, 1);
    blending = true;
  }
  const minGap = blending ? 160 : 2200;
  if (envRT && now - envT < minGap) return;
  const sig = [sunDir.x, sunDir.y, sunDir.z, zen.r, zen.g, zen.b, hor.r, hor.g, hor.b, cloud, wxMean, Math.min(smoothRain, 3) / 2].map((v) => v.toFixed(2)).join();
  if (!blending && sig === envSig) return;
  envSig = sig; envT = now;
  envCam.update(renderer, envScene);
  envRT = pmrem.fromCubemap(envCube.texture, envRT);
  scene.environment = envRT.texture;
}
const hdriCache = new Map();
let ctxLost = false, hdriPreset = "", hdriEnv = null, hdriSwapAt = -1e9;
function applyHdriRaw(hdr) {
  if (!hdr) return;
  if (envHdriU.uHdriHas.value < 0.5) {
    envHdriU.uHdriA.value = hdr;
    envHdriU.uHdriB.value = hdr;
    envHdriU.uHdriMix.value = 1;
    envHdriU.uHdriHas.value = 1;
  } else if (envHdriU.uHdriB.value !== hdr) {
    envHdriU.uHdriA.value = envHdriU.uHdriB.value;
    envHdriU.uHdriB.value = hdr;
    envHdriU.uHdriMix.value = 0;
    hdriBlendStart = performance.now();
  }
  hdriEnv = hdr;
  envSig = "";
}
function needHdri(preset) {
  if (preset === hdriPreset && hdriEnv) return;
  hdriPreset = preset;
  const hit = hdriCache.get(preset);
  if (hit) { applyHdriRaw(hit); return; }
  if (hit === null) return;
  hdriCache.set(preset, null);
  modLoadHdriRaw(preset).then((hdr) => {
    if (!alive3d || !hdr) { if (!hdr) hdriCache.delete(preset); return; }
    hdriCache.set(preset, hdr);
    if (hdriPreset === preset) applyHdriRaw(hdr);
  });
}

// texturas de detalle (asfalto, hierba, grava)
const maxAnisoDet = renderer.capabilities.getMaxAnisotropy();
yield;
const DET = { asfalto: detailTex("asfalto", maxAnisoDet), hierba: detailTex("hierba", maxAnisoDet), grava: detailTex("grava", maxAnisoDet) };
const DET_U = {
  asfalto: { value: DET.asfalto },
  hierba: { value: DET.hierba },
  grava: { value: DET.grava },
  hormigon: { value: DET.asfalto },
  fachada: { value: DET.asfalto },
};
const loadedTexs = [];
const DET_KEYS = ["asfalto", "hierba", "grava", "hormigon", "fachada"];
const detBase = {}; // las texturas de siempre (tex/*.webp), fallback o banco.html
let detBaseP = null;
let detAlta = null, texAltaOn = false; // texturas comprimidas GPU (tex-alta/*.ktx2)
const detAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const detSetup = (tex) => {
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = detAniso;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  loadedTexs.push(tex);
  return tex;
};
function loadDetBase() {
  if (!detBaseP) {
    detBaseP = Promise.all(DET_KEYS.map((k) => modLoadTexImage(k).then((img) => {
      if (!alive3d || !img) return;
      const tex = new THREE.Texture(img);
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps = true;
      detBase[k] = detSetup(tex);
      if (!texAltaOn) DET_U[k].value = tex;
    }))).then(() => detBase);
  }
  return detBaseP;
}
const hasCompressedTex = !!(
  renderer.extensions.has("WEBGL_compressed_texture_astc") ||
  renderer.extensions.has("EXT_texture_compression_bptc") ||
  renderer.extensions.has("WEBGL_compressed_texture_etc") ||
  renderer.extensions.has("WEBGL_compressed_texture_s3tc")
);
/** Memoria de GPU estimada de las texturas de detalle que se están usando (bytes, con mipmaps). */
function detGpuBytes() {
  let b = 0;
  for (const k of DET_KEYS) {
    const t = DET_U[k].value, img = t?.image;
    if (!img || t === DET.asfalto || t === DET.hierba || t === DET.grava) continue;
    const w = img.width ?? 0, h = img.height ?? 0;
    // KTX2 transcodificada a ASTC/BC7/ETC2: 1 byte por píxel; si el móvil no tiene ninguna, RGBA sin comprimir (4)
    const bpp = t.isCompressedTexture ? (t.format === THREE.RGBAFormat ? 4 : t.format === THREE.RGB_ETC1_Format || t.format === THREE.RGB_ETC2_Format || t.format === THREE.RGB_S3TC_DXT1_Format || t.format === THREE.RGBA_S3TC_DXT1_Format ? 0.5 : 1) : 4;
    b += w * h * bpp * 4 / 3;
  }
  return Math.round(b);
}
/** Cambia a las texturas altas (KTX2 de 1024 px) o vuelve a las de siempre. Devuelve el formato al que se han pasado. */
async function setTexAlta(on) {
  texAltaOn = !!on;
  if (on && !detAlta) {
    detAlta = (async () => {
      const texturas = await detallesCompartidos(renderer, DET_KEYS);
      if (!alive3d) return {};
      const out = {};
      DET_KEYS.forEach((k, i) => {
        const t = texturas[i].clone();
        t.minFilter = t.mipmaps?.length > 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
        out[k] = detSetup(t);
      });
      return out;
    })();
  }
  const set = on ? await detAlta : await loadDetBase();
  if (!alive3d) return null;
  for (const k of DET_KEYS) if (set[k] && texAltaOn === !!on) DET_U[k].value = set[k];
  const t = DET_U.asfalto.value;
  return t?.isCompressedTexture ? ({ [THREE.RGBA_ASTC_4x4_Format]: "ASTC", [THREE.RGBA_BPTC_Format]: "BC7", [THREE.RGBA_ETC2_EAC_Format]: "ETC2", [THREE.RGBA_S3TC_DXT5_Format]: "DXT5", [THREE.RGBAFormat]: "RGBA sin comprimir" }[t.format] ?? `formato ${t.format}`) : "WebP (RGBA)";
}
// En móvil, dejar libres la red y los workers hasta dibujar la pista con las texturas provisionales.
const iniciarDetalle = () => {
  if (!alive3d || detAlta || detBaseP) return;
  if (hasCompressedTex) setTexAlta(true).catch(() => {
    texAltaOn = false;
    if (alive3d) loadDetBase();
  });
  else loadDetBase();
};
let detallePendiente = matchMedia("(pointer: coarse)").matches;
if (!detallePendiente) iniciarDetalle();

// uniformes que comparten la pista, los coches y la lluvia
const aguaTex = new THREE.DataTexture(new Uint8Array(1024 * 4), 1024, 1);
aguaTex.magFilter = aguaTex.minFilter = THREE.LinearFilter; aguaTex.wrapS = THREE.RepeatWrapping;
const U = {
  uCajon: { value: 0.82 }, uBoxes: { value: new THREE.Vector3() }, // inicio, longitud y paso de las plazas
  uW: { value: 20 }, uDetail: { value: 0 }, uL: { value: 5000 }, uSalida: { value: 0 }, uFlood: { value: 0 }, uLight: { value: 0.2 },
  uCloud: { value: null }, uTexR: { value: 3000 }, uTime: { value: 0 },
  uGrada: { value: new THREE.Vector4(0, 0, 0, 135) }, // centro del suceso, intensidad y alcance
  uLocalA: { value: new THREE.Color(aficion[0]) }, uLocalB: { value: new THREE.Color(aficion[1]) },
  uGoma: { value: 0 }, uBrisa: { value: new THREE.Vector2() },
  uYel: { value: new THREE.Vector3(0, 0, 0) }, // zona en amarillo: centro (s), media longitud y cuánto se ve
  uLamps: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) }, uNL: { value: 0 }, // focos que se reflejan en el agua
  uTails: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, uNT: { value: 0 }, // luz trasera en mojado
  uAgua: { value: aguaTex }, // agua de la pista a lo largo de la vuelta: R en la trazada, G fuera, B acumulación en badenes, A sombra bajo cubiertas
  uLampK: { value: 0 }, // brillo de farolas y focos en mojado
  uSlopeCol: { value: new THREE.Color(0x575247) }, uArena: { value: 0 }, uDry: { value: 0.35 }, uMow: { value: 1 }, // bioma del circuito
  uHiQ: { value: 0 }, // 1 con calidad 2 o 3: interiores detrás de los cristales
  uDay: { value: 1 }, // luz de día que entra por las ventanas (0 de noche, menos con nubes)
  uCloudShade: { value: 0.32 }, // fuerza de la sombra de nubes en suelo y pista (baja de noche o con nublado cerrado)
  uTacDrs: { value: 0 }, // capa táctica: zonas de DRS / modo adelantamiento y frenadas
  uTacWet: { value: 0 }, // capa táctica: contraste línea seca vs mojada
  uKerbA: { value: new THREE.Color(0xc21f24) }, uKerbB: { value: new THREE.Color(0xdeddd8) }, uKerbC: { value: new THREE.Color(0xc21f24) }, uKerbN: { value: 2 },
  uBarA: { value: new THREE.Color(0xc21f24) }, uBarB: { value: new THREE.Color(0xdeddd8) },
  uRunAcc: { value: new THREE.Color(0x125a8c) }, uRunPat: { value: 0 },
  uFlexion: { value: new THREE.Vector4(0, 0, 0, 0) },
  uAcabado: { value: new THREE.Vector4(0, 0, 0, 0) }, // suciedad, intensidad, lateral y avance del reflejo
  uOnboard: { value: 0 }, uOjos: { value: 0 }, uHeadYaw: { value: 0 }, uHelmPivot: { value: new THREE.Vector3(0.5, 0.79, 0) },
};
const CN = 48, cloudData = new Uint8Array(CN * CN * 4);
const cloudTex = new THREE.DataTexture(cloudData, CN, CN, THREE.RGBAFormat);
cloudTex.magFilter = cloudTex.minFilter = THREE.LinearFilter; cloudTex.needsUpdate = true;
U.uCloud.value = cloudTex;
// el tiempo a lo grande para el cielo: 40 km a cada lado del circuito, como el radar. R = lluvia, G = cuánta nube
const WN = 72, WX_R = 40000, wxData = new Uint8Array(WN * WN * 4);
const wxTex = new THREE.DataTexture(wxData, WN, WN, THREE.RGBAFormat);
wxTex.magFilter = wxTex.minFilter = THREE.LinearFilter; wxTex.needsUpdate = true;
skyU.uWx.value = wxTex; skyU.uWxR.value = WX_R;
// equipos en el orden de los garajes (el mismo que usa la simulación)
const TEAMS = [...new Map(sess.cars.map((c) => [c.team.id, c.team])).values()];
// publicidad de pista: 16 marcas reales de F1 en atlas 8 × 2 (256 × 128 cada panel), reordenables por GP
const adsCanvas = document.createElement("canvas"); adsCanvas.width = 2048; adsCanvas.height = 256;
yield;
const adsTex = new THREE.CanvasTexture(adsCanvas);
adsTex.colorSpace = THREE.SRGBColorSpace;
adsTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
// rótulos grandes (puentes, fachadas, gradas): 4 × 8 casillas de 512 × 128; las 16 primeras son marcas reales de F1 y las siguientes,
// el cartel de cada equipo sobre su garaje
const SIGN_TEAM0 = 16, inicioTelas = SIGN_TEAM0 + TEAMS.length;
const telas = pancartas(sess.cars, 32 - inicioTelas);
const signScale = (!isDesktop || q <= 2) ? 0.5 : 1;
const signCanvas = document.createElement("canvas"); signCanvas.width = 2048 * signScale; signCanvas.height = 1024 * signScale;
const signTex = new THREE.CanvasTexture(signCanvas);
signTex.colorSpace = THREE.SRGBColorSpace;
signTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
function paintTrackAds(adBrands) {
  const order = Array.isArray(adBrands) && adBrands.length
    ? Array.from({ length: 16 }, (_, k) => adBrands[k % adBrands.length] % F1_TRACK_ADS.length)
    : Array.from({ length: 16 }, (_, k) => k);
  const ga = adsCanvas.getContext("2d");
  order.forEach((bi, k) => {
    const colI = k % 8, rowI = Math.floor(k / 8);
    drawF1AdPanel(ga, colI * 256, rowI * 128, 256, 128, F1_TRACK_ADS[bi]);
  });
  adsTex.needsUpdate = true;
  const gs = signCanvas.getContext("2d");
  gs.save();
  gs.scale(signScale, signScale);
  gs.textAlign = "center"; gs.textBaseline = "middle";
  const cellAt = (k) => [(k % 4) * 512, Math.floor(k / 4) * 128];
  order.forEach((bi, k) => {
    const [x, y] = cellAt(k);
    drawF1AdPanel(gs, x, y, 512, 128, F1_TRACK_ADS[bi]);
  });
  TEAMS.slice(0, 16).forEach((tm, k) => {
    const [x, y] = cellAt(SIGN_TEAM0 + k), c = new THREE.Color(tm.color), lum = 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
    gs.fillStyle = "#15171b"; gs.fillRect(x, y, 512, 128);
    gs.fillStyle = tm.color; gs.fillRect(x + 6, y + 6, 500, 116);
    gs.fillStyle = lum > 0.62 ? "#111317" : "#ffffff";
    gs.font = `900 64px ${FONT}`; gs.fillText(String(tm.nombre || tm.id).toUpperCase(), x + 256, y + 68, 480);
  });
  telas.forEach(({ texto, color, piloto }, i) => {
    const [x, y] = cellAt(inicioTelas + i);
    gs.save(); gs.translate(x, y);
    const fondo = piloto ? "#fff6dc" : "#131825";
    gs.fillStyle = fondo; gs.fillRect(0, 0, 512, 128);
    gs.fillStyle = color; gs.fillRect(0, 5, 512, 11); gs.fillRect(0, 112, 512, 11);
    for (let j = 0; j < 6; j++) for (const base of [6, 480])
      gs.fillRect(base + (j % 2) * 13, 25 + j * 13, 13, 13);
    gs.fillStyle = piloto ? "#151924" : "#ffffff";
    gs.font = `italic 900 78px ${FONT}`; gs.fillText(texto, 256, 68, 420);
    gs.restore();
  });
  gs.restore();
  signTex.needsUpdate = true;
}
paintTrackAds(null);
if (opt.debug) opt.debug.signCanvas = signCanvas;
const DBG = opt.debug || {}; DBG.scene = scene; DBG.renderer = renderer;
U.uAds = { value: adsTex };

// material de las cintas (asfalto, hierba, grava, muros)
const ribbonMat = createRibbonMatFactory({ U, DET_U, skyU });

// dos mallas: la fina para verlo de cerca y una ligera para la vista de circuito y los dispositivos justos
yield;
const CAR_GEO = carGeometry(true), WHEEL_GEO = wheelGeometry(true);
yield;
const CAR_LO = carGeometry(false), WHEEL_LO = wheelGeometry(false), CAR_MIN = carMinGeometry();
// volante con las manos del piloto (gira con la dirección) y pantalla LED viva a bordo
yield;
const STEER_GEO = steerGeometry(), TORSO_GEO = driverTorsoGeometry(), CUERPO_GEO = driverBodyGeometry();
const STEER_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 });
STEER_MAT.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader
    .replace("#include <common>", "#include <common>\nattribute float aPart; attribute vec2 aDireccion; varying float vPart; varying vec3 vLP;")
    .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
      // El puño sigue al aro. El hombro queda anclado al asiento.
      float correccion = -aDireccion.x * smoothstep(0.09, 0.54, -position.x);
      float csBrazo = cos(correccion), snBrazo = sin(correccion);
      mat2 brazo = mat2(csBrazo, snBrazo, -snBrazo, csBrazo);
      objectNormal.yz = brazo * objectNormal.yz;`)
    .replace("#include <begin_vertex>", `#include <begin_vertex>
      transformed.yz = brazo * transformed.yz;
      float tiro = max(0.0, sign(position.z) * aDireccion.y);
      if (aPart > 4.5) {
        float flexion = smoothstep(-0.02, 0.032, position.x) * tiro;
        transformed.x -= flexion * (aPart < 5.5 ? 0.010 : 0.007);
        transformed.z -= sign(position.z) * flexion * 0.014;
        transformed.y -= flexion * 0.006;
      } else if (aPart > 3.5 && position.y > -0.01) {
        transformed.x -= 0.008 * tiro * smoothstep(0.05, 0.104, abs(position.z));
      }`)
    .replace("#include <color_vertex>", `#include <color_vertex>
      vPart = aPart > 4.5 ? 0.0 : aPart; vLP = position;
      float isSuit = step(0.5, aPart) * (1.0 - step(1.5, aPart));
      #ifdef USE_INSTANCING_COLOR
        vColor.rgb = mix(color.rgb, color.rgb * instanceColor.rgb, isSuit);
      #endif`);
  sh.fragmentShader = sh.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying float vPart; varying vec3 vLP;")
    .replace("#include <color_fragment>", `#include <color_fragment>
      float isSuit = step(0.5, vPart) * (1.0 - step(1.5, vPart));
      float isCarb = step(2.5, vPart);
      if (isSuit > 0.5) {
        // tejido ignífugo Nomex + leve acolchado diagonal en mangas y hombros
        float weave = sin(vLP.x * 420.0) * sin((vLP.y + vLP.z) * 420.0);
        float quilt = smoothstep(0.86, 1.0, abs(sin((vLP.x + vLP.z) * 34.0)));
        // la tela negra nunca es negra del todo, y se arruga en codos, caderas y rodillas
        float pliegue = sin(vLP.x * 62.0 + 3.0 * sin(vLP.z * 31.0) + 2.0 * sin(vLP.y * 40.0));
        diffuseColor.rgb = max(diffuseColor.rgb, vec3(0.026, 0.027, 0.030)) * (0.96 + 0.05 * weave) * (1.0 - 0.10 * quilt) * (1.0 + 0.16 * pliegue);
      } else if (isCarb > 0.5) {
        // trama de fibra de carbono en el volante, levas y collarín HANS
        vec2 cc = floor((vLP.xy + vec2(vLP.z * 0.7, -vLP.z * 0.7)) / 0.0045);
        float cw = step(2.0, mod(cc.x + cc.y, 4.0));
        diffuseColor.rgb *= mix(0.68, 1.28, cw);
      }`)
    .replace("#include <roughnessmap_fragment>", "float isSuitR = step(0.5, vPart) * (1.0 - step(1.5, vPart)); float isMetR = step(1.5, vPart) * (1.0 - step(2.5, vPart)); float isCarbR = step(2.5, vPart); float roughnessFactor = mix(mix(mix(roughness, 0.90, isSuitR), 0.24, isMetR), 0.36, isCarbR);")
    .replace("#include <metalnessmap_fragment>", "float isSuitM = step(0.5, vPart) * (1.0 - step(1.5, vPart)); float isMetM = step(1.5, vPart) * (1.0 - step(2.5, vPart)); float metalnessFactor = mix(mix(metalness, 0.0, isSuitM), 0.88, isMetM);");
};
const srgb = (t) => { t.colorSpace = THREE.SRGBColorSpace; return t; };
const dashCv = document.createElement("canvas"); dashCv.width = 384; dashCv.height = 216;
const dashCtx = dashCv.getContext("2d"), dashTex = srgb(new THREE.CanvasTexture(dashCv));
dashTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
const dashMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(0.118, 0.068).rotateY(-Math.PI / 2).translate(-0.022, 0.014, 0),
  new THREE.MeshBasicMaterial({ map: dashTex, toneMapped: false })
);
dashMesh.matrixAutoUpdate = false; dashMesh.visible = false; dashMesh.renderOrder = 11;
scene.add(dashMesh);
// rótulos y escalas de los mandos, solo en el volante del coche seguido
const seriCv = document.createElement("canvas"); seriCv.width = 1024; seriCv.height = Math.round(1024 * SERIGRAFIA.alto / SERIGRAFIA.ancho);
dibujaSerigrafia(seriCv.getContext("2d"), seriCv.width, seriCv.height);
const seriTex = srgb(new THREE.CanvasTexture(seriCv));
seriTex.anisotropy = dashTex.anisotropy;
const seriMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(SERIGRAFIA.ancho, SERIGRAFIA.alto).rotateY(-Math.PI / 2).translate(-0.0162, 0, 0),
  new THREE.MeshStandardMaterial({ map: seriTex, transparent: true, depthWrite: false, roughness: 0.6 })
);
seriMesh.matrixAutoUpdate = false; seriMesh.visible = false; seriMesh.renderOrder = 11;
scene.add(seriMesh);
// retrovisores dinámicos del coche seguido a bordo (proyección simplificada del tramo y rival por lado)
const mirCv = document.createElement("canvas"); mirCv.width = 256; mirCv.height = 64;
const mirCtx = mirCv.getContext("2d"), mirTex = srgb(new THREE.CanvasTexture(mirCv));
const makeMirrorMesh = (isRight) => {
  const g = new THREE.PlaneGeometry(0.135, 0.048);
  // mitad izquierda de la textura para el espejo izquierdo, mitad derecha para el derecho
  const uv = g.attributes.uv;
  const u0 = isRight ? 0.52 : 0.02, u1 = isRight ? 0.98 : 0.48;
  for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) < 0.5 ? u0 : u1);
  g.rotateY(-Math.PI / 2 + (isRight ? -0.16 : 0.16));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: mirTex, toneMapped: false }));
  m.matrixAutoUpdate = false; m.visible = false; m.renderOrder = 11;
  scene.add(m);
  return m;
};
const mirrorL = makeMirrorMesh(false), mirrorR = makeMirrorMesh(true);
// Ampliar solo el lado ocupado cuando el espejo queda fuera del plano o resulta ilegible.
const avisosEspejo = [false, false];
const reflejos = [false, true].map(derecha => {
  const geo = new THREE.PlaneGeometry(1, 1);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5 + (derecha ? 0.5 : 0));
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: mirTex, depthTest: false, depthWrite: false, transparent: true, toneMapped: false }));
  m.visible = false; m.renderOrder = 998;
  scene.add(m);
  return m;
});
function encuadrarEspejos() {
  const alto = Math.tan(camera.fov * Math.PI / 360), ancho = alto * camera.aspect;
  const tam = Math.min(0.42 * ancho, 0.30 * alto);
  for (let i = 0; i < 2; i++) {
    const m = reflejos[i], fisico = i ? mirrorR : mirrorL;
    _ws.setFromMatrixPosition(fisico.matrix).applyMatrix4(camera.matrixWorldInverse);
    const anchoPx = (_boxW || opt.box.clientWidth) * 0.135 * carK(curW) / (2 * ancho * Math.max(0.01, -_ws.z));
    _ws.applyMatrix4(camera.projectionMatrix);
    m.visible = avisosEspejo[i] && (anchoPx < 48 || Math.abs(_ws.x) > 0.96 || Math.abs(_ws.y) > 0.96 || Math.abs(_ws.z) > 1);
    if (!m.visible) continue;
    m.position.set((i ? 1 : -1) * (ancho * 0.96 - tam / 2), 0.38 * alto, -1).applyQuaternion(camera.quaternion).add(camera.position);
    m.quaternion.copy(camera.quaternion);
    m.scale.set(tam, tam * 0.5, 1);
  }
}
let mirT = -1e9, mirrorPos = [0.91, 0.74, 0.65];
const mMirL = new THREE.Matrix4(), mMirR = new THREE.Matrix4();
const _mirSkyA = new THREE.Color(), _mirSkyB = new THREE.Color();
function drawMirrors(p, list) {
  const g = mirCtx, W = 256, H = 64;
  _mirSkyA.copy(skyU.uZen.value);
  _mirSkyB.copy(skyU.uHor.value);
  const skyTop = "#" + _mirSkyA.getHexString(), skyHor = "#" + _mirSkyB.getHexString();
  // Proyectar el tramo a espaldas del piloto sobre el eje del coche.
  sample(p.s - 34, _tp);
  const curva = clamp(((_tp.x - p.px) * p.sx + (_tp.z - p.pz) * p.sz + p.l0) * 1.45, -26, 26);
  for (const side of [0, 1]) {
    const ox = side * 128, isR = side === 1;
    let closeCar = null, closeD = 42, closeLat = 0, rumbo = 0;
    for (const o of list) {
      if (o === p || o.c.loc !== "track" || o.enBoxes !== p.enBoxes || mod(p.s - o.s, T.L) > 48) continue;
      const dx = o.px - p.px, dz = o.pz - p.pz;
      const atras = -(dx * p.fx + dz * p.fz), lado = dx * p.sx + dz * p.sz;
      if (atras < closeD && enEspejo(atras, lado, isR)) {
        closeCar = o.c; closeD = atras; closeLat = lado;
        rumbo = clamp(o.fx * p.sx + o.fz * p.sz, -0.5, 0.5);
      }
    }
    // fondo: cielo arriba + asfalto en perspectiva con líneas blancas de borde y brillo suave de espejo
    const gr = g.createLinearGradient(0, 4, 0, H * 0.56);
    gr.addColorStop(0, skyTop); gr.addColorStop(1, skyHor);
    g.fillStyle = gr; g.fillRect(ox + 2, 2, 124, H * 0.54);
    const grA = g.createLinearGradient(0, H * 0.55, 0, H);
    grA.addColorStop(0, p.aguaRueda > 0.12 ? skyHor : dayK > 0.3 ? "#525761" : "#292d36");
    grA.addColorStop(1, dayK > 0.3 ? "#292d33" : "#14171c");
    g.fillStyle = grA; g.fillRect(ox + 2, H * 0.56, 124, H * 0.42);
    g.fillStyle = "rgba(255,255,255,0.28)"; g.fillRect(ox + 2, H * 0.55, 124, 1.5);
    g.strokeStyle = "rgba(235,238,244,0.42)"; g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(ox + 50 + curva, H * 0.56); g.quadraticCurveTo(ox + 38, H * 0.7, ox + 14, H - 2);
    g.moveTo(ox + 78 + curva, H * 0.56); g.quadraticCurveTo(ox + 90, H * 0.7, ox + 114, H - 2);
    g.stroke();
    // ligero reflejo de cristal y marco oscuro
    g.strokeStyle = "rgba(12,15,20,0.85)"; g.lineWidth = 2; g.strokeRect(ox + 2, 2, 124, H - 4);
    // El rival ocupa más superficie al acercarse.
    avisosEspejo[side] = !!closeCar && closeD < 22;
    if (closeCar) {
      const prox = 1 / (1 + closeD / 9);
      const rel = clamp((closeLat - (isR ? 1 : -1)) / (3 + closeD * 0.24), -1, 1);
      const cx = ox + 64 + rel * 31, cy = H * (0.58 + 0.18 * prox);
      const bw = 5 + 48 * prox, bh = 2 + 19 * prox;
      g.save();
      g.beginPath(); g.rect(ox + 2, 2, 124, H - 4); g.clip();
      g.fillStyle = "rgba(0,0,0,0.42)";
      g.beginPath(); g.ellipse(cx, cy + bh * 0.38, bw * 0.62, bh * 0.19, 0, 0, Math.PI * 2); g.fill();
      // En curva el morro se desplaza respecto al alerón trasero.
      g.transform(1, 0, rumbo, 1, -rumbo * cy, 0);
      // alerón delantero y morro del rival con su color de escudería
      g.fillStyle = "#14161a";
      g.fillRect(cx - bw * 0.56, cy + bh * 0.15, bw * 1.12, Math.max(2, bh * 0.28));
      g.fillStyle = closeCar.team?.color || "#e02020";
      g.beginPath();
      g.moveTo(cx - bw * 0.34, cy + bh * 0.2);
      g.lineTo(cx - bw * 0.16, cy - bh * 0.55);
      g.lineTo(cx + bw * 0.16, cy - bh * 0.55);
      g.lineTo(cx + bw * 0.34, cy + bh * 0.2);
      g.closePath();
      g.fill();
      // Toma de aire, alerón trasero y contraste del casco en el espejo.
      g.fillRect(cx - bw * 0.09, cy - bh * 0.82, bw * 0.18, bh * 0.45);
      g.fillRect(cx - bw * 0.42, cy - bh * 0.55, bw * 0.84, bh * 0.13);
      g.fillStyle = "#171b20";
      g.fillRect(cx - bw * 0.12, cy - bh * 0.49, bw * 0.24, bh * 0.32);
      // neumáticos delanteros
      g.fillStyle = "#0e1014";
      g.fillRect(cx - bw * 0.48, cy - bh * 0.25, Math.max(3, bw * 0.16), bh * 0.6);
      g.fillRect(cx + bw * 0.32, cy - bh * 0.25, Math.max(3, bw * 0.16), bh * 0.6);
      if (bw > 13) {
        g.fillStyle = closeCar.team?.librea?.color2 || "#ededed";
        g.fillRect(cx - bw * 0.4, cy - bh * 0.56, bw * 0.8, 1);
        g.fillRect(cx - bw * 0.05, cy - bh * 0.18, bw * 0.1, bh * 0.47);
        g.fillStyle = "#7b98ac";
        g.fillRect(cx - bw * 0.08, cy - bh * 0.42, bw * 0.16, 1);
        g.strokeStyle = "#26282b"; g.lineWidth = 1;
        for (const lado of [-1, 1]) {
          g.beginPath(); g.moveTo(cx + lado * bw * 0.1, cy);
          g.lineTo(cx + lado * bw * 0.38, cy - bh * 0.16); g.stroke();
        }
      }
      g.restore();
      // destello rojo/alerta cuando rueda muy pegado (< 10 m)
      if (closeD < 10) {
        const glowA = clamp((10 - closeD) / 8, 0.25, 0.85);
        const rg = g.createRadialGradient(cx, cy - bh * 0.15, 1, cx, cy - bh * 0.15, bw * 0.55);
        rg.addColorStop(0, `rgba(255,48,36,${glowA.toFixed(2)})`);
        rg.addColorStop(1, "rgba(255,48,36,0)");
        g.fillStyle = rg;
        g.fillRect(ox + 2, 2, 124, H - 4);
      }
    }
    // brillo sutil de cristal y marco oscuro del retrovisor
    g.fillStyle = "rgba(255,255,255,0.10)";
    g.beginPath(); g.moveTo(ox + 6, 4); g.lineTo(ox + 44, 4); g.lineTo(ox + 18, H - 4); g.lineTo(ox + 6, H - 4); g.closePath(); g.fill();
    g.strokeStyle = "#0c0e12"; g.lineWidth = 4; g.strokeRect(ox + 2, 2, 124, H - 4);
  }
  mirTex.needsUpdate = true;
}
let ultimoTablero = null;
let dashT = -1e9, dashGear = 1, extCarGeo = null, extWheelGeo = null, steerPos = [0.92, 0.76, 0], camPos = [-0.36, 1.34];
// malla ligera en uso (la integrada o la del .glb) y la del .glb, para liberarla al cerrar
let carLoCur = CAR_LO, extCarLoGeo = null;
// a bordo, el volante del coche seguido algo más grande que el real: en móvil la pantalla se lee mejor
const DASH_K = 1.25;
const mTilt = new THREE.Matrix4().makeRotationZ(-0.24);
let saltoMarcha = 0, edadMarcha = 1;
function drawDash(c, nowMs, velocidad, aviso) {
  const g = dashCtx, W = 384, H = 216;
  const rpm = velocidad < 1 ? 4200 : rpmFor(velocidad, dashGear);
  const rpmFrac = clamp((rpm - 7400) / 4800, 0, 1);
  const leds = Math.round(rpmFrac * 15);
  const shiftBlink = rpmFrac > 0.94 && (Math.floor(nowMs / 90) % 2 === 0);
  g.fillStyle = "#080a0f"; g.fillRect(0, 0, W, H);
  // marco fino LCD + líneas separadoras de telemetría
  g.strokeStyle = "#1d2430"; g.lineWidth = 2; g.strokeRect(3, 3, W - 6, H - 6);
  g.fillStyle = "#18202c"; g.fillRect(28, 134, W - 56, 2);
  // arco de 15 LEDs de RPM en la parte superior
  for (let j = 0; j < 15; j++) {
    const t = (j - 7) / 7;
    const lx = 34 + j * 22.2;
    const ly = 16 + t * t * 9;
    const lit = j < leds;
    const ledCol = shiftBlink ? "#6cc4ff" : j < 5 ? "#2ce862" : j < 10 ? "#ff3b30" : "#5aa8ff";
    if (lit) {
      g.fillStyle = ledCol;
      g.globalAlpha = 0.28;
      g.beginPath(); g.arc(lx + 6, ly + 7, 10, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1;
    }
    g.fillStyle = lit ? ledCol : "#19202b";
    g.beginPath(); g.roundRect(lx, ly, 13, 14, 4); g.fill();
  }
  // 3 LEDs laterales a izquierda y derecha (banderas activas o despliegue/DRS)
  const fl = sess.flag;
  const sideYel = fl === "sc" || fl === "sc_in" || fl === "vsc" || U.uYel.value.z > 0.5;
  const sideRed = fl === "red";
  const sideDrs = !!(sess.era?.activeAero ? c.xMode : c.drs);
  const sideBlink = Math.floor(nowMs / 240) % 2 === 0;
  const sideCol = sideRed ? (sideBlink ? "#ff2a22" : "#5a1212")
    : sideYel ? (sideBlink ? "#ffd426" : "#5a480a")
    : sideDrs ? "#2ce862" : "#181e28";
  for (const sx of [10, W - 21]) {
    for (let k = 0; k < 3; k++) {
      g.fillStyle = sideCol;
      g.beginPath(); g.roundRect(sx, 48 + k * 24, 11, 16, 3); g.fill();
    }
  }
  // esquina superior izquierda: vuelta o delta frente a la mejor vuelta propia
  const lapN = sess.lap || 1;
  g.textAlign = "left"; g.textBaseline = "middle";
  if (c.lastLap > 0 && c.bestLap > 0 && Math.abs(c.lastLap - c.bestLap) < 9.9) {
    const dlt = c.lastLap - c.bestLap;
    const sign = dlt <= 0.005 ? "-" : "+";
    g.fillStyle = dlt <= 0.005 ? "#2ce862" : dlt < 0.4 ? "#ffd84a" : "#ff5a4f";
    g.font = `900 22px ${FONT}`;
    g.fillText(`${sign}${Math.abs(dlt).toFixed(2)}`, 30, 56);
    g.fillStyle = "#8a94a6"; g.font = `700 15px ${FONT}`;
    g.fillText(`V${lapN}`, 30, 79);
  } else {
    g.fillStyle = "#b8c2d2"; g.font = `900 22px ${FONT}`;
    g.fillText(`V${lapN}`, 30, 60);
    g.fillStyle = "#6e788a"; g.font = `700 15px ${FONT}`;
    g.fillText(String(c.d?.abrev || ""), 30, 82);
  }
  // marcha central grande y nítida
  g.fillStyle = "#ffffff"; g.font = `900 96px ${FONT}`; g.textAlign = "center";
  g.fillText(velocidad < 1 ? "N" : String(dashGear), W * 0.5, 86);
  // velocidad abajo izquierda
  g.textAlign = "left"; g.font = `700 17px ${FONT}`; g.fillStyle = "#8a94a6";
  g.fillText("KM/H", 30, 154);
  g.fillStyle = "#ffffff"; g.font = `900 44px ${FONT}`;
  g.fillText(String(Math.round((velocidad || 0) * 3.6)), 28, 186);
  // Régimen estimado con la misma curva que usa el motor de sonido.
  g.textAlign = "center"; g.font = `900 23px ${FONT}`; g.fillStyle = "#ebf2ff";
  g.fillText(String(Math.round(rpm / 10) * 10), 176, 157);
  g.font = `700 15px ${FONT}`; g.fillStyle = "#96a6bc"; g.fillText("RPM", 176, 184);
  if (!sess.era || sess.era.ers > 0) {
    const soc = Math.round(clamp((c.soc ?? 0) / 4, 0, 1) * 100);
    const ersM = c.ers ?? 1;
    const ersCol = ersM === 0 ? "#ffd426" : ersM >= 2 ? "#35d4ff" : soc < 20 ? "#ffd84a" : "#2ce862";
    const ersLbl = ersM === 0 ? "CARGA" : ersM >= 3 ? "ATAQ" : ersM === 2 ? "DESP" : "ERS";
    // el rótulo a la izquierda y la carga a la derecha de la barra: caben «CARGA» y «100%» a la vez
    g.textAlign = "left"; g.font = `700 15px ${FONT}`; g.fillStyle = ersCol;
    g.fillText(ersLbl, W - 154, 157, 54);
    g.textAlign = "right"; g.font = `900 26px ${FONT}`;
    g.fillText(`${soc}%`, W - 30, 156, 68);
    // barra segmentada de 10 celdas de batería ERS
    const bx0 = W - 154, bw = 126, segs = 10, filled = Math.round((soc / 100) * segs);
    for (let s = 0; s < segs; s++) {
      g.fillStyle = s < filled ? ersCol : "#1b2330";
      g.fillRect(bx0 + s * (bw / segs), 178, bw / segs - 3, 18);
    }
  } else {
    g.textAlign = "right"; g.font = `900 23px ${FONT}`; g.fillStyle = "#ebf2ff";
    g.fillText("V" + lapN, W - 30, 170);
  }
  // badge superior derecho: bandera, boxes o modo aero (MO / X / Z / DRS)
  const aeroBadge = sess.era?.activeAero
    ? (c.drs ? ["MO", "#2ce862", "#000"] : c.xMode ? ["X", "#35d4ff", "#000"] : ["Z", "#263142", "#c8d2e0"])
    : (c.drs ? [sess.aidShort || "DRS", "#2ce862", "#000"] : null);
  const badge = sideRed ? ["ROJA", "#e3261c", "#fff"]
    : fl === "sc" || fl === "sc_in" ? ["SC", "#ffd84a", "#000"]
    : fl === "vsc" ? ["VSC", "#ffd84a", "#000"]
    : c.loc === "pit" || c.loc === "lane_in" || c.loc === "lane_out" ? ["PIT", "#eef0f2", "#000"]
    : aviso ? [aviso, "#ffad38", "#16100a"] : aeroBadge;
  if (badge) {
    g.fillStyle = badge[1];
    g.beginPath(); g.roundRect(W - 94, 44, 66, 34, 5); g.fill();
    g.fillStyle = badge[2]; g.font = `900 22px ${FONT}`; g.textAlign = "center";
    g.fillText(badge[0], W - 61, 62);
  }
  dashTex.needsUpdate = true;
}
// dorsales: una lámina con todos los números y tres pegatinas por coche (morro y los dos lados de la aleta)
const NUM_COLS = 8, NUM_ROWS = 4;
const DECAL_GEO = (() => {
  const pos = [], uv = [];
  const quad = (a, b, c, d) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); };
  quad([2.0, 0.45, 0.09], [2.0, 0.45, -0.09], [2.36, 0.335, -0.085], [2.36, 0.335, 0.085]);         // morro, se lee desde delante
  quad([-1.5, 0.75, 0.021], [-1.12, 0.75, 0.021], [-1.12, 0.92, 0.021], [-1.5, 0.92, 0.021]);     // aleta, lado derecho
  quad([-1.12, 0.75, -0.021], [-1.5, 0.75, -0.021], [-1.5, 0.92, -0.021], [-1.12, 0.92, -0.021]); // aleta, lado izquierdo
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return g;
})();
// Los dorsales siguen el mismo orden que el indicador de segundo coche de livSrc.
const equiposLibrea = TEAMS.map(t => ({ ...t, pilotos: sess.cars.filter(c => c.team.id === t.id).map(c => c.d) }));
yield;
const LIV_TEX = liveryTexture(equiposLibrea, (!isDesktop || q <= 2) ? 1024 : 2048);
const CAR_MAT = makeCarMaterial(LIV_TEX, U), WHEEL_MAT = makeWheelMaterial(U.uFlood);
/** Datos de cada coche que comparten sus mallas (la fina, la ligera y la mínima): segundo color, estado empaquetado (librea/daños/DRS/luz) y casco. */
const CAR_INST = ["aCol2", "aCarData", "aHelm", "aHelm2"];
// Sombra de contacto suave bajo el fondo plano y las cuatro ruedas: ancla el coche al asfalto en todas las calidades
// (también con luz nublada, de noche o bajo el voladizo de los boxes, donde la sombra del sol se despega).
const blobTex = (() => {
  const cv = document.createElement("canvas"); cv.width = 128; cv.height = 64;
  const g = cv.getContext("2d");
  const spot = (cx, cy, rx, ry, a) => {
    g.save(); g.translate(cx, cy); g.scale(rx, ry);
    const gr = g.createRadialGradient(0, 0, 0.15, 0, 0, 1);
    gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(0.55, `rgba(0,0,0,${(a * 0.55).toFixed(3)})`); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill();
    g.restore();
  };
  spot(62, 32, 54, 24, 0.42); // halo suave general
  spot(58, 32, 38, 16, 0.72); // fondo plano
  spot(108, 32, 14, 21, 0.38); // alerón delantero
  for (const [wx, wy] of [[95, 14], [95, 50], [30, 14], [30, 50]]) spot(wx, wy, 10, 8, 0.78); // apoyo de las cuatro ruedas
  const t = new THREE.CanvasTexture(cv); t.needsUpdate = true;
  return t;
})();
yield;
const BLOB_GEO = new THREE.PlaneGeometry(6.8, 2.9).rotateX(-Math.PI / 2).translate(0.15, 0, 0);
const BLOB_MAT = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -.26, polygonOffsetUnits: -10 });
const RING_GEO = new THREE.RingGeometry(1.0, 1.13, 48).rotateX(-Math.PI / 2);
// Estela de agua: una nube de jirones por coche. Cada jirón es un cuadro que mira a la cámara, nace pegado a las
// ruedas traseras y al difusor, y se va quedando atrás mientras sube, se abre y se deshace. Todo ocurre en el
// sombreador: por jirón solo se guarda dónde está su coche, hacia dónde va y con cuánta agua.
const SPRAY_P = 20;
const SPRAY_MAT = new THREE.ShaderMaterial({
  uniforms: { uTime: U.uTime, uCol: { value: new THREE.Color(0.7, 0.75, 0.8) } },
  transparent: true, depthWrite: false,
  vertexShader: `attribute vec3 aCar, aDir; attribute vec4 aPar; attribute float aSpl; uniform float uTime; varying vec2 vQ; varying float vA, vSeed, vPh;
    void main(){
      float seed = aPar.z, k = aPar.y, L = aPar.w;
      float ph = fract(seed * 7.31 + uTime * (0.6 + 0.5 * fract(seed * 3.7)));   // vida del jirón: 0 recién levantado, 1 deshecho
      vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), aDir));
      // unos tres de cada diez son los chorros de las ruedas traseras: estrechos, bajos y pegados a cada rueda; el
      // resto, la nube del difusor que sube y se abre detrás
      float wheel = step(fract(seed * 17.3), 0.3), ws = fract(seed * 29.1) < 0.5 ? -1.0 : 1.0;
      float lat = mix((fract(seed * 13.7) - 0.5) * 2.0, ws * (0.75 + 0.15 * fract(seed * 5.9)), wheel);
      // en un charco (aSpl) el agua sale disparada más alta y más abierta, y cae antes
      float up = (1.0 + 1.6 * fract(seed * 5.3)) * (1.0 + 1.4 * aSpl) * (1.0 - 0.4 * aSpl * ph * ph) * (1.0 - 0.55 * wheel);
      vec3 c = aCar - aDir * (1.7 * k + ph * L * (1.0 - 0.3 * aSpl) * (1.0 - 0.45 * wheel)) + side * lat * k * (0.7 + ph * mix(1.7, 0.5, wheel) * (1.0 + 0.6 * aSpl))
        + vec3(0.0, k * (0.3 + ph * up), 0.0);
      float size = k * (1.3 + ph * 4.8) * (0.75 + 0.5 * fract(seed * 9.1)) * (1.0 + 0.25 * aSpl) * (1.0 - 0.35 * wheel);
      // cada jirón gira despacio y, recién levantado, es más ancho que alto (una lámina de agua pegada al suelo)
      float an = seed * 40.0 + ph * (fract(seed * 3.3) - 0.5) * 3.0;
      vec2 sxy = vec2(1.0 + 0.35 * (1.0 - ph), 0.7 + 0.3 * ph);
      vec4 mv = viewMatrix * vec4(c, 1.0); mv.xy += position.xy * sxy * size;
      gl_Position = projectionMatrix * mv;
      vQ = mat2(cos(an), sin(an), -sin(an), cos(an)) * (position.xy * 2.0); vSeed = seed; vPh = ph;
      vA = min(1.0, aPar.x * (1.0 + 0.4 * aSpl)) * smoothstep(0.0, 0.07, ph) * pow(1.0 - ph, 1.3) * (1.0 + 0.3 * wheel);
    }`,
  fragmentShader: `uniform vec3 uCol; varying vec2 vQ; varying float vA, vSeed, vPh;` + GLSL_NOISE + `
    void main(){
      float r2 = dot(vQ, vQ); if (r2 > 1.0) discard;
      // bruma con ruido deformado (no un disco): al envejecer se deshilacha y se queda en jirones sueltos
      vec2 q = vQ * 1.6 + vSeed * 37.0;
      q += vec2(vn(q * 1.3 + 5.1), vn(q * 1.3 - 2.7)) * 1.4;
      float n = vn(q) * 0.55 + vn(q * 2.3 + 1.7) * 0.3 + vn(q * 5.1 - 4.2) * 0.15;
      // Núcleo denso y velo más amplio a medida que se dispersa el agua.
      float soft = (1.0 - r2) * (1.0 - r2 * (1.0 - 0.68 * vPh));
      float a = vA * soft * smoothstep(0.2 + 0.3 * vPh, 0.78, n + 0.4 * (1.0 - r2)) * 0.75;
      // el agua al sol se ve clara, pero sin pasar del blanco apagado: el resplandor (bloom) no la convierte en luz
      gl_FragColor = vec4(min(uCol * 1.15, vec3(0.78)) * (0.68 + 0.42 * n + 0.18 * r2 + 0.10 * vPh), a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

// coche de seguridad: un deportivo plateado con la barra de luces en el techo (x hacia delante, metros)
const SC_GEO = (() => {
  const c = collect(), SIL = [0.72, 0.74, 0.78], DARK = [0.06, 0.06, 0.07], GLASS = [0.03, 0.04, 0.05], GRN = [0.1, 0.55, 0.3];
  const ring = (x, yc, hw, hT, hB, e = 3, N = 24) => { const r = []; for (let j = 0; j < N; j++) { const a = (j / N) * Math.PI * 2, cy = Math.cos(a), sz = Math.sin(a), k = Math.pow(Math.pow(Math.abs(cy), e) + Math.pow(Math.abs(sz), e), -1 / e); r.push([x, yc + (cy >= 0 ? hT : hB) * cy * k, hw * sz * k]); } return r; };
  const body = [[2.35, 0.42, 0.75, 0.1, 0.18], [2.1, 0.47, 0.93, 0.2, 0.28], [1.3, 0.53, 0.98, 0.22, 0.34], [0, 0.56, 0.99, 0.25, 0.37], [-1.3, 0.58, 0.99, 0.27, 0.37], [-2.05, 0.58, 0.95, 0.24, 0.34], [-2.35, 0.58, 0.86, 0.17, 0.28]];
  skin(c, body.map((q) => ring(...q)), (u, r, p) => (p[1] < 0.32 ? DARK : Math.abs(p[2]) > 0.9 && p[1] < 0.55 && p[1] > 0.45 ? GRN : SIL));
  const cab = [[1.0, 0.8, 0.78, 0.02, 0.02], [0.45, 1.08, 0.72, 0.1, 0.1], [-0.55, 1.12, 0.7, 0.1, 0.1], [-1.5, 0.84, 0.74, 0.02, 0.02]];
  skin(c, cab.map((q) => ring(...q)), (u, r, p) => (p[1] > 1.15 ? SIL : GLASS));
  for (const [x, z] of [[1.42, 0.86], [1.42, -0.86], [-1.45, 0.86], [-1.45, -0.86]]) c.keep(new THREE.CylinderGeometry(0.34, 0.34, 0.26, 16).rotateX(Math.PI / 2).translate(x, 0.34, z), DARK);
  c.add(new THREE.BoxGeometry(0.22, 0.05, 1.05).translate(-0.35, 1.25, 0), DARK);
  return c.done();
})();
const SC_BAR = new THREE.BoxGeometry(0.2, 0.08, 1.0).translate(-0.35, 1.31, 0);
// Coche de seguridad del .glb (public/assets/models, scripts/prepara_safety_glb.py): fina de cerca y ligera de lejos.
// Mientras carga, o si no está, el de siempre (SC_GEO y SC_BAR). Las plantillas y los .glb se cachean a nivel de módulo;
// aquí solo se guardan los envoltorios GPU (materiales y texturas) propios de este renderer para liberarlos en dispose().
const envResDispose = [];
// bandera de comisario: mástil (oscuro) y paño que ondea (el color lo pone cada puesto)
const FLAG_GEO = (() => {
  const g = new THREE.PlaneGeometry(1.1, 0.75, 8, 2).translate(0.55, 2.05, 0);
  const pole = new THREE.CylinderGeometry(0.025, 0.025, 2.5, 6).translate(0, 1.25, 0);
  const c = collect(); c.keep(pole, [0.12, 0.12, 0.12]); c.keep(g, [1, 1, 1]);
  return c.done();
})();
const FLAG_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
FLAG_MAT.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, { uTime: reduced ? {value: 0} : U.uTime });
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat fw = max(position.x, 0.0); transformed.z += sin(uTime * 9.0 - position.x * 5.0) * 0.16 * fw; transformed.y -= 0.06 * fw * fw;");
};
// yate (eslora 1, se escala): casco en punta, franja oscura, cubierta de madera y dos cubiertas blancas con cristales
/**
 * Geometría de caras planas: cada cara, sus esquinas [x, y, z] (3 o 4) y hacia dónde mira (n); el orden de las esquinas
 * se corrige solo para que la normal salga hacia n.
 */
function facesGeo(faces) {
  const P = [], N = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nn = new THREE.Vector3();
  for (const [pts, n] of faces) {
    const tris = pts.length === 4 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]];
    for (const t of tris) {
      a.fromArray(pts[t[0]]); b.fromArray(pts[t[1]]); c.fromArray(pts[t[2]]);
      nn.subVectors(b, a).cross(c.clone().sub(a));
      const flip = nn.dot(new THREE.Vector3(...n)) < 0, o = flip ? [a, c, b] : [a, b, c];
      for (const v of o) P.push(v.x, v.y, v.z);
      nn.normalize(); if (flip) nn.negate();
      for (let k = 0; k < 3; k++) N.push(nn.x, nn.y, nn.z);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  return g;
}
/** Caja abierta por abajo (x0..x1, y0..y1, z0..z1) como caras para facesGeo. */
const boxFaces = (x0, x1, y0, y1, z0, z1) => [
  [[[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1]], [[[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]],
  [[[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]], [[[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0]],
  [[[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0]],
];
// Tejados de las manzanas lejanas (sobre la caja de 1 × 1 × 1 que escala cada instancia; arriba en y = 1). Solo con
// calidad 2 o 3: a dos aguas (Mónaco) o azotea con pretil, casetón de la escalera y una máquina de clima.
const CITY_GABLE = facesGeo([
  [[[-0.5, 1, -0.53], [0.5, 1, -0.53], [0.5, 1.1, 0], [-0.5, 1.1, 0]], [0, 1, -0.2]],
  [[[-0.5, 1, 0.53], [0.5, 1, 0.53], [0.5, 1.1, 0], [-0.5, 1.1, 0]], [0, 1, 0.2]],
  [[[-0.5, 1, -0.5], [-0.5, 1, 0.5], [-0.5, 1.1, 0]], [-1, 0, 0]],
  [[[0.5, 1, -0.5], [0.5, 1, 0.5], [0.5, 1.1, 0]], [1, 0, 0]],
]);
const CITY_TOP = (() => {
  const f = [...boxFaces(-0.22, 0.12, 1, 1.075, -0.12, 0.2), ...boxFaces(0.2, 0.34, 1, 1.03, -0.33, -0.18)];
  for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    // pretil: la cara de fuera (sigue la fachada) y la de dentro, a 2 centésimas
    for (const [r, k] of [[0.5, 1], [0.48, -1]]) {
      const pts = sx ? [[sx * r, 1, -0.5], [sx * r, 1, 0.5], [sx * r, 1.022, 0.5], [sx * r, 1.022, -0.5]] : [[-0.5, 1, sz * r], [0.5, 1, sz * r], [0.5, 1.022, sz * r], [-0.5, 1.022, sz * r]];
      f.push([pts, [sx * k, 0, sz * k]]);
    }
  }
  return facesGeo(f);
})();
const BOAT_GEO = (() => {
  const c = collect();
  const hull = new THREE.Shape([[-0.5, -0.11], [0.22, -0.11], [0.5, 0], [0.22, 0.11], [-0.5, 0.11]].map(([x, y]) => new THREE.Vector2(x, y)));
  const ex = (h, y0) => new THREE.ExtrudeGeometry(hull, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y0, 0);
  c.add(ex(0.04, -0.03), [0.05, 0.08, 0.2]);
  c.add(ex(0.08, 0.01), [0.92, 0.92, 0.94]);
  c.add(ex(0.008, 0.09).scale(0.97, 1, 0.92), [0.55, 0.38, 0.22]);
  c.add(new THREE.BoxGeometry(0.42, 0.07, 0.17).translate(-0.06, 0.13, 0), [0.93, 0.93, 0.95]);
  c.add(new THREE.BoxGeometry(0.4, 0.025, 0.175).translate(-0.06, 0.135, 0), [0.06, 0.08, 0.1]);
  c.add(new THREE.BoxGeometry(0.24, 0.05, 0.13).translate(-0.1, 0.19, 0), [0.93, 0.93, 0.95]);
  return c.done();
})();
// yate de los grandes (eslora 1): casco alto de proa lanzada, tres cubiertas con su banda de cristal y el mástil. El de
// Blender es una lancha: a 40 m de eslora, las sillas miden dos metros.
const YATE_GRANDE = 22; // m de eslora desde los que se usa
const YATE_GEO = (() => {
  const c = collect(), B = [0.93, 0.94, 0.95], V = [0.05, 0.07, 0.1], M = [0.5, 0.36, 0.22];
  // planta de proa a popa: x, media manga
  const planta = (k, x1, x0 = -0.5) => new THREE.Shape([[x0, -0.105 * k], [0.1, -0.105 * k], [0.3, -0.078 * k], [x1 - 0.05, -0.028 * k], [x1, 0], [x1 - 0.05, 0.028 * k], [0.3, 0.078 * k], [0.1, 0.105 * k], [x0, 0.105 * k]].map(([x, y]) => new THREE.Vector2(x, y)));
  const losa = (f, y, h, col) => c.add(new THREE.ExtrudeGeometry(f, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y, 0), col);
  losa(planta(0.94, 0.42), -0.04, 0.05, [0.06, 0.1, 0.22]);
  losa(planta(1, 0.46), 0.01, 0.035, B); losa(planta(1.01, 0.48), 0.045, 0.03, B);
  losa(planta(0.95, 0.46), 0.0755, 0.002, M);
  // cubiertas: desde, hasta, media manga, altura
  for (const [a, b, m, y, h] of [[-0.36, 0.2, 0.088, 0.077, 0.044], [-0.3, 0.13, 0.076, 0.127, 0.038], [-0.2, 0.05, 0.055, 0.171, 0.03]]) {
    const caja = (x0, x1, z, y0, y1, col) => c.add(new THREE.BoxGeometry(x1 - x0, y1 - y0, 2 * z).translate((x0 + x1) / 2, (y0 + y1) / 2, 0), col);
    caja(a, b, m * 0.95, y, y + h, B); caja(a - 0.003, b + 0.004, m * 0.965, y + h * 0.32, y + h * 0.78, V);
    caja(a - 0.07, b + 0.025, m * 1.08, y + h, y + h + 0.006, B); // vuelo del techo, que es la cubierta de arriba
  }
  c.add(new THREE.BoxGeometry(0.03, 0.05, 0.03).translate(-0.09, 0.23, 0), B); c.add(new THREE.BoxGeometry(0.012, 0.008, 0.09).translate(-0.09, 0.245, 0), B);
  return c.done();
})();
// ------------------------------------------------------------------ paradas en boxes: mecánicos, gatos y ruedas
// Figuras sencillas mirando hacia +x: de pie (gatos y los que llevan las ruedas) y agachadas con la pistola.
// color de vértice: r = cuánto del color del equipo (el mono), b = cuánto del segundo color del equipo (casco, franja
// de los hombros y de las piernas: aCrew2, por mecánico), g = gris fijo (visera, guantes, botas)
const CREW_STAND = (() => {
  const c = collect(), T1 = [1, 0, 0], T2 = [0, 0, 1], BLK = [0, 0.05, 0];
  for (const z of [0.11, -0.11]) {
    c.add(new THREE.BoxGeometry(0.16, 0.85, 0.16).translate(0, 0.5, z), T1);
    c.add(new THREE.BoxGeometry(0.17, 0.62, 0.03).translate(0, 0.56, z * 1.73), T2); // franja de la pierna, por fuera
    c.add(new THREE.BoxGeometry(0.27, 0.1, 0.15).translate(0.04, 0.05, z), BLK);
  }
  c.add(new THREE.BoxGeometry(0.27, 0.62, 0.44).translate(0, 1.22, 0), T1);
  c.add(new THREE.BoxGeometry(0.28, 0.1, 0.46).translate(0, 1.48, 0), T2); // hombros
  for (const z of [0.29, -0.29]) { c.add(new THREE.BoxGeometry(0.12, 0.58, 0.12).translate(0.07, 1.16, z), T1); c.add(new THREE.BoxGeometry(0.13, 0.08, 0.13).translate(0.07, 0.86, z), BLK); }
  c.keep(new THREE.SphereGeometry(0.15, 10, 8).translate(0.02, 1.7, 0), T2);
  c.add(new THREE.BoxGeometry(0.06, 0.07, 0.22).translate(0.14, 1.7, 0), BLK);
  return c.done();
})();
const CREW_CROUCH = (() => {
  const c = collect(), T1 = [1, 0, 0], T2 = [0, 0, 1], BLK = [0, 0.05, 0];
  for (const z of [0.12, -0.12]) {
    c.add(new THREE.BoxGeometry(0.14, 0.5, 0.14).translate(-0.22, 0.25, z), T1);
    c.add(new THREE.BoxGeometry(0.52, 0.16, 0.16).translate(0.0, 0.52, z), T1);
    c.add(new THREE.BoxGeometry(0.5, 0.04, 0.17).translate(0.0, 0.61, z), T2); // franja del muslo
  }
  c.add(new THREE.BoxGeometry(0.27, 0.56, 0.42).rotateZ(-0.5).translate(-0.04, 0.9, 0), T1);
  c.add(new THREE.BoxGeometry(0.28, 0.1, 0.44).rotateZ(-0.5).translate(0.08, 1.14, 0), T2); // hombros
  for (const z of [0.2, -0.2]) c.add(new THREE.BoxGeometry(0.46, 0.11, 0.11).translate(0.3, 0.92, z), T1);
  c.add(new THREE.BoxGeometry(0.32, 0.15, 0.15).translate(0.6, 0.88, 0), BLK);
  c.keep(new THREE.SphereGeometry(0.15, 10, 8).translate(0.2, 1.26, 0), T2);
  c.add(new THREE.BoxGeometry(0.05, 0.07, 0.2).translate(0.33, 1.27, 0), BLK); // visera
  return c.done();
})();
yield;
const CREW_BODY_GEO = crearGeometriaMecanico();
const CREW_GUN_GEO = crearGeometriaPistola();
const CREW_ANIM_MAT = crearMaterialMecanico();
const PIT_EXIT_GANTRY_GEO = crearGeometriaSemaforoSalida();
const PIT_EXIT_LIT_GEO = crearGeometriaLucesSalida();
const PIT_TROLLEY_GEO = crearGeometriaCarrito();
const PIT_BOARD_GEO = crearGeometriaPizarra();
const GARAGE_RIG_GEO = crearGeometriaEquipoGaraje();
/** El segundo color de cada mecánico (casco y franjas) y su pose articulada: atributos por instancia. */
function crewAttr(geo, n, hex, conPose = false) {
  const a = new Float32Array(n * 3), c = new THREE.Color(hex);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute("aCrew2", new THREE.InstancedBufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage));
  if (conPose) geo.setAttribute("aPose", new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
  return geo;
}
// gato: la barra con sus ruedecillas, desde el coche (x = 0) hasta las manos del mecánico
const JACK_GEO = (() => {
  const c = collect();
  c.add(new THREE.BoxGeometry(1.4, 0.07, 0.08).rotateZ(0.48).translate(0.62, 0.46, 0), [0.75, 0.12, 0.1]);
  c.add(new THREE.BoxGeometry(0.3, 0.12, 0.5).translate(0.05, 0.12, 0), [0.15, 0.15, 0.17]);
  for (const z of [0.2, -0.2]) c.keep(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 10).rotateX(Math.PI / 2).translate(0.05, 0.07, z), [0.05, 0.05, 0.05]);
  return c.done();
})();
// grúa de pista: orugas, cabina y pluma que se estira hacia la pista (z < 0) con el gancho
const CRANE_GEO = (() => {
  const c = collect(), Y = [0.95, 0.75, 0.05], D = [0.1, 0.1, 0.11];
  c.add(new THREE.BoxGeometry(4.2, 0.9, 2.6).translate(0, 0.45, 0), D);
  c.add(new THREE.BoxGeometry(3.4, 1.4, 2.3).translate(0.2, 1.6, 0), Y);
  c.add(new THREE.BoxGeometry(1.4, 1.5, 1.1).translate(1.2, 3.0, 0.5), Y);
  c.add(new THREE.BoxGeometry(1.2, 0.8, 1.0).translate(1.2, 3.1, 0.5).scale(1.02, 1, 1.02), [0.08, 0.1, 0.12]);
  return c.done(); // la pluma y el cable se dibujan aparte: apuntan al coche en cada fotograma
})();
// brazo del piloto con el puño en alto (sale del habitáculo): mono del equipo y guante blanco
const FIST_GEO = (() => {
  const c = collect();
  c.add(new THREE.BoxGeometry(0.09, 0.5, 0.09).rotateZ(0.15).translate(0.62, 1.05, 0.16), [1, 0, 0]);
  c.keep(new THREE.SphereGeometry(0.075, 10, 8).translate(0.585, 1.33, 0.16), [0, 0.85, 0]);
  return c.done();
})();
// manta térmica de una rueda (coches en el garaje): negra con una franja del color del equipo
const BLANKET_GEO = (() => {
  const c = collect();
  c.keep(new THREE.CylinderGeometry(0.385, 0.385, 0.4, 20).rotateX(Math.PI / 2), [0, 0.07, 0]);
  c.keep(new THREE.CylinderGeometry(0.39, 0.39, 0.1, 20, 1, true).rotateX(Math.PI / 2), [1, 0, 0]);
  return c.done();
})();
// Semáforo de salida de la parada (x = 0 delante del morro, el coche hacia x < 0): poste desde el lado del garaje
// (z > 0), brazo sobre el morro y una pértiga hacia atrás sobre el coche de la que cuelgan las mangueras de las
// cuatro pistolas. La carcasa lleva tres ópticas con su visera; las luces van aparte (GLIT_GEO).
const GANTRY_GEO = (() => {
  const c = collect(), D = [0.12, 0.12, 0.13], K = [0.035, 0.035, 0.04], Y = [0.75, 0.6, 0.08];
  c.add(new THREE.BoxGeometry(0.12, 3.3, 0.12).translate(0, 1.65, 1.9), D);
  c.add(new THREE.BoxGeometry(0.12, 0.12, 2.25).translate(0, 3.25, 0.82), D);
  c.add(new THREE.BoxGeometry(0.4, 0.06, 0.4).translate(0, 0.03, 1.9), D);
  c.add(new THREE.BoxGeometry(4.6, 0.09, 0.09).translate(-2.3, 3.25, 0.35), D);
  c.add(new THREE.BoxGeometry(0.3, 0.06, 0.3).translate(0, 3.2, 1.9), Y); // franja de aviso
  // carcasa del semáforo: cuerpo negro, tres viseras inclinadas hacia el piloto y el soporte
  c.add(new THREE.BoxGeometry(0.2, 0.8, 0.32).translate(0, 2.8, 0), K);
  c.add(new THREE.BoxGeometry(0.05, 0.05, 0.05).translate(0, 3.22, 0), D);
  for (const y of [3.02, 2.8, 2.58]) c.add(new THREE.BoxGeometry(0.17, 0.025, 0.3).rotateZ(-0.35).translate(-0.17, y + 0.11, 0), K);
  // mangueras: de la pértiga a cada pistola, colgando con su comba sin invadir el paso del coche
  for (const [gx, ax] of [[-0.9, -0.5], [-4.4, -4.1]]) for (const sz of [1, -1]) {
    const a = new THREE.Vector3(ax, 3.2, 0.35), b = new THREE.Vector3(gx, 0.92, sz * 1.65);
    const m = a.clone().lerp(b, 0.5).add(new THREE.Vector3(0.18, -0.26, sz * 0.12));
    const cv = new THREE.CatmullRomCurve3([a, a.clone().lerp(m, 0.55).add(new THREE.Vector3(0, -0.1, 0)), m, b]);
    c.keep(new THREE.TubeGeometry(cv, 14, 0.028, 5, false), [0.03, 0.03, 0.035]);
  }
  return c.done();
})();
// las tres luces del semáforo (rojo, ámbar, verde), mirando al piloto: cuadros con su halo, que se suman a la escena
const GLIT_GEO = (() => {
  const P = [], UV = [], L = [];
  [3.02, 2.8, 2.58].forEach((y, k) => {
    const r = 0.2;
    for (const [z, yy, u, v] of [[-r, y - r, 0, 0], [r, y - r, 1, 0], [r, y + r, 1, 1], [-r, y - r, 0, 0], [r, y + r, 1, 1], [-r, y + r, 0, 1]]) { P.push(-0.105, yy, z); UV.push(u, v); L.push(k); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute("aLens", new THREE.Float32BufferAttribute(L, 1));
  return g;
})();
const GLIT_MAT = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide, forceSinglePass: true });
GLIT_MAT.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aLens; varying float vLens; varying vec2 vQ;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLens = aLens; vQ = uv * 2.0 - 1.0;");
  // el color de cada instancia dice qué óptica va encendida: r roja, g ámbar, b verde
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vLens; varying vec2 vQ;")
    .replace("#include <color_fragment>", `
      float d = length(vQ);
      vec3 hue = vLens < 0.5 ? vec3(1.0, 0.05, 0.02) : vLens < 1.5 ? vec3(1.0, 0.5, 0.04) : vec3(0.08, 1.0, 0.25);
      float on = vLens < 0.5 ? vColor.r : vLens < 1.5 ? vColor.g : vColor.b;
      float core = 1.0 - smoothstep(0.3, 0.38, d), ring = smoothstep(0.24, 0.36, d) * core, halo = exp(-d * d * 6.0) * (1.0 - core);
      diffuseColor.rgb = hue * (core * (0.05 + on * (3.2 - 1.4 * ring)) + halo * 0.85 * on) * step(d, 1.0);`);
};
GLIT_MAT.customProgramCacheKey = () => "semaforo-boxes";
const CREW_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
CREW_MAT.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aCrew2;")
    .replace("#include <color_vertex>", "vColor = vec4(instanceColor.rgb * pow(color.r, 2.2) + aCrew2 * pow(color.b, 2.2) + vec3(pow(color.g, 2.2)), 1.0);");
};
const JACK_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.4 });

// ------------------------------------------------------------------ humo y polvo
// Partículas sueltas (bloqueos, trompos, grava, accidentes): nacen en las ruedas, suben, se abren y se deshacen.
const PN = 1600;
const parts = { n: 0, x: new Float32Array(PN * 3), v: new Float32Array(PN * 3), age: new Float32Array(PN), life: new Float32Array(PN), s0: new Float32Array(PN), s1: new Float32Array(PN), c: new Float32Array(PN * 3), a: new Float32Array(PN), up: new Float32Array(PN) };
function emit(x, y, z, vx, vy, vz, s0, s1, life, r, g, b, a, up) {
  if (parts.n >= PN) return;
  const i = parts.n++;
  parts.x.set([x, y, z], i * 3); parts.v.set([vx, vy, vz], i * 3); parts.c.set([r, g, b], i * 3);
  parts.age[i] = 0; parts.life[i] = life; parts.s0[i] = s0; parts.s1[i] = s1; parts.a[i] = a; parts.up[i] = up;
}
function stepParts(dt) {
  const P = parts, damp = Math.exp(-dt / 0.9);
  for (let i = 0; i < P.n; i++) {
    P.age[i] += dt;
    if (P.age[i] >= P.life[i]) {
      const j = --P.n;
      if (i !== j) {
        P.x.copyWithin(i * 3, j * 3, j * 3 + 3); P.v.copyWithin(i * 3, j * 3, j * 3 + 3); P.c.copyWithin(i * 3, j * 3, j * 3 + 3);
        P.age[i] = P.age[j]; P.life[i] = P.life[j]; P.s0[i] = P.s0[j]; P.s1[i] = P.s1[j]; P.a[i] = P.a[j]; P.up[i] = P.up[j];
      }
      i--; continue;
    }
    const k = i * 3;
    P.v[k] *= damp; P.v[k + 2] *= damp; P.v[k + 1] = P.v[k + 1] * damp + P.up[i] * dt;
    P.x[k] += P.v[k] * dt; P.x[k + 1] += P.v[k + 1] * dt; P.x[k + 2] += P.v[k + 2] * dt;
  }
}
const PUFF_MAT = new THREE.ShaderMaterial({
  uniforms: { uLum: { value: 1 } }, transparent: true, depthWrite: false,
  vertexShader: `attribute vec4 aP, aC; varying vec2 vQ; varying vec4 vC; varying float vSeed;
    void main(){ vec4 mv = viewMatrix * vec4(aP.xyz, 1.0); mv.xy += position.xy * aP.w; gl_Position = projectionMatrix * mv;
      vQ = position.xy * 2.0; vC = aC; vSeed = fract(aP.x * 0.137 + aP.z * 0.291); }`,
  fragmentShader: `uniform float uLum; varying vec2 vQ; varying vec4 vC; varying float vSeed;` + GLSL_NOISE + `
    void main(){ float r2 = dot(vQ, vQ); if (r2 > 1.0) discard;
      float n = vn(vQ * 2.1 + vSeed * 41.0) * 0.65 + vn(vQ * 4.7 - vSeed * 17.0) * 0.35;
      float a = vC.a * (1.0 - r2) * smoothstep(0.2, 0.7, n + 0.4 * (1.0 - r2));
      gl_FragColor = vec4(vC.rgb * uLum * (0.8 + 0.35 * n), a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

// ------------------------------------------------------------------ chispas
// Saltan del patín del fondo en las rectas rápidas y donde la pista cambia de rasante (el coche toca abajo): puntos muy
// brillantes (se suman a la luz) que caen y se quedan atrás. De noche se ven mucho más.
const SPN = 700;
const sparks = { n: 0, x: new Float32Array(SPN * 3), v: new Float32Array(SPN * 3), age: new Float32Array(SPN), life: new Float32Array(SPN), sz: new Float32Array(SPN) };
function emitSpark(x, y, z, vx, vy, vz, sz, life) {
  if (sparks.n >= SPN) return;
  const i = sparks.n++;
  sparks.x.set([x, y, z], i * 3); sparks.v.set([vx, vy, vz], i * 3); sparks.age[i] = 0; sparks.life[i] = life; sparks.sz[i] = sz;
}
function stepSparks(dt) {
  const P = sparks;
  for (let i = 0; i < P.n; i++) {
    P.age[i] += dt;
    if (P.age[i] >= P.life[i]) {
      const j = --P.n;
      if (i !== j) { P.x.copyWithin(i * 3, j * 3, j * 3 + 3); P.v.copyWithin(i * 3, j * 3, j * 3 + 3); P.age[i] = P.age[j]; P.life[i] = P.life[j]; P.sz[i] = P.sz[j]; }
      i--; continue;
    }
    const k = i * 3, d = Math.exp(-dt * 2.5);
    P.v[k] *= d; P.v[k + 2] *= d; P.v[k + 1] -= 9.8 * dt;
    P.x[k] += P.v[k] * dt; P.x[k + 1] = Math.max(P.x[k + 1] + P.v[k + 1] * dt, P.x[k + 1] - 5); P.x[k + 2] += P.v[k + 2] * dt;
  }
}
const SPARK_MAT = new THREE.ShaderMaterial({
  uniforms: { uNight: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  // cada chispa es una estela alargada en la dirección en que vuela (en pantalla)
  vertexShader: `attribute vec4 aP, aV; varying vec2 vQ; varying float vA;
    void main(){ vec4 mv = viewMatrix * vec4(aP.xyz, 1.0); vec2 dv = (viewMatrix * vec4(aV.xyz, 0.0)).xy;
      float l = length(dv); vec2 d = l > 1e-4 ? dv / l : vec2(1.0, 0.0), n = vec2(-d.y, d.x);
      float len = clamp(l * 0.03, aP.w, aP.w * 9.0);
      mv.xy += d * position.x * len + n * position.y * aP.w; gl_Position = projectionMatrix * mv; vQ = position.xy * 2.0; vA = aV.w; }`,
  fragmentShader: `uniform float uNight; varying vec2 vQ; varying float vA;
    void main(){ float r = vQ.y * vQ.y + 0.3 * vQ.x * vQ.x; if (r > 1.0) discard; float k = (1.0 - r) * vA * (0.6 + 1.6 * uNight);
      gl_FragColor = vec4(vec3(4.0, 2.2, 0.8) * k, k);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

// ------------------------------------------------------------------ huellas: goma, tierra y grava
// Cada huella es un tramo entre dos puntos guardados en coordenadas de pista (s y lado en anchuras), así siguen en su
// sitio aunque la pista se ensanche al alejar la cámara. Se borran poco a poco con el reloj de la sesión.
const MK = 2400, MK_LIFE = [900, 260, 600]; // goma, grava, tierra (s de sesión)
const MK_COL = [[0.025, 0.025, 0.03, 0.8], [0.6, 0.53, 0.4, 0.75], [0.14, 0.1, 0.06, 0.7]];
const marks = { n: 0, head: 0, s0: new Float32Array(MK), l0: new Float32Array(MK), s1: new Float32Array(MK), l1: new Float32Array(MK), w: new Float32Array(MK), t: new Float32Array(MK), k: new Uint8Array(MK), dirty: true };
function addMark(s0, l0, s1, l1, w, t, kind) {
  const i = marks.head; marks.head = (marks.head + 1) % MK; marks.n = Math.min(MK, marks.n + 1);
  marks.s0[i] = s0; marks.l0[i] = l0; marks.s1[i] = s1; marks.l1[i] = l1; marks.w[i] = w; marks.t[i] = t; marks.k[i] = kind; marks.dirty = true;
}
const MARK_MAT = new THREE.ShaderMaterial({
  uniforms: { uLum: PUFF_MAT.uniforms.uLum }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -.24, polygonOffsetUnits: -10,
  vertexShader: `attribute vec4 aA, aB, aC; varying vec2 vQ; varying vec4 vC;
    void main(){ vec3 d = aB.xyz - aA.xyz; vec3 sd = normalize(cross(vec3(0.0, 1.0, 0.0), d + vec3(1e-4, 0.0, 0.0)));
      vec3 p = mix(aA.xyz, aB.xyz, position.x + 0.5) + sd * position.y * aA.w + vec3(0.0, 0.04, 0.0);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); vQ = position.xy * 2.0; vC = aC; }`,
  fragmentShader: `uniform float uLum; varying vec2 vQ; varying vec4 vC;
    void main(){ float e = 1.0 - smoothstep(0.55, 1.0, abs(vQ.y)); gl_FragColor = vec4(vC.rgb * uLum, vC.a * e);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

// ------------------------------------------------------------------ pista
const sample = (s, o) => sampleTrack(T, s, o);
const arrAt = (a, s) => arrAtTrack(T, a, s), arrSuave = (a, s) => arrSuaveDe(T, a, s);
const mkS = () => ({ x: 0, y: 0, z: 0, tx: 1, ty: 0, tz: 0, rx: 0, rz: 1 });
const pitRamp = (s) => pitRampOf(T, track, s);
const pitBoxRamp = (s) => pitBoxRampOf(T, track, s);
const pitLaneOff = (s) => pitLaneOffOf(T, track, s);
const pitCoche = (s) => pitCocheOf(T, track, s);
const pitLado = (s) => pitLadoOf(T, s);
const pitTunnelY = (s) => pitTunnelYOf(T, s);
/** Metros de cada boca del túnel de boxes que van sin techo. */
const BOCA_TUNEL = 23;

// ------------------------------------------------------------------ decorado pegado a la pista
// La pista se ensancha al alejar la cámara (escala de maqueta), así que lo que va junto a ella se ensancha con ella:
// cada vértice guarda su punto de anclaje (aAnc), el lado de la pista (aSd), cuántas medias anchuras de pista le
// separan (aLw) y su forma en metros (position), que también crece de lejos (uS). El dibujo (público, cristal,
// ventanas, garajes, rótulos…) sale del sombreador según aPat = [dibujo, casilla o semilla, u, v].
U.uS = { value: 1 };
const PROP_VH = `attribute vec3 aAnc, aSd; attribute float aLw; attribute vec4 aPat; uniform float uW, uS, uTime; varying vec4 vPat; varying vec2 vWXZ; varying float vGroundY;`;
const PROP_VB = `vec3 transformed = aAnc + aSd * (uW * aLw) + position * uS; vPat = aPat; vWXZ = transformed.xz; vGroundY = position.y;
  if (abs(aPat.x - 11.0) < 0.5) {
    float fase = ${reduced ? "0.0" : "uTime * 5.0"} - aPat.z * 8.0 + aPat.y;
    transformed += (aSd * (0.36 * sin(fase)) + vec3(0.0, 0.16 * cos(fase) - 0.12, 0.0)) * aPat.z * uS;
  }`;
const PROP_FH = GLSL_NOISE + `uniform vec4 uGrada; uniform vec3 uLocalA, uLocalB; uniform float uFlood, uTexR, uCloudShade, uFanK, uHiQ, uDay, uTime; uniform sampler2D uCloud, uSigns, uFacDet, uWallDet, uFanFlag; varying vec4 vPat; varying vec2 vWXZ; varying float vGroundY;
// al anochecer las ventanas se encienden poco a poco: cada una a partir de su propio umbral
float winOn(vec2 c){ return smoothstep(0.0, 0.06, uFlood * 1.3 - 0.05 - h21(c + 7.31) * 0.9) * 0.8; }
// lo mismo de media, para cuando las ventanas no se distinguen
float winAvg(){ return 0.8 * clamp((uFlood * 1.3 - 0.05) / 0.9, 0.0, 1.0); }
vec3 hsv(float h, float s, float v){ vec3 k = clamp(abs(fract(h + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); return v * mix(vec3(1.0), k, s); }
// Habitación detrás del cristal (interiores falsos): el rayo de la vista entra por el punto f (0..1) de una caja de
// cs.x × cs.y metros de frente y dep de fondo y choca con el fondo, una pared, el suelo o el techo. rv es el rayo en
// metros de la fachada (x a lo largo, y arriba, z hacia dentro). Devuelve lo que se ve con la luz de la ventana; en
// lamp, lo mismo con la lámpara del techo (de noche).
vec3 roomAt(vec2 f, vec2 cs, float dep, vec3 rv, vec2 id, out vec3 lamp){
  vec3 p0 = vec3(f * cs, 0.0), r = vec3(rv.xy, max(rv.z, 0.05));
  float tx = ((r.x > 0.0 ? cs.x : 0.0) - p0.x) / (abs(r.x) > 1e-4 ? r.x : 1e-4);
  float ty = ((r.y > 0.0 ? cs.y : 0.0) - p0.y) / (abs(r.y) > 1e-4 ? r.y : 1e-4);
  float tz = dep / r.z, t = min(min(tx, ty), tz);
  vec3 h = p0 + r * t;
  float hb = h21(id), hc = h21(id + 3.7);
  vec3 wall = SR(mix(vec3(0.84, 0.79, 0.70), vec3(0.64, 0.71, 0.78), hc)) * (0.72 + 0.3 * hb), c;
  if (t == tz) {
    float fx = h.x / cs.x;
    c = wall;
    // un mueble contra el fondo (estantería o sofá) en muchas habitaciones, o un cuadro
    if (hb > 0.35 && h.y < cs.y * (hb > 0.7 ? 0.62 : 0.3) && fx > 0.12 + 0.2 * hc && fx < 0.72 + 0.2 * hc) c = SR(vec3(0.26, 0.19, 0.13)) * (0.7 + 0.5 * hc);
    else if (hc > 0.5 && abs(h.y - cs.y * 0.6) < cs.y * 0.11 && abs(fx - 0.5) < 0.13) c = SR(hsv(hb, 0.45, 0.6));
  } else if (t == ty) c = r.y < 0.0 ? SR(vec3(0.32, 0.23, 0.16)) * (0.7 + 0.4 * hb) : SR(vec3(0.86));
  else c = wall * 0.8;
  // la luz de la ventana se apaga hacia el fondo; la de la lámpara, más arriba y en el centro
  lamp = c * (0.5 + 0.5 * smoothstep(0.0, cs.y, h.y)) * (1.0 - 0.4 * clamp(length(h.xz - vec2(cs.x * 0.5, dep * 0.45)) / dep, 0.0, 1.0));
  return c * (1.0 - 0.65 * clamp(h.z / dep, 0.0, 1.0));
}
vec3 signAt(float cell, vec2 uv){
  float cy = floor((cell + 0.5) / 4.0); vec2 c = vec2(floor(cell + 0.5) - 4.0 * cy, cy);
  vec2 t = vec2((c.x + clamp(fract(uv.x), 0.01, 0.99)) / 4.0, 1.0 - (c.y + 1.0 - clamp(uv.y, 0.02, 0.98)) / 8.0);
  vec2 dx = dFdx(uv) * vec2(512.0, 128.0), dy = dFdy(uv) * vec2(512.0, 128.0);
  float lod = clamp(0.5 * log2(max(dot(dx, dx), dot(dy, dy))), 0.0, 5.0); // sin pasar de 5: más allá se mezclan las casillas
  return textureLod(uSigns, t, lod).rgb;
}`;
// 0 liso · 1 público · 2 cristal · 3 garaje · 4 rótulo · 5 fachada clásica · 6 muro cortina · 7 celosía · 8 cubierta · 9 hormigón · 10 foco
// 18 filas en tribuna · 19 espectadores de pie detrás de las defensas
// (el 0 y el 17, lo liso de las piezas de Blender, no entran en ninguna rama y dejan su color)
const PROP_FB = `
float P = floor(vPat.x + 0.5), sd = floor(vPat.y + 0.5); vec2 uv = vPat.zw; // enteros: la interpolación no los mueve
float px = fwidth(uv.x) + fwidth(uv.y);
vec3 col = vColor.rgb; float rough = 0.85, metal = 0.0; vec3 glowC = vec3(0.0); vec2 pDn = vec2(0.0);
// Para los interiores: el rayo de la vista en el plano de la cara (metros de uv: x a lo largo, y arriba, z hacia
// dentro), sacado de cómo cambian la posición y uv de un píxel al siguiente. Solo con calidad 2 o 3 y de cerca (inK).
vec3 rv = vec3(0.0, 0.0, 1.0); float inK = 0.0;
{
  vec3 q1 = dFdx(-vViewPosition), q2 = dFdy(-vViewPosition); vec2 t1 = dFdx(uv), t2 = dFdy(uv);
  float det = t1.x * t2.y - t1.y * t2.x;
  if (uHiQ > 0.5 && abs(det) > 1e-12) {
    vec3 Pu = (q1 * t2.y - q2 * t1.y) / det, Pv = (q2 * t1.x - q1 * t2.x) / det;
    vec3 Nf = normalize(cross(Pu, Pv)); if (dot(Nf, vViewPosition) < 0.0) Nf = -Nf;
    vec3 rd = normalize(-vViewPosition);
    float lu = max(dot(Pu, Pu), 1e-8);
    rv = vec3(dot(rd, Pu) / lu, dot(rd, Pv) / max(dot(Pv, Pv), 1e-8), -dot(rd, Nf) * inversesqrt(lu));
    inK = 1.0 - smoothstep(0.1, 0.3, px);
  }
}
if ((P > 0.5 && P < 1.5) || P > 17.5) {
  // La pendiente y las siluetas comparten pasillos y sectores de afición.
  bool fila = P > 17.5;
  float ax = mod(uv.x + sd * 3.1, 14.0), aisle = step(ax, 1.3);
  vec2 g = uv / vec2(0.55, fila ? (P > 18.5 ? 3.0 : 2.0) : 0.8);
  if (fila) g.x += 0.5 * mod(floor(g.y), 2.0);
  vec2 c = floor(g), f = fract(g);
  float h = h21(c + sd * 13.1);
  float sector = h21(vec2(floor(c.x / 16.0), sd));
  vec3 local = mix(uLocalA, uLocalB, step(0.7, sector));
  vec3 shirt = SR(hsv(h21(c + 7.1), 0.08 + 0.89 * h21(c + 1.7), 0.39 + 0.6 * h21(c + 3.3)));
  shirt = mix(shirt, local * (0.52 + 0.46 * h), 0.92 * step(0.72, h + 0.44 * sector));
  float reaccion = uGrada.z * (1.0 - smoothstep(25.0, uGrada.w, distance(vWXZ, uGrada.xy)));
  float anima = reaccion * (1.0 - smoothstep(0.12, 0.52, px));
  if (fila) {
    bool dePie = P > 18.5;
    if (dePie ? h < 0.13 : (aisle > 0.5 || h < 0.035)) discard;
    float r = h21(c + 4.4);
    float fase = h * 6.28 + c.y * 0.52;
    float onda = ${reduced ? "0.0" : "sin(uTime * (2.1 + r) + fase)"};
    float alza = max(step(0.87, r), anima * step(0.28, h));
    float y = (dePie ? uv.y - 0.58 : f.y * 2.0) - 0.18 * r - alza * (0.13 + 0.06 * onda);
    float x = (f.x - 0.5) * 0.55 - 0.06 * (h - 0.5) - 0.028 * onda * max(y, 0.0);
    vec3 piel = SR(vec3(1.0, 0.75, 0.57)) * (0.27 + 0.7 * h21(c + 9.8));
    vec2 cabeza = vec2(x, (y - 0.91) * 0.81);
    if (length(cabeza) < 0.106) {
      vec3 pelo = h > 0.62 ? shirt : vec3(0.028, 0.018, 0.012);
      col = y > 0.95 + 0.03 * r ? pelo : piel * (1.0 - 2.6 * abs(x));
    } else if (alza > 0.2 && y > 0.62 && y < 0.69 + 0.56 * alza &&
               abs(abs(x) - 0.18 - (y - 0.7) * (r - 0.5) * 0.23) < 0.039) {
      col = y > 0.81 ? piel : shirt;
    } else {
      if (dePie && y < 0.19 && abs(abs(x) - 0.093) > 0.067) discard;
      float ancho = 0.19 + 0.04 * r - 0.58 * max(0.0, y - 0.62);
      if (abs(x) > ancho || y > 0.79) discard;
      col = y < 0.22 ? vec3(0.036, 0.042, 0.06) : shirt * (0.59 + 0.55 * y - 1.45 * abs(x));
    }
    glowC = col * (0.16 * uDay); // luz indirecta bajo la cubierta
  } else {
    float gesto = 0.046 * anima;
    if (uHiQ > 0.5 && px < 0.5 && ${reduced ? "false" : "true"}) {
      gesto += (0.038 + 0.036 * anima) * sin(uTime * 2.4 + c.x * 0.29 + c.y * 0.6 + h) * (1.0 - smoothstep(0.12, 0.5, px));
      float foto = max(0.0, 1.0 - 42.0 * abs(fract(uTime * 0.17 + h) - 0.5));
      glowC = vec3(1.9, 2.1, 2.35) * foto * step(0.96, h21(c + sd)) * (1.0 - smoothstep(0.05, 0.18, length(f - vec2(0.58, 0.69))));
    }
    f.y -= gesto;
    float body = step(0.035, h) * (1.0 - smoothstep(0.32, 0.41, length((f - vec2(0.5 + 0.12 * (h21(c + 2.2) - 0.5), 0.45)) * vec2(1.0, 0.6))));
    body = max(body, step(0.035, h) * (1.0 - smoothstep(0.10, 0.16, length(f - vec2(0.5, 0.78)))));
    if (anima > 0.01 && h > 0.36) {
      float altura = 0.58 + 0.32 * anima * (0.78 + 0.22 * sin(uTime * 5.0 + c.x * 0.41 + h));
      float brazo = abs(abs(f.x - 0.5) - 0.19 - (f.y - 0.5) * 0.36);
      body = max(body, (1.0 - smoothstep(0.038, 0.075, brazo)) * step(0.46, f.y) * step(f.y, altura));
    }
    shirt = mix(shirt, SR(vec3(0.85, 0.66, 0.52)) * (0.5 + 0.5 * h21(c + 4.4)), step(0.7, f.y));
    vec3 det = mix(col, shirt, body) * (0.55 + 0.45 * step(0.13, f.y));
    // pasillos de acceso cada 14 m: escalones de hormigón (dos por fila), sin nadie, con un pasamanos en medio
    float stp = fract(uv.y / 0.4);
    det = mix(det, SR(vec3(0.6, 0.61, 0.6)) * (0.72 + 0.28 * step(0.18, stp)) * (1.0 - 0.6 * step(abs(ax - 0.65), 0.03)), aisle);
    // Al perder detalle quedan manchas de camisetas por grupos, sin ruido de subpíxel.
    float farK = smoothstep(0.24, 0.85, px);
    float grupo = h21(floor(c / vec2(5.0, 3.0)) + sd);
    vec3 masa = mix(vec3(0.24, 0.21, 0.20), local, 0.18 + 0.46 * sector) * (0.48 + 0.57 * grupo);
    col = mix(det, mix(masa, vec3(0.27), aisle), farK);
    pDn = vec2(0.0, (step(0.18, mix(f.y, stp, aisle)) - 0.5) * 0.55 * (1.0 - farK));
  }
  rough = 0.95;
} else if (P < 0.5) {
  // liso: su color tal cual (antes caía en la rama del cristal y todo lo liso salía como cristal oscuro)
} else if (P < 2.5) {
  // cristal con montantes cada 1,6 m y forjados cada 3,4 m; de noche, luz dentro
  vec2 g = uv / vec2(1.6, 3.4), c = floor(g), f = fract(g);
  float k = step(px, 0.6);
  float fr = max(step(f.x, 0.05), step(f.y, 0.08)) * k;
  col = mix(SR(vec3(0.12, 0.17, 0.22)) * (0.75 + 0.35 * f.y), SR(vec3(0.62, 0.64, 0.67)), fr);
  rough = mix(0.08, 0.5, fr); metal = mix(0.2, 0.6, fr);
  pDn = vec2((step(f.x, 0.07) - step(0.95, f.x)) * 0.35, (step(f.y, 0.1) - step(0.94, f.y)) * 0.4) * k;
  glowC = SR(vec3(1.0, 0.86, 0.62)) * step(0.35, h21(c + sd)) * (1.0 - fr) * winOn(c + sd) * (0.75 + 0.5 * f.y) * 1.35;
  if (inK > 0.0) {
    // salas de hospitalidad de dos módulos de fondo (6 m), con su luz encendida de día y de noche en muchas
    vec2 rid = vec2(floor(c.x / 2.0), c.y) + sd; vec3 lampI;
    vec3 inC = roomAt(vec2(fract(g.x / 2.0), f.y), vec2(3.2, 3.4), 6.0, rv, rid, lampI);
    float on = step(0.35, h21(rid)) * max(0.35, winOn(rid) * 1.25);
    vec3 glass = (inC * uDay * 0.32 + lampI * SR(vec3(1.0, 0.9, 0.74)) * on * 0.9) * (1.0 - fr);
    col = mix(col, mix(SR(vec3(0.02, 0.025, 0.03)), col, fr), inK); metal = mix(metal, metal * fr, inK); rough = mix(rough, mix(0.04, 0.5, fr), inK);
    glowC = mix(glowC, glass, inK);
  }
} else if (P < 3.5) {
  // garaje abierto: en penumbra, con el color del equipo en los paneles del fondo, estanterías de ruedas y luces en el techo
  float lt = step(4.3, uv.y) * step(0.2, fract(uv.x / 2.2)) * step(uv.y, 4.7);
  float band = step(0.9, uv.y) * step(uv.y, 2.6), tyre = step(0.3, uv.y) * step(uv.y, 1.9) * step(0.7, fract(uv.x / 3.0)) * step(0.5, fract(uv.y / 0.4) + 0.2);
  col = mix(vec3(0.045, 0.05, 0.06), col * 0.24, band); col = mix(col, vec3(0.025), tyre); rough = 0.82;
  glowC = vColor.rgb * 0.06 * band + vec3(1.0, 0.96, 0.88) * (lt * 2.1 + 0.08 * smoothstep(0.0, 4.4, uv.y));
} else if (P < 4.5) {
  col = signAt(sd, uv); rough = 0.5; glowC = col * (0.05 + 0.55 * uFlood);
} else if (P < 5.5) {
  // fachada de ciudad: planta baja de tiendas y pisos de 3,1 m con estuco PBR, relieve, ventanas, contraventanas y balcones
  vec4 fd = texture2D(uFacDet, uv / 5.5);
  col *= (0.76 + 0.48 * fd.r) * (0.9 + 0.1 * vn(uv * 0.35 + sd));
  rough = clamp(0.68 + (fd.a - 0.5) * 0.35, 0.35, 0.95);
  pDn = (fd.gb - 0.5) * 1.45;
  float arcade = step(h21(vec2(sd, 17.0)), 0.3); // soportales en unas tres de cada diez
  if (uv.y < 4.0 && arcade > 0.5) {
    // planta baja porticada: arcos de medio punto cada 4 m sobre pilares, con el portal en sombra y los escaparates al fondo
    float fx = fract(uv.x / 4.0), ax2 = (fx - 0.57) / 0.43;
    float pil = step(fx, 0.14), archY = 2.75 + 0.95 * sqrt(max(0.0, 1.0 - ax2 * ax2));
    float hole = (1.0 - pil) * step(uv.y, archY);
    float edge = (1.0 - pil) * step(archY, uv.y) * step(uv.y, archY + 0.25);
    col *= 1.0 - 0.12 * edge;
    vec3 inner = SR(vec3(0.07, 0.065, 0.06)) + col * 0.16 * smoothstep(0.0, 2.0, uv.y);
    float shop = step(0.5, uv.y) * step(uv.y, 2.6) * step(0.25, fx) * step(fx, 0.9);
    inner = mix(inner, SR(vec3(0.05, 0.06, 0.08)), shop * 0.7);
    col = mix(col, inner, hole); rough = mix(rough, 0.3, hole * shop);
    pDn *= 1.0 - hole;
    pDn.x += (step(0.14, fx) * step(fx, 0.18) - step(0.1, fx) * step(fx, 0.14)) * 0.6 * step(uv.y, archY);
    pDn.y += (step(archY, uv.y) * step(uv.y, archY + 0.1)) * 0.6 * (1.0 - pil);
    glowC = SR(vec3(1.0, 0.85, 0.6)) * hole * shop * (0.05 + uFlood * 0.8);
  } else if (uv.y < 4.0) {
    float sh = step(0.12, fract(uv.x / 5.0)) * step(0.4, uv.y) * step(uv.y, 3.3);
    col = mix(col, SR(vec3(0.06, 0.07, 0.09)), sh); rough = mix(rough, 0.09, sh);
    float aw = step(3.3, uv.y) * step(uv.y, 3.8);
    col = mix(col, SR(hsv(h21(vec2(floor(uv.x / 5.0), sd)), 0.55, 0.55)), aw);
    pDn *= 1.0 - 0.85 * sh;
    pDn.y += (step(3.25, uv.y) * step(uv.y, 3.45) - step(3.72, uv.y) * step(uv.y, 3.92)) * 0.65;
    glowC = SR(vec3(1.0, 0.85, 0.6)) * sh * (0.10 + uFlood * 0.95);
  } else if (px < 3.0) {
    vec2 g = vec2(uv.x / 2.7, (uv.y - 4.0) / 3.1), c = floor(g), f = fract(g);
    float win = step(0.3, f.x) * step(f.x, 0.7) * step(0.2, f.y) * step(f.y, 0.85);
    float shut = (step(0.17, f.x) * step(f.x, 0.3) + step(0.7, f.x) * step(f.x, 0.83)) * step(0.2, f.y) * step(f.y, 0.85) * step(0.4, h21(vec2(sd, 3.0)));
    float balc = step(0.12, f.y) * step(f.y, 0.22) * step(0.2, f.x) * step(f.x, 0.8) * step(0.5, h21(vec2(c.y, sd)));
    float ledge = step(0.92, f.y);
    // En planos aéreos se funden primero los marcos y después los huecos de las ventanas.
    float k = 1.0 - smoothstep(0.65, 1.35, px);
    vec2 distancia = abs(f - vec2(0.5, 0.525));
    vec2 hueco = 1.0 - smoothstep(vec2(0.06, 0.15), vec2(0.34, 0.50), distancia);
    float ventanaMedia = mix(hueco.x * hueco.y, 0.26, smoothstep(1.35, 2.8, px));
    col *= 1.0 - (1.0 - k) * 0.85 * ventanaMedia;
    // profundidad de hueco de ventana: sombra bajo el dintel y relieve en el marco y la cornisa
    float wDepth = 0.62 + 0.55 * clamp((0.85 - f.y) / 0.65, 0.0, 1.0);
    col *= 1.0 - 0.18 * ledge * k;
    col = mix(col, SR(vec3(0.28, 0.36, 0.27)) * (0.8 + 0.4 * h21(vec2(sd, 9.0))), shut * k);
    col = mix(col, SR(vec3(0.07, 0.09, 0.12)) * wDepth, win * k);
    col = mix(col, SR(vec3(0.16)), balc * k);
    rough = mix(rough, 0.08, win * k); metal = mix(metal, 0.18, win * k);
    vec3 roomC = vec3(0.0); float roomK = 0.0;
    if (inK > 0.0) {
      // la habitación detrás: la ventana es el hueco central (0,3-0,7 del módulo); a veces con la cortina medio corrida
      vec3 lampI; vec2 rid = c + sd;
      vec3 inC = roomAt(vec2((f.x - 0.3) / 0.4, (f.y - 0.2) / 0.65), vec2(1.1, 2.0), 3.5, rv, rid, lampI);
      float cur = step(0.55, h21(rid + 1.3)) * step((f.x - 0.3) / 0.4, 0.2 + 0.35 * h21(rid + 2.1));
      inC = mix(inC, SR(mix(vec3(0.85, 0.82, 0.74), vec3(0.7, 0.35, 0.3), step(0.8, h21(rid + 4.0)))) * 0.75, cur);
      lampI = mix(lampI, inC * 0.8, cur);
      float on = step(0.55, h21(c + sd)) * winOn(c + sd);
      roomC = (inC * uDay * 0.3 + lampI * SR(vec3(1.0, 0.82, 0.55)) * on * 1.25) * win * k;
      roomK = inK * win * k;
      col = mix(col, SR(vec3(0.02, 0.025, 0.03)), roomK); metal = mix(metal, 0.0, roomK); rough = mix(rough, 0.04, roomK);
    }
    pDn *= 1.0 - 0.9 * win * k;
    float inBox = step(0.18, f.y) * step(f.y, 0.88) * step(0.26, f.x) * step(f.x, 0.74);
    pDn += vec2((step(0.26, f.x) * step(f.x, 0.32) - step(0.68, f.x) * step(f.x, 0.74)) * 0.55,
      (step(0.18, f.y) * step(f.y, 0.24) - step(0.82, f.y) * step(f.y, 0.88)) * 0.55) * inBox * k;
    pDn.y += (step(0.89, f.y) * step(f.y, 0.94) - step(0.94, f.y)) * 0.45 * k;
    // cuando cada ventana ocupa menos de medio píxel, poco a poco un brillo uniforme: sin parpadeos al moverse.
    glowC = SR(vec3(1.0, 0.82, 0.55)) * mix(win * step(0.55, h21(c + sd)) * (0.08 + winOn(c + sd)), 0.03 * winAvg(), smoothstep(2.0, 3.0, px)) * 0.95;
    glowC = mix(glowC, roomC, roomK);
  } else {
    col *= 0.78;
    glowC = SR(vec3(1.0, 0.82, 0.55)) * 0.03 * winAvg() * 0.95;
  }
} else if (P < 6.5 && uv.y < 5.6) {
  // vestíbulo de la torre: doble altura acristalada, montantes cada 3 m, travesaño a 4 m y marquesina oscura arriba
  float fx = fract(uv.x / 3.0), mul = step(fx, 0.04) + step(abs(uv.y - 4.0), 0.06), canopy = step(4.95, uv.y);
  vec3 lampI = vec3(0.0); vec2 rid = vec2(floor(uv.x / 3.0), sd + 40.0);
  vec3 inC = inK > 0.0 ? roomAt(vec2(fx, uv.y / 4.95), vec2(3.0, 4.95), 9.0, rv, rid, lampI) : vec3(0.0);
  col = mix(SR(vec3(0.03, 0.035, 0.04)), SR(vec3(0.5, 0.52, 0.55)), clamp(mul, 0.0, 1.0));
  rough = 0.06; metal = 0.0;
  glowC = mix(SR(vec3(1.0, 0.9, 0.75)) * (0.02 + uFlood * 0.6), inC * uDay * 0.16 + lampI * SR(vec3(1.0, 0.92, 0.8)) * (0.03 + uFlood * 0.9), inK) * (1.0 - clamp(mul, 0.0, 1.0));
  col = mix(col, SR(vec3(0.12, 0.13, 0.14)), canopy); rough = mix(rough, 0.5, canopy); metal = mix(metal, 0.6, canopy); glowC *= 1.0 - canopy;
  pDn = vec2((step(fx, 0.06) - step(0.98, fx)) * 0.4, (step(4.95, uv.y) * step(uv.y, 5.1) - step(5.45, uv.y)) * 0.6);
} else if (P < 6.5) {
  // torre de oficinas: muro cortina con su retícula, relieve de montantes y oficinas iluminadas con degradado de techo
  vec2 g = uv / vec2(1.5, 3.6), c = floor(g), f = fract(g);
  float k = step(px, 0.8);
  float sp = step(f.y, 0.22), fr = step(f.x, 0.06);
  col = mix(col * (0.26 + 0.12 * f.y), SR(vec3(0.68)), max(sp * 0.6, fr) * k);
  rough = mix(0.08, 0.6, sp); metal = 0.48;
  pDn = vec2((step(f.x, 0.08) - step(0.94, f.x)) * 0.35, (step(f.y, 0.24) - step(0.96, f.y)) * 0.45) * k;
  float office = step(0.55, h21(vec2(floor(c.x / 3.0), c.y) + sd)) * (1.0 - sp) * (1.0 - fr * 0.85 * k) * winOn(vec2(floor(c.x / 3.0), c.y) + sd);
  float shadeIn = 0.45 + 0.55 * smoothstep(0.22, 0.88, f.y);
  glowC = SR(mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.86, 0.62), step(0.5, h21(vec2(c.y, sd))))) * office * shadeIn * 0.62;
  if (inK > 0.0) {
    // oficinas de tres módulos de ancho y 8 m de fondo detrás del cristal; el antepecho (sp) y los montantes, opacos
    vec2 rid = vec2(floor(c.x / 3.0), c.y) + sd; vec3 lampI;
    vec3 inC = roomAt(vec2(fract(g.x / 3.0), f.y), vec2(4.5, 3.6), 8.0, rv, rid, lampI);
    float open = (1.0 - sp) * (1.0 - fr * k), on = step(0.55, h21(vec2(floor(c.x / 3.0), c.y) + sd)) * winOn(vec2(floor(c.x / 3.0), c.y) + sd);
    vec3 offC = (inC * uDay * 0.26 + lampI * SR(mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.86, 0.62), step(0.5, h21(vec2(c.y, sd))))) * on * 1.1) * open;
    col = mix(col, mix(col, SR(vec3(0.02, 0.025, 0.03)), open), inK); metal = mix(metal, metal * (1.0 - open), inK); rough = mix(rough, mix(rough, 0.04, open), inK);
    glowC = mix(glowC, offC, inK);
  }
} else if (P < 7.5) {
  // celosía de tubos (torres de televisión, puentes): huecos de verdad de cerca
  vec2 f = fract(uv / 1.4);
  float bar = max(max(step(f.x, 0.1), step(f.y, 0.1)), step(abs(f.x - f.y), 0.08));
  if (bar < 0.5 && px < 0.35) discard;
  col = SR(vec3(0.62, 0.64, 0.67)); rough = 0.45; metal = 0.7;
} else if (P < 8.5) {
  // chapa acanalada: se atenúa antes del límite de muestreo (0,45 m) para evitar anillos de moiré en tejados grandes
  float ribK = 1.0 - smoothstep(0.08, 0.22, px);
  float ph = uv.x / 0.45 * 6.28318;
  col *= mix(0.91, 0.82 + 0.18 * (0.5 + 0.5 * sin(ph)), ribK);
  rough = 0.5; metal = 0.4;
  pDn = vec2(cos(ph) * 0.35 * ribK, 0.0);
} else if (P < 9.5) {
  vec4 wd = texture2D(uWallDet, uv / 4.2);
  col *= (0.7 + 0.6 * wd.r) * (1.0 - 0.3 * step(fract(uv.x / 4.0), 0.015));
  // cada paño de 4 m con su tono, y churretes del agua que baja (solo de cerca)
  float pan = floor(uv.x / 4.0);
  col *= (0.93 + 0.14 * h21(vec2(pan, sd + 5.0))) * (1.0 - 0.14 * smoothstep(0.55, 0.85, vn(vec2(uv.x * 2.3, uv.y * 0.07 + pan * 3.0))) * (1.0 - smoothstep(0.2, 0.8, px)));
  rough = clamp(0.72 + (wd.a - 0.5) * 0.3, 0.4, 0.95);
  pDn = (wd.gb - 0.5) * 1.55 + vec2((step(fract(uv.x / 4.0), 0.025) - step(0.975, fract(uv.x / 4.0))) * 0.45 * step(px, 0.5), 0.0);
} else if (P < 10.5) {
  col = vec3(1.0); glowC = vec3(1.0, 0.96, 0.88) * (0.4 + 3.4 * uFlood);
} else if (P < 11.5) {
  // Banderas nacionales y de los colores de la afición local.
  float band = floor(clamp(uv.x, 0.0, 0.999) * 3.0);
  col = band == 1.0 ? vec3(0.96) : mix(uLocalA, uLocalB, step(0.5, h21(vec2(sd, band))));
  if (h21(vec2(sd, 9.1)) < 0.55 * uFanK) col = SR(texture2D(uFanFlag, vec2(clamp(uv.x, 0.0, 1.0), clamp(uv.y, 0.0, 1.0))).rgb);
  col *= 0.85 + 0.22 * cos(uv.x * 8.0 - ${reduced ? "0.0" : "uTime * 5.0"} - sd);
  glowC = col * 0.18;
  rough = 0.9;
} else if (P < 12.5) {
  // teja árabe: canales de 22 cm pendiente abajo en hileras de 30 cm, cada teja con su tono; de lejos, el color medio
  vec2 g = vec2(uv.x / 0.22, uv.y / 0.3), c = floor(g), f = fract(g);
  float tk = 1.0 - smoothstep(0.06, 0.2, px), cv = sin(f.x * 3.14159);
  vec3 tc = SR(mix(vec3(0.62, 0.3, 0.18), vec3(0.76, 0.46, 0.29), h21(c + sd))) * (0.78 + 0.28 * h21(c * 1.3 + 2.0));
  vec3 avg = SR(vec3(0.66, 0.37, 0.24)) * (0.82 + 0.25 * vn(uv * 0.35 + sd));
  col = mix(avg, tc * (0.68 + 0.38 * cv) * (1.0 - 0.28 * step(0.86, f.y)), tk);
  col *= 1.0 - 0.18 * smoothstep(0.6, 0.9, vn(uv * 0.5 + sd * 2.0)); // verdín y suciedad
  pDn = vec2(cos(f.x * 3.14159) * 0.7, (step(0.86, f.y) - 0.5) * 0.35) * tk;
  rough = 0.82;
} else if (P < 13.5) {
  // barandilla: pasamanos, un travesaño y montantes cada 1,2 m (v de 0 a 1 en altura); lo demás, hueco
  float fx = fract(uv.x / 1.2);
  float bar = max(max(step(0.9, uv.y), step(abs(uv.y - 0.45), 0.035)), step(fx, 0.035));
  if (bar < 0.5 && (px < 0.3 || h21(floor(gl_FragCoord.xy)) > 0.3)) discard;
  col = SR(vec3(0.55, 0.58, 0.62)); rough = 0.4; metal = 0.75;
} else if (P < 14.5) {
  // helipuerto: círculo amarillo y la H blanca sobre gris oscuro (uv en metros desde el centro)
  float r = length(uv);
  col = SR(vec3(0.15, 0.16, 0.17)) * (0.9 + 0.2 * vn(uv * 0.7));
  col = mix(col, SR(vec3(0.95, 0.74, 0.1)), step(abs(r - 6.2), 0.3));
  col = mix(col, SR(vec3(0.95)), step(abs(r - 8.3), 0.12));
  float H = max(step(abs(uv.x), 1.9) * step(abs(uv.y), 0.35), step(abs(abs(uv.x) - 1.7), 0.35) * step(abs(uv.y), 2.6));
  col = mix(col, SR(vec3(0.94)), H); rough = 0.75;
} else if (P < 15.5) {
  // Las Vegas: hoteles-casino oscuros con molduras de neón, marquesinas doradas y pantallas LED nocturnas
  float hNeo = h21(vec2(sd, 3.7));
  vec3 neoA = hNeo < 0.2 ? SR(vec3(1.0, 0.16, 0.62)) : hNeo < 0.4 ? SR(vec3(0.05, 0.88, 1.0)) : hNeo < 0.6 ? SR(vec3(1.0, 0.72, 0.12)) : hNeo < 0.8 ? SR(vec3(0.65, 0.25, 1.0)) : SR(vec3(1.0, 0.22, 0.28));
  vec3 neoB = SR(hsv(fract(hNeo + 0.38), 0.85, 1.0));
  float nLit = 0.32 + 1.18 * uFlood;
  if (uv.y < 5.6) {
    float fx = fract(uv.x / 3.4), colM = step(fx, 0.08);
    float marq = step(4.0, uv.y) * step(uv.y, 5.35);
    float chase = 0.72 + 0.28 * sin(uv.x * 1.4 - uTime * 3.8 + sd);
    col = mix(SR(vec3(0.04, 0.045, 0.06)), SR(vec3(0.68, 0.56, 0.30)), colM);
    col = mix(col, mix(neoA, SR(vec3(1.0, 0.84, 0.42)), 0.45) * 0.4, marq);
    rough = mix(0.08, 0.32, max(colM, marq)); metal = mix(0.25, 0.75, colM);
    glowC = SR(vec3(1.0, 0.86, 0.55)) * (1.0 - colM) * (0.14 + uFlood * 0.95) * (1.0 - marq);
    glowC += mix(neoA, SR(vec3(1.0, 0.88, 0.50)), 0.4) * marq * chase * nLit * 1.1;
  } else {
    vec2 g = uv / vec2(1.7, 3.4), c = floor(g), f = fract(g);
    float k = step(px, 0.9), sp = step(f.y, 0.20), fr = step(f.x, 0.06);
    col = mix(col * (0.28 + 0.14 * f.y), SR(vec3(0.66, 0.56, 0.34)), max(sp * 0.55, fr) * k);
    rough = mix(0.07, 0.52, sp); metal = 0.56;
    pDn = vec2((step(f.x, 0.08) - step(0.94, f.x)) * 0.35, (step(f.y, 0.22) - step(0.96, f.y)) * 0.45) * k;
    float suite = step(0.45, h21(vec2(floor(c.x / 2.0), c.y) + sd)) * (1.0 - sp) * (1.0 - fr * 0.8 * k) * winOn(vec2(floor(c.x / 2.0), c.y) + sd);
    glowC = SR(vec3(1.0, 0.84, 0.55)) * mix(suite, 0.38 * winAvg(), smoothstep(1.1, 3.8, px)) * 0.51;
    // tiras arquitectónicas de neón horizontales cada ~13,6 m y pilares luminosos verticales
    float hBand = step(0.90, fract((uv.y - 5.6) / 13.6));
    float vBand = step(0.93, fract((uv.x + sd * 2.1) / 12.0));
    glowC += neoA * hBand * nLit * 0.85 + neoB * vBand * nLit * 0.65;
    // gran pantalla LED animada en las fachadas principales del Strip
    float hasScr = step(0.36, h21(vec2(sd, 19.3)));
    float bx = fract((uv.x + sd * 3.7) / 18.0);
    float scr = hasScr * step(7.2, uv.y) * step(uv.y, 16.4) * step(0.10, bx) * step(bx, 0.90);
    if (scr > 0.5) {
      vec2 suv = vec2((bx - 0.10) / 0.80, (uv.y - 7.2) / 9.2);
      vec3 sImg = signAt(mod(sd * 3.0 + floor((uv.x + sd * 3.7) / 18.0), 16.0), suv);
      float wave = 0.5 + 0.5 * sin(suv.x * 5.0 - uTime * 2.2 + sd);
      vec3 led = mix(sImg, mix(neoA, neoB, wave), 0.35);
      float frame = max(step(suv.x, 0.03) + step(0.97, suv.x), step(suv.y, 0.04) + step(0.96, suv.y));
      col = mix(SR(vec3(0.03)), SR(vec3(0.14)), clamp(frame, 0.0, 1.0));
      rough = 0.18; metal = 0.1;
      glowC = mix(led * (0.55 + 1.25 * uFlood), neoA * nLit * 0.9, clamp(frame, 0.0, 1.0));
    }
  }
} else if (P < 16.5) {
  // Bakú: fachada histórica de piedra caliza tallada, arcos en planta baja y bañadores ámbar al anochecer
  vec4 fd = texture2D(uFacDet, uv / 4.8);
  vec2 st = uv / vec2(1.8, 0.72);
  float rowOff = mod(floor(st.y), 2.0) * 0.5;
  vec2 sb = floor(vec2(st.x + rowOff, st.y)), sf = fract(vec2(st.x + rowOff, st.y));
  float mort = max(step(sf.x, 0.03), step(sf.y, 0.05)) * (1.0 - smoothstep(0.08, 0.32, px));
  col *= (0.82 + 0.36 * fd.r) * (0.93 + 0.14 * h21(sb + sd)) * (1.0 - 0.16 * mort);
  rough = clamp(0.74 + (fd.a - 0.5) * 0.25, 0.45, 0.95);
  pDn = (fd.gb - 0.5) * 1.35;
  if (uv.y < 4.4) {
    float fx = fract(uv.x / 4.2), ax2 = (fx - 0.56) / 0.40;
    float pil = step(fx, 0.16), archY = 2.85 + 1.05 * sqrt(max(0.0, 1.0 - ax2 * ax2));
    float hole = (1.0 - pil) * step(uv.y, archY);
    float keyst = (1.0 - pil) * step(archY, uv.y) * step(uv.y, archY + 0.28);
    col *= 1.0 - 0.12 * keyst;
    col = mix(col, SR(vec3(0.06, 0.06, 0.075)), hole * 0.85);
    rough = mix(rough, 0.14, hole);
    pDn *= 1.0 - 0.85 * hole;
    // iluminación monumental cálida en los pilares de piedra
    float upL = pil * smoothstep(4.2, 0.2, uv.y) * (0.04 + 0.65 * uFlood);
    glowC = SR(vec3(1.0, 0.80, 0.48)) * (upL + hole * (0.06 + 0.72 * uFlood));
  } else if (px < 3.0) {
    vec2 g = vec2(uv.x / 2.8, (uv.y - 4.4) / 3.4), c = floor(g), f = fract(g);
    float ax2 = (f.x - 0.5) / 0.22;
    float archTop = 0.68 + 0.17 * sqrt(max(0.0, 1.0 - ax2 * ax2));
    float win = step(0.28, f.x) * step(f.x, 0.72) * step(0.16, f.y) * step(f.y, archTop);
    float cornice = step(0.90, f.y);
    float bal = step(0.10, f.y) * step(f.y, 0.20) * step(0.22, f.x) * step(f.x, 0.78);
    float k = 1.0 - smoothstep(0.7, 2.3, px);
    col *= 1.0 - 0.18 * cornice * k;
    col = mix(col, col * 1.12, bal * k);
    col = mix(col, SR(vec3(0.07, 0.08, 0.11)), win * k);
    col *= mix(0.86, 1.0, k);
    rough = mix(rough, 0.09, win * k); metal = mix(metal, 0.16, win * k);
    pDn *= 1.0 - 0.85 * win * k;
    pDn.y += (step(0.88, f.y) * step(f.y, 0.94) - step(0.94, f.y)) * 0.55 * k;
    float litW = win * step(0.50, h21(c + sd)) * winOn(c + sd);
    float wash = (1.0 - win) * smoothstep(0.85, 0.05, f.y) * uFlood * 0.24;
    glowC = SR(vec3(1.0, 0.82, 0.52)) * (mix(litW, 0.028 * winAvg(), smoothstep(2.0, 3.0, px)) * 0.9 + wash);
  } else {
    glowC = SR(vec3(1.0, 0.82, 0.52)) * (0.03 * winAvg() + uFlood * 0.14);
  }
}
// oclusión de contacto donde los muros, fachadas y pilares apoyan en el suelo
if (P < 0.5 || (P > 4.5 && P < 6.5) || (P > 8.5 && P < 9.5) || (P > 14.5 && P < 16.5) || P > 16.5) {
  float base = 1.0 - smoothstep(-0.1, 2.1, vGroundY);
  col *= mix(vec3(1.0), vec3(0.49, 0.53, 0.58), base);
  rough = mix(rough, 0.87, base * 0.36);
}
vec2 climaLocal = texture2D(uCloud, vWXZ / (2.0 * uTexR) + 0.5).rg;
col *= 1.0 - uCloudShade * climaLocal.g;
// Los materiales porosos se oscurecen con la lluvia, sin apagar cristales ni luces.
float mojadoLocal = smoothstep(0.0, 0.55, climaLocal.r) * smoothstep(0.36, 0.84, rough);
col *= 1.0 - 0.12 * mojadoLocal;
rough = mix(rough, 0.46, 0.6 * mojadoLocal);
vec4 diffuseColor = vec4(col, opacity);
`;
// Relieve en el plano de cada cara (fachadas, hormigón, gradas, cubiertas) a partir de las derivadas de uv en pantalla
const PROP_NORMAL = `#include <normal_fragment_maps>
if (dot(pDn, pDn) > 1e-5) {
  vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition);
  vec2 duv1 = dFdx(uv), duv2 = dFdy(uv);
  vec3 dp2p = cross(dp2, normal), dp1p = cross(normal, dp1);
  vec3 T = dp2p * duv1.x + dp1p * duv2.x, B = dp2p * duv1.y + dp1p * duv2.y;
  float m2 = max(dot(T, T), dot(B, B));
  if (m2 > 1e-8) normal = normalize(normal + (T * pDn.x + B * pDn.y) * inversesqrt(m2) * 0.72);
}`;
// bandera del país del circuito para el público de las gradas (public/assets/flags, por el emoji de su bandera)
yield;
const FAN_U = { tex: { value: new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1) }, k: { value: 0 } };
FAN_U.tex.value.needsUpdate = true;
function loadFanFlag(emoji) {
  FAN_U.k.value = 0;
  const code = [...(emoji ?? "")].map((ch) => ch.codePointAt(0) - 0x1f1e6).filter((x) => x >= 0 && x < 26).map((x) => String.fromCharCode(97 + x)).join("");
  if (code.length !== 2) return;
  const img = new Image();
  img.onload = () => {
    if (!alive3d) return;
    const cv = document.createElement("canvas"); cv.width = 128; cv.height = 96;
    cv.getContext("2d").drawImage(img, 0, 0, 128, 96);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter;
    const old = FAN_U.tex.value; FAN_U.tex.value = t; old.dispose(); FAN_U.k.value = 1;
  };
  img.src = ASSET(`flags/${code}.svg`);
}
loadFanFlag(track.def.bandera);
function propMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, flatShading: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uW: U.uW, uS: U.uS, uTime: U.uTime, uFlood: U.uFlood, uHiQ: U.uHiQ, uDay: U.uDay, uCloud: U.uCloud, uTexR: U.uTexR, uCloudShade: U.uCloudShade, uSigns: { value: signTex }, uFacDet: DET_U.fachada, uWallDet: DET_U.hormigon, uFanFlag: FAN_U.tex, uFanK: FAN_U.k, uLocalA: U.uLocalA, uLocalB: U.uLocalB, uGrada: U.uGrada });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n" + PROP_VH).replace("#include <begin_vertex>", PROP_VB);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + PROP_FH)
      .replace("vec4 diffuseColor = vec4( diffuse, opacity );", PROP_FB)
      .replace("#include <color_fragment>", "")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <normal_fragment_maps>", PROP_NORMAL)
      .replace("vec3 totalEmissiveRadiance = emissive;", "vec3 totalEmissiveRadiance = emissive + glowC + col * uFlood * 0.14;");
  };
  m.customProgramCacheKey = () => "decorado";
  return m;
}
// la sombra tiene que salir de la forma ya ensanchada y con recorte alfa en celosías (P = 7) y barandillas (P = 13)
const PROP_DEPTH = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
PROP_DEPTH.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, { uW: U.uW, uS: U.uS, uTime: U.uTime });
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n" + PROP_VH).replace("#include <begin_vertex>", PROP_VB);
  sh.fragmentShader = sh.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying vec4 vPat;")
    .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
      float dP = floor(vPat.x + 0.5);
      if (dP > 17.5) discard; // las filas no proyectan sombras rectangulares
      if (dP > 6.5 && dP < 7.5) {
        vec2 df = fract(vPat.zw / 1.4);
        float db = max(max(step(df.x, 0.14), step(df.y, 0.14)), step(abs(df.x - df.y), 0.1));
        if (db < 0.5) discard;
      } else if (dP > 12.5 && dP < 13.5) {
        float dfx = fract(vPat.z / 1.2);
        float db = max(max(step(0.88, vPat.w), step(abs(vPat.w - 0.45), 0.045)), step(dfx, 0.055));
        if (db < 0.5) discard;
      }`);
};
PROP_DEPTH.customProgramCacheKey = () => "decorado-sombra";
/**
 * Constructor del decorado. at(s, lado) se sitúa en el punto s de la pista; los vértices van en el sistema de ese punto:
 * x a lo largo de la pista, y arriba, z hacia fuera (metros, crecen de lejos), más lw (medias anchuras de pista) y lm
 * (metros fijos hacia fuera, p. ej. la escapatoria).
 * Niveles de detalle: todo se apunta en el tramo de pista (de unos 400 m) donde está anclado, y lo que se añade dentro
 * de near(fn) (rótulos, balcones, pilares, banderas…) solo se dibuja con el tramo cerca (ver propLod).
 */
const PROP_CHUNK = 400;
/**
 * El hueco por el que pasan los coches en la calle de boxes, metro a metro: sirve para que nada del decorado quede en
 * medio. toca(a, b, c) dice si un triángulo lo corta, a media altura del coche o a la del casco; ancho es lo que se
 * despeja a cada lado del centro, en metros.
 */
let huecoCalle = null;
function creaHueco(R) {
  const K = 8, G = new Map(), N = [], o = {}, altos = [0.5, 1.5];
  for (let d = 0; d <= R.largo; d++) { puntoDe(R, d, R.W, o); N.push([o.x, o.y, o.z, -o.tz, o.tx]); }
  N.forEach((p, i) => { const k = Math.floor(p[0] / K) * 1e5 + Math.floor(p[2] / K); let l = G.get(k); if (!l) G.set(k, l = []); l.push(i); });
  const corta = (A, B, a, b, c) => {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], D = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    const h = [D[1] * e2[2] - D[2] * e2[1], D[2] * e2[0] - D[0] * e2[2], D[0] * e2[1] - D[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
    if (Math.abs(det) < 1e-9) return false;
    const t = [A[0] - a[0], A[1] - a[1], A[2] - a[2]], u = (t[0] * h[0] + t[1] * h[1] + t[2] * h[2]) / det;
    if (u < 0 || u > 1) return false;
    const q = [t[1] * e1[2] - t[2] * e1[1], t[2] * e1[0] - t[0] * e1[2], t[0] * e1[1] - t[1] * e1[0]], v = (D[0] * q[0] + D[1] * q[1] + D[2] * q[2]) / det;
    if (v < 0 || u + v > 1) return false;
    const w = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
    return w >= 0 && w <= 1;
  };
  return {
    toca(a, b, c, ancho = 0.95) {
      const m = ancho + 0.55, lados = [-ancho, 0, ancho];
      const x0 = Math.min(a[0], b[0], c[0]) - m, x1 = Math.max(a[0], b[0], c[0]) + m, z0 = Math.min(a[2], b[2], c[2]) - m, z1 = Math.max(a[2], b[2], c[2]) + m;
      const y0 = Math.min(a[1], b[1], c[1]), y1 = Math.max(a[1], b[1], c[1]);
      for (let i = Math.floor(x0 / K); i <= Math.floor(x1 / K); i++) for (let j = Math.floor(z0 / K); j <= Math.floor(z1 / K); j++) for (const k of G.get(i * 1e5 + j) || []) {
        const p = N[k], n = N[k + 1];
        if (!n || p[0] < x0 || p[0] > x1 || p[2] < z0 || p[2] > z1 || y1 < p[1] + 0.3 || y0 > p[1] + 1.7) continue;
        for (const l of lados) {
          const L = [p[0] + p[3] * l, 0, p[2] + p[4] * l], M = [n[0] + n[3] * l, 0, n[2] + n[4] * l];
          for (const y of altos) {
            if (corta([L[0], p[1] + y, L[2]], [M[0], n[1] + y, M[2]], a, b, c)) return true;
            // y a lo ancho del coche: una pared paralela a la marcha no corta ninguna línea en ese sentido
            if (l && corta([p[0], p[1] + y, p[2]], [L[0], p[1] + y, L[2]], a, b, c)) return true;
          }
        }
      }
      return false;
    },
    /** ¿Un objeto de radio r en ese punto estorba a los coches? */
    cerca: (x, z, r) => N.some((p) => (p[0] - x) ** 2 + (p[2] - z) ** 2 < (0.95 + r) ** 2),
  };
}
/**
 * ¿Un cartel puesto ahí, de través (rx, rz), atraviesa una barrera o un muro de boxes ya dibujados, o una defensa de
 * un tramo reconstruido? Se cortan los triángulos cercanos con el plano del cartel y se mira si tocan el tablero o
 * los postes: un muro bajo que pasa entre los dos postes no cuenta. y es la altura del suelo.
 */
function creaCorteDefensas(escena, W) {
  // tablero y postes en el plano del cartel: [de lado, a lado, de alto, a alto] (m). El pie no cuenta: es el suelo.
  const PIEZAS = [[-0.74, 0.74, 1.08, 2.04], [-0.58, -0.46, 0.15, 2.1], [0.46, 0.58, 0.15, 2.1]];
  let cerca = [], cx = Infinity, cz = Infinity;
  const sacar = () => {
    const r = [];
    escena.traverse((o) => {
      const capa = o.userData?.editorLayer, a = o.geometry?.attributes, ix = o.geometry?.index;
      if (!o.isMesh || o.userData.suelo || (capa !== "boxes" && capa !== "barreras") || !a) return;
      const local = o.userData.tramoLocal;
      if (!local && !(a.aGeo && a.aSide && a.aWr && ix)) return;
      o.updateWorldMatrix(true, false);
      const m = o.matrixWorld.elements, P = a.position;
      const punto = (v) => {
        let x = P.getX(v), y = P.getY(v), z = P.getZ(v);
        if (!local) { // como el sombreador (shaders.ts): anchura y altura van en atributos
          const l = W * a.aGeo.getX(v) * a.aWr.getX(v) + a.aGeo.getY(v);
          x += a.aSide.getX(v) * l; y += a.aGeo.getZ(v); z += a.aSide.getZ(v) * l;
        }
        return [0, 1, 2].map((k) => m[k] * x + m[k + 4] * y + m[k + 8] * z + m[k + 12]);
      };
      for (let i = 0, n = ix ? ix.count : P.count; i < n; i += 3) {
        const u = ix ? ix.getX(i) : i;
        // en las cintas la posición es el eje de la pista y el muro puede quedar lejos de él
        if (Math.abs(P.getX(u) + m[12] - cx) > 90 || Math.abs(P.getZ(u) + m[14] - cz) > 90) continue;
        const t = [punto(u), punto(ix ? ix.getX(i + 1) : i + 1), punto(ix ? ix.getX(i + 2) : i + 2)];
        if (Math.abs(t[0][0] - cx) < 30 && Math.abs(t[0][2] - cz) < 30) r.push(t);
      }
    });
    return r;
  };
  return (x, y, z, rx, rz) => {
    if (Math.abs(x - cx) > 20 || Math.abs(z - cz) > 20) { cx = x; cz = z; cerca = sacar(); }
    return cerca.some((t) => {
      // cada vértice en el cartel: [de lado, de alto, a qué lado del plano]
      const v = t.map(([px, py, pz]) => [(px - x) * rx + (pz - z) * rz, py - y, (pz - z) * rx - (px - x) * rz]);
      const c = [];
      for (let k = 0; k < 3; k++) {
        const a = v[k], b = v[(k + 1) % 3];
        if (a[2] > 0 !== b[2] > 0) { const f = a[2] / (a[2] - b[2]); c.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
      }
      if (c.length < 2) return false;
      const [[o0, h0], [o1, h1]] = c;
      return PIEZAS.some(([oa, ob, ha, hb]) => {
        // recorte del segmento contra el rectángulo
        let t0 = 0, t1 = 1;
        for (const [p, q] of [[o0 - o1, o0 - oa], [o1 - o0, ob - o0], [h0 - h1, h0 - ha], [h1 - h0, hb - h0]]) {
          if (p === 0) { if (q < 0) return false; }
          else if (p < 0) t0 = Math.max(t0, q / p);
          else t1 = Math.min(t1, q / p);
        }
        return t0 <= t1;
      });
    });
  };
}
const inspeccionar=import.meta.env?.DEV && new URLSearchParams(globalThis.location?.search).has("auditar");
function propBuilder() {
  const P = [], AN = [], SD = [], LW = [], CO = [], PA = [], CH = [], LV = [], f = mkS();
  const etapas = [];
  const NCH = Math.max(1, Math.round(T.L / PROP_CHUNK)), CHL = T.L / NCH;
  let tx = 1, tz = 0, wr = 1, sg = 1, ch = 0, lv = 0, slopeY = 0;
  const col = new THREE.Color(), f1s = mkS(), f2s = mkS();
  const B = {
    at(s, side = 1) {
      sample(s, f); const h = Math.hypot(f.tx, f.tz) || 1; tx = f.tx / h; tz = f.tz / h; wr = arrAt(T.wr, s); sg = side; slopeY = 0;
      ch = Math.min(NCH - 1, Math.floor(mod(s, T.L) / CHL)); return B;
    },
    /** Como `at`, con el lado derecho adelantado `ang` radianes en el sentido de la marcha (puentes oblicuos). */
    atGirado(s, side, ang) {
      B.at(s, side); if (!ang) return B;
      const c = Math.cos(ang), n = Math.sin(ang), rx = f.rx, rz = f.rz;
      f.rx = rx * c + tx * n; f.rz = rz * c + tz * n; tx = tx * c - rx * n; tz = tz * c - rz * n;
      return B;
    },
    /** Como `at`, pero suavizando tangente y pendiente en ±span m para evitar escalones en módulos largos de boxes. */
    atSmooth(s, side = 1, span = 22) {
      sample(s - span, f1s); sample(s + span, f2s); sample(s, f);
      const dx = f2s.x - f1s.x, dz = f2s.z - f1s.z, h = Math.hypot(dx, dz) || 1;
      tx = dx / h; tz = dz / h; f.rx = -tz; f.rz = tx;
      slopeY = (f2s.y - f1s.y) / (2 * span);
      wr = arrAt(T.wr, s); sg = side;
      ch = Math.min(NCH - 1, Math.floor(mod(s, T.L) / CHL)); return B;
    },
    /** Sitúa el marco local en coordenadas reales del mundo (para gradas/edificios extraídos de OSM). */
    atWorld(wx, wy, wz, ux, uz, bx, bz, chS = 0) {
      f.x = wx; f.y = wy; f.z = wz; tx = ux; tz = uz; f.rx = bx; f.rz = bz; wr = 1; sg = 1; slopeY = 0;
      ch = Math.min(NCH - 1, Math.floor(mod(chS, T.L) / CHL)); return B;
    },
    v(x, y, z, lw, lm, c, pat, cell, u, v) {
      const rx = f.rx * sg, rz = f.rz * sg;
      AN.push(f.x + rx * lm, f.y, f.z + rz * lm); SD.push(f.rx, 0, f.rz); LW.push(lw * sg * wr);
      P.push(tx * x + rx * z, y + slopeY * x, tz * x + rz * z); CO.push(c.r, c.g, c.b); PA.push(pat, cell, u, v); CH.push(ch); LV.push(lv);
    },
    /** Tras `at`, apoya lo que se ponga a z metros en el terreno, con su pendiente en ±span m a lo largo de la pista. */
    enSuelo(suelo, lw, z, span) {
      const l = (lw * wr * T.W_REAL + z) * sg, x = f.x + f.rx * l, k = f.z + f.rz * l;
      const a = suelo(x - tx * span, k - tz * span), b = suelo(x + tx * span, k + tz * span);
      f.y = (a + b) / 2; slopeY = (b - a) / (2 * span); return B;
    },
    /** Lo que se añade en fn solo se ve de cerca. */
    near(fn) { const o = lv; lv = Math.max(lv, 1); try { fn(); } finally { lv = o; } },
    /** Lo que se añade en fn solo se ve de cerca y con calidad 2 o 3 (los escalones 0 y 1 no lo dibujan nunca). */
    fine(fn) { const o = lv; lv = 2; try { fn(); } finally { lv = o; } },
    /** Viga de sección cuadrada (r de medio lado) entre a y b, cada uno [x, y, z]. */
    beam(a, b, r, lw, lm, hex, pat = 9) {
      const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); if (L < 1e-3) return;
      d.divideScalar(L);
      const e1 = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(r);
      const e2 = new THREE.Vector3().crossVectors(d, e1).normalize().multiplyScalar(r);
      const C = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => [e1.x * i + e2.x * j, e1.y * i + e2.y * j, e1.z * i + e2.z * j]);
      for (let k = 0; k < 4; k++) {
        const c0 = C[k], c1 = C[(k + 1) % 4], P = (p, c, u) => [p[0] + c[0], p[1] + c[1], p[2] + c[2], lw, lm, u, 0];
        B.quad(P(a, c0, 0), P(a, c1, 0), P(b, c1, L), P(b, c0, L), hex, pat, 0);
      }
    },
    /** Cuadrilátero; cada esquina es [x, y, z, lw, lm, u, v]. */
    quad(a, b, c, d, hex, pat = 0, cell = 0) {
      col.set(hex);
      for (const q of [a, b, c, a, c, d]) B.v(q[0], q[1], q[2], q[3], q[4], col, pat, cell, q[5], q[6]);
    },
    /**
     * Caja x0..x1 × y0..y1 × z0..z1 a lw medias anchuras y lm metros. pats: { front (la cara que mira a la pista),
     * back, side, top } con [dibujo, casilla]; uo = desplazamiento de u (para que los dibujos sigan de una caja a otra).
     */
    box(x0, x1, y0, y1, z0, z1, lw, lm, hex, pats = {}, uo = 0) {
      const pf = pats.front || [0, 0], pb = pats.back || pf, ps = pats.side || pf, pt = pats.top || [0, 0];
      const V = (x, y, z, u, v) => [x, y, z, lw, lm, u, v];
      const u0f = pf[0] === 15 && sg > 0 ? uo - x0 : uo + x0, u1f = pf[0] === 15 && sg > 0 ? uo - x1 : uo + x1;
      B.quad(V(x0, y0, z0, u0f, y0), V(x1, y0, z0, u1f, y0), V(x1, y1, z0, u1f, y1), V(x0, y1, z0, u0f, y1), hex, pf[0], pf[1]);
      B.quad(V(x1, y0, z1, uo - x1, y0), V(x0, y0, z1, uo - x0, y0), V(x0, y1, z1, uo - x0, y1), V(x1, y1, z1, uo - x1, y1), hex, pb[0], pb[1]);
      B.quad(V(x0, y0, z1, z1, y0), V(x0, y0, z0, z0, y0), V(x0, y1, z0, z0, y1), V(x0, y1, z1, z1, y1), hex, ps[0], ps[1]);
      B.quad(V(x1, y0, z0, z0, y0), V(x1, y0, z1, z1, y0), V(x1, y1, z1, z1, y1), V(x1, y1, z0, z0, y1), hex, ps[0], ps[1]);
      B.quad(V(x0, y1, z0, uo + x0, z0), V(x1, y1, z0, uo + x1, z0), V(x1, y1, z1, uo + x1, z1), V(x0, y1, z1, uo + x0, z1), hex, pt[0], pt[1]);
    },
    /** Rótulo plano (casilla cell de la lámina) en la cara z, con u de u0 a u1 a lo ancho; e0/e1 = [lw, lm] de cada extremo. */
    panel(x0, x1, y0, y1, z, lw, lm, cell, u0 = 0, u1 = 1) {
      if (sg > 0) { u0 = -u0; u1 = -u1; } // visto desde la pista, en el lado derecho el texto corre hacia atrás
      B.quad([x0, y0, z, lw, lm, u0, 0], [x1, y0, z, lw, lm, u1, 0], [x1, y1, z, lw, lm, u1, 1], [x0, y1, z, lw, lm, u0, 1], 0xffffff, 4, cell);
    },
    etapa(nombre) { if(inspeccionar) etapas.push([P.length/3,nombre]); },
    mark: () => P.length,
    /** Quita el detalle fino añadido desde m (lo demás se queda tal cual). */
    dropFine(m) {
      let w = m / 3;
      for (let k = m / 3; k < LV.length; k++) {
        if (LV[k] === 2) continue;
        for (let a = 0; a < 3; a++) { P[w * 3 + a] = P[k * 3 + a]; AN[w * 3 + a] = AN[k * 3 + a]; SD[w * 3 + a] = SD[k * 3 + a]; CO[w * 3 + a] = CO[k * 3 + a]; }
        for (let a = 0; a < 4; a++) PA[w * 4 + a] = PA[k * 4 + a];
        LW[w] = LW[k]; CH[w] = CH[k]; LV[w] = LV[k]; w++;
      }
      B.undo(w * 3);
    },
    undo(m) { for (const a of [P, AN, SD, CO]) a.length = m; LW.length = CH.length = LV.length = m / 3; PA.length = (m / 3) * 4; },
    /**
     * ¿Lo añadido desde m queda fuera de la pista (de cerca, a media distancia y de lejos)? fine: false no mira el
     * detalle fino, true solo mira el detalle fino.
     */
    clear(m, margin = 1.5, near = false, fine = null) {
      const seen = new Set();
      for (const W of near ? [W_REAL, W_REAL * 1.5] : [W_REAL, (W_REAL + T.Wov) / 2, T.Wov]) {
        const us = Math.max(1, W / W_REAL);
        const lim = T.SH * W + margin;
        seen.clear();
        for (let i = m; i < P.length; i += 3) {
          const k = i / 3;
          if (fine !== null && (LV[k] === 2) !== fine) continue;
          const x = AN[i] + SD[i] * W * LW[k] + P[i] * us, z = AN[i + 2] + SD[i + 2] * W * LW[k] + P[i + 2] * us;
          // Deduplicación espacial a 1,5 m: evita comprobar miles de vértices redundantes de una misma pieza de Blender
          const ck = (Math.floor(x * 0.67) + 16384) * 32768 + (Math.floor(z * 0.67) + 16384);
          if (seen.has(ck)) continue;
          seen.add(ck);
          if (trackDist(x, z) < lim) return false;
        }
      }
      return true;
    },
    /** ¿Algo de lo añadido desde m queda en medio de la calle de boxes, a tamaño real? */
    pisaCalle(m, ancho) {
      if (!huecoCalle) return false;
      const V = (i) => [AN[i] + SD[i] * W_REAL * LW[i / 3] + P[i], AN[i + 1] + P[i + 1], AN[i + 2] + SD[i + 2] * W_REAL * LW[i / 3] + P[i + 2]];
      for (let i = m; i < P.length; i += 9) if (huecoCalle.toca(V(i), V(i + 3), V(i + 6), ancho)) return true;
      return false;
    },
    /**
     * La malla, con los vértices ordenados por tramo y, dentro de cada tramo, primero lo que se ve siempre y luego lo
     * de cerca. Cada tramo lleva su caja (la que ocupa a cualquier escala: la forma crece de lejos con la pista).
     */
    mesh() {
      const nv = CH.length, nt = nv / 3, cnt = new Uint32Array(NCH * 3);
      for (let t = 0; t < nt; t++) cnt[CH[t * 3] * 3 + LV[t * 3]] += 3;
      const at0 = new Uint32Array(NCH * 3), chunks = [];
      for (let c = 0, o = 0; c < NCH; c++) {
        chunks.push({ start: o, n0: cnt[c * 3], n1: cnt[c * 3 + 1], n2: cnt[c * 3 + 2], box: new THREE.Box3() });
        at0[c * 3] = o; at0[c * 3 + 1] = o + cnt[c * 3]; at0[c * 3 + 2] = o + cnt[c * 3] + cnt[c * 3 + 1]; o += cnt[c * 3] + cnt[c * 3 + 1] + cnt[c * 3 + 2];
      }
      const P2 = new Float32Array(nv * 3), AN2 = new Float32Array(nv * 3), SD2 = new Float32Array(nv * 3), CO2 = new Float32Array(nv * 3), LW2 = new Float32Array(nv), PA2 = new Float32Array(nv * 4);
      const kMax = T.Wov / W_REAL, v3 = new THREE.Vector3();
      const tipos=inspeccionar?new Uint8Array(nt):null;
      let fase=0;
      for (let t = 0; t < nt; t++) {
        const b = t * 3, slot = CH[b] * 3 + LV[b], box = chunks[CH[b]].box;
        for (let j = 0; j < 3; j++) {
          if(tipos && j===0){
            while(fase+1<etapas.length && etapas[fase+1][0]<=b)fase++;
            tipos[at0[slot]/3]=fase;
          }
          const i = b + j, d = at0[slot]++;
          for (let a = 0; a < 3; a++) { P2[d * 3 + a] = P[i * 3 + a]; AN2[d * 3 + a] = AN[i * 3 + a]; SD2[d * 3 + a] = SD[i * 3 + a]; CO2[d * 3 + a] = CO[i * 3 + a]; }
          LW2[d] = LW[i]; for (let a = 0; a < 4; a++) PA2[d * 4 + a] = PA[i * 4 + a];
          // la posición va en línea recta con la anchura de la pista: basta con los dos extremos
          for (const [W, k] of [[W_REAL, 1], [T.Wov, kMax]]) box.expandByPoint(v3.set(AN[i * 3] + SD[i * 3] * W * LW[i] + P[i * 3] * k, AN[i * 3 + 1] + P[i * 3 + 1] * k, AN[i * 3 + 2] + SD[i * 3 + 2] * W * LW[i] + P[i * 3 + 2] * k));
        }
      }
      for (const c of chunks) if (!c.box.isEmpty()) c.box.expandByScalar(kMax * 1.5); // las banderas ondean
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(P2, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
      g.setAttribute("aAnc", new THREE.BufferAttribute(AN2, 3));
      g.setAttribute("aSd", new THREE.BufferAttribute(SD2, 3));
      g.setAttribute("aLw", new THREE.BufferAttribute(LW2, 1));
      g.setAttribute("color", new THREE.BufferAttribute(CO2, 3));
      g.setAttribute("aPat", new THREE.BufferAttribute(PA2, 4));
      // índices que se rehacen cuando cambia qué tramos se ven y a qué nivel (propLod)
      const idx = new THREE.BufferAttribute(new Uint32Array(Math.max(3, nv)), 1).setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < nv; i++) idx.array[i] = i;
      g.setIndex(idx); g.setDrawRange(0, nv);
      const m = new THREE.Mesh(g, propMat());
      m.customDepthMaterial = PROP_DEPTH; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.renderOrder = 6;
      if(tipos)m.userData.auditoria={tipos,nombres:etapas.map(e=>e[1])};
      m.userData.lod = { chunks, state: new Uint8Array(NCH).fill(255), nv };
      return m;
    },
  };
  return B;
}
/** Distancia (en planta) al eje de la pista, con una rejilla para no recorrer toda la vuelta. */
let tGrid = null, tdNear = 0;
function trackDist(x, z) {
  const CS = 60;
  if (!tGrid || tGrid.T !== T) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < T.n; i++) {
      const xi = T.X[i], zi = T.Z[i];
      if (xi < minX) minX = xi;
      if (xi > maxX) maxX = xi;
      if (zi < minZ) minZ = zi;
      if (zi > maxZ) maxZ = zi;
    }
    const ox = Math.floor(minX / CS), oz = Math.floor(minZ / CS);
    const gw = Math.floor(maxX / CS) - ox + 1, gh = Math.floor(maxZ / CS) - oz + 1;
    const head = new Int32Array(gw * gh).fill(-1);
    const next = new Int32Array(T.n);
    for (let i = 0; i < T.n; i++) {
      const ci = (Math.floor(T.Z[i] / CS) - oz) * gw + (Math.floor(T.X[i] / CS) - ox);
      next[i] = head[ci];
      head[ci] = i;
    }
    tGrid = { T, ox, oz, gw, gh, head, next };
  }
  const { ox, oz, gw, gh, head, next } = tGrid;
  const gx = Math.floor(x / CS) - ox, gz = Math.floor(z / CS) - oz;
  const X = T.X, Z = T.Z;
  let best = 1e9;
  for (let r = 0; r <= 6; r++) {
    const a0 = Math.max(0, gx - r), a1 = Math.min(gw - 1, gx + r);
    const b0 = Math.max(0, gz - r), b1 = Math.min(gh - 1, gz + r);
    for (let b = b0; b <= b1; b++) {
      const row = b * gw;
      const edgeB = b === gz - r || b === gz + r;
      for (let a = a0; a <= a1; a++) {
        if (!edgeB && a !== gx - r && a !== gx + r) continue;
        for (let i = head[row + a]; i !== -1; i = next[i]) {
          const dx = X[i] - x, dz = Z[i] - z, d = dx * dx + dz * dz;
          if (d < best) { best = d; tdNear = i; }
        }
      }
    }
    if (best < (r * CS) * (r * CS)) break;
  }
  return Math.sqrt(best);
}
// Manzanas de ciudad lejos de la pista (Mónaco, Singapur, Bakú y Las Vegas): cajas repetidas cuyas fachadas salen del sombreador.
// part: 0 el edificio; 1 tejado a dos aguas de teja (hastiales lisos); 2 azotea (pretil, casetón y máquinas).
/** Lo que bajan las manzanas lejanas por debajo del suelo: así no flotan en las laderas (Mónaco). */
const CITY_ZOC = 8;
function cityMat(style, part = 0) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 });
  const pat = part === 1 ? `wn.y > 0.3 ? vec4(12.0, sd, dot(lq.xz, normalize(instanceMatrix[0].xz)), abs(dot(lq.xz, normalize(instanceMatrix[2].xz))) * 1.15) : vec4(0.0, sd, 0.0, 0.0)`
    : part === 2 ? `abs(wn.y) > 0.5 ? vec4(8.0, sd, lq.x, lq.z) : vec4(9.0, sd, dot(lq.xz, tn), lq.y)`
    : style === 16 ? `abs(wn.y) > 0.5 ? vec4(8.0, sd, lq.x, lq.z) : vec4(length(im3[1]) >= ${(25 + CITY_ZOC).toFixed(1)} ? 6.0 : 16.0, sd, dot(lq.xz, tn), lq.y - ${CITY_ZOC.toFixed(1)})`
    : `abs(wn.y) > 0.5 ? vec4(8.0, sd, lq.x, lq.z) : vec4(${style}.0, sd, dot(lq.xz, tn), lq.y - ${CITY_ZOC.toFixed(1)})`;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uFlood: U.uFlood, uHiQ: U.uHiQ, uDay: U.uDay, uTime: U.uTime, uCloud: U.uCloud, uTexR: U.uTexR, uCloudShade: U.uCloudShade, uSigns: { value: signTex }, uFacDet: DET_U.fachada, uWallDet: DET_U.hormigon, uFanFlag: FAN_U.tex, uFanK: FAN_U.k, uLocalA: U.uLocalA, uLocalB: U.uLocalB, uGrada: U.uGrada });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec4 vPat; varying vec2 vWXZ; varying float vGroundY;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vec4 wq = instanceMatrix * vec4(position, 1.0); vec3 lq = wq.xyz - instanceMatrix[3].xyz; vWXZ = wq.xz; vGroundY = lq.y - ${CITY_ZOC.toFixed(1)};
        mat3 im3 = mat3(instanceMatrix);
        vec3 wn = normalize(im3 * (normal / vec3(dot(im3[0], im3[0]), dot(im3[1], im3[1]), dot(im3[2], im3[2])))); vec2 tn = normalize(vec2(wn.z, -wn.x) + 1e-6);
        float sd = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453) * 50.0;
        vPat = ${pat};
        vColor = vec4(instanceColor.rgb * (abs(wn.y) > 0.5 ? ${part === 2 ? "0.7" : "0.55"} : ${part === 2 ? "0.85" : "1.0"}), 1.0);`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + PROP_FH)
      .replace("vec4 diffuseColor = vec4( diffuse, opacity );", PROP_FB)
      .replace("#include <color_fragment>", "")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
      .replace("#include <normal_fragment_maps>", PROP_NORMAL)
      .replace("vec3 totalEmissiveRadiance = emissive;", "vec3 totalEmissiveRadiance = emissive + glowC;");
  };
  m.customProgramCacheKey = () => "ciudad" + style + "-" + part;
  return m;
}

let world = null, gaV = new Map(), gSlot = 20, startL = null;
let standS = []; // gradas para el sonido del público: [s del centro, lado, largo]
const editorMode = !!opt.editor;
let editorLayers = {};
let editorCam = null;
let editorEnv = { hour: undefined, clouds: undefined };
let editorHlMesh = null;
const tagLayer = (m, layer) => { if (m) m.userData.editorLayer = layer; return m; };
function applyEditorLayers() {
  if (!world) return;
  for (const o of world.all) {
    const l = o.userData?.editorLayer;
    if (l && editorLayers[l] !== undefined) o.visible = !!editorLayers[l];
  }
}
// La misma ráfaga recorre las copas próximas. El pie del tronco permanece inmóvil.
function vientoCopa(mat) {
  if (reduced) return;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uBrisa: U.uBrisa, uTime: U.uTime });
    sh.vertexShader = "uniform vec2 uBrisa; uniform float uTime;\n" + sh.vertexShader.replace(
      "#include <begin_vertex>", `#include <begin_vertex>
        vec2 raiz = instanceMatrix[3].xz;
        float zona = dot(raiz, vec2(0.067, 0.043));
        float rafaga = 0.64 + 0.36 * sin(zona - uTime * 0.81);
        float fase = zona + instanceMatrix[0].x * 1.7 + uTime * 2.26;
        float altura = max(0.0, position.y);
        vec2 viento = uBrisa * rafaga * (0.32 + 0.68 * sin(fase)) * altura * smoothstep(0.2, 0.88, altura);
        transformed.xz += viento * mat2(instanceMatrix[0].xz, instanceMatrix[2].xz)
          / max(0.001, dot(instanceMatrix[0].xz, instanceMatrix[0].xz));`);
  };
  mat.customProgramCacheKey = () => "copas-rafagas";
}
function* buildWorld() {
  paso = recorrido = huecoCalle = null;
  standS = [];
  if (world) {
    world.hd?.dispose();
    world.texturaContacto?.dispose();
    world.trackKit?.dispose();
    world.contactosBoxes.material.dispose();
    world.contactosBoxes.dispose();
    for (const o of world.all) {
      scene.remove(o);
      if (o.userData?.tramoLocal) o.material.dispose();
      if (o.geometry && !o.userData?.sharedGeo) o.geometry.dispose();
      if (o.userData?.far) { o.userData.near.dispose(); o.userData.far.dispose(); }
    }
  }
  const montarHitos = [];
  const all = [], n = T.n, tmp = mkS(), E = T.E, street = T.street, cityRoofs = [];
  const pianosVisibles = new Uint8Array(n);
  const add = (o) => { scene.add(o); all.push(o); return o; };
  const SH = T.SH; // hasta dónde llega el arcén (en medias anchuras)
  const sSpan = (s, s0, s1, rIn = 14, rOut = 14) => {
    const a = mod(s0, T.L), b = mod(s1, T.L), sm = mod(s, T.L);
    if (a <= b) return sstep(a - rIn, a + 6, sm) * (1 - sstep(b - 6, b + rOut, sm));
    const inSeg = sm >= a || sm <= b;
    if (inSeg) {
      const dA = mod(sm - a, T.L), dB = mod(b - sm, T.L);
      return Math.min(sstep(-rIn, 6, dA), sstep(-rOut, 6, dB));
    }
    const dBefore = mod(a - sm, T.L), dAfter = mod(sm - b, T.L);
    return Math.max(1 - sstep(0, rIn, dBefore), 1 - sstep(0, rOut, dAfter));
  };
  /** Cinta a lo largo de la pista. cols(i, s) devuelve, por columna, [lado en anchuras, lado en metros, altura, u]. */
  const sustituido = i => !!ocupados[Math.floor(i)];
  const despejar = (s,lat,radio,maximo=65) => sustituido(s/T.ds)
    ? lateralLibre(tramos,sample(s,mkS()),lat,radio,maximo) : lat;
  // Los postes y las torres deben quedar protegidos por una defensa.
  // Alejar un objeto hasta detrás de la barrera. Sin zonas declaradas devuelve el mismo sitio.
  const fueraDeZona = (s,lat,radio) => {
    if(!sustituido(s/T.ds))return lat;
    const q=sample(s,mkS()),zona=d=>tramos.some(({tramo})=>tramo.protegido(q.x+d*q.rx,q.z+d*q.rz,radio));
    if(!zona(lat))return lat;
    for(let d=.5;d<=65;d+=.5){
      const l=lat+Math.sign(lat)*d;
      if(!zona(l)&&!tramos.some(({tramo})=>tramo.sinArboles(q.x+l*q.rx,q.z+l*q.rz,radio)))return l;
    }
    return null;
  };
  const proteger = (s,lat,radio) => {
    if(!sustituido(s/T.ds))return lat;
    const q=sample(s,mkS()),lado=Math.sign(lat);
    const libre=fueraDeZona(s,lat,radio);
    if(libre!==lat)return libre;
    if(!tramos.some(({tramo})=>tramo.sinArboles(q.x+lat*q.rx,q.z+lat*q.rz,radio)))return lat;
    const d=sitioProtegido(tramos,q,lado);
    return despejar(s,d===null?lat:lado*d,radio);
  };
  // Distancia a la primera defensa en cada punto del trazado y lado. Recorre todas las vallas del circuito y se pregunta
  // miles de veces por los mismos puntos: sin guardarla era más de la mitad de lo que tarda en abrirse Mónaco.
  const muros = new Float64Array(n * 2).fill(NaN);
  const muroEn = (i, lado) => {
    const k = i * 2 + (lado > 0 ? 1 : 0);
    if (Number.isNaN(muros[k])) muros[k] = distanciaDefensa(tramos, sample(i * T.ds, mkS()), lado);
    return muros[k];
  };
  // Coordenada lateral real con signo de la primera defensa medida desde el centro del asfalto (T.centro).
  const murosPista = new Float64Array(n * 2).fill(NaN);
  const barreraTramo = (i, lado) => {
    if (!tramos.length) return NaN;
    const idx = ((i % n) + n) % n, k = idx * 2 + (lado > 0 ? 1 : 0);
    if (Number.isNaN(murosPista[k])) {
      const q = sample(idx * T.ds, mkS()), c = T.centro ? T.centro[idx] : 0;
      q.x += c * q.rx; q.z += c * q.rz;
      const d = distanciaDefensa(tramos, q, lado);
      murosPista[k] = d < 80 ? c + lado * d : Infinity;
    }
    return Number.isFinite(murosPista[k]) ? murosPista[k] : NaN;
  };
  /** Si el punto queda detrás de la defensa de la pista más cercana, que puede ser otro tramo que pasa al lado. sinMuro: qué decir donde no hay. */
  const trasMuro = (x,z,sinMuro=true) => {
    if(trackDist(x,z)<W_REAL+2)return false;
    const q=sample(tdNear*T.ds,mkS()),l=(x-q.x)*q.rx+(z-q.z)*q.rz,muro=muroEn(tdNear,Math.sign(l)||1);
    return muro>80?sinMuro:Math.abs(l)>muro;
  };
  /** Si una huella rectangular (centro en la calle, de largo por fondo) queda entera detrás de las defensas y fuera de las superficies medidas. */
  const huellaLibre = (x,z,ux,uz,largo,fondo) => {
    const vx=-uz,vz=ux,a=Math.max(1,Math.ceil(largo/4)),b=Math.max(1,Math.ceil(fondo/4));
    for(let i=0;i<=a;i++)for(let j=0;j<=b;j++){
      const l=(i/a-.5)*largo,f=(j/b-.5)*fondo,px=x+ux*l+vx*f,pz=z+uz*l+vz*f;
      if(!trasMuro(px,pz,false)||tramos.some(({tramo})=>tramo.sinArboles(px,pz,1.5)||tramo.protegido(px,pz,1)))return false;
    }
    return true;
  };
  /** Distancia al eje para algo que va detrás de la primera defensa; si base ya lo está, no se mueve. Null si no hay sitio. */
  const trasDefensa = (s,base,radio) => {
    if(!sustituido(s/T.ds))return base;
    const q=sample(s,mkS()),lado=Math.sign(base),muro=distanciaDefensa(tramos,q,lado);
    let lat=muro>80||Math.abs(base)>muro+Math.min(radio,1)?proteger(s,base,radio):null;
    if(lat===null){ const d=sitioProtegido(tramos,q,lado); lat=d&&lado*d; }
    return lat===null||!trasMuro(q.x+lat*q.rx,q.z+lat*q.rz)?null:lat;
  };
  let conservarBoxes = false;
  function ribbon(i0, count, cols, mat, order, road, extra) {
    const N = count + 1, C = cols(0, 0).length, V = N * C;
    const P = new Float32Array(V * 3), NO = new Float32Array(V * 3), S = new Float32Array(V * 3), ED = new Float32Array(V * 3), GEO = new Float32Array(V * 4);
    const f1 = () => new Float32Array(V), UU = f1(), VV = f1(), KE = f1(), DA = f1(), LI = f1(), WR = f1();
    const msIdx = new Int16Array(N), saltos = [];
    for (let k = 0; k < N; k++) {
      const i = mod(i0 + k, n), s = (i0 + k) * T.ds;
      sample(s, tmp);
      const m = track.ms[track.msOfPoint[i]], cs = cols(i, s), pendiente = Math.tan(T.bank[i]);
      saltos.push(cs.salta);
      // normal suave de la superficie sin peralte (perpendicular a la tangente 3D y al eje lateral)
      const snx = -tmp.rz * tmp.ty, sny = tmp.rz * tmp.tx - tmp.rx * tmp.tz, snz = tmp.rx * tmp.ty;
      const snl = Math.hypot(snx, sny, snz) || 1;
      let brkK = 0;
      if (road && track.vref) {
        const dv = (track.vref[i] - track.vref[(i + 2) % n]) / Math.max(1, 2 * T.ds);
        brkK = clamp((dv - 0.18) / 0.55, 0, 1);
      }
      msIdx[k] = m.i;
      for (let j = 0; j < C; j++) {
        const v = k * C + j, c = cs[j];
        P[v * 3] = tmp.x; P[v * 3 + 1] = tmp.y + cotaPeralte((c[0] * W_REAL * T.wr[i] + c[1]) * (road ? 1 : T.PS), W_REAL * T.wr[i], T.bank[i]); P[v * 3 + 2] = tmp.z;
        NO[v * 3] = snx / snl; NO[v * 3 + 1] = sny / snl; NO[v * 3 + 2] = snz / snl;
        S[v * 3] = tmp.rx; S[v * 3 + 2] = tmp.rz;
        const ps = road ? 1 : T.PS;
        GEO[v * 4] = c[0] * ps; GEO[v * 4 + 1] = c[1] * ps; GEO[v * 4 + 2] = c[2]; GEO[v * 4 + 3] = pendiente;
        UU[v] = c[3]; VV[v] = s; WR[v] = T.wr[i];
        if (road) {
          const ot = m.overtake >= 0.15;
          ED[v * 3] = ot ? 1 : 0.93; ED[v * 3 + 1] = ot ? 0.58 : 0.95; ED[v * 3 + 2] = ot ? 0.16 : 0.97;
          DA[v] = m.drs && sess.aidShort ? (ot ? 2 : 1) : 0; KE[v] = (Math.abs(track.curv[i]) > 0.009 ? 1 : 0) + brkK * 0.45; LI[v] = T.line[i];
        } else if (extra) {
          const e = extra(i, s, c, j);
          KE[v] = e[0]; DA[v] = e[1];
          if (e.length > 2) { LI[v] = e[2]; ED[v * 3] = e[3]; ED[v * 3 + 1] = e[4]; ED[v * 3 + 2] = e[5]; }
        }
      }
    }
    const idx = [];
    for (let k = 0; k < count; k++) {
      if (tramos.length && !conservarBoxes && sustituido(mod(i0 + k, n))) continue;
      for (let j = 0; j < C - 1; j++) {
        if (saltos[k]?.(j)) continue;
        const a = k * C + j, b = a + C;
        // Las columnas van hacia el lado de boxes: con los boxes a la izquierda se cambia el giro o la cara de arriba
        // quedaría hacia abajo, y el carril, negro.
        if (!road && T.PS < 0) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    const g = new THREE.BufferGeometry();
    const set = (name, arr, size) => g.setAttribute(name, new THREE.BufferAttribute(arr, size));
    set("position", P, 3); set("normal", NO, 3); set("aSide", S, 3); set("aEdge", ED, 3); set("aGeo", GEO, 4);
    set("aU", UU, 1); set("aV", VV, 1);
    set("aWr", WR, 1); set("aKerb", KE, 1); set("aDash", DA, 1); set("aLine", LI, 1);
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false; mesh.renderOrder = order; mesh.receiveShadow = true;
    mesh.userData = { msIdx, C };
    return add(mesh);
  }
  const vis = getTrackVisual(track.id);
  const enTunel = (sm, margen) => tuneles(vis).some((x) => sm >= x.s0 - margen && sm <= x.s1 + margen);
  paintTrackAds(vis.adBrands);
  const bio = BIOMES[vis.biome] || BIOMES.bosque;
  U.uSlopeCol.value.setHex(bio.slope);
  U.uArena.value = bio.arid && !street ? 1 : 0;
  U.uDry.value = bio.dry;
  U.uMow.value = bio.mow;
  U.uKerbA.value.setHex(vis.kerbs[0]);
  U.uKerbB.value.setHex(vis.kerbs[1]);
  U.uKerbC.value.setHex(vis.kerbs[2] ?? vis.kerbs[0]);
  U.uKerbN.value = vis.kerbs.length;
  U.uBarA.value.setHex(vis.barrier ? vis.barrier[0] : 0xc21f24);
  U.uBarB.value.setHex(vis.barrier ? vis.barrier[1] : 0xdeddd8);
  U.uRunAcc.value.setHex(vis.runoff.accent ?? vis.runoff.color);
  U.uRunPat.value = vis.runoff.pattern ?? 0;
  const urbanStyle = vis.urban || "mediterraneo";
  const ovp = vis.overpass, pitAccent = vis.runoff.accent ?? vis.kerbs[0] ?? 0xc81e1e;
  const KP = (k) => KIT_TPL.get(`pista/${k}`);
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  const laneLen0 = T.L - track.pit.entry + track.pit.exit;
  const sA0 = track.pit.entry + T.pitBoxA, sB0 = track.pit.entry + T.pitBoxB, slot0 = (sB0 - sA0) / TEAMS.length;
  U.uBoxes.value.set(sA0, sB0 - sA0, slot0);
  gaV = new Map(TEAMS.map((tm, k) => [tm.id, (T.pitBoxA + (k + 0.5) * slot0) / laneLen0])); gSlot = slot0; DBG.gaV = gaV;
  const vr = track.vref, brakes = [];
  { let vmax = vr[0], falling = false, imin = 0;
    for (let i = 1; i < n * 2 && brakes.length < 14; i++) {
      const j = i % n, v = vr[j];
      if (!falling) { if (v > vmax) vmax = v; if (vmax - v > 20) { falling = true; imin = j; } }
      else if (v < vr[imin]) imin = j;
      else if (v > vr[imin] + 4) { if (i >= n ? !brakes.includes(imin) && brakes.length > 0 : true) { if (!brakes.includes(imin)) brakes.push(imin); } falling = false; vmax = v; if (i >= n) break; }
    } }

  let realPit = null, road = null, updateSausages = null, boatMeshRef = null, treeMesh = null, props = null, propsList = [], ferrisWheel = null;
  let towers = [], night = !!vis.floodlights, posts = [], casetas = [], brakeBoards = [], townLights = null;
  let lampPos = [], lamps = null, poles = null, halos = null;
  let dObj = (DBG.objs = { tv: [], puente: [], focos: [], comisarios: [], frenada: brakes.map((bi) => mod(bi * T.ds - 128, T.L)), viejos: 0 });
  let terrYFn = (x, z) => (T.env ? T.env.at(x, z) : T.hmean);
  const trees = [], celdasHd = [], manzanasHd = [];
  const publicoHd = opt.hd && HD[track.id] && q >= 2 && !editorMode;
  let entornoHd = null; // lo que necesita la capa HD del terreno y de lo ya construido
  let inicioObjetos=0,finObjetos=0;
  let texturaContacto = null;

  {
  // el DSM de Singapur y Las Vegas mide las torres: se aplana. Con un DTM de suelo desnudo («suelo»: "dtm") no hace falta
  const dsmFlat = (urbanStyle === "bahia" || urbanStyle === "neones") && T.env?.en?.suelo !== "dtm";
  const ramp = (s) => pitRamp(s);
  const hasRealPit = T.hasRealPit;
  const pitApronRamp = (s) => pitBoxRamp(s);
  const dCirc = (a, b) => Math.min(mod(a - b, T.L), mod(b - a, T.L));
  // Acotar la plataforma trasera del paddock cuando otra curva pasa cerca detrás de boxes (p. ej. Hugenholtzbocht en Zandvoort)
  const pitPadMax = new Float32Array(n);
  const padStep = Math.max(1, Math.round(9 / T.ds));
  yield;
  for (let i = 0; i < n; i++) {
    const s = i * T.ds;
    const defaultMax = (T.pitOff + 4.45) * W_REAL * T.wr[i] + 10;
    if (pitApronRamp(s) <= 0.001 && ramp(s) <= 0.001) { pitPadMax[i] = defaultMax; continue; }
    sample(s, tmp);
    let maxLat = defaultMax;
    for (let j = 0; j < n; j += padStep) {
      const sj = j * T.ds;
      if (dCirc(s, sj) < 160) continue;
      const dx = T.X[j] - tmp.x, dz = T.Z[j] - tmp.z;
      if (dx * dx + dz * dz > (defaultMax + 20) * (defaultMax + 20)) continue;
      const sideLat = (dx * tmp.rx + dz * tmp.rz) * T.PS;
      const along = Math.abs(dx * tmp.tx + dz * tmp.tz);
      if (sideLat > 0 && along < 18) {
        const clear = Math.max((T.pitOff + 1.65) * W_REAL * T.wr[i] + 1.5, sideLat - (W_REAL * T.wr[j] + 5.5));
        if (clear < maxLat) maxLat = clear;
      }
    }
    pitPadMax[i] = maxLat;
  }
  const smPadMax = blur(pitPadMax, Math.round(24 / T.ds), n);
  const rightEdge = (i, s) => {
    const maxEdge = Math.min(T.pitOff + (T.pitInv ? 2.1 : 4.5), Math.max(SH, smPadMax[i] / Math.max(1, W_REAL * T.wr[i])));
    let e = Math.max(SH, pitApronRamp(s) * maxEdge);
    if (T.pitTunnel) {
      const sm = mod(s, T.L), pt = T.pitTunnel;
      const cover = sstep(pt.s0 + 4, pt.s0 + 24, sm) * (1 - sstep(pt.s1 - 24, pt.s1 - 4, sm));
      e = e * (1 - cover) + SH * cover;
    }
    return e;
  };
  // Cada boca del túnel que cruza bajo la pista (g: 1 la de bajada, -1 la de subida): lateral de la zanja, cuánto se abre
  // el arcén para ella, si va a cielo abierto y si justo aquí empieza el techo.
  const bocaTunel = (s, g) => {
    if (!T.pitCruce) return { o: 0, k: 0, abre: false, borde: false };
    const pt = T.pitTunnel, sm = mod(s, T.L), a = pt.s0 + BOCA_TUNEL, b = pt.s1 - BOCA_TUNEL, abre = (x) => (g > 0 ? x > pt.s0 - 20 && x < a : x > b && x < pt.s1 + 20);
    return { o: T.pitOff * g * pitCruceOf(T, g > 0 ? Math.min(sm, a) : Math.max(sm, b)), abre: abre(sm), borde: g > 0 ? abre(sm) && sm + T.ds >= a : !abre(sm) && sm <= b && sm + T.ds > b,
      k: g > 0 ? sstep(pt.s0 - 20, pt.s0 - 6, sm) * (1 - sstep(a + 4, a + 18, sm)) : sstep(b - 18, b - 4, sm) * (1 - sstep(pt.s1 + 6, pt.s1 + 20, sm)) };
  };
  const grassCol = street ? (urbanStyle === "neones" ? 0x353942 : 0x7c8187) : bio.grass;
  yield;
  // arcén con su talud suave (aU = 1 abajo: pasa a tierra/roca triplanar sin estirar la hierba), escapatoria (grava o asfalto pintado), pianos 3D, boxes, asfalto y muros
  // En el puente de Suzuka, el talud se recoge para dejar totalmente libre el paso inferior.
  const bridgeK = (s) => (ovp ? 1 - sstep((ovp.halfSpan ?? 52) - 8, (ovp.halfSpan ?? 52) + 14, dCirc(s, ovp.sOver)) : 0);
  const wl = SH - 0.08;
  const inTecpro = (i, s) => {
    if (!street) return false;
    const sm = mod(s, T.L);
    if (enTunel(sm, 8)) return false;
    if (vis.tecproZones?.some(([a, b]) => sm >= a && sm <= b)) return true;
    return Math.abs(track.curv[i]) > 0.013;
  };
  const bCodeMap = { armco: 0, tyres: 1, tecpro: 2, concrete: 3 };
  const bThickMap = [0.42, 0.86, 0.82, 0.45];
  const _bColTmp = new THREE.Color();
  const barrierInfoAt = (i, s, absSide, runM) => {
    const sm = mod(s, T.L);
    if (vis.barrierZones?.length) {
      for (const bz of vis.barrierZones) {
        if (bz.side !== 0 && bz.side !== absSide) continue;
        const inSeg = bz.s0 <= bz.s1 ? (sm >= bz.s0 && sm <= bz.s1) : (sm >= bz.s0 || sm <= bz.s1);
        if (inSeg) {
          const code = bCodeMap[bz.type] ?? 0;
          let hasCol = 0, cr = 0, cg = 0, cb = 0;
          if (bz.colors) { _bColTmp.setHex(bz.colors[0]); hasCol = 1; cr = _bColTmp.r; cg = _bColTmp.g; cb = _bColTmp.b; }
          return { code, thick: bThickMap[code], hasCol, cr, cg, cb };
        }
      }
    }
    let code = 0;
    if (street) {
      code = inTecpro(i, s) ? 2 : 3;
    } else if (inTecpro(i, s)) {
      code = 2;
    } else if (runM > 3.5) {
      code = (vis.gradas === "moderna" || vis.boxes === "moderna") ? 2 : 1;
    }
    return { code, thick: bThickMap[code], hasCol: 0, cr: 0, cg: 0, cb: 0 };
  };
  const bCodeO = new Uint8Array(n), bCodeP = new Uint8Array(n);
  const bHasColO = new Uint8Array(n), bHasColP = new Uint8Array(n);
  const bColO = new Float32Array(n * 3), bColP = new Float32Array(n * 3);
  const rawThickO = new Float32Array(n), rawThickP = new Float32Array(n);
  yield;
  for (let i = 0; i < n; i++) {
    const bo = barrierInfoAt(i, i * T.ds, -T.PS, T.rO[i]);
    const bp = barrierInfoAt(i, i * T.ds, T.PS, T.rP[i]);
    bCodeO[i] = bo.code; rawThickO[i] = bo.thick; bHasColO[i] = bo.hasCol; bColO[i * 3] = bo.cr; bColO[i * 3 + 1] = bo.cg; bColO[i * 3 + 2] = bo.cb;
    bCodeP[i] = bp.code; rawThickP[i] = bp.thick; bHasColP[i] = bp.hasCol; bColP[i * 3] = bp.cr; bColP[i * 3 + 1] = bp.cg; bColP[i * 3 + 2] = bp.cb;
  }
  const smThickO = blur(rawThickO, Math.round(14 / T.ds), n);
  const smThickP = blur(rawThickP, Math.round(14 / T.ds), n);
  const wallPos = (i, sideKey) => {
    const isO = sideKey === "O";
    const rSide = isO ? T.rO[i] : T.rP[i];
    const wOff = isO ? T.wOffO[i] : T.wOffP[i];
    const kMax = isO ? T.kWO[i] + T.kAstroO[i] : T.kWP[i] + T.kAstroP[i];
    const baseGap = (wl - 1.0) * W_REAL * T.wr[i];
    const distFromEdge = Math.max(kMax + 0.42, baseGap + rSide + wOff);
    const lw = distFromEdge >= baseGap ? wl : 1.0;
    const lm = distFromEdge >= baseGap ? distFromEdge - baseGap : distFromEdge;
    return {
      lw, lm, distFromEdge,
      code: isO ? bCodeO[i] : bCodeP[i],
      thick: isO ? smThickO[i] : smThickP[i],
      hasCol: isO ? bHasColO[i] : bHasColP[i],
      cr: isO ? bColO[i * 3] : bColP[i * 3],
      cg: isO ? bColO[i * 3 + 1] : bColP[i * 3 + 1],
      cb: isO ? bColO[i * 3 + 2] : bColP[i * 3 + 2],
    };
  };
  const wallOutO = (i) => Math.max(0, T.rO[i] + T.wOffO[i]);
  const wallOutP = (i) => Math.max(0, T.rP[i] + T.wOffP[i]);
  const bankW = street ? 10 : 36, bankH = street ? -28 : -16;
  // Dos calles paralelas a distinta altura (Bakú, Mónaco, Interlagos): el talud de la de arriba acaba antes del asfalto de la de abajo.
  const talud = (i, s, lado, lw, m, bw, bk) => {
    const ancho = 1.3 * (1 - bk);
    if (bw < 1) return [ancho, bw];
    const q = sample(s, mkS()), w = W_REAL * T.wr[i];
    for (let f = 0.05; f <= 1; f += 0.05) {
      const l = lado * ((lw + ancho * f) * w + m + bw * f), d = trackDist(q.x + q.rx * l, q.z + q.rz * l);
      if (dCirc(tdNear * T.ds, s) > 60 && d < W_REAL * T.wr[tdNear] + (street ? 0.8 : 3)) return [ancho * (f - 0.04), bw * (f - 0.04)];
    }
    return [ancho, bw];
  };
  // Donde lo tapan la calzada o la escapatoria, el arcén se hunde. Cada cinta parte sus tramos por su diagonal, y en una
  // curva con pendiente la hierba asomaba en cuñas sobre el asfalto.
  // Sin reconstrucción y con medidas (vis.sinTramos), entre la pista y la defensa hay césped: solo se pinta la grava,
  // salvo donde se hayan cambiado las capas del perfil.
  const medido = tramos.length ? undefined : vis.sinTramos;
  const sueloEditado = (k, abs) => !!T.sueloEditado?.[abs < 0 ? 0 : 1][mod(k, n)];
  const conEscape = (i, lado) => (medido ? T.escapatoriaBaseEditada || sueloEditado(i, lado * T.PS) : !street || !!vis.runoffZones?.length);
  const escape = (i, r) => [i - 1, i, i + 1].every((k) => r[(k + n) % n] > 0.15);
  const bajoEscape = (i, wp, r, lado, fin, y, bk) => {
    // en un puente el arcén se recoge: nada puede sobresalir de su borde
    if (bk > 0) return [1 / 3, 2 / 3].map((t) => [lado * (1 + (fin[0] - 1) * t), lado * fin[1] * t, y * t, 0]);
    const d = wp.distFromEdge, total = (fin[0] - 1) * W_REAL * T.wr[i] + fin[1], tapa = conEscape(i, lado) && d > 1.6 && total > d && escape(i, r);
    const en = (m) => (tapa ? -0.4 : y * clamp(m / Math.max(0.1, total), 0, 1));
    const a = Math.min(0.4, d * 0.25), b = d - a;
    return [[lado, lado * a, en(a), 0], [lado * wp.lw, lado * (wp.lm - a), en(b), 0]];
  };
  yield;
  ribbon(0, n, (i, s) => {
    const re = rightEdge(i, s), bk = bridgeK(s);
    const wpO = wallPos(i, "O"), wpP = wallPos(i, "P");
    const shL0 = Math.min(SH, wpO.lw + 0.08) * (1 - bk) + 1.12 * bk, salida = bocaTunel(s, -1), shL = shL0 + Math.max(0, salida.o + 0.9 - shL0) * salida.k;
    const shRBase = pitApronRamp(s) <= 0.01 ? Math.min(SH, wpP.lw + 0.08) : Math.max(re, wpP.lw + 0.08);
    // Con la calle en túnel (Yas Marina), el arcén llega más allá de ella y lleva una zanja con el fondo bajo el carril
    const bocaP = bocaTunel(s, 1), bocaO = bocaTunel(s, -1);
    const zanja = T.pitCruce ? bocaP.k : T.pitTunnel ? sstep(T.pitTunnel.s0 - 20, T.pitTunnel.s0 - 6, mod(s, T.L)) * (1 - sstep(T.pitTunnel.s1 + 6, T.pitTunnel.s1 + 20, mod(s, T.L))) : 0;
    const shR0 = shRBase * (1 - bk) + 1.12 * bk, shR = shR0 + Math.max(0, (T.pitCruce ? bocaP.o : T.pitOff) + 0.9 - shR0) * zanja;
    const bw = bankW * (1 - bk), bh = bankH * (1 - bk) - 1.3 * bk;
    const outO = wpO.lm + wpO.thick * (1 - bk), outP = Math.max(wallOutP(i), wpP.lm + wpP.thick * (1 - bk));
    const [xO, bwO] = talud(i, s, -T.PS, shL, outO, bw, bk), [xP, bwP] = talud(i, s, T.PS, shR, outP, bw, bk);
    const seccion = [[-(shL + xO), -(outO + bwO), bh, 1 - bk], [-shL, -outO, 0, 0],
      [-1, 0, 0, 0], [1, 0, 0, 0], [shR, outP, 0, 0], [shR + xP, outP + bwP, bh, 1 - bk]];
    if (vis.bankings?.length) {
      // La hierba que cierra el fondo se mantiene bajo la calzada triangulada.
      seccion.splice(4, 0, [1, Math.min(3, (shR - 1) * W_REAL * T.wr[i] + outP), 0, 0]);
      seccion.splice(3, 0, [0, 0, -.5, 0]);
      seccion.splice(2, 0, [-1, -Math.min(3, (shL - 1) * W_REAL * T.wr[i] + outO), 0, 0]);
    } else {
      seccion.splice(4, 0, ...bajoEscape(i, wpP, T.rP, 1, [shR, outP], 0, bk));
      seccion.splice(3, 0, [0, 0, -0.5, 0]);
      seccion.splice(2, 0, ...bajoEscape(i, wpO, T.rO, -1, [shL, outO], 0, bk).reverse());
    }
    if (T.pitCruce) {
      const y = pitTunnelY(s) < -0.02 ? pitTunnelY(s) - 0.3 : 0;
      const corte = (g, l0, m0, b, hondo) => (g > 0 ? [[-0.50, 0], [-0.49, hondo], [0.57, hondo], [0.58, 0]] : [[-0.58, 0], [-0.57, hondo], [0.49, hondo], [0.50, 0]]).map(([d, h]) => [g * (l0 + (b.o + d - l0) * b.k), g * m0 * (1 - b.k), h, 0]);
      const cP = corte(1, shR, outP, bocaP, bocaP.abre ? y : 0), cO = corte(-1, shL, outO, bocaO, bocaO.abre ? y : 0).reverse();
      seccion.splice(-2, 0, ...cP);
      seccion.splice(2, 0, ...cO);
      // Donde empieza el techo no puede haber una pared de tierra que cierre el túnel.
      seccion.salta = (j) => { const de = seccion.indexOf(bocaP.borde ? cP[0] : bocaO.borde ? cO[0] : null); return de >= 0 && j >= de && j < de + 3; };
    } else if (T.pitTunnel) {
      const y = pitTunnelY(s) < -0.02 ? pitTunnelY(s) - 0.3 : 0, x = (lw) => shR + (lw - shR) * zanja;
      seccion.splice(-2, 0, [x(T.pitOff - 0.45), outP * (1 - zanja), 0, 0], [x(T.pitOff - 0.44), outP * (1 - zanja), y, 0], [x(T.pitOff + 0.52), outP * (1 - zanja), y, 0], [x(T.pitOff + 0.53), outP * (1 - zanja), 0, 0]);
    }
    return seccion;
  }, ribbonMat(grassCol, street || bio.arid ? 4 : 3, 0), 1);
  yield;
  if (!street || vis.runoffZones?.length) {
    const painted = vis.runoff.mode === "asfalto";
    const normGravel = (vis.gravelZones ?? []).map((g) => (Array.isArray(g) ? { s0: g[0], s1: g[1], side: 0, startOffset: 0 } : { side: 0, startOffset: 0, ...g }));
    const normStrips = (vis.gravelStrips ?? []).map((g) => (Array.isArray(g) ? { s0: g[0], s1: g[1], side: 0, width: 2.8 } : { side: 0, width: 2.8, ...g }));
    const normPaint = vis.paintZones ?? [];
    const gravelAt = (s, absSide) => {
      let k = 0, startOffset = 0;
      for (const gz of normGravel) {
        if (gz.side !== 0 && gz.side !== absSide) continue;
        const zk = sSpan(s, gz.s0, gz.s1, 14, 14);
        if (zk > k) { k = zk; startOffset = gz.startOffset ?? 0; }
      }
      return { k, startOffset };
    };
    const stripAt = (s, absSide) => {
      let k = 0, width = 2.8;
      for (const gs of normStrips) {
        if (gs.side !== 0 && gs.side !== absSide) continue;
        const zk = sSpan(s, gs.s0, gs.s1, 10, 10);
        if (zk > k) { k = zk; width = gs.width ?? 2.8; }
      }
      return { k, width };
    };
    const rMat = ribbonMat(vis.runoff.color || bio.gravel, painted ? 9 : 4, -1);
    const hasCustomGravel = normGravel.length > 0;
    const pOf = (gk) => 1 - sstep(0.12, 0.46, gk);
    const absO = -T.PS, absP = T.PS;
    const runSpan = (i, sideKey, kFrac, startOff = 0) => {
      const wp = wallPos(i, sideKey);
      const total = wp.distFromEdge + .2;
      const m0 = clamp(startOff, 0, total);
      const k = clamp(kFrac, 0, 1);
      const span = (total - m0) * k;
      return {
        active: span > .05 && (sideKey === "O" ? T.rO[i] : T.rP[i]) > .15,
        m0, x1: 1 + (wp.lw - 1) * k, m1: m0 + (wp.lm + .2 - m0) * k, span,
      };
    };
    const columnasEscape = (lado, signo) => (i, k, y = .014, inicio = 0) => {
      const sp = runSpan(i, lado, k, inicio);
      const x = sp.active ? sp.x1 : 1, fin = sp.active ? sp.m1 : sp.m0;
      const base = sp.m0, ancho = sp.active ? sp.span : 0;
      const cols = [[signo, signo * base, y, 0]];
      if (vis.bankings?.length) {
        const d = clamp(3 - base, 0, ancho);
        cols.push([signo, signo * (base + d), y, d]);
      }
      cols.push([signo * x, signo * fin, y, ancho]);
      return signo < 0 ? cols.reverse() : cols;
    };
    const rOCols = columnasEscape("O", -1), rPCols = columnasEscape("P", 1);
    yield;
    // Los tramos seguidos de un lado que pintan las capas del perfil: la vuelta entera, o solo lo que se ha cambiado.
    const trechos = (signo) => {
      const abs = signo * T.PS;
      if (!medido || sueloEditado(0, abs) && Array.from({ length: n }, (_, i) => i).every((i) => sueloEditado(i, abs))) return [[0, n]];
      const r = [];
      for (let i = 0; i < n; i++) {
        if (!sueloEditado(i, abs) || sueloEditado((i - 1 + n) % n, abs)) continue;
        let k = 1;
        while (sueloEditado((i + k) % n, abs)) k++;
        r.push([i, k]);
      }
      return r;
    };
    const lados = [["O", absO, rOCols], ["P", absP, rPCols]];
    if (medido) {
      const gMat = ribbonMat(bio.gravel, 4, -3);
      for (const z of medido.grava) {
        const signo = z.side * T.PS, lado = signo > 0 ? "P" : "O";
        const s0 = z.puntos[0].s, largo = mod(z.puntos[z.puntos.length - 1].s - s0, T.L);
        ribbon(Math.floor(s0 / T.ds), Math.ceil(largo / T.ds), (i, s) => {
          // lo que se lleva recorrido de la trampa, sin pasarse de sus extremos
          const x = clamp(mod(s - s0 + T.ds, T.L) - T.ds, 0, largo);
          const k = Math.max(1, z.puntos.findIndex((q) => mod(q.s - s0, T.L) >= x));
          const a = z.puntos[k - 1], b = z.puntos[k], t = clamp((x - mod(a.s - s0, T.L)) / (mod(b.s - a.s, T.L) || 1), 0, 1);
          const tope = wallPos(i, lado).distFromEdge;
          const desde = Math.min(tope, a.desde + (b.desde - a.desde) * t);
          const hasta = sueloEditado(i, z.side) ? desde : Math.min(tope, a.hasta + (b.hasta - a.hasta) * t);
          const cols = [[signo, signo * desde, .0175, 0], [signo, signo * hasta, .0175, hasta - desde]];
          return signo > 0 ? cols : cols.reverse();
        }, gMat, 2, false, () => [0, 1]).userData.editorLayer = "grava";
      }
    }
    // cambiar la escapatoria base la enseña en toda la vuelta, por debajo de la grava medida
    if (medido && T.escapatoriaBaseEditada) {
      for (const [, signo, columnas] of lados) {
        ribbon(0, n, i => columnas(i, 1, .0138), rMat, 2, false, () => [0, 1]).userData.editorLayer = "escapatorias";
      }
    }
    if (painted && hasCustomGravel) {
      const gMat = ribbonMat(bio.gravel, 4, -3);
      // La grava entra desde el muro. Su borde y el final del asfalto
      // comparten la misma sección, incluida la transición al arcén.
      for (const [lado, signo, columnas] of lados) {
        const inicio = (i, ga) => {
          const total = wallPos(i, lado).distFromEdge + .2;
          return total + (Math.min(total, ga.startOffset) - total) * ga.k;
        };
        for (const [i0, cnt] of trechos(signo)) {
          ribbon(i0, cnt, (i, s) => columnas(i, inicio(i, gravelAt(s, signo)) / (wallPos(i, lado).distFromEdge + .2)), rMat, 2, false, () => [0, 1]).userData.editorLayer = "escapatorias";
          ribbon(i0, cnt, (i, s) => columnas(i, 1, .0175, inicio(i, gravelAt(s, signo))), gMat, 2, false, () => [0, 1]).userData.editorLayer = "grava";
        }
      }
    } else {
      const rl = painted ? "escapatorias" : "grava";
      for (const [, signo, columnas] of lados) {
        for (const [i0, cnt] of trechos(signo)) ribbon(i0, cnt, i => columnas(i, 1), rMat, 2, false, () => [0, 1]).userData.editorLayer = rl;
      }
    }
    yield;
    if (painted && normStrips.length) {
      const sMat = ribbonMat(bio.gravel, 4, -4);
      for (const signo of [-1, 1]) {
        const lado = signo > 0 ? "P" : "O", abs = signo * T.PS;
        ribbon(0, n, (i, s) => {
          const st = stripAt(s, abs), ga = gravelAt(s, abs);
          const base = (signo > 0 ? T.kWP[i] : T.kWO[i]) * .85;
          const libre = Math.max(0, wallPos(i, lado).distFromEdge - base);
          const ancho = Math.min(libre, st.width) * st.k * pOf(ga.k);
          const cols = [[signo, signo * base, .0195, 0], [signo, signo * (base + ancho), .0195, ancho]];
          return signo > 0 ? cols : cols.reverse();
        }, sMat, 3, false, () => [0, 1]).userData.editorLayer = "grava";
      }
    }
    yield;
    if (normPaint.length) {
      for (const pz of normPaint) {
        const pMat = ribbonMat(pz.color, 9, -2, {
          uRunAcc: { value: new THREE.Color(pz.accent ?? pz.color) },
          uRunPat: { value: pz.pattern ?? 0 },
        });
        const span = pz.s0 <= pz.s1 ? (pz.s1 - pz.s0 + 40) : (T.L - pz.s0 + pz.s1 + 40);
        const iStart = Math.floor(mod(pz.s0 - 20, T.L) / T.ds), iCnt = Math.min(n, Math.ceil(span / T.ds));
        if (pz.side <= 0) {
          ribbon(iStart, iCnt, (i, s) => { const k = sSpan(s, pz.s0, pz.s1, 12, 12); return absO < 0 ? rOCols(i, k, 0.0155) : rPCols(i, k, 0.0155); }, pMat, 2, false, () => [0, 1]).userData.editorLayer = "pintura";
        }
        if (pz.side >= 0) {
          ribbon(iStart, iCnt, (i, s) => { const k = sSpan(s, pz.s0, pz.s1, 12, 12); return absP > 0 ? rPCols(i, k, 0.0155) : rOCols(i, k, 0.0155); }, pMat, 2, false, () => [0, 1]).userData.editorLayer = "pintura";
        }
      }
    }
  }
  yield;
  // ---- Calle de boxes real (OSM) o paralela sintética
  conservarBoxes = true;
  const pitExitEnd = T.pitTunnel ? T.pitTunnel.sMerge : mod(track.pit.exit + (T.pitExitExt ?? 0), T.L);
  const pitLead = T.pitLead ?? 0;
  const pitVisEntry = mod(track.pit.entry - pitLead, T.L);
  const pitVisRamp = (s) => pitRamp(s);
  const pitI0 = Math.floor(pitVisEntry / T.ds), pitN = Math.ceil(mod(pitExitEnd - pitVisEntry, T.L) / T.ds);
  const apronR = (s) => {
    const r = ramp(s);
    if (!T.pitTunnel) return r;
    const sm = mod(s, T.L);
    // con el circuito reconstruido, hasta los garajes el suelo es el de la foto: el de boxes asomaría a trozos sobre él
    if (sm >= track.pit.entry - 60) return tramos.length ? pitBoxRamp(s) : r;
    return sm <= T.pitTunnel.s0 + 10 ? r * (1 - sstep(T.pitTunnel.s0 - 24, T.pitTunnel.s0 - 4, sm)) : 0;
  };
  // Cota común de los tramos reconstruidos. Se crea en cuanto se conoce el carril, que se apoya en ella.
  let relieve = null;
  const creaRelieve = (dist, corrige) => relieveComun(T, tramos.some(({tramo}) => tramo.relieveSuave), dist, ovp ? { sobre: ovp.sOver, bajo: ovp.sUnder, ds: T.ds } : undefined, corrige, tramos.some(({ tramo }) => tramo.escalones),
    // delante de los edificios de vis.frentes el suelo sigue a la altura de la calle hasta la fachada
    vis.frentes ? (k) => (vis.frentes.some((f) => f.edificio && k * T.ds >= f.s0 && k * T.ds <= f.s1) ? 22 : 12) : undefined);
  // Con tramos reconstruidos la cinta del carril empieza donde acaba la calzada, para no asomar sobre ella. Recorta el
  // borde del lado de la pista; `sitio(l, m)` da el punto a l medias anchuras y m metros.
  const recortaCarril = (cols, lado, sitio) => {
    if (!tramos.length) return cols;
    const c = cols[lado > 0 ? 0 : 1], otro = cols[lado > 0 ? 1 : 0], [ini, m0, , u] = c;
    for (let t = 0; t <= 1; t += 0.05) {
      c[0] = ini + (otro[0] - ini) * t; c[1] = m0 + (otro[1] - m0) * t; c[3] = u + (otro[3] - u) * t;
      const [x, z] = sitio(c[0], c[1]); trackDist(x, z);
      const s = tdNear * T.ds, q = sample(s, mkS()), d = (x - q.x) * q.rx + (z - q.z) * q.rz;
      if (d < arrAt(T.calzada.izq, s) - 0.1 || d > arrAt(T.calzada.der, s) + 0.1) break;
    }
    return cols;
  };
  if (hasRealPit) {
    const rawPts = T.pitInterior ? ejeInterior(T, track) : T.env.pitPts.map(([gx, gy]) => [gx - T.cx, -(gy - T.cy)]);
    // Remuestreo suave cada ~3 m a lo largo de la polilínea real de OSM
    const cum = [0];
    for (let k = 1; k < rawPts.length; k++) cum.push(cum[k - 1] + Math.hypot(rawPts[k][0] - rawPts[k - 1][0], rawPts[k][1] - rawPts[k - 1][1]));
    const totL = cum[cum.length - 1] || 1;
    const M = Math.max(40, Math.round(totL / 3));
    const px = new Float32Array(M + 1), pz = new Float32Array(M + 1), py = new Float32Array(M + 1);
    const ptx = new Float32Array(M + 1), ptz = new Float32Array(M + 1), prx = new Float32Array(M + 1), prz = new Float32Array(M + 1);
    const ps = new Float32Array(M + 1), pushW = new Float32Array(M + 1), nearS = new Float32Array(M + 1), distTr = new Float32Array(M + 1), rawMix = new Float32Array(M + 1);
    for (let k = 0; k <= M; k++) {
      const dist = (k / M) * totL;
      ps[k] = dist;
      let j = 0;
      while (j < cum.length - 2 && cum[j + 1] < dist) j++;
      const f = (dist - cum[j]) / Math.max(1e-4, cum[j + 1] - cum[j]);
      px[k] = rawPts[j][0] + (rawPts[j + 1][0] - rawPts[j][0]) * f;
      pz[k] = rawPts[j][1] + (rawPts[j + 1][1] - rawPts[j][1]) * f;
    }
    // Suavizado ligero de vértices interiores (mantiene intactos el arranque y la incorporación)
    for (let pass = 0; pass < 2; pass++) {
      const nx = px.slice(), nz = pz.slice();
      for (let k = 1; k < M; k++) { nx[k] = (px[k - 1] + 2 * px[k] + px[k + 1]) * 0.25; nz[k] = (pz[k - 1] + 2 * pz[k] + pz[k + 1]) * 0.25; }
      px.set(nx); pz.set(nz);
    }
    // Proyección sobre pista para altitud suave, tangentes y empuje lateral adaptativo con uW
    for (let k = 0; k <= M; k++) {
      const dx = px[Math.min(M, k + 1)] - px[Math.max(0, k - 1)];
      const dz = pz[Math.min(M, k + 1)] - pz[Math.max(0, k - 1)];
      const dl = Math.hypot(dx, dz) || 1;
      ptx[k] = dx / dl; ptz[k] = dz / dl;
      prx[k] = -ptz[k]; prz[k] = ptx[k];
      let bi = 0, bd2 = 1e12;
      for (let i = 0; i < n; i++) {
        const d2 = (T.X[i] - px[k]) ** 2 + (T.Z[i] - pz[k]) ** 2;
        if (d2 < bd2) { bd2 = d2; bi = i; }
      }
      const rawD = Math.sqrt(bd2);
      sample(bi * T.ds, tmp);
      const ajuste = (px[k] - tmp.x) * tmp.tx + (pz[k] - tmp.z) * tmp.tz;
      nearS[k] = mod(bi * T.ds + clamp(ajuste, -T.ds / 2, T.ds / 2), T.L);
      sample(nearS[k], tmp);
      py[k] = tmp.y;
      const mixK = pitApronRamp(nearS[k]) * (1 - sstep(32, 48, rawD));
      rawMix[k] = mixK;
      if (mixK > 0.001) {
        const synX = tmp.x + tmp.rx * T.PS * T.pitOff * W_REAL * T.wr[bi];
        const synZ = tmp.z + tmp.rz * T.PS * T.pitOff * W_REAL * T.wr[bi];
        px[k] = px[k] * (1 - mixK) + synX * mixK;
        pz[k] = pz[k] * (1 - mixK) + synZ * mixK;
      }
    }
    for (let k = 0; k <= M; k++) {
      const dx = px[Math.min(M, k + 1)] - px[Math.max(0, k - 1)];
      const dz = pz[Math.min(M, k + 1)] - pz[Math.max(0, k - 1)];
      const dl = Math.hypot(dx, dz) || 1;
      ptx[k] = dx / dl; ptz[k] = dz / dl;
      prx[k] = -ptz[k]; prz[k] = ptx[k];
      let bd2 = 1e12;
      for (let i = 0; i < n; i++) {
        const d2 = (T.X[i] - px[k]) ** 2 + (T.Z[i] - pz[k]) ** 2;
        if (d2 < bd2) bd2 = d2;
      }
      const dTr = Math.sqrt(bd2);
      distTr[k] = dTr;
      const endK = sstep(0, 60, ps[k]) * sstep(0, 60, totL - ps[k]);
      // En la recta junto a boxes se abre igual que PIT_OFF incluso con calzadas anchas (Suzuka wr~1,5); en islas amplias (T10) respeta el desvío real
      const mixApr = rawMix[k];
      pushW[k] = T.pitOff * endK * Math.max(mixApr, 1 - sstep(22, 42, dTr));
    }
    for (let pass = 0; pass < 4; pass++) {
      const ny = py.slice();
      for (let k = 1; k < M; k++) ny[k] = (py[k - 1] + 2 * py[k] + py[k + 1]) * 0.25;
      for (let k = 1; k < M; k++) {
        const mixApr = rawMix[k];
        if (mixApr > 0.01) ny[k] = ny[k] * (1 - mixApr) + sample(nearS[k], tmp).y * mixApr;
      }
      py.set(ny);
    }
    // Descartar bloques completos de la calle al buscar el punto más cercano.
    const bloquesPit = [];
    for (let i = 0; i <= M; i += 32) {
      const fin = Math.min(i + 32, M + 1), xs = px.slice(i, fin), zs = pz.slice(i, fin);
      bloquesPit.push({ i, fin, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) });
    }
    const pitDist = (x, z) => {
      let d2 = 1e12;
      for (const b of bloquesPit) {
        if (Math.max(0, b.x0 - x, x - b.x1) ** 2 + Math.max(0, b.z0 - z, z - b.z1) ** 2 >= d2) continue;
        for (let k = b.i; k < b.fin; k++) { const q = (x - px[k]) ** 2 + (z - pz[k]) ** 2; if (q < d2) d2 = q; }
      }
      return Math.sqrt(d2);
    };
    if (tramos.length) {
      // la hierba de los tramos no sigue la cota del eje lejos de él: el carril va a la del terreno
      relieve = creaRelieve((x, y) => pitDist(x, -y));
      for (let k = 0; k <= M; k++) {
        if (k % 64 === 0) yield;
        py[k] = relieve.altura(px[k], -pz[k]);
      }
      // Donde la calle pasa de estar junto a un tramo de pista a estar junto a otro, esa cota da un escalón (Interlagos,
      // de la recta a la S de Senna). Se le da un perfil suave y el terreno de alrededor lo sigue; la pista no se toca.
      const paso = totL / M, R = Math.ceil(60 / paso), peso = Array.from({ length: 2 * R + 1 }, (_, j) => Math.exp(-0.5 * (((j - R) * paso) / 20) ** 2));
      const delta = py.map((h, k) => {
        let s = 0, w = 0;
        for (let j = -R; j <= R; j++) { const q = k + j; if (q < 0 || q > M) continue; s += py[q] * peso[j + R]; w += peso[j + R]; }
        return (s / w - h) * sstep(0, 40, ps[k]) * sstep(0, 40, totL - ps[k]);
      });
      if (delta.some((d) => Math.abs(d) > 0.25)) {
        relieve = creaRelieve((x, y) => pitDist(x, -y), (x, y) => {
          let d2 = 1e12, c = 0;
          for (let k = 0; k <= M; k++) { const q = (x - px[k]) ** 2 + (y + pz[k]) ** 2; if (q < d2) { d2 = q; c = k; } }
          const d = Math.sqrt(d2);
          return d > 36 ? 0 : delta[c] * (1 - sstep(18, 36, d)) * sstep(W_REAL + 4, W_REAL + 11, trackDist(x, -y));
        });
        for (let k = 0; k <= M; k++) {
          if (k % 64 === 0) yield;
          py[k] = relieve.altura(px[k], -pz[k]);
        }
      }
    }
    // Construir cinta de asfalto del pit-lane real usando el mismo shader RMODE=2
    const NC = relieve ? 5 : 2;
    let V = (M + 1) * NC;
    const P = new Float32Array(V * 3), NO = new Float32Array(V * 3), S2 = new Float32Array(V * 3), ED = new Float32Array(V * 3), GEO = new Float32Array(V * 4);
    const f1 = () => new Float32Array(V), UU = f1(), VV = f1(), KE = f1(), DA = f1(), LI = f1(), WR = f1();
    const idx = [], idxMuro = [];
    for (let k = 0; k <= M; k++) {
      if (k % 32 === 0) yield;
      const pw = pushW[k] * T.PS, wrK = arrAt(T.wr, nearS[k]);
      // En las salidas interiores el recorte ya evita la calzada. Mantener el firme por
      // encima de la pintura de la escapatoria hasta el final de la incorporación.
      const sobrePintura = T.pitInterior && relieve && ps[k] > totL - 90;
      const dyPit = sobrePintura ? .045 : 0.010 * sstep(6, 15, distTr[k]) + (relieve ? 0.03 * sstep(12, 20, distTr[k]) * (1 - sstep(0, 0.05, rawMix[k])) : 0);
      // Donde coincide con la pista (distTr < 6 m) queda en y = 0 bajo la calzada (0,03); sobre el césped sube a 0,010 m (por debajo del hormigón 0,016)
      const cols = [[pw - 0.56 * wrK, -pw * W_REAL, dyPit, -1], [pw + 0.64 * wrK, -pw * W_REAL, dyPit, 1]];
      recortaCarril(cols, T.PS, (l) => [px[k] + prx[k] * (l - pw) * W_REAL, pz[k] + prz[k] * (l - pw) * W_REAL]);
      // columnas intermedias, para que siga los pliegues del terreno
      for (let j = 1; j < NC - 1; j++) cols.splice(j, 0, cols[0].map((x, m) => x + (cols[cols.length - 1][m] - x) * j / (NC - 1)));
      const k0 = Math.max(0, k - 1), k1 = Math.min(M, k + 1);
      const dyP = py[k1] - py[k0], dsP = Math.max(0.5, ps[k1] - ps[k0]), tyP = dyP / Math.hypot(dsP, dyP);
      const pnx = -prz[k] * tyP, pny = Math.sqrt(Math.max(0.01, 1 - tyP * tyP)), pnz = prx[k] * tyP;
      for (let j = 0; j < NC; j++) {
        const v = k * NC + j, c = cols[j];
        const l = (c[0] - pw) * W_REAL;
        P[v * 3] = px[k]; P[v * 3 + 1] = relieve ? relieve.altura(px[k] + prx[k] * l, -(pz[k] + prz[k] * l)) : py[k]; P[v * 3 + 2] = pz[k];
        NO[v * 3] = pnx; NO[v * 3 + 1] = pny; NO[v * 3 + 2] = pnz;
        S2[v * 3] = prx[k]; S2[v * 3 + 2] = prz[k];
        GEO[v * 4] = c[0]; GEO[v * 4 + 1] = c[1]; GEO[v * 4 + 2] = c[2]; GEO[v * 4 + 3] = 0;
        UU[v] = c[3]; VV[v] = ps[k]; WR[v] = 1;
      }
      if (k < M) {
        for (let j = 0; j < NC - 1; j++) { const a = k * NC + j, b = a + NC; idx.push(a, a + 1, b, a + 1, b + 1, b); }
        const a = k * 2, b = a + 2; idxMuro.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    // Entre corte y corte el terreno puede hacer un pliegue por encima del carril, y asomaba hierba: se sube lo que falte
    yield;
    if (relieve) {
      const xy = (v) => { const l = (GEO[v * 4] * W_REAL + GEO[v * 4 + 1]); return [P[v * 3] + S2[v * 3] * l, -(P[v * 3 + 2] + S2[v * 3 + 2] * l)]; };
      const falta = new Float32Array(M + 1);
      for (let k = 0; k < M; k++) for (let j = 0; j < NC - 1; j++) {
        if (!j && k % 16 === 0) yield;
        const a = k * NC + j, q = [a, a + 1, a + NC, a + NC + 1], c = q.map(xy);
        for (const [u, w] of [[0, 1], [0, 2], [1, 2], [1, 3], [2, 3]]) for (const f of [0.25, 0.5, 0.75]) {
          const h = relieve.altura(c[u][0] + (c[w][0] - c[u][0]) * f, c[u][1] + (c[w][1] - c[u][1]) * f) - (P[q[u] * 3 + 1] * (1 - f) + P[q[w] * 3 + 1] * f);
          if (h > falta[k]) falta[k] = h;
        }
      }
      for (let k = 0; k <= M; k++) {
        const sube = Math.min(0.25, Math.max(falta[k], falta[Math.max(0, k - 1)])) * sstep(W_REAL, W_REAL + 4, distTr[k]);
        for (let j = 0; j < NC; j++) P[(k * NC + j) * 3 + 1] += sube;
      }
    }
    const pg = new THREE.BufferGeometry();
    const set = (nm, arr, sz) => pg.setAttribute(nm, new THREE.BufferAttribute(arr, sz));
    set("position", P, 3); set("normal", NO, 3); set("aSide", S2, 3); set("aEdge", ED, 3); set("aGeo", GEO, 4);
    set("aU", UU, 1); set("aV", VV, 1); set("aWr", WR, 1); set("aKerb", KE, 1); set("aDash", DA, 1); set("aLine", LI, 1);
    pg.setIndex(idx);
    V = (M + 1) * 2; // los muros llevan dos vértices por corte
    const pitMesh = tagLayer(add(new THREE.Mesh(pg, ribbonMat(0x6d747e, 2, -2))), "boxes");
    pitMesh.frustumCulled = false; pitMesh.renderOrder = 3; pitMesh.receiveShadow = true;
    // Muros bajos de hormigón (lado pista) y guardarraíles exteriores a lo largo del pit-lane real (atajo T10 y salida T1)
    const addPitWall = (sideLat, hFn, mat) => {
      const WP = new Float32Array(V * 3), WNO = new Float32Array(V * 3), WS = new Float32Array(V * 3), WED = new Float32Array(V * 3), WGEO = new Float32Array(V * 4);
      const WUU = f1(), WVV = f1(), WKE = f1(), WDA = f1(), WLI = f1(), WWR = f1();
      const hs = new Float32Array(M + 1);
      for (let k = 0; k <= M; k++) {
        const pw = pushW[k] * T.PS, h = hFn(k);
        hs[k] = h;
        const cols = [[pw + sideLat, -pw * W_REAL, 0, 0], [pw + sideLat, -pw * W_REAL, h, 1]];
        for (let j = 0; j < 2; j++) {
          const v = k * 2 + j, c = cols[j];
          WP[v * 3] = px[k]; WP[v * 3 + 1] = py[k]; WP[v * 3 + 2] = pz[k]; WNO[v * 3 + 1] = 1;
          WS[v * 3] = prx[k]; WS[v * 3 + 2] = prz[k];
          WGEO[v * 4] = c[0]; WGEO[v * 4 + 1] = c[1]; WGEO[v * 4 + 2] = c[2]; WGEO[v * 4 + 3] = 0;
          WUU[v] = c[3]; WVV[v] = ps[k]; WWR[v] = 1;
        }
      }
      const wIdx = [];
      for (let k = 0; k < M; k++) {
        if (hs[k] > 0.01 && hs[k + 1] > 0.01) {
          const a = k * 2, b = a + 2;
          wIdx.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
      const wg = new THREE.BufferGeometry();
      const wset = (nm, arr, sz) => wg.setAttribute(nm, new THREE.BufferAttribute(arr, sz));
      wset("position", WP, 3); wset("normal", WNO, 3); wset("aSide", WS, 3); wset("aEdge", WED, 3); wset("aGeo", WGEO, 4);
      wset("aU", WUU, 1); wset("aV", WVV, 1); wset("aWr", WWR, 1); wset("aKerb", WKE, 1); wset("aDash", WDA, 1); wset("aLine", WLI, 1);
      wg.setIndex(wIdx);
      const wm = tagLayer(add(new THREE.Mesh(wg, mat)), "boxes");
      wm.frustumCulled = false; wm.renderOrder = 5; wm.receiveShadow = true;
    };
    // Muestras para animar los coches por la calle real de boxes sin tocar la simulación
    const samplePit = (u, W, out) => {
      const f = clamp(u, 0, 1) * M, k0 = Math.min(M - 1, Math.floor(f)), t = f - k0;
      const lerp = (a) => a[k0] + (a[k0 + 1] - a[k0]) * t;
      const rx = lerp(prx), rz = lerp(prz), tx = lerp(ptx), tz = lerp(ptz);
      const pw = lerp(pushW) * T.PS * (W - W_REAL);
      out.x = lerp(px) + rx * pw; out.y = lerp(py) + 0.04; out.z = lerp(pz) + rz * pw;
      const norma = Math.hypot(tx, tz) || 1;
      out.tx = tx / norma; out.tz = tz / norma; out.rx = rx / norma; out.rz = rz / norma;
      out.ty = (py[k0 + 1] - py[k0]) / Math.max(0.1, Math.hypot(px[k0 + 1] - px[k0], pz[k0 + 1] - pz[k0]));
      out.s = mod(nearS[k0] + t * (mod(nearS[k0 + 1] - nearS[k0] + T.L / 2, T.L) - T.L / 2), T.L);
      return out;
    };
    const uOfS = (s) => fraccionBoxes(s, T.L, nearS, distTr);
    const pitNear = new Uint8Array(n);
    for (let k = 0; k <= M; k++) {
      for (let i = 0; i < n; i++) {
        const thr = W_REAL * T.wr[i] + 8.5;
        if ((T.X[i] - px[k]) ** 2 + (T.Z[i] - pz[k]) ** 2 < thr * thr) pitNear[i] = 1;
      }
    }
    realPit = { firme: relieve ? pg : null, sample: samplePit, uOfS, sEntry: nearS[0], sExit: nearS[M], totL, pitNear, dist: pitDist };
    // (ninguno por donde pasan los coches)
    yield;
    const lejos = (k, lat) => distanciaCalle(trazaBoxes(realPit), px[k] + prx[k] * lat * W_REAL, pz[k] + prz[k] * lat * W_REAL) > Math.min(2.8, Math.abs(lat) * W_REAL - 0.35);
    const bordePista = (k) => {
      const idx = Math.round(mod(nearS[k], T.L) / T.ds) % n;
      const wLoc = W_REAL * T.wr[idx];
      if (!T.calzada) return wLoc;
      return Math.max(wLoc, T.PS > 0 ? T.calzada.der[idx] : -T.calzada.izq[idx]);
    };
    // Muro divisor interior del carril de entrada y del carril de salida (cuando se separa de la pista)
    addPitWall(-0.62 * T.PS, (k) => {
      if (rawMix[k] > 0.80) return 0;
      const trasSim = mod(nearS[k] - track.pit.entry + T.L / 2, T.L) - T.L / 2;
      const trasSalida = mod(nearS[k] - (track.pit.entry + T.pitBoxB) + T.L / 2, T.L) - T.L / 2;
      const margen = T.pitInterior && trasSalida >= -10 ? 0.62 * W_REAL + 0.5 : Math.max(5.6, 0.62 * W_REAL + 1.6);
      return trasSim >= 22 && ps[k] > 18 && ps[k] < totL - 22 && distTr[k] > bordePista(k) + margen && lejos(k, -0.62 * T.PS) ? 0.92 : 0;
    }, ribbonMat(0xcfd4db, 0, 0));
    // Guardarraíl exterior protegiendo entrada y salida de boxes fuera de la zona de garajes
    addPitWall(0.62 * T.PS, (k) => {
      if (rawMix[k] > 0.04) return 0;
      return ps[k] > 12 && ps[k] < totL - 15 && distTr[k] > bordePista(k) + 3.5 && lejos(k, 0.62 * T.PS) ? 1.0 : 0;
    }, ribbonMat(0xcfd4db, 5, 0));
    yield;
    // Zona de trabajo delante de garajes y plataforma de paddock solo en el tramo recto
    const apI0 = Math.floor(mod(track.pit.entry + T.pitBoxA - 32, T.L) / T.ds);
    const apN = Math.ceil((T.pitBoxB - T.pitBoxA + 64) / T.ds);
    if (pitCalibrado) {
      // Pavimento entre el muro y la calle rápida, sin ampliar la pista.
      ribbon(apI0, apN, (i,s) => {
        const r=pitApronRamp(s),o=T.pitOff;
        return [[1,0,.006,0],[1+r*(o-1.42),0,.006,1]];
      },ribbonMat(0x50565f,8,-2),2).userData.editorLayer="boxes";
    }
    if (T.pitInv) {
      ribbon(apI0, apN, (i, s) => { const o = T.pitOff, r = pitApronRamp(s); return [[o - 0.55 - r * 1.10, 0, 0.016, r], [o - 0.55, 0, 0.016, 0]]; }, ribbonMat(0x9a9fa6, 8, -2), 3, false, () => [0, 1]).userData.editorLayer = "boxes";
      ribbon(apI0, apN, (i, s) => { const o = T.pitOff, r = pitApronRamp(s), a1 = o - 0.55 - r * 1.10, a0 = a1 - r * Math.max(0, a1 - 1.22); return [[a0, 0, 0.008, 1], [a1, 0, 0.008, 0]]; }, ribbonMat(0x8a9097, 8, -1), 2).userData.editorLayer = "boxes";
      ribbon(apI0, apN, (i, s) => { const o = T.pitOff, r = pitApronRamp(s); return [[o + 0.60, 0, 0.012, 0], [o + 0.60 + r * 1.35, 0, 0.012, r]]; }, ribbonMat(0x9a9fa6, 8, -2), 3).userData.editorLayer = "boxes";
    } else {
      ribbon(apI0, apN, (i, s) => { const r = pitApronRamp(s), o = T.pitOff; return [[o + 0.55, 0, 0.016, 0], [o + 0.55 + r * 1.10, 0, 0.016, r]]; }, ribbonMat(0x9a9fa6, 8, -2), 3, false, () => [0, 1]).userData.editorLayer = "boxes";
      ribbon(apI0, apN, (i, s) => {
        const r = pitApronRamp(s), o = T.pitOff;
        const padOuterM = Math.max(0, smPadMax[i] - (o + 1.65) * W_REAL * T.wr[i]);
        const padFrac = clamp(padOuterM / Math.max(1, 2.8 * W_REAL * T.wr[i] + 10), 0, 1);
        return [[o + 1.65 * r + 0.55 * (1 - r), 0, 0.005, 0], [o + (1.65 + 2.8 * padFrac) * r + 0.55 * (1 - r), 10 * r * padFrac, 0.005, 1]];
      }, ribbonMat(0x8a9097, 8, -1), 2).userData.editorLayer = "boxes";
      if (vis.biome === "desierto") {
        ribbon(apI0, apN, (i, s) => { const r = pitApronRamp(s), o = T.pitOff; return [[1.0, 0, 0.009, 0], [Math.max(1.05, o - 0.48) * r + 1.0 * (1 - r), 0, 0.009, r]]; }, ribbonMat(0x50565f, 8, -2), 3).userData.editorLayer = "boxes";
      }
    }
  } else {
    // La hierba de los tramos va en celdas de 12 m y no se amolda a la calle. En Estambul la tapaba en dos sitios: donde
    // la calle lleva un perfil suave (`alzaCalle`) y en la hondonada de la meta. Ahí el terreno sigue a la calle; la pista no se toca.
    T.pitAlza = tramos.length ? alzaCalle(T, track) : null;
    if (tramos.length) {
      const centro = [];
      for (let k = 0; k <= pitN; k++) {
        const i = (pitI0 + k) % n, s = i * T.ds, q = sample(s, mkS()), w = W_REAL * T.wr[i], lat = T.PS * (pitCoche(s) * w + pitCorridoOf(T, track, s));
        centro.push({ x: q.x + q.rx * lat, y: -q.z - q.rz * lat, rx: q.rx * T.PS, ry: -q.rz * T.PS, alza: T.pitAlza?.[i] ?? 0, i, cota: q.y, fuera: (0.55 + 1.1 * apronR(s)) * w, baja: 0 });
      }
      const cerca = (x, y) => { let d2 = 1e12, c = null; for (const p of centro) { const q = (x - p.x) ** 2 + (y - p.y) ** 2; if (q < d2) { d2 = q; c = p; } } return [Math.sqrt(d2), c]; };
      const amolda = () => creaRelieve((x, y) => cerca(x, y)[0], (x, y) => {
        const [d, c] = cerca(x, y);
        return d > 36 ? 0 : (c.alza - c.baja) * (1 - sstep(18, 36, d)) * sstep(W_REAL + 2, W_REAL + 8, trackDist(x, -y));
      });
      yield;
      const suave = amolda(), asoma = [];
      for (const c of centro) {
        if (asoma.length % 32 === 0) yield;
        let h = 0;
        if (!c.alza) for (let l = 0; l <= 1; l += 0.25) h = Math.max(h, suave.altura(c.x + c.rx * c.fuera * l, c.y + c.ry * c.fuera * l) - c.cota);
        asoma.push(h);
      }
      yield;
      const tapa = asoma.some((h) => h > 0.015), celda = Math.ceil(15 / T.ds);
      if (tapa) centro.forEach((c, k) => { for (let j = -celda; j <= celda; j++) c.baja = Math.max(c.baja, ((asoma[k + j] ?? 0) + 0.04) * ((asoma[k + j] ?? 0) > 0.015 ? 1 : 0)); });
      if (tapa || T.pitAlza) relieve = tapa ? amolda() : suave;
      for (const c of centro) if (c.alza) T.pitAlza[c.i] = relieve.altura(c.x, c.y) - c.cota;
    }
    yield;
    const carril = ribbon(pitI0, pitN, (i, s) => { const o = pitLaneOff(s), dy = pitDesnivelOf(T, s), g = pitLado(s), a = g * Math.max(g * o, g * pitCoche(s) * sstep(0, 0.3, pitRamp(s))); 
      const q = sample(s, mkS()), w = T.PS * W_REAL * T.wr[i];
      const sitio = (l, m) => [q.x + q.rx * (l * w + T.PS * m), q.z + q.rz * (l * w + T.PS * m)];
      const m = pitCorridoOf(T, track, s), sec = g > 0 ? [[o - 0.55, 0, 0.018 + dy, -1], [a + 0.55, m, 0.018 + dy, 1]] : [[a - 0.55, m, 0.018 + dy, -1], [o + 0.55, 0, 0.018 + dy, 1]];
      // en el túnel puede ir por debajo de la calzada: ahí no hay nada que recortar
      const cols = T.pitCruce && dy < -1 ? sec : recortaCarril(sec, g, sitio);
      if (T.pitAlza) {
        // columnas intermedias, para que siga los pliegues del terreno
        for (let j = 1; j < 4; j++) cols.splice(j, 0, cols[0].map((x, m) => x + (cols[cols.length - 1][m] - x) * j / 4));
        if (Math.abs(dy) > 0.01) for (const c of cols) { const [x, z] = sitio(c[0], c[1]); c[2] = relieve.altura(x, -z) - q.y + 0.05; }
      }
      return cols;
    }, ribbonMat(0x6d747e, 2, -3), 3);
    Object.assign(carril.userData, { editorLayer: "boxes", suelo: true }); // `suelo`: aunque vaya por encima de la pista, no es un muro
    // zona de trabajo delante de los garajes y paddock detrás (en boxes invertidos, los garajes miran hacia fuera desde entre pista y pit-lane)
    if (T.pitInv) {
      ribbon(pitI0, pitN, (i, s) => { const o = pitLaneOff(s), r = pitBoxRamp(s); return [[o - 0.55 - r * 1.10, 0, 0.012, r], [o - 0.55, 0, 0.012, 0]]; }, ribbonMat(0x9a9fa6, 8, -2), 3, false, () => [0, 1]).userData.editorLayer = "boxes";
      ribbon(pitI0, pitN, (i, s) => { const o = pitLaneOff(s), r = pitBoxRamp(s), a1 = o - 0.55 - r * 1.10, a0 = a1 - r * Math.max(0, a1 - 1.22); return [[a0, 0, 0.008, 1], [a1, 0, 0.008, 0]]; }, ribbonMat(0x8a9097, 8, -1), 2).userData.editorLayer = "boxes";
      ribbon(pitI0, pitN, (i, s) => { const o = pitLaneOff(s), r = pitBoxRamp(s); return [[o + 0.60, 0, 0.010, 0], [o + 0.60 + r * 1.35, 0, 0.010, 1]]; }, ribbonMat(0x9a9fa6, 8, -2), 3).userData.editorLayer = "boxes";
    } else {
      ribbon(pitI0, pitN, (i, s) => { const o = ramp(s) * T.pitOff, r = apronR(s); return [[o + 0.55, 0, 0.012, 0], [o + 0.55 + r * 1.10, 0, 0.012, r]]; }, ribbonMat(0x9a9fa6, 8, -2), 3, false, () => [0, 1]).userData.editorLayer = "boxes";
      ribbon(pitI0, pitN, (i, s) => {
        const o = ramp(s) * T.pitOff, r = apronR(s);
        const padOuterM = Math.max(0, smPadMax[i] - (o + 1.65) * W_REAL * T.wr[i]);
        const padFrac = clamp(padOuterM / Math.max(1, 2.8 * W_REAL * T.wr[i] + 10), 0, 1);
        return [[o + 1.65 * r + 0.55 * (1 - r), 0, 0.008, 0], [o + (1.65 + 2.8 * padFrac) * r + 0.55 * (1 - r), 10 * r * padFrac, 0.008, 1]];
      }, ribbonMat(0x8a9097, 8, -1), 2).userData.editorLayer = "boxes";
      // con tramos, el firme entre la pista y la calle lo ponen ellos, con su pintura
      if (vis.biome === "desierto" && !tramos.length) {
        ribbon(pitI0, pitN, (i, s) => { const r = apronR(s), o = T.pitOff; return [[1.0, 0, 0.009, 0], [Math.max(1.05, o - 0.50) * r + 1.0 * (1 - r), 0, 0.009, r]]; }, ribbonMat(0x50565f, 8, -2), 3).userData.editorLayer = "boxes";
      }
    }
  }
  yield;
  // En las transiciones de peralte los cuatro vértices de una sección
  // dejan de ser coplanarios. Acortar la diagonal mantiene el contacto.
  const carriles = (vis.bankings?.length ? [-1, -.75, -.5, -.25, 0, .25, .5, .75, 1] : [-1, 1])
    .map(u => [u, 0, .03, u]);
  conservarBoxes = false;
  road = ribbon(0, n, () => carriles, ribbonMat(vis.asphaltColor ?? 0x5a606a, 1, -4, null, { AGUA_TEXTURA: 1 }), 4, true);
  if (trazadoLejano) {
    conservarBoxes = true; // también donde hay tramos
    const mat = ribbonMat(vis.asphaltColor ?? 0x5a606a, 1, -8, { uW: trazadoLejano.uW, uS: trazadoLejano.uS }, { AGUA_TEXTURA: 1 });
    mat.depthWrite = false; // los coches, que se dibujan después, van siempre encima
    trazadoLejano.malla = ribbon(0, n, () => [[-1, 0, 1, -1], [1, 0, 1, 1]], mat, 5, true);
    trazadoLejano.malla.visible = trazadoLejano.malla.castShadow = false;
    conservarBoxes = false;
  }
  yield;
  // barrera 3D con volumen real a cada lado (Armco, Tecpro, neumáticos u hormigón FIA) + pianos 3D exteriores y astroturf
  const wallMat = ribbonMat(0xcfd4db, 5, 0);
  // g: 1 el lado de los garajes, -1 el contrario, por el que sale la calle si el túnel cruza bajo la pista
  const pitGap = (s, g = 1) => {
    if (T.pitCruce ? g !== pitLado(s) : g < 0) return false;
    if (!realPit) {
      if (pitVisRamp(s) <= 0.02) return false;
      if (T.pitTunnel) {
        const sm = mod(s, T.L);
        const m = T.pitCruce ? BOCA_TUNEL + 3 : 10;
        if (sm >= T.pitTunnel.s0 + m && sm <= T.pitTunnel.s1 - m) return false;
      }
      return true;
    }
    const sm = mod(s, T.L);
    const idx = Math.min(n - 1, Math.floor(sm / T.ds));
    // Abrir huecos limpios donde el pit-lane real discurre pegado a la pista, en la entrada/salida real y en la recta de boxes (conservando barreras en islas anchas)
    const preEntry = mod(track.pit.entry - realPit.sEntry + T.L / 2, T.L) - T.L / 2;
    const entrySpan = Math.max(38, Math.min(260, preEntry + 38));
    const inEntry = mod(sm - (realPit.sEntry - 10), T.L) <= entrySpan;
    const inExit = mod(sm - (realPit.sExit - 30), T.L) <= 42;
    return !!realPit.pitNear[idx] || inEntry || inExit || pitApronRamp(s) > 0.05;
  };
  // Perfiles de piano por lado y arcén sintético. Se conserva el orden de
  // los vértices al reflejar la sección para que ambas caras miren hacia arriba.
  const kerbMat = ribbonMat(0xffffff, 10, -3);
  yield;
  for (const signo of [-1, 1]) {
    const lado = signo > 0 ? "P" : "O";
    const ancho = T["kW" + lado], alto = T["kH" + lado], cesped = T["kAstro" + lado];
    const tipo = T["kStyle" + lado], bloque = T["kBlk" + lado];
    const personalizado = T["kHasCol" + lado], color = T["kCol" + lado];
    ribbon(0, n, (i, s) => {
      const borde = pitGap(s, signo) ? 0 : ancho[i];
      if (borde > 0.02) pianosVisibles[i] |= signo > 0 ? 1 : 2;
      const extra = borde > .02 ? cesped[i] : 0;
      const perfil = perfilPiano(tipo[i], borde, alto[i], extra);
      const cols = perfil.map(([d, y, u]) => [signo, signo * d, y, u]);
      return signo < 0 ? cols.reverse() : cols;
    }, kerbMat, 4, false, i => [tipo[i], bloque[i], personalizado[i], color[i*3], color[i*3+1], color[i*3+2]]).userData.editorLayer = "pianos";
  }
  // En el ápice interior de horquillas muy cerradas en permanentes (ej. Shanghái T14), la cuña es tan estrecha que la barrera y la valla se cruzarían sobre el piano
  const hTipRad = Math.max(2, Math.round(10 / T.ds));
  const hairpinTip = (i, absSide) => {
    if (street) return false;
    const thresh = 1 / (W_REAL * T.wr[i] * 2.35 + 4.5);
    for (let d = -hTipRad; d <= hTipRad; d++) {
      const k = (i + d + n) % n;
      if (absSide * track.curv[k] < -thresh) return true;
    }
    return false;
  };
  yield;
  // Barreras 3D con volumen real (4 columnas: pie interior -> techo interior -> techo exterior -> pie exterior)
  ribbon(0, n, (i, s) => {
    const wp = wallPos(i, "O"), tip = pitGap(s, -1) || hairpinTip(i, -T.PS), y0 = tip ? -0.45 : 0, y1 = tip ? -0.45 : 1.08, th = wp.thick;
    return [[-wp.lw, -wp.lm, y0, 0], [-wp.lw, -wp.lm, y1, 1], [-wp.lw, -(wp.lm + th), y1, 2], [-wp.lw, -(wp.lm + th), y0, 3]];
  }, wallMat, 5, false, (i) => { const wp = wallPos(i, "O"); return [wp.code, 0, wp.hasCol, wp.cr, wp.cg, wp.cb]; }).userData.editorLayer = "barreras";
  yield;
  ribbon(0, n, (i, s) => {
    const wp = wallPos(i, "P"), hid = pitGap(s) || hairpinTip(i, T.PS), y0 = hid ? -0.45 : 0, y1 = hid ? -0.45 : 1.08, th = wp.thick;
    return [[wp.lw, wp.lm + th, y0, 3], [wp.lw, wp.lm + th, y1, 2], [wp.lw, wp.lm, y1, 1], [wp.lw, wp.lm, y0, 0]];
  }, wallMat, 5, false, (i) => { const wp = wallPos(i, "P"); return [wp.code, 0, wp.hasCol, wp.cr, wp.cg, wp.cb]; }).userData.editorLayer = "barreras";
  yield;
  // muro del pit-lane con volumen 3D real, entre la pista y los boxes (en boxes invertidos, barrera entre pista y edificio y guardarraíl exterior del pit-lane)
  conservarBoxes = true;
  // ningún muro puede quedar por donde pasan los coches
  const calle = trazaBoxes(realPit);
  if (T.pitInterior) {
    // Al solaparse los asfaltos la pista tapa el borde de la calle. Prolongar la línea sobre
    // el peralte de la pista, por el lado interior del coche que sale, hasta la incorporación.
    const fin = Math.floor(realPit.sExit / T.ds), inicio = Math.max(0, fin - Math.ceil(55 / T.ds));
    ribbon(inicio, fin - inicio, (i, s) => {
      const q = puntoDe(calle, proyectado(calle, T.L + s), W_REAL, {});
      const eje = ((q.x - tmp.x) * tmp.rx + (q.z - tmp.z) * tmp.rz) * T.PS;
      const borde = lateralDe(T, s, T.PS, W_REAL) * T.PS;
      const lat = Math.min(eje - 2.25, borde - .12) / (W_REAL * T.wr[i]);
      const sec = [[lat, -.08, .055, 0], [lat, .08, .055, 1]];
      sec.salta = () => eje > borde + 2.6;
      return sec;
    }, ribbonMat(0xf4f6f8, 0, -6), 6).userData.editorLayer = "boxes";
  }
  huecoCalle = creaHueco(calle);
  U.uCajon.value = calle.cajon;
  // La misma sección al otro lado de la pista, con las caras hacia fuera (hundida: encima del túnel que cruza no hay muro, y su base se vería en el suelo)
  const deLado = (g, sec, hundida) => {
    const q = hundida ? sec.map(([l, m, , u]) => [l, m, -0.5, u]) : sec;
    return g > 0 ? q : q.map(([l, m, y, u]) => [-l, -m, y, u]).reverse();
  };
  // por dentro de una curva cerrada (Sainte Dévote) el guardarraíl se cruzaría consigo mismo y con la calle
  const pliega = (i, o, min = 2.2) => { // o, con su signo
    const q = sample(i * T.ds, tmp), l = T.PS * o * W_REAL * T.wr[i]; return distanciaCalle(calle, q.x + q.rx * l, q.z + q.rz * l) < min; };
  if (T.pitInv) {
    if (hasRealPit) {
      ribbon(pitI0, pitN, (i, s) => {
        const r = pitApronRamp(s), w = W_REAL * T.wr[i], m = apartaMuro(i, wl, 1);
        const borde = T.calzada ? (T.PS > 0 ? T.calzada.der[i] : -T.calzada.izq[i]) : w;
        const mostrar = r > 0.68 && wl * w + m >= borde + 0.15 && !pliega(i, T.pitOff - 0.55, 2.8);
        const sec = [[wl, m + 0.36, 0, 3], [wl, m + 0.36, 0.96, 2], [wl, m, 0.96, 1], [wl, m, 0, 0]];
        if (!mostrar) sec.salta = () => true;
        return sec;
      }, wallMat, 5, false, () => [3, 0]).userData.editorLayer = "boxes";
      ribbon(pitI0, pitN, (i, s) => {
        const r = pitApronRamp(s), o = T.pitOff + 0.60, mostrar = r > 0.55 && !pliega(i, o, 2.8);
        const sec = [[o, 0.36, 0, 3], [o, 0.36, 0.92, 2], [o, 0, 0.92, 1], [o, 0, 0, 0]];
        if (!mostrar) sec.salta = () => true;
        return sec;
      }, wallMat, 5, false, () => [3, 0]).userData.editorLayer = "boxes";
    } else {
      ribbon(pitI0, pitN, (i, s) => { const o = pitLaneOff(s), h = o > 1.72 && !pliega(i, o) ? 0.96 : 0; return [[wl, 0.36, 0, 3], [wl, 0.36, h, 2], [wl, 0, h, 1], [wl, 0, 0, 0]]; }, wallMat, 5, false, () => [3, 0]).userData.editorLayer = "boxes";
      ribbon(pitI0, pitN, (i, s) => { const r = pitVisRamp(s), o = pitCoche(s) + 0.60, h = r > 0.35 && !pliega(i, o) ? 0.92 : 0; return [[o, 0.36, 0, 3], [o, 0.36, h, 2], [o, 0, h, 1], [o, 0, 0, 0]]; }, wallMat, 5, false, () => [3, 0]).userData.editorLayer = "boxes";
    }
  } else {
    ribbon(pitI0, pitN, (i, s) => {
      const r = hasRealPit ? pitApronRamp(s) : pitVisRamp(s), o = 1.0 + (T.pitOff - 0.55 - 1.0) * 0.5;
      const sm = mod(s, T.L);
      const enTun = !!(T.pitTunnel && sm >= T.pitTunnel.s0 - 6 && sm <= T.pitTunnel.s1 + 6);
      const w = W_REAL * T.wr[i], g = pitLado(s), m = apartaMuro(i, o, g);
      const borde = T.calzada ? (T.PS * g > 0 ? T.calzada.der[i] : -T.calzada.izq[i]) : w;
      // el muro se abre donde lo cruza la calle o si invade el asfalto medido
      const libre = r > 0.68 && hasRealPit && (o * w + m >= borde + 0.15) && (sample(s, tmp), distanciaCalle(calle, tmp.x + tmp.rx * T.PS * (o * w + m), tmp.z + tmp.rz * T.PS * (o * w + m)) > 3.6);
      const h = hasRealPit ? 0.96 : alturaMuroPitSintetico(r, T.pitOff, W_REAL * T.wr[i], enTun);
      const sec = deLado(g, [[o, m + 0.18, 0, 3], [o, m + 0.18, h, 2], [o, m - 0.18, h, 1], [o, m - 0.18, 0, 0]], enTun && !!T.pitCruce);
      if (hasRealPit && !libre) sec.salta = () => true;
      return sec;
    }, wallMat, 5, false, () => [3, 0]).userData.editorLayer = "boxes";
    if (!hasRealPit) {
      ribbon(pitI0, pitN, (i, s) => {
        const r = pitVisRamp(s), apr = pitApronRamp(s), sm = mod(s, T.L);
        const enTun = !!(T.pitTunnel && sm >= T.pitTunnel.s0 - 6 && sm <= T.pitTunnel.s1 + 6);
        // la fila de la bandera roja va más de un metro hacia los garajes: por dentro de una curva hace falta más hueco, sin llegar a lo que hay en recta
        const holgura = Math.max(2.2, Math.min(3.1, 0.55 * W_REAL * T.wr[i]));
        const g = pitLado(s), o = g * pitCoche(s) + 0.60, h = r > 0.22 && apr < 0.05 && !enTun && !pliega(i, g * o, holgura) ? 0.92 : 0;
        const m = g * pitCorridoOf(T, track, s);
        return deLado(g, [[o, m + 0.18, 0, 3], [o, m + 0.18, h, 2], [o, m - 0.18, h, 1], [o, m - 0.18, 0, 0]], enTun && !!T.pitCruce);
      }, wallMat, 5, false, () => [0, 0]).userData.editorLayer = "boxes";
    }
  }
  yield;
  // valla alta translúcida (tras los coches para mezclarse bien sobre ellos si quedan detrás) y paneles de publicidad
  conservarBoxes = false;
  const sideOf = (c) => (Math.sign(c[0]) * T.PS > 0 ? 1 : 0);
  const fenceMat = ribbonMat(0x80868e, 6, 0), adMat = ribbonMat(0xffffff, 7, 0);
  // Recorta la valla alta cuando dos tramos paralelos quedan a < 25 m (horquilla de Shanghái) para evitar cruces en X sobre el césped
  const fenceBlocked = (i, s, sg) => {
    const wp = wallPos(i, sg === T.PS ? "P" : "O");
    sample(s, tmp);
    const lat = sg * (wp.lw * W_REAL * T.wr[i] + wp.lm + wp.thick + 0.55);
    const fx = tmp.x + tmp.rx * lat, fz = tmp.z + tmp.rz * lat;
    const td = trackDist(fx, fz);
    const sNear = tdNear * T.ds;
    return dCirc(mod(s, T.L), sNear) > 16 && td < Math.max(14, W_REAL * 1.9 + 2.8);
  };
  const isSemiFence = !street && (track.urban ?? 0) > 0;
  const fenceH = isSemiFence ? 4.0 : 3.4;
  yield;
  for (const signo of [-1, 1]) {
    ribbon(0, n, (i, s) => {
      const wp = wallPos(i, signo < 0 ? "O" : "P"), lado = signo * T.PS;
      const oculta = pitGap(s, signo) || hairpinTip(i, lado) || fenceBlocked(i, s, lado);
      const pie = wp.lm + wp.thick + .55;
      // Tramo superior en voladizo hacia la pista y cable en el pliegue.
      return [[signo * wp.lw, signo * pie, oculta ? -.45 : 0, 0],
        [signo * wp.lw, signo * pie, oculta ? -.45 : fenceH - .55, .84],
        [signo * wp.lw, signo * (pie - .51), oculta ? -.45 : fenceH, 1]];
    }, fenceMat, 11).userData.editorLayer = "vallas";
  }
  // Publicidad continua también en curvas (clave para leer el radio en cámara a bordo); solo se abre en túnel, puente y boxes
  const adH = (i, s) => {
    const sm = mod(s, T.L);
    if (enTunel(sm, 12)) return 0;
    if (ovp && dCirc(sm, ovp.sOver) < (ovp.halfSpan ?? 52) + 10) return 0;
    return 1;
  };
  const adBot = isSemiFence ? 0.92 : 1.12, adTop = isSemiFence ? 2.12 : 2.18;
  yield;
  ribbon(0, n, (i, s) => { const wp = wallPos(i, "O"), h = pitGap(s, -1) || hairpinTip(i, -T.PS) ? 0 : adH(i, s), off = wp.lm + wp.thick + 0.16; return h > 0 ? [[-wp.lw, -off, adBot * h, 0], [-wp.lw, -off, adTop * h, 1]] : [[-wp.lw, -off, -0.45, 0], [-wp.lw, -off, -0.45, 1]]; }, adMat, 5, false, (i, s, c) => [0, sideOf(c)]).userData.editorLayer = "vallas";
  yield;
  ribbon(0, n, (i, s) => { const wp = wallPos(i, "P"), h = pitGap(s) || hairpinTip(i, T.PS) ? 0 : adH(i, s), off = wp.lm + wp.thick + 0.16; return h > 0 ? [[wp.lw, off, adBot * h, 0], [wp.lw, off, adTop * h, 1]] : [[wp.lw, off, -0.45, 0], [wp.lw, off, -0.45, 1]]; }, adMat, 5, false, (i, s, c) => [0, sideOf(c)]).userData.editorLayer = "vallas";
  yield;
  // Salchichas 3D disuasorias y bolardos flexibles FIA (sausageKerbs)
  let sausageMeshes = null, bollardMeshes = null, lastSausageW = -1;
  const celdasLocales=celdasHd, bajoTramos=[];
  if (tramos.length) {
    // Sin carril real, distancia al sintético, que corre paralelo a la recta.
    const carril = [];
    if (!relieve) for (let k = 0; k < pitN; k += 3) {
      const i = (pitI0 + k) % n, q = sample(i * T.ds, tmp), lat = T.PS * pitLaneOff(i * T.ds) * W_REAL * T.wr[i];
      carril.push([q.x + q.rx * lat, -q.z - q.rz * lat]);
    }
    const distBoxes = carril.length ? (x, y) => { let d = 1e12; for (const [a, b] of carril) d = Math.min(d, (x - a) ** 2 + (y - b) ** 2); return Math.sqrt(d); } : undefined;
    relieve ??= creaRelieve(distBoxes);
    // Los tramos del paso superior van a la cota del tablero y su césped a la de abajo.
    const elevado = (i, f) => ovp && i * T.ds < ovp.sOver + 60 && f * T.ds > ovp.sOver - 60;
    const extremo = i => {
      const q = sample(i * T.ds, mkS()), ancho = W_REAL * T.wr[i];
      const muro = lado => wallPos(i, lado === T.PS ? "P" : "O").distFromEdge + ancho;
      return { ...q, ancho, izquierdo: muro(-1), derecho: muro(1) };
    };
    // Las bocas del túnel de boxes van a cielo abierto: el césped de los tramos, a ras de pista, taparía la zanja y el carril.
    const zanja = [];
    if (T.pitTunnel) for (let s = T.pitTunnel.s0; s < T.pitTunnel.s1; s += 4) {
      const lado = (s, d) => { const q = sample(s, mkS()), o = T.pitCruce ? pitCruceOf(T, s) * T.pitOff : T.pitOff, l = T.PS * (o + d) * W_REAL * arrAt(T.wr, s); return [q.x + q.rx * l, -q.z - q.rz * l]; };
      const f = Math.min(s + 4, T.pitTunnel.s1), a = -0.44, b = 0.52;
      if (T.pitCruce && s >= T.pitTunnel.s0 + BOCA_TUNEL && f <= T.pitTunnel.s1 - BOCA_TUNEL) continue; // aquí lo tapa la pista
      zanja.push([lado(s, a), lado(f, a), lado(f, b), lado(s, b)]);
    }
    const acabado=plan?{paleta:vis.kerbs??[],anuncios:adsTex,murosLisos:vis.adWalls,longitud:T.L,salida:track.salida,
      muestra:s=>({...sample(s,mkS()),ancho:lateralDe(T,s,1,W_REAL)-lateralDe(T,s,0,W_REAL),centro:lateralDe(T,s,0,W_REAL)})}:undefined;
    // La calzada de los tramos usa el asfalto del juego: agua, goma, reflejos y avisos. Su forma y sus cotas no cambian;
    // solo se le añade por dónde va cada vértice (metro de pista y lateral, de -1 a 1 entre los bordes medidos).
    const matPista = ribbonMat(vis.asphaltColor ?? 0x5a606a, 1, 0, null, { AGUA_TEXTURA: 1, SIN_MARCAS: 1, ...(opt.hd && HD[track.id] && q >= 2 ? { HD_PISTA: 1 } : null) });
    const visteCalzada = (g, inicio, fin) => {
      // cada punto venía repetido en todos sus triángulos: se queda uno, y ocupa menos que antes de llevar estos datos
      const suelto = g.attributes.position, unicos = new Map(), indice = new Uint32Array(suelto.count), xyz = [];
      for (let v = 0; v < suelto.count; v++) {
        const x = suelto.getX(v), z = suelto.getZ(v), clave = Math.round(x * 200) * 2 ** 25 + Math.round(z * 200);
        let u = unicos.get(clave);
        if (u === undefined) { u = xyz.length / 3; unicos.set(clave, u); xyz.push(x, suelto.getY(v), z); }
        indice[v] = u;
      }
      const p = new THREE.BufferAttribute(new Float32Array(xyz), 3), V = p.count, C = road.userData.C, de = road.geometry.attributes, q = mkS();
      g.setAttribute("position", p); g.setIndex(new THREE.BufferAttribute(indice, 1));
      const nuevo = (nombre, k) => { const a = new Float32Array(V * k); g.setAttribute(nombre, new THREE.BufferAttribute(a, k)); return a; };
      const N = nuevo("normal", 3), LA = nuevo("aSide", 3), ED = nuevo("aEdge", 3), GEO = nuevo("aGeo", 4), UU = nuevo("aU", 1), VV = nuevo("aV", 1);
      const WR = nuevo("aWr", 1), KE = nuevo("aKerb", 1), DA = nuevo("aDash", 1), LI = nuevo("aLine", 1);
      g.deleteAttribute("color");
      // el eje de este tramo, seguido, para buscar en él el punto más próximo a cada vértice
      const ejes = fin - inicio + 9, ejeX = new Float64Array(ejes), ejeZ = new Float64Array(ejes);
      for (let j = 0; j < ejes; j++) { const i = mod(inicio - 4 + j, n); ejeX[j] = T.X[i]; ejeZ[j] = T.Z[i]; }
      for (let v = 0; v < V; v++) {
        const x = p.getX(v), z = p.getZ(v);
        let mejor = 1e12, k = inicio;
        for (let j = 0; j < ejes; j++) { const dx = ejeX[j] - x, dz = ejeZ[j] - z, d = dx * dx + dz * dz; if (d < mejor) { mejor = d; k = inicio - 4 + j; } }
        sample(mod(k, n) * T.ds, q);
        const s = k * T.ds + clamp((x - q.x) * q.tx + (z - q.z) * q.tz, -T.ds, T.ds), i = mod(k, n), c = i * C;
        sample(s, q);
        const centro = lateralDe(T, s, 0, W_REAL), medio = Math.max(1, lateralDe(T, s, 1, W_REAL) - centro);
        for (let j = 0; j < 3; j++) { N[v * 3 + j] = de.normal.array[c * 3 + j]; ED[v * 3 + j] = de.aEdge.array[c * 3 + j]; }
        LA[v * 3] = q.rx; LA[v * 3 + 2] = q.rz; GEO[v * 4 + 3] = Math.tan(T.bank[i]);
        UU[v] = ((x - q.x) * q.rx + (z - q.z) * q.rz - centro) / medio; VV[v] = s; WR[v] = medio / W_REAL;
        KE[v] = de.aKerb.array[c]; DA[v] = de.aDash.array[c]; LI[v] = arrAt(T.line, s);
      }
    };
    yield;
    for (const {tramo,inicio,fin} of tramos) {
      yield* tramo.montarPorPasos(THREE, o=>{
        if (o.userData.editorLayer === "pista") { visteCalzada(o.geometry, inicio, fin); o.material.dispose(); o.material = matPista; }
        if(o.userData.editorLayer==="terreno")celdasLocales.push(o);
        else if(vis.terrenoBajoTramos && o.userData.editorLayer!=="anuncios" && o.geometry?.attributes.position) bajoTramos.push(o);
        add(o);
      }, T.cx, T.cy, extremo(inicio), extremo(fin%n), DET_U,
        elevado(inicio,fin) ? {...relieve,altura:relieve.tablero,terreno:relieve.altura} : relieve, abrirHuecos(relieve.suelo(inicio,fin),zanja),acabado,U.uFlood);
    }
  }
  const sausageSpecs = (vis.sausageKerbs ?? []).filter(sk => !sustituido(sk.s / T.ds));
  if (sausageSpecs.length) {
    const sgGeo = new THREE.CapsuleGeometry(0.5, 1.0, 4, 8).rotateZ(Math.PI / 2).scale(1, 0.42, 1);
    const sgMat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.05 });
    sausageMeshes = tagLayer(add(new THREE.InstancedMesh(sgGeo, sgMat, sausageSpecs.length)), "pianos");
    sausageMeshes.frustumCulled = false; sausageMeshes.castShadow = true; sausageMeshes.receiveShadow = true; sausageMeshes.renderOrder = 5;
    const sCol = new THREE.Color();
    sausageSpecs.forEach((sk, idx) => { sCol.setHex(sk.color ?? 0xf2b01e); sausageMeshes.setColorAt(idx, sCol); });
    const bolSpecs = sausageSpecs.filter((sk) => sk.bollard);
    if (bolSpecs.length) {
      const bGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.78, 10).translate(0, 0.39, 0);
      const bMat = new THREE.MeshStandardMaterial({ color: 0xf46016, roughness: 0.42, emissive: 0x4a1600, emissiveIntensity: 0.18 });
      bollardMeshes = tagLayer(add(new THREE.InstancedMesh(bGeo, bMat, bolSpecs.length)), "pianos");
      bollardMeshes.frustumCulled = false; bollardMeshes.castShadow = true; bollardMeshes.renderOrder = 6;
    }
  }
  updateSausages = (W) => {
    if (!sausageMeshes || Math.abs(W - lastSausageW) <= 0.02) return;
    lastSausageW = W;
    const sm4 = new THREE.Matrix4(), sTmp = mkS(), sQ = new THREE.Quaternion();
    let bIdx = 0;
    sausageSpecs.forEach((sk, idx) => {
      sample(sk.s, sTmp);
      const wrLoc = arrAt(T.wr, sk.s);
      const off = sk.offset ?? 0.90;
      const lat = sk.side * (W * wrLoc + off);
      const len = sk.length ?? 3.6, wid = sk.width ?? 0.48, hgt = sk.height ?? 0.09;
      const wx = sTmp.x + sTmp.rx * lat, wz = sTmp.z + sTmp.rz * lat;
      const peralte = arrAt(T.bank, sk.s);
      const base = (d) => sTmp.y + 0.03 + cotaPeralte(d * W_REAL / W, W_REAL * wrLoc, peralte);
      const wy = base(lat) + hgt * 0.35;
      sQ.setFromEuler(new THREE.Euler(-peralte, Math.atan2(-sTmp.tz, sTmp.tx), Math.asin(sTmp.ty), "YZX"));
      sm4.compose(new THREE.Vector3(wx, wy, wz), sQ, new THREE.Vector3(len * 0.5, hgt * 2.2, wid));
      sausageMeshes.setMatrixAt(idx, sm4);
      if (sk.bollard && bollardMeshes) {
        const bLat = sk.side * (W * wrLoc + off + wid * 0.55);
        sm4.makeTranslation(sTmp.x + sTmp.rx * bLat, base(bLat), sTmp.z + sTmp.rz * bLat);
        bollardMeshes.setMatrixAt(bIdx++, sm4);
      }
    });
    sausageMeshes.instanceMatrix.needsUpdate = true;
    if (bollardMeshes) bollardMeshes.instanceMatrix.needsUpdate = true;
  };

  opt.fase?.("Montando el entorno");
  yield;
  // ---- terreno: sigue la altura de la pista cerca de ella (abrazando compresiones y rampas) y se vuelve colinas lejos
  const step = Math.max(1, Math.round(12 / T.ds));
  const sn = Math.ceil(n / step);
  const sx = new Float64Array(sn), sz = new Float64Array(sn), sh = new Float64Array(sn);
  for (let i = 0, k = 0; i < n; i += step, k++) { sx[k] = T.X[i]; sz[k] = T.Z[i]; sh[k] = T.H[i]; }
  // Las bocas del túnel van a cielo abierto; en medio, con techo.
  const abierto = (s) => s < T.pitTunnel.s0 + BOCA_TUNEL || s > T.pitTunnel.s1 - BOCA_TUNEL;
  const tunel = [];
  if (T.pitTunnel) for (let s = T.pitTunnel.s0; s <= T.pitTunnel.s1; s += 6) {
    const q = sample(s, mkS()), l = T.PS * pitLaneOff(s) * W_REAL * arrAt(T.wr, s);
    if (!T.pitCruce || abierto(s)) tunel.push([q.x + q.rx * l, q.z + q.rz * l, q.y + pitTunnelY(s)]);
  }
  const terrExact = (x, z, rc) => {
    let wsum = 0, hsum = 0, dmin = 1e12, cap = 1e9;
    const rc2 = rc * rc;
    for (let k = 0; k < sn; k++) {
      const dx = x - sx[k], dz = z - sz[k], d2 = dx * dx + dz * dz;
      if (d2 < dmin) dmin = d2;
      if (d2 < rc2 && sh[k] < cap) cap = sh[k];
      const u = d2 + 260, su = Math.sqrt(u);
      const w = 1 / (u * su * Math.sqrt(su));
      wsum += w; hsum += w * sh[k];
    }
    const d = Math.sqrt(dmin), near = hsum / wsum;
    let far = T.hmean * 0.6 + (vnoise(x / (E * 0.22), z / (E * 0.22)) - 0.35) * E * 0.06;
    let b = sstep(E * 0.06, E * 0.55, d), wet = false;
    if (T.env) {
      // terreno real: mar/lagos/ríos por debajo de la lámina de agua, montañas y valles reales (Singapur/Las Vegas en DSM llano)
      wet = T.env.wet(x, z);
      far = wet ? T.env.sea - 6 : dsmFlat ? Math.max(T.env.sea + 1.5, Math.min(T.env.at(x, z), T.hmean + 2)) : T.env.at(x, z);
      b = wet ? sstep(T.SH * W_REAL + 22, T.SH * W_REAL + 72, d) : sstep(T.SH * T.Wov * 1.4, T.SH * T.Wov * 1.4 + 135, d);
      if (T.env.puerto?.hayAgua(x, z)) b = 1; // la dársena llega hasta el muelle, a unos metros de la pista
    }
    const rawH = near + (far - near) * b - 0.85;
    // Recorte vertical más holgado en zonas cóncavas (p. ej. subida a T1 en Austin) para que la malla no atraviese el asfalto
    // (y el túnel de la calle de boxes tampoco)
    if (tunel.length) for (const [tx, tz, th] of tunel) if ((x - tx) ** 2 + (z - tz) ** 2 < (rc + 12) ** 2) cap = Math.min(cap, th);
    let h = cap < 1e8 ? Math.min(rawH, cap - 2.15) : rawH, crudo = rawH;
    // Con decorado, el terreno se hunde bajo el agua y un poco alrededor: sus triángulos son grandes y asomarían.
    const deco = T.env?.deco;
    if (deco?.cercaAgua(x, z, 8)) h = crudo = Math.min(crudo, deco.datos.nivel - 14);
    return { h, rawH: crudo, d, wet };
  };
  const park = (x, z) => sstep(0.24, 0.16, vnoise(x / 240 + 5, z / 240 + 9)); // zonas verdes de las ciudades
  const cPark = new THREE.Color(bio.cB), cRock = new THREE.Color(bio.slope), cGarr = new THREE.Color(0x556c44);
  const G = 160, R = E * 3.2, PW = 1.65, invPW = 1 / PW, TR = U.uTexR.value = E * 1.5;
  const tp = new Float32Array((G + 1) * (G + 1) * 3), tc = new Float32Array((G + 1) * (G + 1) * 3), tuv = new Float32Array((G + 1) * (G + 1) * 2);
  const terrRawH = new Float32Array((G + 1) * (G + 1));
  const warp = (u) => Math.sign(u) * Math.pow(Math.abs(u), PW) * R;
  const cA = new THREE.Color(street ? (urbanStyle === "neones" ? 0x262a32 : 0x6d7278) : bio.cA), cB = new THREE.Color(street ? (urbanStyle === "neones" ? 0x323741 : 0x80858b) : bio.cB), cC = new THREE.Color(street ? (urbanStyle === "neones" ? 0x3c424e : 0x8a8f95) : bio.cC), cc = new THREE.Color();
  for (let a = 0; a <= G; a++) for (let b = 0; b <= G; b++) {
    if (!b && a % 4 === 0) yield;
    const ua = (a / G) * 2 - 1, ub = (b / G) * 2 - 1, x = warp(ua), z = warp(ub), v = a * (G + 1) + b;
    const cell = R * PW * Math.pow(Math.max(Math.abs(ua), Math.abs(ub), 0.02), PW - 1) * (2 / G);
    const t = terrExact(x, z, cell * 0.85 + T.Wov * 1.4 + 12);
    tp[v * 3] = x; tp[v * 3 + 1] = t.h; tp[v * 3 + 2] = z;
    terrRawH[v] = t.rawH;
    tuv[v * 2] = x / (2 * TR) + 0.5; tuv[v * 2 + 1] = z / (2 * TR) + 0.5;
    cc.copy(cA).lerp(cB, vnoise(x / (E * 0.09) + 7, z / (E * 0.09) + 3)).lerp(cC, Math.max(0, 1 - t.d / (T.Wov * 5)) * 0.6);
    if (street) {
      // parques (donde no hay manzanas) y, en Mónaco, la ladera mediterránea: monte verde y roca caliza
      const far2 = sstep(T.SH * T.Wov + 30, T.SH * T.Wov + 70, t.d);
      cc.lerp(cPark, park(x, z) * far2 * 0.85);
      if (T.env) {
        const alt = t.h - T.env.sea;
        cc.lerp(cGarr, sstep(16, 65, alt) * 0.65);
        cc.lerp(cRock, sstep(55, 165, alt) * 0.85);
      }
    }
    tc[v * 3] = cc.r; tc[v * 3 + 1] = cc.g; tc[v * 3 + 2] = cc.b;
  }
  yield;
  const ti = [];
  for (let a = 0; a < G; a++) for (let b = 0; b < G; b++) { const p = a * (G + 1) + b; ti.push(p, p + 1, p + G + 1, p + 1, p + G + 2, p + G + 1); }
  // Las superficies de los tramos siguen la cota del eje y el suelo real puede subir por encima lejos de la pista
  // (la grava de la Goodyear Kehre del Nürburgring): se hunden los tres vértices del triángulo que las taparía.
  hundirTerreno(tp, terrRawH, G, bajoTramos);
  const tg = new THREE.BufferGeometry();
  tg.setAttribute("position", new THREE.BufferAttribute(tp, 3));
  tg.setAttribute("color", new THREE.BufferAttribute(tc, 3));
  tg.setAttribute("uv", new THREE.BufferAttribute(tuv, 2));
  tg.setIndex(ti);
  tg.computeVertexNormals(); // normales suaves: las colinas ya no se ven a facetas
  const terrMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0 });
  const contacto = creaContacto(E);
  const ejes = new THREE.Vector4(1, 0, 0, 0);
  // Reservar el pavimento junto a la pista. Los valores bajos de la máscara urbana
  // delimitan la franja sin jardines, los altos siguen siendo sombras de contacto.
  if (street) {
    const paso = Math.max(1, Math.floor(5 / T.ds));
    for (let i = 0; i < n; i += paso) {
      contacto.marca(T.X[i], T.Z[i], 0, 0, 0, W_REAL * T.wr[i] + 36, 0.08);
    }
  }
  texturaContacto = new THREE.DataTexture(contacto.datos, contacto.lado, contacto.lado, THREE.RedFormat);
  texturaContacto.magFilter = texturaContacto.minFilter = THREE.LinearFilter;
  texturaContacto.needsUpdate = true;
  const uDetT = street ? DET_U.asfalto : bio.arid ? DET_U.grava : DET_U.hierba;
  terrMat.onBeforeCompile = (sh) => {
    sh.uniforms.uContacto = { value: texturaContacto };
    sh.uniforms.uEjes = { value: ejes };
    sh.uniforms.uHiQ = U.uHiQ;
    sh.uniforms.uCosta = { value: T.env?.hasWater ? T.env.sea : -10000 };
    sh.uniforms.uEscalaContacto = { value: contacto.escalaUV };
    Object.assign(sh.uniforms, { uDet: uDetT, uRock: DET_U.grava, uCloud: U.uCloud, uTexR: U.uTexR, uFlood: U.uFlood, uSlopeCol: U.uSlopeCol, uDry: U.uDry, uCloudShade: U.uCloudShade });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vTX; varying float vWY, vSlope;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvTX = position.xz; vWY = position.y; vSlope = 1.0 - clamp(normal.y, 0.0, 1.0);");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vTX; varying float vWY, vSlope; uniform sampler2D uDet, uRock, uCloud, uContacto; uniform vec4 uEjes; uniform float uEscalaContacto, uCosta, uHiQ; uniform float uTexR, uFlood, uDry, uCloudShade; uniform vec3 uSlopeCol;" + GLSL_NOISE)
      .replace("vec4 diffuseColor = vec4( diffuse, opacity );", `const mat2 TR_R = mat2(0.8, 0.6, -0.6, 0.8);
        vec4 t1 = texture2D(uDet, vTX / 3.5), t2 = texture2D(uDet, vTX / 39.0 + 0.31);
        float tMix = t2.r;
        // En calidades 0 y 1 se conservan las dos escalas sin las dos lecturas giradas.
        if (uHiQ > 0.5) {
          tMix = smoothstep(0.25, 0.75, vn(vTX * 0.09));
          t1 = mix(t1, texture2D(uDet, TR_R * vTX / 4.7 + 0.37), tMix);
          t2 = mix(t2, texture2D(uDet, TR_R * vTX / 53.0 + 0.63), tMix);
        }
        // Reservar el contraste para manchas amplias. El detalle fino no debe centellear en la vista aérea.
        float zona = smoothstep(0.18, 0.82, vn(vTX * 0.011) + 0.18 * (t2.r - 0.5));
        // Reutilizar el ruido de mezcla en lugar de evaluar otra octava por píxel.
        vec3 tcol = diffuse * (0.69 + 0.62 * t1.r) * (0.78 + 0.44 * t2.r) * (0.94 + 0.12 * tMix);
        float apoyo = texture2D(uContacto, vTX * uEscalaContacto + 0.5).r;
        float mancha = smoothstep(0.24, 0.76, zona * 0.64 + tMix * 0.18 + t2.r * 0.18);
        ${street ? SUELO_URBANO : bio.arid
          ? "tcol *= mix(vec3(0.72, 0.65, 0.58), vec3(1.12, 1.09, 1.04), mancha);"
          : `tcol *= mix(vec3(0.59, 0.61, 0.76), vec3(1.50, 1.00, 0.72), mancha);
             // Sotobosque más frío e irregular debajo de las copas.
             tcol *= mix(vec3(1.0), vec3(0.53, 0.72, 0.76), smoothstep(0.01, 0.42, apoyo + tMix * 0.08));`}
        ${street || bio.arid ? "" : "tcol = mix(tcol, tcol * vec3(1.42, 1.12, 0.58), smoothstep(0.5, 0.88, vn(vTX * 0.031 + 4.0)) * uDry);"}
        ${street ? "" : bio.arid ? `
          // Variación de color entre acumulaciones de arena.
          float veta = smoothstep(0.32, 0.73, 0.55 * tMix + 0.45 * zona);
          tcol *= mix(vec3(0.94, 0.91, 0.89), vec3(1.09, 1.05, 0.98), veta);` : `
          // Prados: claros secos y hierba fría en zonas de sombra. Se aprovechan las muestras anteriores.
          float claro = smoothstep(0.31, 0.73, tMix * 0.36 + mancha * 0.46 + t2.r * 0.18);
          tcol *= mix(vec3(0.84, 0.93, 1.04), vec3(1.19, 1.04, 0.88), claro);`}
        vec2 tdn = (t1.gb - 0.5) * 1.9 + (t2.gb - 0.5) * 0.8;
        // laderas muy empinadas: roca/tierra con estratos en proyección vertical (mantiene verdes las colinas suaves)
        float slp = smoothstep(0.24, 0.48, vSlope + (vn(vTX * 0.025) - 0.5) * 0.06);
        if (slp > 0.01) {
          vec4 rk = texture2D(uRock, vec2(vTX.x + vTX.y, vWY) / 6.0);
          float strata = 0.78 + 0.44 * vn(vec2((vTX.x - vTX.y) * 0.018, vWY * 0.16));
          vec3 rcol = uSlopeCol * (0.62 + 0.76 * rk.r) * strata;
          tcol = mix(tcol, rcol, slp * 0.68);
          tdn = mix(tdn, (rk.gb - 0.5) * 2.2, slp);
        }
        tcol *= 1.0 - apoyo;
        // La misma muestra aporta lluvia local y sombra de nube.
        vec2 tiempo = texture2D(uCloud, vTX / (2.0 * uTexR) + 0.5).rg;
        tcol *= (1.0 - uCloudShade * tiempo.g) * (1.0 - 0.22 * tiempo.r);
        vec4 diffuseColor = vec4(tcol, opacity);`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor -= 0.29 * tiempo.r * (1.0 - slp);")
      .replace("#include <normal_fragment_maps>", "normal = normalize(normal + mat3(viewMatrix) * vec3(tdn.x, 0.0, tdn.y));")
      .replace("vec3 totalEmissiveRadiance = emissive;", "vec3 totalEmissiveRadiance = emissive + diffuseColor.rgb * vColor.rgb * uFlood * 0.12;");
  };
  terrMat.customProgramCacheKey = () => "terreno" + (street ? "u" : bio.arid ? "a" : "g");
  const terrain = add(new THREE.Mesh(tg, terrMat));
  terrain.frustumCulled = false; terrain.receiveShadow = true;
  // Interpolar los mismos colores de bioma y el mismo material que el terreno
  // contiguo para que el borde de la malla de relieve no dibuje escalones.
  const celda=v=>Math.max(0,Math.min(G-1e-5,(1+Math.sign(v)*Math.pow(Math.abs(v)/R,1/PW))*G/2));
  // El terreno local sin plan conserva sus dos caras, incluso en los taludes.
  let materialLocal = terrMat;
  if (!plan && celdasLocales.length) {
    materialLocal = terrMat.clone();
    materialLocal.side = THREE.DoubleSide;
    materialLocal.onBeforeCompile = terrMat.onBeforeCompile;
    materialLocal.customProgramCacheKey = terrMat.customProgramCacheKey;
  }
  for(const o of celdasLocales){
    yield;
    const {position:p,color:c}=o.geometry.attributes;
    for(let i=0;i<p.count;i++){
      const u=celda(p.getX(i)),v=celda(p.getZ(i)),a=Math.floor(u),b=Math.floor(v);
      const j=3*(a*(G+1)+b),f=u-a,g=v-b;
      for(let k=0;k<3;k++){
        const l=j+k,r=l+3*(G+1);
        c.array[i*3+k]=(1-f)*((1-g)*tc[l]+g*tc[l+3])+f*((1-g)*tc[r]+g*tc[r+3]);
      }
    }
    o.material.dispose();
    o.material=materialLocal;
  }

  // Consulta O(1) de altura del terreno por interpolación bilineal sobre la malla ya calculada
  const terrH = (x, z) => {
    const ax = Math.abs(x) / R, az = Math.abs(z) / R;
    if (ax >= 1 || az >= 1) return terrExact(x, z, 0).rawH;
    const ua = Math.sign(x) * Math.pow(ax, invPW), ub = Math.sign(z) * Math.pow(az, invPW);
    const fa = (ua * 0.5 + 0.5) * G, fb = (ub * 0.5 + 0.5) * G;
    const a0 = Math.min(G - 1, Math.max(0, fa | 0)), b0 = Math.min(G - 1, Math.max(0, fb | 0));
    const ta = fa - a0, tb = fb - b0, row0 = a0 * (G + 1) + b0, row1 = row0 + (G + 1);
    const h0 = terrRawH[row0] + (terrRawH[row0 + 1] - terrRawH[row0]) * tb;
    const h1 = terrRawH[row1] + (terrRawH[row1 + 1] - terrRawH[row1]) * tb;
    return h0 + (h1 - h0) * ta;
  };
  const terr = (x, z, rc) => {
    if (rc > 0) return terrExact(x, z, rc);
    return { h: terrH(x, z), d: trackDist(x, z), wet: T.env ? T.env.wet(x, z) : false };
  };
  terrYFn = terrH;
  // La malla de relieve de los tramos es rectangular: con `orilla`, donde hay agua baja con el terreno general, para no tapar el río (Montreal).
  // Se mira también alrededor, para que la orilla baje en pendiente y no a escalones.
  const cerca = [[0, 0], ...[20, 40, 60].flatMap((r) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [r * Math.cos(k * Math.PI / 4), r * Math.sin(k * Math.PI / 4)]))];
  const deco = T.env?.deco;
  if (plan && T.env && (deco || tramos.some(({ tramo }) => tramo.orilla))) for (const { geometry: g } of celdasLocales) {
    const p = g.attributes.position; let cambia = false;
    const pto = T.env.puerto;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = terrH(x, z) + 0.85;
      if (deco) { // ídem con el agua del decorado
        if (deco.cercaAgua(x, z, 6) && p.getY(i) > deco.datos.nivel - 3) { p.setY(i, deco.datos.nivel - 3); cambia = true; }
        continue;
      }
      if (pto) { // solo donde hay agua de verdad: el muelle tapa el corte
        if (pto.cercaAgua(x, z, 3) && p.getY(i) > T.env.sea - 1.5) { p.setY(i, T.env.sea - 1.5); cambia = true; }
        continue;
      }
      if (y < p.getY(i) && cerca.some(([a, b]) => T.env.wet(x + a, z + b))) { p.setY(i, y); cambia = true; }
    }
    if (cambia) { p.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); g.boundingBox = null; }
  }
  yield;
  // ---- edificios y muros pegados a la calle donde la ladera sube de golpe (vis.frentes)
  const enFrente = new Set(), celdaFrente = (x, z) => Math.floor(x / 2) * 65536 + Math.floor(z / 2);
  if (vis.frentes?.length) {
    const o = new Obra();
    for (const f of vis.frentes) {
      const cortes = [], lado = f.side, tramosF = Math.max(2, Math.round((f.s1 - f.s0) / 4));
      for (let k = 0; k <= tramosF; k++) {
        const s = f.s0 + (f.s1 - f.s0) * k / tramosF;
        const q = sample(s, mkS()), i = Math.floor(mod(s, T.L) / T.ds) % n, wp = wallPos(i, lado === T.PS ? "P" : "O"), m = muroEn(i, lado);
        const desde = (Number.isFinite(m) ? m : wp.lw * W_REAL * T.wr[i] + wp.lm + wp.thick) + (f.edificio ? 3 : 0.9), alturas = [];
        let otraCalle;
        for (let l = desde; l < desde + 60; l += PASO) {
          const x = q.x + q.rx * lado * l, z = q.z + q.rz * lado * l, d = trackDist(x, z), c = tdNear, otra = dCirc(c * T.ds, s) > 60;
          const borde = d - W_REAL * T.wr[c];
          if (otra && borde < 2.2) { otraCalle = T.H[c] - q.y; break; } // hasta la calle de arriba
          // el arcén de la calle de arriba también cuenta: baja casi a plomo
          alturas.push(Math.max(terrH(x, z) + 0.85, otra ? T.H[c] - 2.6 * Math.max(0, borde - 2.2) : -99) - q.y);
        }
        cortes.push({ x: q.x, y: q.y, z: q.z, rx: q.rx * lado, rz: q.rz * lado, desde, otraCalle, alturas: alturas.length ? alturas : [0] });
      }
      if (f.recto) { // la misma línea recta para toda la fachada, con el terreno medido a partir de ella
        const punta = (c) => { const d = lineas([c]).linea[0]; return [c.x + c.rx * d, c.z + c.rz * d]; };
        let [ax, az] = punta(cortes[0]), [bx, bz] = punta(cortes.at(-1));
        const L = Math.hypot(bx - ax, bz - az), [e0, e1] = f.recto, y0 = cortes[0].y, y1 = cortes.at(-1).y;
        let rx = (bz - az) / L, rz = -(bx - ax) / L;
        if (rx * cortes[0].rx + rz * cortes[0].rz < 0) { rx = -rx; rz = -rz; }
        // Las defensas procedurales siguen la chicane: la fachada va por detrás de todas. Las medidas ya van rectas, y ahí
        // un corte girado daría con una defensa lejana.
        const fuera = tramos.length ? 0 : Math.max(0, ...cortes.map((c) => (c.x + c.rx * c.desde - ax) * rx + (c.z + c.rz * c.desde - az) * rz));
        ax += rx * fuera; az += rz * fuera; bx += rx * fuera; bz += rz * fuera;
        const N = Math.max(2, Math.round(L * (e1 - e0) / 4)); cortes.length = 0;
        for (let k = 0; k <= N; k++) {
          const t = e0 + (e1 - e0) * k / N, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = y0 + (y1 - y0) * t, alturas = [1]; // la fachada, justo en la línea
          let otraCalle;
          for (let l = PASO; l < 60; l += PASO) {
            const d = trackDist(x + rx * l, z + rz * l), c = tdNear, borde = d - W_REAL * T.wr[c], otra = dCirc(c * T.ds, (f.s0 + f.s1) / 2) > (f.s1 - f.s0) / 2 + 60;
            if (otra && borde < 2.2) { otraCalle = T.H[c] - y; break; }
            alturas.push(Math.max(terrH(x + rx * l, z + rz * l) + 0.85, otra ? T.H[c] - 2.6 * Math.max(0, borde - 2.2) : -99) - y);
          }
          cortes.push({ x, y, z, rx, rz, desde: 0, otraCalle, alturas });
        }
      }
      o.frente(f, cortes);
      const { linea, fin } = lineas(cortes);
      cortes.forEach((c, i) => { for (let d = (f.jardin ? c.desde : linea[i]) - 2; d < Math.min(fin[i], f.jardin ? c.desde + f.jardin : 999) + 1; d++) for (const t of [-2, 0, 2]) enFrente.add(celdaFrente(c.x + c.rx * d - c.rz * t, c.z + c.rz * d + c.rx * t)); });
      yield;
    }
    // el hotel de la horquilla: su entrada, a la altura de la punta; por encima del túnel no baja de su techo
    const planta = T.env?.puerto?.hotel;
    if (planta) {
      const calle = T.H[Math.floor(1290 / T.ds) % n] - 0.2;
      o.hotel(planta, calle, (x, z) => { const d = trackDist(x, z); return d < 34 && enTunel(tdNear * T.ds, 12) ? T.H[tdNear] + 8.2 : terrH(x, z) - 1; });
    }
    const malla = (pos, mat, uv, color) => {
      if (!pos.length) return;
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      if (uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      if (color) g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
      g.computeVertexNormals();
      const m = add(new THREE.Mesh(g, mat)); m.castShadow = true; m.receiveShadow = true; m.name = "frentes";
    };
    const textura = (c) => { const t = srgb(new THREE.CanvasTexture(c)); t.anisotropy = 4; return t; };
    const piedra = textura(lienzoMuro()); piedra.wrapS = piedra.wrapT = THREE.RepeatWrapping;
    malla(o.muro, new THREE.MeshStandardMaterial({ map: piedra, roughness: 0.95, side: THREE.DoubleSide }), o.muroUv);
    // un poco de luz propia: hace de rebote de la calle en las fachadas en sombra
    const fachadas = textura(lienzoFachadas());
    malla(o.pared, new THREE.MeshStandardMaterial({ map: fachadas, emissiveMap: fachadas, emissive: 0xffffff, emissiveIntensity: 0.14, roughness: 0.7, side: THREE.DoubleSide }), o.paredUv);
    malla(o.liso, new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffe9c8, emissiveIntensity: 0.09, roughness: 0.85, side: THREE.DoubleSide }), null, o.lisoColor);
    malla(o.jardin, new THREE.MeshStandardMaterial({ color: 0x4a5c36, roughness: 1, side: THREE.DoubleSide }));
    yield;
    const VERDES = [0x3f5a2c, 0x4d6a35, 0x35502a, 0x5b7540], mata = new THREE.IcosahedronGeometry(1, 1), v = mata.attributes.position;
    for (let k = 0; k < v.count; k++) { const r = 0.82 + 0.3 * Math.abs(Math.sin(v.getX(k) * 7 + v.getY(k) * 11 + v.getZ(k) * 5)); v.setXYZ(k, v.getX(k) * r, v.getY(k) * r * 0.85 + 0.45, v.getZ(k) * r); }
    mata.computeVertexNormals();
    const matas = add(new THREE.InstancedMesh(mata, new THREE.MeshStandardMaterial({ roughness: 1 }), o.plantas.length)), u = new THREE.Object3D(), cv = new THREE.Color();
    o.plantas.forEach(([x, y, z, a], k) => {
      const t = 1.1 + 1.3 * ((a * 17) % 1); u.position.set(x, y - 0.2, z); u.rotation.y = a * 40; u.scale.set(t * 1.2, t * (0.9 + 0.7 * ((a * 29) % 1)), t); u.updateMatrix();
      matas.setMatrixAt(k, u.matrix); matas.setColorAt(k, cv.set(VERDES[Math.floor((a * 53) % 1 * 4)]));
    });
    matas.computeBoundingSphere(); matas.castShadow = true; matas.receiveShadow = true; matas.name = "jardines";
    yield;
  }
  const matAgua = (mt, focos = null) => { const wm = new THREE.MeshStandardMaterial({ color: bio.sea, roughness: 0.18, metalness: 0, envMapIntensity: 0.72 });
  wm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uMask: { value: mt }, uTime: U.uTime, uFlood: U.uFlood, uG: { value: new THREE.Vector4(T.cx - T.env.en.x0, T.cy - T.env.en.y0, T.env.en.paso * (T.env.en.n - 1), 0) } });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vWXZ;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWXZ = position.xz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vWXZ; uniform sampler2D uMask; uniform float uTime, uFlood; uniform vec4 uG;" + GLSL_NOISE)
      .replace("vec4 diffuseColor = vec4( diffuse, opacity );", `vec2 mu = vec2(vWXZ.x + uG.x, -vWXZ.y + uG.y) / uG.z;
        float mk = texture2D(uMask, mu).r;
        if (mk < 0.5) discard;
        // olas: dos trenes de ruido que se cruzan, y agua algo más turquesa junto a la orilla y los muelles
        vec2 dn = (vec2(vn(vWXZ * 0.11 + uTime * 0.35), vn(vWXZ * 0.11 + 9.0 - uTime * 0.3)) - 0.5) * 0.32
                + (vec2(vn(vWXZ * 0.53 - uTime * 0.9), vn(vWXZ * 0.47 + 3.0 + uTime * 0.8)) - 0.5) * 0.14;
        vec3 wcol = mix(diffuse, SR(vec3(0.06, 0.35, 0.44)), (1.0 - smoothstep(0.5, 0.95, mk)) * 0.55);
        vec4 diffuseColor = vec4(wcol * (0.85 + 0.3 * vn(vWXZ * 0.02)), opacity);`)
      .replace("#include <normal_fragment_maps>", "normal = normalize(normal + mat3(viewMatrix) * vec3(dn.x, 0.0, dn.y));")
      .replace("vec3 totalEmissiveRadiance = emissive;", "vec3 totalEmissiveRadiance = emissive + diffuseColor.rgb * uFlood * 0.1;");
  };
  wm.customProgramCacheKey = () => "agua";
  if (focos) { aguaDeNoche(wm, focos); wm.customProgramCacheKey = () => "agua-noche"; }
  return wm; };
  // El agua del decorado, de noche: las olas troceaban el cielo de noche y el resplandor de la ciudad del entorno en
  // manchas naranjas y blancas de borde duro. Se apagan casi del todo, se alisa el oleaje y en su lugar van los reflejos
  // de las torres de focos, suaves y alargados. De día y al atardecer (uFlood por debajo de 0,45) no cambia nada.
  const aguaDeNoche = (wm, focos) => {
    const antes = wm.onBeforeCompile;
    wm.onBeforeCompile = (sh, r) => {
      antes(sh, r);
      Object.assign(sh.uniforms, focos);
      sh.fragmentShader = sh.fragmentShader.replace("uniform vec4 uG;", "uniform vec4 uG, uFocos[16]; uniform float uNF;")
        .replace("if (mk < 0.5) discard;", "if (mk < 0.5) discard;\n float noche = smoothstep(0.45, 0.75, uFlood);")
        .replace("vec3(dn.x, 0.0, dn.y)", "vec3(dn.x, 0.0, dn.y) * (1.0 - 0.8 * noche)")
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n reflectedLight.indirectSpecular *= 1.0 - 0.94 * noche; reflectedLight.directSpecular *= 1.0 - 0.94 * noche;")
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          if (noche > 0.0 && uNF > 0.5) {
            vec3 F = vec3(vWXZ.x, uFocos[0].w, vWXZ.y), d1 = normalize(F - cameraPosition);
            // el oleaje solo deshilacha el borde del reflejo
            float riza = (vn(vWXZ * 0.22 + uTime * 0.6) - 0.5) * 0.012, acc = 0.0;
            for (int i = 0; i < 16; i++) {
              if (float(i) >= uNF) break;
              vec3 d2 = normalize(vec3(uFocos[i].x, 2.0 * F.y - uFocos[i].y, uFocos[i].z) - cameraPosition), dd = d1 - d2, hx = normalize(cross(d2, vec3(0.0, 1.0, 0.0)));
              float h = dot(dd, hx), v = length(dd - hx * h);
              h += riza;
              acc += exp(-(h * h) / 0.00006 - (v * v) / 0.0022);
            }
            totalEmissiveRadiance += vec3(1.0, 0.86, 0.62) * min(acc, 1.5) * noche * 0.4;
          }`);
    };
  };
  const focosAgua = { uFocos: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) }, uNF: { value: 0 } };
  // ---- decorado de fuera (Yas Marina): agua, muelles, barcos, zonas verdes y aparcamientos
  if (T.env?.deco) {
    const { datos } = T.env.deco, rejilla = { pos: tp, G, R, PW };
    const malla = (pos, mat, nombre, color) => {
      if (!pos.length) return;
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      if (color) g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
      g.computeVertexNormals();
      const m = add(new THREE.Mesh(g, mat)); m.receiveShadow = true; m.name = nombre;
    };
    const pares = (a) => Array.from({ length: a.length / 2 }, (_, i) => [a[2 * i], -a[2 * i + 1]]);
    const triangula = (anillos) => {
      const [fuera, ...huecos] = anillos.map((a) => a.map(([x, z]) => new THREE.Vector2(x, z)));
      const caras = THREE.ShapeUtils.triangulateShape(fuera, huecos); // antes de leer los puntos: quita el repetido
      return { puntos: [fuera, ...huecos].flat().map((p) => [p.x, p.y]), caras };
    };
    const tinte = new THREE.Color();
    // sin «Circuitos detallados» la vista tiene la mitad de triángulos: fuera los aparcamientos, que es lo que menos se echa de menos
    const zonas = decorado.suelos(tramos.length ? datos : { ...datos, aparcamientos: [], coches: [] }, rejilla, triangula, (hex) => tinte.setHex(hex).toArray([]));
    // el mismo material del terreno (grano, sombra de nubes y focos), por delante de él para que no parpadee
    const pegado = terrMat.clone();
    pegado.polygonOffset = true; pegado.polygonOffsetFactor = -1; pegado.polygonOffsetUnits = -4;
    pegado.onBeforeCompile = terrMat.onBeforeCompile; pegado.customProgramCacheKey = terrMat.customProgramCacheKey;
    for (const z of zonas) malla(z.pos, pegado, "decorado-suelo", z.color);
    yield;
    const lleno = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1); lleno.needsUpdate = true;
    const formas = datos.agua.map((pol) => {
      const [fuera, ...huecos] = pol.map((a) => pares(a).map(([x, z]) => new THREE.Vector2(x, -z)));
      const f = new THREE.Shape(fuera); f.holes = huecos.map((h) => new THREE.Path(h)); return f;
    });
    const lamina = add(new THREE.Mesh(new THREE.ShapeGeometry(formas).rotateX(-Math.PI / 2).translate(0, datos.nivel, 0), matAgua(lleno, focosAgua)));
    lamina.receiveShadow = true; lamina.name = "decorado-agua";
    // las torres se colocan después: al dibujar, las 16 más cercanas a la dársena (en calidad baja, ninguna)
    const d0 = datos.darsena[0][0], medio = [0, 1].map((k) => d0.reduce((s, v, i) => s + (i % 2 === k ? v : 0), 0) / (d0.length / 2));
    let puestos = 0;
    lamina.onBeforeRender = () => {
      if (!puestos && world?.towers.length && world.towers.every((t) => t.base)) {
        const sitios = world.towers.map((t) => {
          const L = t.sg * (t.lw * W_REAL + t.lm + t.z), b = t.base;
          return [b.x + b.rx * L, b.y + t.y, b.z + b.rz * L];
        }).sort((p, q) => Math.hypot(p[0] - medio[0], p[2] + medio[1]) - Math.hypot(q[0] - medio[0], q[2] + medio[1])).slice(0, 16);
        sitios.forEach((p, i) => focosAgua.uFocos.value[i].set(p[0], p[1], p[2], datos.nivel)); // w: la cota del agua
        puestos = sitios.length;
      }
      focosAgua.uNF.value = q >= 2 ? puestos : 0;
    };
    malla(decorado.muelles(datos), new THREE.MeshStandardMaterial({ color: 0x9a978f, roughness: 0.95, side: THREE.DoubleSide }), "decorado-muelles");
    const tablas = [], yT = datos.nivel + 0.6, bT = datos.nivel - 0.5;
    for (const pol of datos.pantalanes) {
      const { puntos, caras } = triangula(pol.map(pares));
      for (const cara of caras) for (const k of cara) tablas.push(puntos[k][0], yT, puntos[k][1]);
      for (const a of pol.map(pares)) a.forEach((p, i) => {
        const q = a[(i + 1) % a.length];
        tablas.push(p[0], yT, p[1], q[0], yT, q[1], q[0], bT, q[1], p[0], yT, p[1], q[0], bT, q[1], p[0], bT, p[1]);
      });
    }
    malla(tablas, new THREE.MeshStandardMaterial({ color: 0xcfc9bb, roughness: 0.9, side: THREE.DoubleSide }), "decorado-pantalanes");
    // barcos: los grandes con la malla de yate y el resto con la ligera
    if (vis.yachts) for (const [geo, barcos] of [[YATE_GEO, datos.barcos.filter((b) => b[2] >= YATE_GRANDE)], [BOAT_GEO, datos.barcos.filter((b) => b[2] < YATE_GRANDE)]]) {
      if (!barcos.length) continue;
      const m = add(new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34 }), barcos.length));
      const o = new THREE.Object3D();
      barcos.forEach(([x, y, largo, rumbo], k) => { o.position.set(x, datos.nivel + 0.15, -y); o.rotation.y = rumbo; o.scale.setScalar(largo); o.updateMatrix(); m.setMatrixAt(k, o.matrix); });
      m.computeBoundingSphere(); m.receiveShadow = true; m.userData.sharedGeo = true; m.name = "decorado-barcos";
    }
    yield;
  }
  // ---- mar, puertos, lagos y ríos: lámina de agua a su cota real (solo en circuitos que tienen agua en el entorno)
  if (T.env && T.env.hasWater) {
    const en = T.env.en, NE = en.n, md = new Uint8Array(NE * NE * 4), wm0 = T.env.wMask;
    if (wm0) {
      // suavizado de 1 celda sobre la máscara booleana para dar una orilla orgánica y turquesa
      for (let j = 0; j < NE; j++) for (let i = 0; i < NE; i++) {
        let s = 0, cnt = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const jj = j + dj, ii = i + di;
          if (jj >= 0 && jj < NE && ii >= 0 && ii < NE) { s += wm0[jj * NE + ii]; cnt++; }
        }
        const k = j * NE + i, val = wm0[k] ? 0.55 + 0.45 * (s / cnt) : 0.45 * (s / cnt);
        md[k * 4] = clamp(val, 0, 1) * 255; md[k * 4 + 3] = 255;
      }
    } else {
      for (let k = 0; k < NE * NE; k++) { md[k * 4] = clamp((1.6 - en.h[k]) / 2, 0, 1) * 255; md[k * 4 + 3] = 255; }
    }
    yield;
    const mt = new THREE.DataTexture(md, NE, NE, THREE.RGBAFormat); mt.magFilter = mt.minFilter = THREE.LinearFilter; mt.needsUpdate = true;
    const wm = matAgua(mt);
    // Acotar el plano de agua al bounding box real con agua en T.env para evitar discard masivos por fragmento
    let minI = NE, maxI = -1, minJ = NE, maxJ = -1;
    for (let j = 0; j < NE; j++) for (let i = 0; i < NE; i++) {
      if (md[(j * NE + i) * 4] >= 120) {
        if (i < minI) minI = i; if (i > maxI) maxI = i;
        if (j < minJ) minJ = j; if (j > maxJ) maxJ = j;
      }
    }
    let waterGeo;
    if (maxI >= minI && maxJ >= minJ) {
      const pad = en.paso * 2;
      const x0 = en.x0 + minI * en.paso - T.cx - pad, x1 = en.x0 + maxI * en.paso - T.cx + pad;
      const z0 = -(en.y0 + maxJ * en.paso - T.cy) - pad, z1 = -(en.y0 + minJ * en.paso - T.cy) + pad;
      waterGeo = new THREE.PlaneGeometry(Math.max(20, x1 - x0), Math.max(20, z1 - z0)).rotateX(-Math.PI / 2).translate((x0 + x1) * 0.5, T.env.sea + 0.2, (z0 + z1) * 0.5);
    } else {
      waterGeo = new THREE.PlaneGeometry(E * 7, E * 7).rotateX(-Math.PI / 2).translate(0, T.env.sea + 0.2, 0);
    }
    const water = add(new THREE.Mesh(waterGeo, wm));
    water.frustumCulled = true; water.receiveShadow = true; water.renderOrder = 0;
    // Puerto medido: su lámina de agua, los muelles, los pantalanes y el borde de la calle hasta el agua.
    const pto = T.env.puerto;
    if (pto) {
      const lleno = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1); lleno.needsUpdate = true;
      const forma = new THREE.Shape(pto.agua.map(([x, z]) => new THREE.Vector2(x, -z)));
      const lamina = add(new THREE.Mesh(new THREE.ShapeGeometry(forma).rotateX(-Math.PI / 2).translate(0, T.env.sea + 0.24, 0), matAgua(lleno)));
      lamina.receiveShadow = true; lamina.name = "darsena";
      const g = muelles(pto, T.env.sea + 1.2, T.env.sea, (x, z) => T.env.abs(x, z) <= 0.6);
      for (const p of pto.pantalanes) for (let i = 0; i < p.length; i++) {
        const [x0, z0] = p[i], [x1, z1] = p[(i + 1) % p.length], y = T.env.sea + 0.9;
        g.cuadro([x0, y, z0], [x1, y, z1], [x1, T.env.sea - 1, z1], [x0, T.env.sea - 1, z0]);
      }
      for (const p of pto.pantalanes) for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(p.map(([x, z]) => new THREE.Vector2(x, z)), []))
        g.pos.push(...[a, b, c].flatMap((k) => [p[k][0], T.env.sea + 0.9, p[k][1]]));
      // de la defensa al agua, a la altura de la calle
      if (tramos.length) for (const sg of [1, -1]) {
        let antes = null;
        for (let s = 0; s <= T.L; s += 4) {
          const q = sample(s, mkS()), d0 = distanciaDefensa(tramos, q, sg);
          let fila = null;
          if (d0 < 30) for (let l = d0; l < d0 + 34; l += 1) if (pto.hayAgua(q.x + q.rx * sg * l, q.z + q.rz * sg * l)) {
            const a = d0 + 0.35, b = Math.max(a + 0.3, l - 0.4), y = q.y - 0.04;
            fila = [[q.x + q.rx * sg * a, y, q.z + q.rz * sg * a], [q.x + q.rx * sg * b, y, q.z + q.rz * sg * b]];
            if (cruzaPista(T, s, [fila[0][0], fila[0][2]], [fila[1][0], fila[1][2]])) fila = null;
            break;
          }
          if (fila && antes) {
            g.cuadro(antes[0], fila[0], fila[1], antes[1]);
            const abajo = (v) => [v[0], T.env.sea - 1.5, v[2]];
            g.cuadro(antes[1], fila[1], abajo(fila[1]), abajo(antes[1]));
          }
          antes = fila;
        }
      }
      yield;
      const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(g.pos, 3)); geo.computeVertexNormals();
      const m = add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x74736f, roughness: 0.95, side: THREE.DoubleSide })));
      m.receiveShadow = true; m.name = "muelles";
      if (pto.piscina) { // playa blanca y agua turquesa, a ras de la explanada
        const [cx, cz] = [0, 1].map((k) => pto.piscina.reduce((s, p) => s + p[k], 0) / pto.piscina.length), y = Math.max(terrH(cx, cz) + 0.85, T.H[Math.floor(2650 / T.ds) % T.n]) + 0.06;
        const placa = (k, alto, mat) => { const f = new THREE.Shape(pto.piscina.map(([x, z]) => new THREE.Vector2(cx + (x - cx) * k, -(cz + (z - cz) * k)))); const q = add(new THREE.Mesh(new THREE.ShapeGeometry(f).rotateX(-Math.PI / 2).translate(0, alto, 0), mat)); q.receiveShadow = true; };
        placa(1.28, y, new THREE.MeshStandardMaterial({ color: 0xd9d4c8, roughness: 0.9 })); placa(1, y + 0.03, new THREE.MeshStandardMaterial({ color: 0x1fa3c4, roughness: 0.15 }));
      }
    }
    // barcos amarrados cerca de la orilla (solo en puertos deportivos como Mónaco, Singapur y Yas Marina)
    const boats = [], rB = (() => { let q = 999 + n; return () => ((q = (q * 1664525 + 1013904223) >>> 0) / 4294967296); })();
    const isLand = (idx) => (wm0 ? !wm0[idx] : en.h[idx] > 1);
    const shore = (i, j) => { for (let a = -3; a <= 3; a++) for (let b2 = -3; b2 <= 3; b2++) { const ii = i + a, jj = j + b2; if (ii >= 0 && jj >= 0 && ii < NE && jj < NE && isLand(jj * NE + ii)) return true; } return false; };
    if (vis.yachts) for (let j = 0; j < NE; j++) for (let i = 0; i < NE; i++) {
      const idx = j * NE + i;
      if ((wm0 ? !wm0[idx] : en.h[idx] > 0) || !shore(i, j)) continue;
      for (let k = 0; k < 2; k++) {
        if (rB() < 0.55) continue;
        const gx = en.x0 + (i + rB() - 0.5) * en.paso, gy = en.y0 + (j + rB() - 0.5) * en.paso, x = gx - T.cx, z = -(gy - T.cy);
        const dd = trackDist(x, z);
        if (dd < T.SH * T.Wov + 25 || dd > 420 || !T.env.wet(x, z) || pto?.cercaAgua(x, z, 40)) continue;
        boats.push([x, z, 12 + rB() * rB() * 45, rB() * Math.PI * 2, rB()]);
      }
    }
    if (pto && vis.yachts) for (const [x, z, L, a] of pto.barcos) boats.push([x, z, L, a, rB()]);
    // los grandes del puerto medido, con su propia malla: de cerca y de lejos es la misma
    const grandes = pto && vis.yachts ? boats.filter((b) => b[2] >= YATE_GRANDE) : [];
    if (grandes.length) {
      for (let k = boats.length - 1; k >= 0; k--) if (boats[k][2] >= YATE_GRANDE) boats.splice(k, 1);
      const mg = add(new THREE.InstancedMesh(YATE_GEO, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32 }), grandes.length));
      const o = new THREE.Object3D();
      grandes.forEach(([x, z, L, a], k) => { o.position.set(x, T.env.sea + 0.2, z); o.rotation.y = a; o.scale.setScalar(L); o.updateMatrix(); mg.setMatrixAt(k, o.matrix); });
      mg.computeBoundingSphere(); mg.castShadow = true; mg.receiveShadow = true; mg.userData.sharedGeo = true; mg.name = "yates grandes";
    }
    if (boats.length) {
      const boatFallbackMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 });
      const bm = add(new THREE.InstancedMesh(BOAT_GEO, boatFallbackMat, boats.length));
      bm.userData.sharedGeo = true;
      const qq = new THREE.Quaternion(), vv = new THREE.Vector3(), sc3 = new THREE.Vector3(), yAx = new THREE.Vector3(0, 1, 0);
      const mb = new THREE.Matrix4();
      boats.forEach(([x, z, L, a], k) => { bm.setMatrixAt(k, mb.compose(vv.set(x, T.env.sea + 0.1, z), qq.setFromAxisAngle(yAx, a), sc3.set(L, L, L))); });
      bm.castShadow = true; bm.frustumCulled = false;
      bm.name = "yates";
      bm.userData.barcos = boats;
      boatMeshRef = bm;
    }
  }

  yield;
  // ---- Pre-cálculo de posiciones de hitos icónicos (para que el arbolado y las manzanas urbanas respeten su claro)
  const lmSpecs = (LANDMARKS[track.id] || []).filter((h) => !h.soloFondo);
  const lmClear = []; // [x, z, radio] para que ni árboles ni manzanas urbanas atraviesen los hitos
  const lmPlaced = [];
  /**
   * Sitio de un monumento de Blender: su huella (la elipse de su caja, girada para mirar a la pista) no puede caer en
   * la pista ni en su escapatoria (la más ancha de los dos lados del punto más cercano), ni en el agua, ni encima de
   * otro monumento. Se busca el sitio libre más cercano al previsto, hasta 220 m alrededor; si no hay ninguno, se
   * queda en su sitio y se encoge hasta que quepa (como mucho a la mitad). Devuelve el sitio, la escala y el radio.
   */
  const sitioHito = (kh, spec, lx, lz, px, pz) => {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const L of kh.lv) for (let i = 0; i < L.P.length; i += 3) { x0 = Math.min(x0, L.P[i]); x1 = Math.max(x1, L.P[i]); z0 = Math.min(z0, L.P[i + 2]); z1 = Math.max(z1, L.P[i + 2]); }
    const sc0 = spec.height / (kh.datos?.alto || kh.H);
    const libre = (k, ox, oz) => {
      const rot = Math.atan2(px - ox, pz - oz);
      for (const [cx, cz, cr] of lmClear) if ((cx - ox) ** 2 + (cz - oz) ** 2 < (cr + 10) ** 2) return false;
      for (let a = 0; a < 16; a++) {
        const t = (a / 16) * Math.PI * 2, ex = ((x0 + x1) / 2 + Math.cos(t) * (x1 - x0) / 2) * k, ez = ((z0 + z1) / 2 + Math.sin(t) * (z1 - z0) / 2) * k;
        const wx = ox + ex * Math.cos(rot) + ez * Math.sin(rot), wz = oz - ex * Math.sin(rot) + ez * Math.cos(rot);
        const td = trackDist(wx, wz);
        if (td < T.SH * W_REAL * T.wr[tdNear] + Math.max(wallOutP(tdNear), wallOutO(tdNear)) + 6) return false;
        if (T.env?.wet?.(wx, wz)) return false;
      }
      return true;
    };
    const rad = (k) => Math.hypot(Math.max(-x0, x1), Math.max(-z0, z1)) * k;
    if (libre(sc0, lx, lz)) return { lx, lz, sc: sc0, rad: rad(sc0) };
    for (let r = 15; !spec.gameXY && r <= 220; r += 15) { // los que tienen su sitio real (gameXY) no se mueven
      for (let a = 0; a < 16; a++) {
        const t = (a / 16) * Math.PI * 2, ox = lx + Math.cos(t) * r, oz = lz + Math.sin(t) * r;
        if (libre(sc0, ox, oz)) return { lx: ox, lz: oz, sc: sc0, rad: rad(sc0) };
      }
    }
    let sc = sc0;
    for (let i = 0; i < 7 && !libre(sc, lx, lz); i++) sc *= 0.9;
    return { lx, lz, sc, rad: rad(sc) };
  };
  /** ¿Algún punto de esta geometría, puesta ahí y girada, cae entre los muros de la pista? */
  const pisaPista = (geo, ox, oz, rot) => {
    const p = geo.attributes.position, c = Math.cos(rot), s = Math.sin(rot);
    geo.computeBoundingBox();
    const b = geo.boundingBox;
    // las vigas y los lados también cuentan: la caja de la planta, a cuadros de 6 m
    const nx = Math.max(1, Math.ceil((b.max.x - b.min.x) / 6)), nz = Math.max(1, Math.ceil((b.max.z - b.min.z) / 6));
    if (!p.count) return false;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const x = b.min.x + ((b.max.x - b.min.x) * i) / nx, z = b.min.z + ((b.max.z - b.min.z) * j) / nz;
      const td = trackDist(ox + x * c + z * s, oz - x * s + z * c);
      if (td < T.SH * W_REAL * T.wr[tdNear] + Math.max(wallOutP(tdNear), wallOutO(tdNear))) return true;
    }
    return false;
  };
  if (lmSpecs.length) {
    const lmTmp = mkS(), safeTrack = T.SH * T.Wov + 24;
    for (const spec of lmSpecs) {
      const s = mod(spec.sFrac * T.L, T.L);
      sample(s, lmTmp);
      let lx = 0, lz = 0;
      if (spec.gameXY) {
        lx = spec.gameXY[0] - T.cx;
        lz = -(spec.gameXY[1] - T.cy);
      } else if (spec.infield) {
        // Busca el punto más despejado del prado interior cerca del centroide del circuito
        let bestD = -1;
        for (let gx = -180; gx <= 180; gx += 30) for (let gz = -180; gz <= 180; gz += 30) {
          const td = trackDist(gx, gz);
          if (td > bestD) { bestD = td; lx = gx; lz = gz; }
        }
      } else {
        const safeLoc = spec.closeTrack ? T.SH * W_REAL + 16 : safeTrack;
        let d = Math.max(spec.dist, safeLoc + 4), sg = spec.side;
        for (let attempt = 0; attempt < 6; attempt++) {
          lx = lmTmp.x + lmTmp.rx * sg * d;
          lz = lmTmp.z + lmTmp.rz * sg * d;
          if (trackDist(lx, lz) >= safeLoc) break;
          if (attempt === 2) { sg = -sg; d = Math.max(spec.dist, safeLoc + 6); } else d += 26;
        }
      }
      // monumento de Blender (bloque 6): con su huella real, el sitio libre más cercano (y, si no hay, más pequeño)
      const kh = HITO_TPL.get(`${track.id}_${spec.id}`);
      let sc = null, rad = 0;
      if (kh) ({ lx, lz, sc, rad } = sitioHito(kh, spec, lx, lz, lmTmp.x, lmTmp.z));
      const gy = terrH(lx, lz);
      const yaw = spec.gameXY ? (spec.rot ?? 0) : (Math.atan2(-lmTmp.tz, lmTmp.tx) + (spec.rot ?? 0));
      const clr = kh ? Math.max(30, rad) : Math.max(30, spec.height * 0.85);
      lmClear.push([lx, lz, clr]);
      lmPlaced.push({ spec, lx, lz, gy, yaw, px: lmTmp.x, pz: lmTmp.z, sc });
    }
  }
  // Áreas ocupadas por gradas reales de OSM (solo si hay >= 2 gradas mapeadas; si no, conserva las procedurales)
  // Las rectas medidas en la foto (vis.straightStands) van con ellas; el último dato es hacia dónde suben los asientos.
  const osmGradas = (() => {
    const cerca = (gx, gy) => { let k = 0, m = 1e12; for (let i = 0; i < n; i++) { const d = (T.X[i] + T.cx - gx) ** 2 + (T.cy - T.Z[i] - gy) ** 2; if (d < m) { m = d; k = i; } } return k; };
    const sobra = ([gx, gy]) => {
      const i = cerca(gx, gy), j = (i + 1) % n, sg = (gx - T.cx - T.X[i]) * (T.Z[i] - T.Z[j]) - (T.cy - gy - T.Z[i]) * (T.X[i] - T.X[j]) >= 0 ? 1 : -1;
      return vis.noStandZones.some(([a, b, l]) => (l === 0 || l === sg) && mod(i * T.ds - a, T.L) <= mod(b - a, T.L));
    };
    const osm = !street && !vis.ignoreOsmGradas && T.env?.gradas?.length >= 2 ? (vis.noStandZones ? T.env.gradas.filter((g) => !sobra(g)) : T.env.gradas) : [];
    const q = mkS(), rectas = (vis.straightStands ?? []).map(({ s, side, offset, length, depth, angle = 0 }) => {
      sample(mod(s, T.L), q);
      const c = Math.cos(angle * Math.PI / 180), e = Math.sin(angle * Math.PI / 180);
      const ax = side * q.rx * c + q.tx * e, az = side * q.rz * c + q.tz * e, l = W_REAL * arrAt(T.wr, s) + offset + depth / 2;
      return [q.x + ax * l + T.cx, T.cy - q.z - az * l, length, depth, Math.atan2(ax, az), "", [ax, az]];
    });
    return osm.length || rectas.length ? [...osm, ...rectas] : null;
  })();
  const gradaClear = osmGradas ? osmGradas.map(([gx, gy, gl, gd]) => [gx - T.cx, -(gy - T.cy), Math.max(gl, gd) * 0.52 + 12]) : [];
  // Huellas de los edificios reales de Overture («edificios» de env-tracks): celdas de 6 m que ocupan, para que el
  // arbolado no salga de dentro de un edificio. [x, y, ancho, fondo, alto, ángulo] en el plano 2D del mapa (Z = -Y).
  const realBld = T.env?.buildings?.length ? T.env.buildings : null;
  const bldCells = new Set(), BC = 6;
  if (realBld) for (const [gx, gy, w, d, , ang] of realBld) {
    const x = gx - T.cx, z = -(gy - T.cy), ux = Math.cos(ang), uz = -Math.sin(ang), r = Math.hypot(w, d) / 2 + 2;
    for (let a = Math.floor((x - r) / BC); a <= Math.floor((x + r) / BC); a++) for (let b2 = Math.floor((z - r) / BC); b2 <= Math.floor((z + r) / BC); b2++) {
      const px = (a + 0.5) * BC - x, pz = (b2 + 0.5) * BC - z;
      if (Math.abs(px * ux + pz * uz) <= w / 2 + 2 && Math.abs(-px * uz + pz * ux) <= d / 2 + 2) bldCells.add((a + 16384) * 32768 + (b2 + 16384));
    }
  }
  const inRealBld = (x, z) => bldCells.size > 0 && bldCells.has((Math.floor(x / BC) + 16384) * 32768 + (Math.floor(z / BC) + 16384));

  yield;
  // ---- arbolado (malla integrada al instante; los .glb por bioma la sustituyen en cuanto llegan)
  const rnd = (() => { let s = 12345 + T.n; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();
  const denseForest = !street && !bio.arid && q >= 2;
  const maxT = street ? Math.min(450, bio.maxT) : denseForest ? Math.round(bio.maxT * 2.35) : bio.maxT;
  const innerTarget = denseForest ? Math.round(maxT * 0.68) : 0;
  const useOsmForest = !street && !!T.env?.hasForest;
  for (let tries = 0; tries < 36000 && trees.length < maxT; tries++) {
    if (tries % 128 === 0) yield;
    const innerPass = trees.length < innerTarget;
    const span = innerPass ? E * 0.92 : E * 1.25;
    const x = (rnd() * 2 - 1) * span, z = (rnd() * 2 - 1) * span;
    if (street) {
      if (park(x, z) < 0.6) continue;
    } else if (useOsmForest) {
      // Máscara real de bosques de OpenStreetMap: coníferas densas donde hay bosque real y praderas despejadas donde hay pradera
      const fv = T.env.forest(x, z);
      if (fv < 0.35 && !(fv > 0.14 && rnd() < 0.08)) continue;
    } else if (innerPass) {
      // masas forestales densas y orgánicas rodeando la pista y colinas cercanas
      const cl = vnoise(x / (E * 0.085) + 31, z / (E * 0.085) + 17);
      if (cl < 0.43) continue;
    } else {
      if (vnoise(x / (E * 0.12) + 31, z / (E * 0.12) + 17) < 0.48) continue;
    }
    const minDist = street ? T.SH * T.Wov + 40 : (denseForest ? T.Wov * 2.7 + 34 : T.Wov * 3.4 + 45);
    if ((T.env && T.env.wet(x, z)) || trackDist(x, z) < minDist) continue;
    if (lmClear.some(([lx, lz, lr]) => (x - lx) ** 2 + (z - lz) ** 2 < (lr + 12) ** 2)) continue;
    if (gradaClear.some(([gx, gz, gr]) => (x - gx) ** 2 + (z - gz) ** 2 < gr * gr)) continue;
    if (inRealBld(x, z)) continue;
    if (realPit && realPit.dist(x, z) < 16) continue;
    const sz = street || bio.arid ? (0.75 + rnd() * 0.7) : (0.95 + rnd() * 0.95);
    // [x, y, z, escala, mezclaTinte, rotY, especieRnd, visibleEnAerea]
    trees.push([x, terrH(x, z) - 1.2, z, sz, rnd(), rnd() * Math.PI * 2, rnd(), 1]);
  }
  const c2 = new THREE.Color(bio.treeB);
  const tPos = new THREE.Vector3(), tQuat = new THREE.Quaternion(), tScl = new THREE.Vector3(), yUp = new THREE.Vector3(0, 1, 0);

  inicioObjetos=all.length;
  yield;
  // ---- focos (solo de noche)
  const nP = Math.floor(T.L / 130);
  lamps = add(new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff1c9).multiplyScalar(4), fog: false }), nP));
  poles = add(new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x30353c, roughness: 0.6, metalness: 0.5 }), nP));
  for (let k = 0; k < nP; k++) {
    const s = k * 130, i = Math.floor(s / T.ds);
    sample(s, tmp);
    const wpLamp = wallPos(i, "O");
    const base=-T.PS * (wpLamp.lw * W_REAL * T.wr[i] + wpLamp.lm + wpLamp.thick + 4.5);
    // Si junto a un acceso no hay sitio tras la defensa, se busca un poco antes o después; si tampoco, no hay poste.
    let lat = null;
    for (const d of [0, 6, -6, 12, -12, 24, -24, 36, -36]) if ((lat = trasDefensa(mod(s + d, T.L), base, .65)) !== null) {
      sample(mod(s + d, T.L), tmp);
      if (!huecoCalle?.cerca(tmp.x + tmp.rx * lat, tmp.z + tmp.rz * lat, 0.4)) break;
      lat = null;
    }
    if (lat === null) continue;
    const x = tmp.x + tmp.rx * lat, z = tmp.z + tmp.rz * lat;
    m4.makeScale(1.6, 0.6, 1.6).setPosition(x, tmp.y + 16, z); lamps.setMatrixAt(lampPos.length, m4);
    m4.makeScale(0.35, 16, 0.35).setPosition(x, tmp.y, z); poles.setMatrixAt(lampPos.length, m4);
    lampPos.push({ x, y: tmp.y + 16, z });
  }
  lamps.count = poles.count = lampPos.length;
  lamps.frustumCulled = poles.frustumCulled = false;
  const hc = document.createElement("canvas"); hc.width = hc.height = 64;
  { const g = hc.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,244,214,1)"); gr.addColorStop(0.25, "rgba(255,236,190,.45)"); gr.addColorStop(1, "rgba(255,230,170,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  const hpos = Float32Array.from(lampPos.flatMap((l) => [l.x, l.y, l.z]));
  const hg = new THREE.BufferGeometry(); hg.setAttribute("position", new THREE.BufferAttribute(hpos, 3));
  halos = add(new THREE.Points(hg, new THREE.PointsMaterial({ map: srgb(new THREE.CanvasTexture(hc)), size: 26, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
  halos.frustumCulled = false; halos.renderOrder = 15;

  yield;
  // ---- carteles de frenada (150, 100, 50), puestos de comisarios, pórtico de salida y tribunas
  const place = (s, lat, y, sx, sy, sz) => {
    sample(s, tmp);
    m4.set(tmp.tx * sx, 0, tmp.rx * sz, tmp.x + tmp.rx * lat,
      0, sy, 0, tmp.y + y,
      tmp.tz * sx, 0, tmp.rz * sz, tmp.z + tmp.rz * lat,
      0, 0, 0, 1);
    return m4;
  };
  const numTex = (txt) => {
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 176; const g = cv.getContext("2d");
    g.fillStyle = "#f7f8fa"; g.fillRect(0, 0, 256, 176);
    g.fillStyle = "#111419"; g.fillRect(0, 0, 256, 22);
    g.fillStyle = "#d41b22"; g.fillRect(0, 152, 256, 24);
    g.strokeStyle = "#111419"; g.lineWidth = 10; g.strokeRect(5, 5, 246, 166);
    g.fillStyle = "#0e1014"; g.font = "900 104px 'Titillium Web', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(txt, 128, 90);
    const tex = srgb(new THREE.CanvasTexture(cv));
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return tex;
  };
  // Carteles 150 / 100 / 50 pegados al borde exterior de la frenada (muy legibles desde T-Cam)
  const brakeGeo = new THREE.BoxGeometry(0.14, 1, 1).translate(0, 0.5, 0);
  envResDispose.push(brakeGeo);
  // soporte de Blender (PLAN-BLENDER.md, bloque 4a): marco, patas y riostras, con la misma matriz que cada cartel
  const kBrk = KIT_TPL.get("pista/cartel_frenada"), brkM = [];
  [150, 100, 50].forEach((d) => {
    const tex = numTex(String(d));
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.14, roughness: 0.48 });
    const bm = add(new THREE.InstancedMesh(brakeGeo, mat, brakes.length));
    bm.userData.sharedGeo = true;
    bm.name="Frenada "+d;
    let puestos = 0;
    brakes.forEach((bi, k) => {
      const s = mod(bi * T.ds - d - 28, T.L), i2 = Math.min(n - 1, Math.floor(s / T.ds));
      // Lado exterior a la curva siguiente (salvo si coincide con pit-lane, donde pasa al lado opuesto)
      let sg = track.curv[bi] > 0 ? 1 : -1;
      if (pitGap(s, sg * T.PS)) sg = -sg;
      const wLoc = W_REAL * T.wr[i2];
      const wpBrk = wallPos(i2, sg === T.PS ? "P" : "O");
      // En urbanos y semiurbanos los carteles cuelgan altos por delante de la valla para no quedar tapados por la malla ni la publicidad
      const by = (street || (track.urban ?? 0) > 0) ? 2.15 : 0.45;
      const base = sg * Math.max(wLoc + 2.35, wpBrk.lw * wLoc + wpBrk.lm + (by > 1.5 ? wpBrk.thick - 0.12 : wpBrk.thick + 0.25));
      // Priorizar el arcén antes de alejar una referencia de frenada. Si es todo escapatoria, se cuelga de la valla de
      // la primera defensa, por encima de la publicidad; si está lejos, al otro lado; y si no cabe, no se pone.
      let lat = despejar(s,base,1.15,0), alto = by;
      if (lat === null) {
        const q = sample(s, mkS()), libre = (l) => trackDist(q.x + l * q.rx, q.z + l * q.rz) > W_REAL + 1;
        const valla = (g) => { const m = distanciaDefensa(tramos, q, g); return m <= 45 && libre(g * m) ? g * (m + 0.2) : null; };
        lat = valla(sg);
        if (lat !== null) alto = 2.35;
        else if (!pitGap(s, -sg * T.PS)) {
          lat = despejar(s,-sg*(wLoc+2.35),1.15,0);
          if (lat === null && (lat = valla(-sg)) !== null) alto = 2.35;
        }
        if (lat === null) return;
      }
      bm.setMatrixAt(puestos++, place(s, lat, alto, 1, 1.22, 1.68));
      if (alto === by) brkM.push(m4.clone()); // en la valla no lleva patas
    });
    bm.count = puestos;
    bm.frustumCulled = false;
    bm.castShadow = true;
    brakeBoards.push(bm);
  });
  if (kBrk && brkM.length) {
    const fg = kitGeo(kBrk); envResDispose.push(fg);
    const fm = add(new THREE.InstancedMesh(fg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide }), brkM.length));
    brkM.forEach((mm, k) => fm.setMatrixAt(k, mm));
    fm.frustumCulled = false; fm.castShadow = true; fm.name = "soportes_frenada";
    brakeBoards.push(fm);
  }
  // pórtico de salida con el semáforo: el de Blender (bloque 4a) estirado al ancho de la pista sin tocar los pilares
  // ni las luces, o el de cajas si no ha llegado
  porticoSalida: {
    // vis.porticoSalida: dónde está en la foto. Los apoyos medidos solo valen sobre los bordes y boxes de los tramos.
    const foto = vis.porticoSalida, medido = tramos.length && foto?.right !== undefined;
    const minimo = SH * W_REAL + 1.2, sPor = foto?.s ?? track.salida + 6, q = sample(sPor, mkS());
    // Reservar el carril completo (2,25 m por lado), más la base y el muestreo de la calle.
    const medio = medido ? (foto.right + foto.left) / 2 : 0, centro = medido ? (foto.right - foto.left) / 2 : 0;
    const apoyos = medido ? [medio, -medio] : apoyosSalida(minimo, d => despejar(sPor, d, .75, 0) !== null &&
      !huecoCalle?.cerca(q.x + d * q.rx, q.z + d * q.rz, 2.15));
    if (!apoyos.length) { startL = null; break porticoSalida; }
    const half = Math.abs(apoyos[0]);
    const kPor = apoyos.length === 2 && KIT_TPL.get("pista/portico_salida");
    let pg;
    if (kPor) {
      const d = kPor.datos || {}, h0 = d.h0 ?? 12, zc = d.zc ?? 2.5, ze = h0 - 0.6, k = (half - 0.6 - zc) / (ze - zc);
      pg = kitGeo(kPor, vis.runoff.accent ?? vis.kerbs[0] ?? 0xc81e1e, (z) => {
        const a = Math.abs(z), sz = Math.sign(z);
        return a <= zc ? z : a <= ze ? sz * (zc + (a - zc) * k) : sz * (a + half - h0);
      });
    } else {
      const gg = collect();
      for (const z of apoyos) gg.add(new THREE.BoxGeometry(0.3, 6.8, 0.3).translate(0, 3.4, z), [0.2, 0.22, 0.25]);
      gg.add(new THREE.BoxGeometry(0.5, 0.7, half * 2).translate(0, 6.6, 0), [0.2, 0.22, 0.25]);
      for (let k = -2; k <= 2; k++) gg.add(new THREE.BoxGeometry(0.25, 1.0, 0.5).translate(-0.3, 5.9, k * 0.8), [0.05, 0.05, 0.06]);
      pg = gg.done();
    }
    pg.translate(0, 0, centro);
    const gm = add(new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.4, side: kPor ? THREE.DoubleSide : THREE.FrontSide })));
    gm.name="Pórtico";
    sample(sPor, tmp); gm.matrixAutoUpdate = false;
    gm.matrix.set(tmp.tx, 0, tmp.rx, tmp.x, 0, 1, 0, tmp.y, tmp.tz, 0, tmp.rz, tmp.z, 0, 0, 0, 1); gm.castShadow = true; gm.frustumCulled = false;
    // las cinco luces (dos por caja), mirando a la parrilla
    startL = add(new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 12, 8).scale(0.4, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), 10));
    for (let k = 0; k < 10; k++) { const b = Math.floor(k / 2) - 2; startL.setMatrixAt(k, m4.makeTranslation(-0.44, k % 2 ? 5.68 : 6.12, centro + b * 0.8).premultiply(gm.matrix)); startL.setColorAt(k, col.setRGB(0.04, 0.01, 0.01)); }
    startL.frustumCulled = false; }
  yield;
  // ---- decorado: edificio de boxes con sus garajes, gradas, torres de televisión, puentes de publicidad y, en
  // los circuitos urbanos, calles con edificios. Todo se comprueba contra la pista (a cualquier escala) antes de quedarse.
  const B_OTROS = propBuilder(), B_BOXES = editorMode ? propBuilder() : B_OTROS, B_GRADAS = editorMode ? propBuilder() : B_OTROS;
  let B = B_OTROS;
  const PS = T.PS, laneLen = T.L - track.pit.entry + track.pit.exit;
  const iOf = (s) => Math.min(n - 1, Math.floor(mod(s, T.L) / T.ds));
  const run = (sg, i) => {
    const wp = wallPos(i, sg === PS ? "P" : "O");
    return Math.max(0, (wp.lw - wl) * W_REAL * T.wr[i] + wp.lm + wp.thick - 0.4);
  };
  // lo de siempre decide si cabe; el detalle fino (calidad 2 y 3) solo se queda si tampoco pisa la pista de cerca
  B.etapa("Infraestructura");
  const tryAdd = (fn, margin, near, calle) => {
    const m = B.mark(); fn();
    if (!B.clear(m, margin, near, false) || B.pisaCalle(m, calle)) { B.undo(m); return false; }
    if (!B.clear(m, margin, true, true)) B.dropFine(m);
    return true;
  };
  // Como tryAdd, pero el sitio lo decide lo de siempre (old), para que lo que se coloca después (las casas de la calle,
  // el arbolado) no cambie; luego pone la pieza de Blender (kit) si también cabe y, si no, se queda lo de siempre.
  // Devuelve 0 si no cabe, 1 si se queda lo de siempre y 2 si se queda la pieza de Blender.
  const swapAdd = (old, kit, margin, near) => {
    const m = B.mark();
    if (!tryAdd(old, margin, near)) return 0;
    if (!kit) return 1;
    B.undo(m); kit();
    let r = 2;
    if (!B.clear(m, margin, near, false) || B.pisaCalle(m)) { B.undo(m); old(); r = 1; dObj.viejos++; }
    if (!B.clear(m, margin, true, true)) B.dropFine(m);
    return r;
  };
  // En un tramo reconstruido la pista va siempre a su tamaño y el sitio ya se ha buscado detrás de la defensa: no hay
  // que comprobar las vistas en las que se ensancha, que descartarían lo que está cerca del eje.
  const ponerFijo = (old, kit) => { (kit || old)(); return kit ? 2 : 1; };
  /** Dónde acaba el puente a cada lado (derecha, izquierda), en metros del eje, y en cuáles lleva pilar. */
  const apoyosPuente = (s, wr) => {
    const q = sample(s, mkS()), borde = W_REAL * wr;
    const [d, z] = [1, -1].map((sg) => {
      // Junto a la primera defensa. Si no hay ninguna que apartarse, o en la recta de boxes, donde siempre: pasada la
      // escapatoria o el carril.
      const cerca = sg * (borde + 2.5), lejos = sg * ((T.SH + 0.02) * borde + 1.8 + (sg === PS ? T.rP : T.rO)[iOf(s)]);
      let x = sg === PS && ramp(s) > 0.01 ? null : proteger(s, cerca, 1.4);
      if (x === null || x === cerca) x = proteger(s, lejos, 1.4);
      return x === null || trackDist(q.x + x * q.rx, q.z + x * q.rz) < W_REAL + 1.4 ? Infinity : Math.abs(x);
    });
    return repartirPuente(d, z, borde + 2);
  };
  const busy = [[], []]; // tramos ya ocupados: [0] lado de boxes, [1] el otro
  // los monumentos con plaza (el Casino de Montecarlo) dejan libre su tramo de calle, para que se vean desde la pista
  for (const { spec, lx, lz } of lmPlaced) if (spec.plaza) {
    const s = mod(spec.sFrac * T.L, T.L), q = sample(s, mkS()), sg = (lx - q.x) * q.rx + (lz - q.z) * q.rz > 0 ? 1 : -1;
    busy[sg === PS ? 0 : 1].push([s - 55, s + 55]);
  }
  dObj = (DBG.objs = { tv: [], puente: [], focos: [], comisarios: [], frenada: brakes.map((bi) => mod(bi * T.ds - 128, T.L)), viejos: 0 }); // solo para pruebas: dónde quedó cada objeto de pista
  const kitC = new THREE.Color(), kitSeat = new THREE.Color(), kitEq = new THREE.Color(), kitEq2 = new THREE.Color();
  // Dos triángulos por fila cercana. La v codifica la fila en intervalos de 2 m.
  const publico = (x0, x1, y0, y1, z0, z1, lw, lm, uo, ci) => B.near(() => {
    if (publicoHd) return; // la capa HD coloca personas individuales
    const n = Math.max(1, Math.round(Math.hypot(y1 - y0, z1 - z0) / 0.92));
    for (let fila = 0; fila < n; fila++) {
      const t = (fila + 0.5) / n, y = y0 + t * (y1 - y0), z = z0 + t * (z1 - z0);
      const punto = (x, h) => [x, y + h, z, lw, lm, uo + x, 2 * fila + h];
      B.quad(punto(x0, 0), punto(x1, 0), punto(x1, 1.65), punto(x0, 1.65), 0xffffff, 18, ci);
    }
  });
  /**
   * Pone una pieza del kit en el marco actual del propBuilder, entre x0 y x1 a lo largo de la pista (x0 > x1 la
   * refleja), con fondo D y alto H (escala la de referencia) y el zócalo hasta y = -zoc. seat: color de la grada (y
   * de lo que lleva ACENTO); cell: casilla del RÓTULO_1 (los demás rótulos, las siguientes de 5 en 5); uo: u del
   * público para que siga de un tramo al siguiente; flipU: rótulo del lado derecho. eq: color de EQUIPO (EQUIPO_2
   * es su tono oscuro); la z del frente de la pieza (zf en sus datos; las gradas lo tienen en 0) queda en z = zo.
   */
  const kitPut = (tpl, x0, x1, D, H, zoc, lw, lm, seat, ci, cell, uo, flipU, eq = 0xffffff, zo = 0) => {
    const planosPublico = [];
    const sx = (x1 - x0) / tpl.L, sy = H / tpl.H, sz = D / tpl.D, sy0 = zoc / 2.5, zf = tpl.zf;
    kitSeat.set(seat); kitEq.set(eq); equipo2(eq, kitEq2);
    const X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0];
    for (let li = 0; li < 3; li++) {
      const L = tpl.lv[li];
      if (!L.K.length) continue;
      const put = () => {
        for (let t = 0; t < L.K.length; t++) {
          for (let j = 0; j < 3; j++) {
            const b = t * 9 + j * 3, yp = L.P[b + 1];
            X[j] = x0 + L.P[b] * sx; Y[j] = yp < 0 ? yp * sy0 : yp * sy; Z[j] = (zf - L.P[b + 2]) * sz + zo;
          }
          // normal del triángulo ya colocado, para proyectar los dibujos (en metros) en su plano
          const ax = Y[1] - Y[0], ay = Z[1] - Z[0], bx = Y[2] - Y[0], by = Z[2] - Z[0];
          const ux = X[1] - X[0], vx = X[2] - X[0];
          const nx = ax * by - ay * bx, ny = ay * vx - ux * by, nz = ux * bx - ax * vx, nl = Math.hypot(nx, ny, nz) || 1;
          const kind = L.K[t], pat = kind === 1 ? 1 : kind === 2 ? 4 : L.A[t] || 17; // 17: liso de verdad (ver PROP_FB)
          // Cada plano de público tiene dos triángulos. Solo uno contiene el borde inferior.
          if (kind === 1) {
            const bajo = Math.min(...Y);
            if (Y.filter(y => y === bajo).length === 2) {
              const plano = [bajo, Math.max(...Y), Math.min(...Z), Math.max(...Z)];
              planosPublico.push(plano);
              publico(Math.min(...X), Math.max(...X), ...plano, lw, lm, uo, ci);
            }
          }
          const rot = L.R[t * 3], ry0 = L.R[t * 3 + 1], ry1 = L.R[t * 3 + 2];
          const cl = kind === 2 ? (rot === 1 ? cell : (cell + (rot - 1) * 5) % 16) : ci;
          for (let j = 0; j < 3; j++) {
            let u, w;
            if (kind === 1) { u = uo + X[j]; w = Y[j] / Math.max(0.25, Math.sqrt(Math.max(0, 1 - (ny / nl) ** 2))); }
            else if (kind === 2) {
              const rx0 = L.RX[t * 2], rxSpan = L.RX[t * 2 + 1] - rx0;
              let up;
              if (Math.abs(nx) > Math.abs(nz) || rxSpan < 0.05) {
                const zMin = Math.min(Z[0], Z[1], Z[2]), zMax = Math.max(Z[0], Z[1], Z[2]);
                up = (Z[j] - zMin) / Math.max(0.01, zMax - zMin);
              } else {
                up = (L.P[t * 9 + j * 3] - rx0) / rxSpan;
              }
              u = flipU ? 1 - up : up; w = (L.P[t * 9 + j * 3 + 1] - ry0) / Math.max(0.01, ry1 - ry0);
            }
            else {
              const a = Math.abs(nx / nl), b = Math.abs(ny / nl), c = Math.abs(nz / nl);
              if (b >= a && b >= c) { u = uo + X[j]; w = Z[j]; } else if (c >= a) { u = (pat === 15 && flipU) ? (uo - X[j]) : (uo + X[j]); w = Y[j]; } else { u = Z[j]; w = Y[j]; }
            }
            const col = kind === 1 || kind === 3 ? kitSeat : kind === 4 ? kitEq : kind === 5 ? kitEq2 : kitC.setRGB(L.C[t * 9 + j * 3], L.C[t * 9 + j * 3 + 1], L.C[t * 9 + j * 3 + 2]);
            B.v(X[j], Y[j], Z[j], lw, lm, col, pat, cl, u, w);
          }
        }
      };
      if (li === 0) put(); else if (li === 1) B.near(put); else B.fine(put);
    }
    return planosPublico.sort((a, b) => a[0] - b[0]);
  };
  /**
   * Pone una pieza que cruza la pista (el tablero del puente): su x (de 0 a L) va de la orilla izquierda a la derecha,
   * e0 = [lw, lm] y e1 = [lw, lm] de cada extremo (las anchuras siguen a la pista en cualquier escala); su z va a lo
   * largo de la pista. Necesita B.at(s, 1). reps: cuántas veces se repite cada rótulo a lo ancho; ci: color de ACENTO;
   * RÓTULO_1 es la cara que ven los coches que llegan (−z) y RÓTULO_2 la otra, con el texto del revés.
   * o: { sx (escala a lo largo), sy (escala del alto), xo (desplazamiento a lo largo), flip (gira la pieza: su −z
   * queda hacia +x, para las bocas y los estribos del final) }.
   */
  const kitSpan = (tpl, e0, e1, ci, cell, reps = 1, o = {}) => {
    const sx = o.sx ?? 1, sy = o.sy ?? 1, xo = o.xo ?? 0, fz = o.flip ? -1 : 1;
    kitSeat.set(ci);
    for (let li = 0; li < 3; li++) {
      const L = tpl.lv[li];
      if (!L.K.length) continue;
      const put = () => {
        for (let t = 0; t < L.K.length; t++) {
          const kind = L.K[t], pat = kind === 2 ? 4 : L.A[t] || 17, rot = L.R[t * 3], ry0 = L.R[t * 3 + 1], ry1 = L.R[t * 3 + 2];
          const cl = kind === 2 ? (cell + (rot - 1) * 5) % 16 : 0, rx0 = L.RX[t * 2], rx1 = L.RX[t * 2 + 1];
          for (let j = 0; j < 3; j++) {
            const b = t * 9 + j * 3, px = L.P[b], py = L.P[b + 1], pz = L.P[b + 2], f = px / tpl.L;
            let u, w;
            if (kind === 2) { const up = (px - rx0) / Math.max(0.01, rx1 - rx0); u = ((rot === 2) !== !!o.flip ? 1 - up : up) * reps; w = (py - ry0) / Math.max(0.01, ry1 - ry0); }
            else { u = px; w = py * sy; }
            const col = kind === 3 ? kitSeat : kitC.setRGB(L.C[b], L.C[b + 1], L.C[b + 2]);
            B.v(xo + fz * pz * sx, py * sy, 0, e0[0] + (e1[0] - e0[0]) * f, e0[1] + (e1[1] - e0[1]) * f, col, pat, cl, u, w);
          }
        }
      };
      if (li === 0) put(); else if (li === 1) B.near(put); else B.fine(put);
    }
  };
  const KE = (k) => KIT_TPL.get(`especiales/${k}`);
  yield;
  // ---- Estructuras especiales del trazado: túnel de Mónaco (bocas arquitectónicas, pilares al mar y luz cálida) y puente en «8» de Suzuka
  const oscurece = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();
  for (const tun of tuneles(vis)) {
    const hT = tun.height ?? 6.4, openS = tun.openSide ?? -1;
    busy[0].push([tun.s0 - 18, tun.s1 + 18]);
    busy[1].push([tun.s0 - 18, tun.s1 + 18]);
    const nSeg = Math.max(12, Math.round((tun.s1 - tun.s0) / 10)), segL = (tun.s1 - tun.s0) / nSeg;
    const lwWall = T.SH - 0.02, lwRoof = T.SH + 0.08;
    const Q = (x, y, z, lw, u, v) => [x, y, z, lw, 0, u, v];
    // de Blender (bloque 5): galería del lado del mar, muro de la ladera, techo con el paseo y las dos bocas
    // Con tramos, las paredes se abren hasta dejar 75 cm detrás de la línea medida; el techo va con ellas.
    const abre = (s, sg) => !tramos.length ? 0 : Math.max(0, ...[-segL / 2, 0, segL / 2].map((d) =>
      sg * arrAt(T.bordes[sg > 0 ? 1 : 0], s + d) + 0.75 - lwWall * W_REAL * arrAt(T.wr, s + d)));
    const kG = KE("tunel_galeria"), kM = KE("tunel_muro"), kT = KE("tunel_techo"), kB = KE("tunel_boca"), sh = hT / 6.4;
    for (let k = 0; kG && kM && kT && kB && k < nSeg; k++) {
      const sc = tun.s0 + (k + 0.5) * segL, x0 = -segL / 2 - 0.35, x1 = segL / 2 + 0.35, uo = k * segL;
      const techo = [[-lwRoof, -abre(sc, -1)], [lwRoof, abre(sc, 1)]];
      for (const sg of [-1, 1]) {
        const t = sg === openS ? kG : kM;
        B.at(sc, sg); kitPut(t, 0, x1 - x0, t.D, t.H * sh, 2.5, lwWall, abre(sc, sg), 0xffffff, 0, 0, uo, sg > 0);
        // paño liso teñido por las luces del techo, hasta la altura de los ojos y otro más tenue arriba
        if (tun.color !== undefined) for (const [y0, y1, c] of [[0.05, 1.3, tun.color], [1.3, 3.1, oscurece(tun.color, 0.62)]]) {
          const lm = abre(sc, sg), z = -0.9;
          B.quad([x0, y0, z, lwWall, lm, 0, 0], [x1, y0, z, lwWall, lm, 1, 0], [x1, y1, z, lwWall, lm, 1, 1], [x0, y1, z, lwWall, lm, 0, 1], c, 17, 0);
        }
      }
      B.at(sc, 1);
      kitSpan(kT, ...techo, 0xffffff, 0, 1, { sx: (x1 - x0) / kT.D, sy: sh });
      if (k === 0) kitSpan(kB, ...techo, 0xffffff, 0, 2, { sy: sh, xo: x0 });
      if (k === nSeg - 1) kitSpan(kB, ...techo, 0xffffff, 1, 2, { sy: sh, xo: x1, flip: true });
    }
    for (let k = 0; !(kG && kM && kT && kB) && k < nSeg; k++) {
      const sc = tun.s0 + (k + 0.5) * segL, x0 = -segL / 2 - 0.35, x1 = segL / 2 + 0.35, uo = k * segL;
      B.at(sc, 1);
      for (const sg of [-1, 1]) {
        if (sg === openS) {
          // galería abierta hacia el mar con murete escalonado, pilares de piedra caliza bien definidos y cornisa superior
          B.box(x0, x1, -1.5, 1.38, -0.58, 0.58, lwWall * sg, 0, 0xd4d0c6, { front: [9, 0], top: [9, 0] }, uo);
          B.box(x0, x1, 1.38, 1.56, -0.64, 0.64, lwWall * sg, 0, 0xe4dccb, { front: [9, 0], top: [9, 0] }, uo);
          B.box(x0, x1, hT - 1.12, hT + 1.18, -0.72, 0.72, lwWall * sg, 0, 0xe0d6c4, { front: [9, 0], top: [9, 0] }, uo);
          B.box(-0.92, 0.92, 1.45, hT - 1.0, -0.74, 0.74, lwWall * sg, 0, 0xe5dcc9, { front: [9, 0], top: [9, 0] }, uo);
          B.near(() => B.box(-1.08, 1.08, hT - 1.45, hT - 1.0, -0.82, 0.82, lwWall * sg, 0, 0xd8ceb9, { front: [9, 0] }, uo));
        } else {
          // pared interior de la ladera: hormigón oscuro arriba + zócalo claro reflectante abajo + costillas cada tramo
          B.box(x0, x1, -1.5, 1.8, -0.55, 0.75, lwWall * sg, 0, 0x86837c, { front: [9, 0], top: [9, 0] }, uo);
          B.box(x0, x1, 1.8, hT + 1.18, -0.55, 0.75, lwWall * sg, 0, 0x454950, { front: [9, 0], top: [9, 0] }, uo);
          B.near(() => {
            B.box(-0.48, 0.48, 0, hT, -0.92, -0.45, lwWall * sg, 0, 0x5d626a, { front: [9, 0] }, uo);
            // franja reflectante cálida a media altura para guiar la trazada en el interior
            B.quad(Q(x0, 1.68, -0.62 * sg, lwWall * sg, 0, 0), Q(x1, 1.68, -0.62 * sg, lwWall * sg, 1, 0), Q(x1, 1.92, -0.62 * sg, lwWall * sg, 1, 1), Q(x0, 1.92, -0.62 * sg, lwWall * sg, 0, 1), 0xffd28a, 10, 0);
          });
        }
      }
      // techo oscuro del túnel + paseo mediterráneo superior
      B.quad(Q(x0, hT, 0, -lwRoof, uo, 0), Q(x1, hT, 0, -lwRoof, uo + segL, 0), Q(x1, hT, 0, lwRoof, uo + segL, 12), Q(x0, hT, 0, lwRoof, uo, 12), 0x1d2026, 9, 0);
      B.quad(Q(x0, hT + 1.18, 0, -lwRoof, uo, 0), Q(x1, hT + 1.18, 0, -lwRoof, uo + segL, 0), Q(x1, hT + 1.18, 0, lwRoof, uo + segL, 12), Q(x0, hT + 1.18, 0, lwRoof, uo, 12), 0xdfd3bc, 9, 0);
      // pretiles del paseo superior
      B.box(x0, x1, hT + 1.18, hT + 2.15, -0.38, 0.38, -lwRoof, 0, 0xe8dec9, { front: [9, 0], top: [9, 0] }, uo);
      B.box(x0, x1, hT + 1.18, hT + 2.15, -0.38, 0.38, lwRoof, 0, 0xe8dec9, { front: [9, 0], top: [9, 0] }, uo);
      // doble fila continua de luminarias cálidas de sodio/ámbar en el techo del túnel
      for (const lx of [-0.48, 0.48]) {
        B.quad(Q(x0 + 0.7, hT - 0.08, -0.36, lx, 0, 0), Q(x1 - 0.7, hT - 0.08, -0.36, lx, 1, 0), Q(x1 - 0.7, hT - 0.08, 0.36, lx, 1, 1), Q(x0 + 0.7, hT - 0.08, 0.36, lx, 0, 1), 0xffd394, 10, 0);
      }
      // bocas arquitectónicas monumentales en la entrada y la salida con cartel F1 y pilastras de piedra
      if (k === 0 || k === nSeg - 1) {
        const xe = k === 0 ? x0 : x1, sgnX = k === 0 ? -1 : 1;
        B.quad(Q(xe, hT - 0.15, 0, -lwRoof, 0, 0), Q(xe, hT - 0.15, 0, lwRoof, 14, 0), Q(xe, hT + 2.35, 0, lwRoof, 14, 2.5), Q(xe, hT + 2.35, 0, -lwRoof, 0, 2.5), 0xeae0cc, 9, 0);
        // pilastras laterales remarcando la embocadura
        for (const sg of [-1, 1]) {
          B.box(xe - 0.9, xe + 0.9, -1.5, hT + 2.45, -1.05, 1.05, lwRoof * sg, 0, 0xe5dac6, { front: [9, 0], top: [9, 0] }, uo);
        }
        // faldón oscuro bajo el dintel + cartel publicitario F1 sobre la boca del túnel
        B.quad(Q(xe + sgnX * 0.12, hT - 0.55, 0, -lwWall, 0, 0), Q(xe + sgnX * 0.12, hT - 0.55, 0, lwWall, 12, 0), Q(xe + sgnX * 0.12, hT + 0.05, 0, lwWall, 12, 1), Q(xe + sgnX * 0.12, hT + 0.05, 0, -lwWall, 0, 1), 0x161920, 0, 0);
        const C = (x, y, lw, u, v) => [x, y, 0, lw, 0, u, v];
        const cell = k === 0 ? 0 : 1;
        if (k === 0) {
          B.quad(C(xe - 0.16, hT + 0.18, -lwWall, 0, 0), C(xe - 0.16, hT + 0.18, lwWall, 2, 0), C(xe - 0.16, hT + 1.85, lwWall, 2, 1), C(xe - 0.16, hT + 1.85, -lwWall, 0, 1), 0xffffff, 4, cell);
        } else {
          B.quad(C(xe + 0.16, hT + 0.18, lwWall, 0, 0), C(xe + 0.16, hT + 0.18, -lwWall, 2, 0), C(xe + 0.16, hT + 1.85, -lwWall, 2, 1), C(xe + 0.16, hT + 1.85, lwWall, 0, 1), 0xffffff, 4, cell);
        }
      }
    }
  }
  if (ovp) {
    // Con tramos, el tablero cubre solo el vuelo entre taludes y llega hasta las defensas medidas.
    const local = tramos.length > 0, hs = local ? 40 : ovp.halfSpan ?? 52;
    const hastaDefensa = (s, lado, desvios, inicial) => Math.max(inicial, ...desvios.map(d => {
      const v = distanciaDefensa(tramos, sample(s + d, mkS()), lado);
      return v < 20 ? v : 0;
    }));
    busy[0].push([ovp.sOver - hs - 20, ovp.sOver + hs + 20], [ovp.sUnder - 50, ovp.sUnder + 50]);
    busy[1].push([ovp.sOver - hs - 20, ovp.sOver + hs + 20], [ovp.sUnder - 50, ovp.sUnder + 50]);
    const nSeg = Math.max(6, Math.round((hs * 2) / 13)), segL = (hs * 2) / nSeg;
    const lwDeck = 1.18;
    const Q = (x, y, z, lw, u, v) => [x, y, z, lw, 0, u, v];
    const bordes = local ? [[0, -hastaDefensa(ovp.sOver, -1, [-24, -12, 0, 12], 7) - .7], [0, hastaDefensa(ovp.sOver, 1, [-24, -12, 0, 12], 7) + .7]] : [[-lwDeck, 0], [lwDeck, 0]];
    // de Blender (bloque 5): tablero por tramos, estribos y pilas
    const kT = KE("puente8_tablero"), kE = KE("puente8_estribo"), kP = KE("puente8_pilas"), okB = kT && kE && kP;
    for (let k = 0; okB && k < nSeg; k++) {
      const sc = ovp.sOver - hs + (k + 0.5) * segL, x0 = -segL / 2 - 0.25, x1 = segL / 2 + 0.25;
      B.at(sc, 1);
      kitSpan(kT, ...bordes, 0xffffff, 0, 1, { sx: (x1 - x0) / kT.D });
      if (k === 0) kitSpan(kE, ...bordes, 0xffffff, 0, 1, { xo: x0 });
      if (k === nSeg - 1) kitSpan(kE, ...bordes, 0xffffff, 0, 1, { xo: x1, flip: true });
    }
    for (let k = 0; !okB && k < nSeg; k++) {
      const sc = ovp.sOver - hs + (k + 0.5) * segL, x0 = -segL / 2 - 0.25, x1 = segL / 2 + 0.25, uo = k * segL;
      B.at(sc, 1);
      // cara inferior del tablero (viga cajón de hormigón)
      B.quad(Q(x0, -1.65, 0, -lwDeck, uo, 0), Q(x1, -1.65, 0, -lwDeck, uo + segL, 0), Q(x1, -1.65, 0, lwDeck, uo + segL, 12), Q(x0, -1.65, 0, lwDeck, uo, 12), 0x626870, 9, 0);
      // vigas laterales blancas/grises, pretiles de seguridad y barandillas metálicas
      for (const sg of [-1, 1]) {
        B.box(x0, x1, -1.7, 0.08, -0.45, 0.45, lwDeck * sg, 0, 0xc8cdd4, { front: [9, 0], top: [9, 0] }, uo);
        B.box(x0, x1, 0.08, 1.15, -0.28, 0.28, lwDeck * sg, 0, 0xd8dce2, { front: [9, 0], top: [9, 0] }, uo);
        B.near(() => B.quad(Q(x0, 1.15, 0, lwDeck * sg, uo, 0), Q(x1, 1.15, 0, lwDeck * sg, uo + segL, 0), Q(x1, 2.35, 0, lwDeck * sg, uo + segL, 1), Q(x0, 2.35, 0, lwDeck * sg, uo, 1), 0xffffff, 13, 0));
      }
      // estribos de hormigón en los extremos del puente
      if (k === 0 || k === nSeg - 1) {
        const xe = k === 0 ? x0 : x1;
        B.quad(Q(xe, -12, 0, -lwDeck, 0, 0), Q(xe, -12, 0, lwDeck, 14, 0), Q(xe, -1.65, 0, lwDeck, 14, 10), Q(xe, -1.65, 0, -lwDeck, 0, 10), 0x8b9199, 9, 0);
      }
    }
    // pilares de hormigón a ambos lados del paso inferior (anclados en sUnder: se abren con uW para no pisar nunca la pista)
    const hO = sample(ovp.sOver, mkS()).y, hU = sample(ovp.sUnder, mkS()).y, pierH = local ? hO - hU - 1.9 : Math.max(6.5, hO - hU - 1.3);
    // El cruce es oblicuo: cada pila se corre a lo largo de la pista de abajo hasta quedar bajo el eje del tablero.
    const pila = sg => {
      if (!local) return { s: ovp.sUnder, lat: [T.SH + 0.14, 1.4] };
      const lat = hastaDefensa(ovp.sUnder, sg, [-20, 20], 10) + 1;
      let s = ovp.sUnder, mejor = Infinity;
      for (let d = -15; d <= 15; d++) {
        const q = sample(ovp.sUnder + d, mkS()), x = q.x + sg * (lat + 1.5) * q.rx, z = q.z + sg * (lat + 1.5) * q.rz;
        for (let e = -30; e <= 30; e += 3) {
          const o = sample(ovp.sOver + e, mkS()), medio = (bordes[0][1] + bordes[1][1]) / 2;
          const dist = Math.hypot(o.x + medio * o.rx - x, o.z + medio * o.rz - z);
          if (dist < mejor) { mejor = dist; s = ovp.sUnder + d; }
        }
      }
      return { s, lat: [0, lat] };
    };
    if (okB) for (const sg of [-1, 1]) { const p = pila(sg); B.at(p.s, sg); kitPut(kP, 0, kP.L, kP.D, pierH + 0.15, 2.5, ...p.lat, 0xffffff, 0, 0, 0, sg > 0); }
    for (const sg of okB ? [] : [-1, 1]) {
      B.at(ovp.sUnder, sg);
      for (const px of [-6.2, 6.2]) {
        B.box(px - 1.1, px + 1.1, -2.5, pierH, 0.4, 2.8, T.SH + 0.14, 1.4, 0xb8bec6, { front: [9, 0], top: [9, 0] });
      }
      // viga cabezal uniendo los dos pilares de cada lado
      B.box(-8.0, 8.0, pierH - 1.35, pierH + 0.15, 0.2, 3.0, T.SH + 0.14, 1.4, 0xc9ced6, { front: [9, 0], top: [9, 0] });
    }
  }
  // arco/bóveda arquitectónica cruzando sobre la pista (p. ej. cubierta luminosa del Hotel W en Yas Marina)
  if (vis.overArch) {
    const oa = vis.overArch, lenA = Math.max(30, oa.s1 - oa.s0), hA = oa.height ?? 12.2;
    const colA = oa.color ?? 0x2084cc, glowA = oa.glow ?? 0x6c5cff;
    busy[0].push([oa.s0 - 16, oa.s1 + 16]); busy[1].push([oa.s0 - 16, oa.s1 + 16]);
    const nSeg = Math.max(5, Math.round(lenA / 16)), segL = lenA / nSeg;
    const lwA = T.SH + 0.16;
    const Q = (x, y, z, lw, lm, u, v) => [x, y, z, lw, lm, u, v];
    // de Blender (bloque 5): pabellones de cristal a los lados y la cubierta de malla, por tramos
    const kL = KE("hotel_lado"), kC = KE("hotel_cubierta"), okH = kL && kC;
    for (let k = 0; okH && k < nSeg; k++) {
      const sc = oa.s0 + (k + 0.5) * segL, i = iOf(sc), x0 = -segL / 2 - 0.18, x1 = segL / 2 + 0.18, uo = k * segL;
      const lmL = run(-1, i) + 2.4, lmR = run(1, i) + 2.4;
      for (const [sg, lm] of [[-1, lmL], [1, lmR]]) { B.at(sc, sg); kitPut(kL, 0, x1 - x0, kL.D, hA + 0.9, 2.5, lwA, lm, 0xc8d8e8, 0, 0, uo, sg > 0); }
      B.at(sc, 1);
      kitSpan(kC, [-lwA, -lmL], [lwA, lmR], colA, 0, 1, { sx: (x1 - x0) / kC.D, sy: hA / 12.2 });
    }
    for (let k = 0; !okH && k < nSeg; k++) {
      const sc = oa.s0 + (k + 0.5) * segL, i = iOf(sc), x0 = -segL / 2 - 0.18, x1 = segL / 2 + 0.18, uo = k * segL;
      const lmL = run(-1, i) + 2.4, lmR = run(1, i) + 2.4;
      B.at(sc, 1);
      // pórticos laterales de cristal y pilares del hotel a ambos lados de la pista
      for (const [sg, lm] of [[-1, lmL], [1, lmR]]) {
        B.box(x0, x1, -1.5, hA * 0.86, 0.2, 5.2, lwA * sg, lm * sg, 0xdce4ee, { front: [6, k % 8], top: [8, 0] }, uo);
        B.box(-0.55, 0.55, -1.5, hA + 0.9, -0.4, 0.5, lwA * sg, lm * sg, 0xe8eef4, { front: [9, 0], top: [9, 0] }, uo);
      }
      // cubierta arqueada gridshell sobre la pista + costillas luminosas azules/violetas visibles desde a bordo
      B.quad(Q(x0, hA + 0.35, 0, -lwA, -lmL, uo, 0), Q(x1, hA + 0.35, 0, -lwA, -lmL, uo + segL, 0), Q(x1, hA + 1.45, 0, 0, 0, uo + segL, 12), Q(x0, hA + 1.45, 0, 0, 0, uo, 12), colA, 6, k % 6);
      B.quad(Q(x0, hA + 1.45, 0, 0, 0, uo, 0), Q(x1, hA + 1.45, 0, 0, 0, uo + segL, 0), Q(x1, hA + 0.35, 0, lwA, lmR, uo + segL, 12), Q(x0, hA + 0.35, 0, lwA, lmR, uo, 12), colA, 6, k % 6);
      // cara inferior con costilla brillante cada tramo
      B.quad(Q(x0, hA, 0, -lwA, -lmL, 0, 0), Q(x1, hA, 0, -lwA, -lmL, 1, 0), Q(x1, hA, 0, lwA, lmR, 1, 1), Q(x0, hA, 0, lwA, lmR, 0, 1), 0x162238, 0, 0);
      B.quad(Q(-0.55, hA - 0.14, 0, -lwA, -lmL, 0, 0), Q(0.55, hA - 0.14, 0, -lwA, -lmL, 1, 0), Q(0.55, hA - 0.14, 0, lwA, lmR, 1, 1), Q(-0.55, hA - 0.14, 0, lwA, lmR, 0, 1), glowA, 10, 0);
      B.quad(Q(x0 + 0.8, hA + 1.55, 0, -0.5, 0, 0, 0), Q(x1 - 0.8, hA + 1.55, 0, -0.5, 0, 1, 0), Q(x1 - 0.8, hA + 1.55, 0, 0.5, 0, 1, 1), Q(x0 + 0.8, hA + 1.55, 0, 0.5, 0, 0, 1), glowA, 10, 0);
    }
  }
  // muralla medieval almenada pegada a la calzada (p. ej. subida estrecha del castillo en Bakú)
  if (vis.castleWall) {
    const cw = vis.castleWall, lenW = Math.max(40, cw.s1 - cw.s0);
    const sides = cw.side === 0 ? [-1, 1] : [cw.side ?? 1];
    const nSeg = Math.max(8, Math.round(lenW / (tramos.length ? 6 : 12))), segL = lenW / nSeg;
    for (const sg of sides) {
      busy[sg === PS ? 0 : 1].push([cw.s0 - 10, cw.s1 + 10]);
      const segmento = (k, retira) => {
        const sc = cw.s0 + (k + 0.5) * segL, i = iOf(sc), x0 = -segL / 2 - 0.15, x1 = segL / 2 + 0.15, uo = k * segL;
        const lw = T.SH - 0.08; let lm = run(sg, i) + 2.2 + retira;
        if (tramos.length) {
          // Detrás de la defensa medida; si no cabe, ese trozo no se pone. Ahí sobra mirar las vistas en las que la pista se ensancha.
          const q = sample(sc, mkS()), h = Math.hypot(q.tx, q.tz) || 1, aw = lw * W_REAL * T.wr[i], tope = lm + 14;
          while (lm <= tope && !huellaLibre(q.x + q.rx * sg * (aw + lm + 1.8), q.z + q.rz * sg * (aw + lm + 1.8), q.tx / h, q.tz / h, segL + 1, 5)) lm += 0.7;
          if (lm > tope) return false;
        }
        return (tramos.length ? ponerFijo : tryAdd)(() => {
          B.at(sc, sg);
          // lienzo de muralla de piedra arenisca cálida (patrón 16 = piedra histórica)
          B.box(x0, x1, -3, 9.2, 0, 3.6, lw, lm, 0xdac39d, { front: [16, k % 12], back: [16, k % 12], top: [9, 0] }, uo);
          // imposta saliente + almenas cada 3 m
          B.box(x0, x1, 8.95, 9.45, -0.25, 3.7, lw, lm, 0xcab087, { front: [9, 0], top: [9, 0] }, uo);
          for (let mx = x0 + 1.0; mx < x1 - 0.8; mx += 2.8) {
            B.box(mx, Math.min(x1, mx + 1.45), 9.45, 10.65, -0.15, 0.85, lw, lm, 0xd8c19a, { front: [16, k], top: [9, 0] }, uo);
          }
          // torreón defensivo cada 5 tramos dominando la curva estrecha
          if (k % (tramos.length ? 10 : 5) === 2) {
            B.box(-2.8, 2.8, -3, 14.5, -0.7, 4.4, lw, lm, 0xd2b88f, { front: [16, k + 3], top: [9, 0] }, uo);
            B.box(-3.0, 3.0, 14.2, 15.6, -0.85, 4.55, lw, lm, 0xc6aa80, { front: [16, k + 5], top: [9, 0] }, uo);
          }
        }, tramos.length ? undefined : 1);
      };
      // Sin tramos, si pegada a la calzada estorba a la pista ensanchada de las vistas aéreas, se retira entera hasta que quepa.
      const m = B.mark();
      for (const retira of tramos.length ? [0] : [0, 3, 6, 9, 12, 15, 18]) {
        B.undo(m);
        let puestos = 0;
        for (let k = 0; k < nSeg; k++) if (segmento(k, retira)) puestos++;
        if (puestos === nSeg) break;
      }
    }
  }
  // Túnel subterráneo de salida de boxes (p. ej. Yas Marina bajo T1)
  if (T.pitTunnel) {
    // Paredes en todo el recorrido y techo entre las dos bocas. Va en piezas cortas, con el largo que tiene la calle a
    // cada lado: en curva, por fuera es bastante más larga que el eje.
    const pt = T.pitTunnel, pitAcc = vis.runoff.accent ?? vis.kerbs[0] ?? 0x1284cf;
    const lwIn = T.pitOff - 0.44, lwOut = T.pitOff + 0.52, boca = BOCA_TUNEL, nSeg = Math.round((pt.s1 - pt.s0) / 4), paso = (pt.s1 - pt.s0) / nSeg;
    const punto = (s, lw) => { const q = sample(s, mkS()), l = PS * lw * W_REAL * arrAt(T.wr, s); return [q.x + q.rx * l, q.z + q.rz * l]; };
    const medio = (s, lw) => { const a = punto(s - paso / 2, lw), b = punto(s + paso / 2, lw); return Math.hypot(b[0] - a[0], b[1] - a[1]) / 2 + 0.12; };
    // Si cruza bajo la pista va en oblicuo: las paredes siguen el carril punto a punto, y encima queda la calzada.
    if (T.pitCruce) for (let k = 0; k < nSeg; k++) {
      const s = pt.s0 + (k + 0.5) * paso, uo = k * paso, ya = pitTunnelY(s - paso / 2) - 0.6, yb = pitTunnelY(s + paso / 2) - 0.6, techado = !abierto(s);
      const eje = (d) => pitCruceOf(T, s + d) * T.pitOff, a = eje(-paso / 2), b = eje(paso / 2);
      const V = (g, d, y, u, v) => { const lw = (g < 0 ? a : b) + d; return [g * medio(s, lw), y, 0, lw, 0, u, v]; };
      const cara = (p, c, pat) => { B.quad(...p, c, pat, 0); B.quad(p[1], p[0], p[3], p[2], c, pat, 0); };
      B.at(s, PS);
      for (const [d, f] of [[-0.44, -0.06], [0.52, 0.06]]) {
        const y = techado ? -0.3 : 0.78;
        // bajo la pista, casi del color del asfalto: vistas de canto asoman por él en píxeles sueltos
        cara([V(-1, d, ya, uo, 0), V(1, d, yb, uo + paso, 0), V(1, d, y, uo + paso, 4), V(-1, d, y, uo, 4)], techado ? 0x555b64 : 0xcad0d8, 9);
        if (techado) continue;
        cara([V(-1, d, y, uo, 0), V(1, d, y, uo + paso, 0), V(1, d + f, y, uo + paso, 0.4), V(-1, d + f, y, uo, 0.4)], 0xd8dee6, 9);
        cara([V(-1, d + f, 0, uo, 0), V(1, d + f, 0, uo + paso, 0), V(1, d + f, y, uo + paso, 1), V(-1, d + f, y, uo, 1)], 0xcad0d8, 9);
      }
      if (techado) {
        cara([V(-1, -0.44, -0.35, uo, 0), V(1, -0.44, -0.35, uo + paso, 0), V(1, 0.52, -0.35, uo + paso, 8), V(-1, 0.52, -0.35, uo, 8)], 0x767c86, 9);
        if (k % 3 === 0) B.box(-0.9, 0.9, -0.47, -0.37, -0.12, 0.12, (a + b) / 2 + 0.04, 0, 0xffffff, { front: [10, 0], top: [10, 0] });
        const g = abierto(s - paso) ? -1 : abierto(s + paso) ? 1 : 0;
        if (g) for (const [y0, y1, c] of [[-0.35, 0.95, 0xd8dee6], [0.5, 0.9, pitAcc]]) {
          const x = c === pitAcc ? 0.06 : 0, W4 = (d, y, u, v) => { const p = V(g, d, y, u, v); p[0] += g * x; return p; };
          cara([W4(-0.5, y0, 0, 0), W4(0.58, y0, 6, 0), W4(0.58, y1, 6, 1.2), W4(-0.5, y1, 0, 1.2)], c, c === pitAcc ? 0 : 9);
        }
      }
    }
    for (let k = 0; !T.pitCruce && k < nSeg; k++) {
      const s = pt.s0 + (k + 0.5) * paso, hi = medio(s, lwIn), ho = medio(s, lwOut), uo = k * paso, suelo = pitTunnelY(s) - 0.6;
      const techado = s > pt.s0 + boca && s < pt.s1 - boca, arriba = techado ? 0.1 : 0.78;
      B.at(s, PS);
      B.box(-hi, hi, suelo, arriba, -0.35, 0.05, lwIn, 0, 0xcad0d8, { front: [9, 0], top: [9, 0] }, uo);
      B.box(-ho, ho, suelo, arriba, -0.05, 0.35, lwOut, 0, 0xcad0d8, { front: [9, 0], top: [9, 0] }, uo);
      if (techado) {
        const losa = (y, c, pat) => B.quad([-hi, y, 0, lwIn, 0, uo, 0], [hi, y, 0, lwIn, 0, uo + paso, 0], [ho, y, 0, lwOut, 0, uo + paso, 8], [-ho, y, 0, lwOut, 0, uo, 8], c, pat, 0);
        losa(0.1, grassCol, 0); losa(-0.35, 0x767c86, 9);
        if (k % 3 === 0) B.box(-0.9, 0.9, -0.47, -0.37, -0.12, 0.12, T.pitOff + 0.04, 0, 0xffffff, { front: [10, 0], top: [10, 0] }); // luces
      }
      // dintel de cada boca, con el color del circuito
      const primera = techado && s - paso <= pt.s0 + boca, ultima = techado && s + paso >= pt.s1 - boca;
      if (primera || ultima) {
        const g = primera ? -1 : 1;
        for (const [y0, y1, d, c] of [[-0.35, 0.95, 0, 0xd8dee6], [0.5, 0.9, 0.06, pitAcc]]) B.quad([g * (hi + d), y0, 0, lwIn, 0, 0, 0], [g * (ho + d), y0, 0, lwOut, 0, 6, 0], [g * (ho + d), y1, 0, lwOut, 0, 6, 1.2], [g * (hi + d), y1, 0, lwIn, 0, 0, 1.2], c, c === pitAcc ? 0 : 9, 0);
      }
    }
  }
  // `cuenta` recibe la planta del que ocupa el tramo, si se sabe, y dice si estorba
  const isBusy = (sg, s0, s1, cuenta = (_planta) => true) => busy[sg === PS ? 0 : 1].some(([a, b, planta]) => (mod(s0 - a, T.L) < b - a || mod(a - s0, T.L) < s1 - s0) && cuenta(planta));
  let rs = 4321 + n; const rnd2 = () => ((rs = (rs * 1664525 + 1013904223) >>> 0) / 4294967296);
  yield;
  // el detalle fino tira de otro azar: así lo de siempre sale igual que antes
  let rs3 = 977 + n; const rnd3 = () => ((rs3 = (rs3 * 1664525 + 1013904223) >>> 0) / 4294967296);
  const sA = sA0, sB = sB0, slot = slot0;
  if (editorMode) B = B_BOXES;
  B.etapa("Boxes");
  busy[0].push([track.pit.entry - 40, track.pit.entry + (T.pitCruce ? T.L - track.pit.entry + T.pitTunnel.s0 + BOCA_TUNEL : T.pitTunnel ? T.L - track.pit.entry + T.pitTunnel.sMerge + 30 : laneLen + 40)]);
  // ¿va por ahí la salida de boxes que ha cruzado bajo la pista?
  const enSalida = (sg, s) => !!T.pitCruce && sg !== PS && mod(s, T.L) > T.pitTunnel.s1 - 40 && mod(s, T.L) < T.pitTunnel.sMerge + 20;
  if (T.pitCruce) busy[1].push([T.pitTunnel.s1 - BOCA_TUNEL, T.pitTunnel.sMerge + 30]);
  const wallLw = 1.0 + (T.pitOff - 0.55 - 1.0) * 0.5;
  const boxSide = T.pitInv ? -PS : PS;
  const boxLw = (_sc) => (T.pitInv ? -(T.pitOff - 1.65) : T.pitOff + 1.65);
  const boxDepths = T.pitInv ? [8, 6.5, 5] : [18, 10, 5];
  // Edificio de boxes de Blender (PLAN-BLENDER.md, bloque 2): si están cargadas, la planta baja son garajes y tramos
  // cerrados del kit, con la planta alta del estilo del circuito encima, los extremos, el podio, la torre de control, los
  // motorhomes y los camiones. Si no, lo de siempre.
  const bSt = vis.boxes || (vis.gradas === "moderna" ? "moderna" : "clasica");
  const KB = (k) => KIT_TPL.get(`boxes/${k}`) || null;
  const kGar = KB("garaje"), kCer = KB("cerrado"), kPla = KB(`planta_${bSt}`), kExt = KB(bSt === "moderna" ? "extremo_moderno" : "extremo_clasico");
  const kPod = KB("podio"), kTor = KB(`torre_${bSt}`), kMot = KB("motorhome"), kCam = KB("camion");
  const kitBoxes = !!(kGar && kCer && kPla);
  if (kitBoxes) {
    // la fila: los garajes de cada equipo (dos plazas si hay sitio, una por coche) y tramos cerrados de 10 m como mucho
    const Wg = Math.min(19, slot * 0.84), nG = Wg >= 15 ? 2 : 1, pcs = [];
    const closed = (a, b) => { const nn = Math.max(1, Math.ceil((b - a) / 10 - 0.05)); for (let i = 0; i < nn; i++) pcs.push([a + (b - a) * i / nn, a + (b - a) * (i + 1) / nn, -1]); };
    let cur = sA - 24;
    TEAMS.forEach((tm, ti) => {
      const g0 = sA + (ti + 0.5) * slot - Wg / 2;
      if (g0 - cur > 0.3) closed(cur, g0);
      for (let i = 0; i < nG; i++) pcs.push([g0 + Wg * i / nG, g0 + Wg * (i + 1) / nG, ti]);
      cur = g0 + Wg;
    });
    closed(cur, sB + 24);
    const mid = (sA + sB) / 2;
    let kPd = 0, k0 = 0; // k0: el primer tramo que cabe, que lleva el remate del edificio
    pcs.forEach(([a, b], k) => { if (Math.abs((a + b) / 2 - mid) < Math.abs((pcs[kPd][0] + pcs[kPd][1]) / 2 - mid)) kPd = k; });
    pcs.forEach(([a, b, ti], k) => {
      const sc = (a + b) / 2, h = (b - a) / 2, lw = boxLw(sc), x0 = -h - 0.04, x1 = h + 0.04, uo = a - sA + 24;
      const tm = ti >= 0 ? TEAMS[ti] : null;
      // si no cabe entero (urbanos), un edificio menos profundo (las piezas se aplastan en fondo, no en alto)
      let puesto = false;
      for (const D of boxDepths) if ((puesto = tryAdd(() => {
        B.atSmooth(sc, boxSide, 22);
        B.box(x0, x1, -3, -0.05, 0, D, lw, 0, 0xc9ced4, { front: [9, 0], top: [9, 0] }, uo); // zócalo
        kitPut(tm ? kGar : kCer, x0, x1, D, kGar.H, 2.5, lw, 0, pitAccent, 0, tm ? SIGN_TEAM0 + ti : (Math.floor(uo / 30) * 5) % 16, uo, boxSide > 0, tm ? tm.color : 0xffffff);
        kitPut(kPla, x0, x1, D, kPla.H, 2.5, lw, 0, pitAccent, 0, 0, uo, boxSide > 0);
        if (kExt && k === k0) kitPut(kExt, x0 - kExt.L, x0, D, kExt.H, 2.5, lw, 0, pitAccent, 0, 0, 0, boxSide > 0);
        if (kExt && k === pcs.length - 1) kitPut(kExt, x1 + kExt.L, x1, D, kExt.H, 2.5, lw, 0, pitAccent, 0, 0, 0, boxSide > 0);
        if (kPod && D > 8 && k === kPd) kitPut(kPod, x0, x1, kPod.D, kPod.H, 2.5, lw, 0, pitAccent, 0, 3, uo, boxSide > 0);
      }, 1.5, D === boxDepths[boxDepths.length - 1], tm ? undefined : 3.6))) break; // los extremos, con holgura: ahí gira la calle
      if (!puesto && k === k0) k0++;
    });
  }
  // Zona de la FIA con las piezas de Blender: la torre de control con el helipuerto detrás y, a su lado, el centro de
  // medios, al final del paddock (pasado el último equipo, como en Montmeló o Spielberg). Se prueba primero hacia la
  // salida de boxes y, si la torre no cabe, hacia la entrada. Si no cabe en ninguno de los dos (la pista pasa cerca
  // de los extremos), la torre y el helipuerto van detrás del centro del edificio, como antes, y el equipo de en
  // medio se queda sin motorhome ni camiones (fiaCentro).
  const kMed = KB("centro_medios");
  const helipad = (lw) => {
    B.box(-8.5, 8.5, -2.5, 0.25, 36.5, 53.5, lw, 0, 0x383e46, { front: [9, 0], top: [9, 0] });
    B.box(-3.0, -2.0, 0.26, 0.34, 41.5, 48.5, lw, 0, 0xf0c420, { top: [0, 0] });
    B.box(2.0, 3.0, 0.26, 0.34, 41.5, 48.5, lw, 0, 0xf0c420, { top: [0, 0] });
    B.box(-2.0, 2.0, 0.26, 0.34, 44.5, 45.5, lw, 0, 0xf0c420, { top: [0, 0] });
  };
  const fiaTower = (s, lw) => {
    B.at(s, PS);
    B.box(-4, 4, -3, -0.05, 22, 30, lw, 0, 0xc9ced4, { front: [9, 0], top: [9, 0] });
    kitPut(kTor, 0, kTor.L, kTor.D, kTor.H, 2.5, lw, 0, pitAccent, 0, 3, 0, PS > 0, 0xffffff, 26);
  };
  let fiaCentro = false;
  dObj.fia = null;
  if (!T.pitInv && kTor) {
    const lwAt = (_s) => T.pitOff + 1.65;
    // del centro del último equipo al borde de la zona: medio motorhome (o medio camión) y un paso de 3 m
    const half = Math.max(6.8, kCam ? Math.min(kCam.L, slot * 0.9) / 2 : 0) + 3;
    for (const dir of [1, -1]) {
      const e = dir > 0 ? sB - slot / 2 + half : sA + slot / 2 - half;
      const sT = e + dir * 8.5, lwT = lwAt(sT);
      if (!tryAdd(() => fiaTower(sT, lwT), 1)) continue;
      const fia = (dObj.fia = { torre: sT, sg: PS, lado: dir > 0 ? "salida" : "entrada", helipuerto: null, medios: null });
      if (!street && tryAdd(() => { B.at(sT, PS); helipad(lwT); }, 1)) fia.helipuerto = sT;
      if (kMed) {
        const sM = e + dir * (17 + 4 + kMed.L / 2), lwM = lwAt(sM);
        if (tryAdd(() => {
          B.at(sM, PS);
          B.box(-kMed.L / 2, kMed.L / 2, -3, -0.05, 22.5, 37, lwM, 0, 0xc9ced4, { front: [9, 0], top: [9, 0] });
          kitPut(kMed, 0, kMed.L, kMed.D, kMed.H, 2.5, lwM, 0, pitAccent, 0, 15, 0, PS > 0, 0xffffff, 30); // rótulo de FORMULA 1
        }, 1)) fia.medios = sM;
      }
      break;
    }
    if (!dObj.fia) {
      const sT = (sA + sB) / 2, lwT = lwAt(sT);
      if (tryAdd(() => {
        fiaTower(sT, lwT);
        if (!street) helipad(lwT);
      }, 1)) { fiaCentro = true; dObj.fia = { torre: sT, sg: PS, lado: "centro", helipuerto: street ? null : sT, medios: null }; }
    }
  }
  { const b0 = sA - 24, nSeg = Math.max(1, Math.round((sB - sA + 48) / 6)), segL = (sB - sA + 48) / nSeg;
    for (let k = 0; k < nSeg; k++) {
      const sc = b0 + (k + 0.5) * segL, lw = boxLw(sc), x0 = -segL / 2 - 0.04, x1 = segL / 2 + 0.04, uo = sc - b0;
      const ti = Math.floor((sc - sA) / slot), tc = sA + (ti + 0.5) * slot, tm = ti >= 0 && ti < TEAMS.length ? TEAMS[ti] : null;
      const open = !!tm && Math.abs(sc - tc) < Math.min(9.5, slot * 0.42);
      // si no cabe entero (urbanos), un edificio menos profundo
      if (!kitBoxes) for (const D of boxDepths) if (tryAdd(() => {
        B.atSmooth(sc, boxSide, 22);
        // planta baja: la puerta del garaje (o muro), con un pilar en cada junta
        if (open) {
          // garaje abierto: suelo claro, fondo con los paneles del equipo, techo con luces (los coches de libres se ven dentro)
          const Dg = Math.min(D, 14), Q = (x, y, z, u, v) => [x, y, z, lw, 0, u, v];
          B.quad(Q(x0, 0.03, 0, 0, 0), Q(x1, 0.03, 0, 0, 0), Q(x1, 0.03, Dg, 0, 0), Q(x0, 0.03, Dg, 0, 0), 0x9aa0a8, 9, 0);
          B.box(x0, x1, -3, 5.2, Dg, D, lw, 0, tm.color, { front: [3, 0], back: [9, 0], top: [8, 0] }, uo);
          B.quad(Q(x0, 5.2, 0, 0, 0), Q(x1, 5.2, 0, 0, 0), Q(x1, 5.2, Dg, 0, 0), Q(x0, 5.2, Dg, 0, 0), 0x2a2d31, 0, 0);
          B.near(() => { for (const zz of [Dg * 0.3, Dg * 0.7]) B.box(x0 + 0.6, x1 - 0.6, 5.0, 5.12, zz - 0.15, zz + 0.15, lw, 0, 0xffffff, { front: [10, 0], top: [10, 0] }); });
          B.box(x0, x1, -3, 0, 0, Dg, lw, 0, 0x9aa0a8, { front: [9, 0] }, uo);
        } else B.box(x0, x1, -3, 5.2, 0, D, lw, 0, 0xd9dde2, { front: [9, 0], back: [9, 0], top: [8, 0] }, uo);
        B.near(() => B.box(x0 - 0.15, x0 + 0.3, -3, 5.2, -0.35, 0.05, lw, 0, 0xc9ced4, { front: [9, 0] }, uo));
        // Funda de protección en la base de las jambas, retranqueada respecto al carril.
        if (open) B.near(() => {
          B.box(x0 - .18, x0 + .33, .02, 1.05, -.42, -.34, lw, 0, 0x23262b);
          for (const y of [.24, .69]) B.box(x0 - .18, x0 + .33, y, y + .14, -.43, -.42, lw, 0, 0xffc635);
        });
        // cartel sobre la puerta: el equipo o una marca
        B.box(x0, x1, 5.2, 6.7, -0.5, 1.2, lw, 0, 0xd0d4d9, { front: [9, 0], top: [9, 0] }, uo);
        B.near(() => B.panel(x0, x1, 5.35, 6.55, -0.52, lw, 0, open ? SIGN_TEAM0 + ti : (Math.floor(uo / 30) * 5) % 16, (uo + x0) / 5.4, (uo + x1) / 5.4));
        // dos plantas de cristal (hospitalidad), retranqueadas, con balcón, y la cubierta en voladizo
        B.box(x0, x1, 6.7, 6.95, -0.6, 2.0, lw, 0, 0xcfd3d8, { front: [9, 0], top: [9, 0] }, uo);
        B.near(() => B.box(x0, x1, 6.95, 7.9, -0.62, -0.55, lw, 0, 0x9aa3ad, { front: [9, 0] }, uo));
        const hT = D > 8 ? 14 : 10.4;
        B.box(x0, x1, 6.95, 10.4, 1.4, D, lw, 0, 0xffffff, { front: [2, k % 7], back: [9, 0], top: [9, 0] }, uo);
        if (D > 8) {
          B.box(x0, x1, 10.4, 10.7, 0.2, D, lw, 0, 0xcfd3d8, { front: [9, 0], top: [9, 0] }, uo);
          B.box(x0, x1, 10.7, 14, 2.6, D, lw, 0, 0xffffff, { front: [2, k % 5 + 3], back: [9, 0], top: [9, 0] }, uo);
        }
        B.box(x0 - 0.05, x1 + 0.05, hT, hT + 0.55, -2.0, D + 1.5, lw, 0, 0xdce1e8, { front: [9, 0], top: [8, 0] }, uo);
        // Franja de color del circuito en alero delantero y trasero + costillas estructurales en cubierta (legible desde vista aérea)
        B.box(x0 - 0.05, x1 + 0.05, hT + 0.05, hT + 0.85, -2.18, -1.75, lw, 0, pitAccent, { front: [0, 0], top: [0, 0] }, uo);
        B.box(x0 - 0.05, x1 + 0.05, hT + 0.05, hT + 0.85, D + 1.15, D + 1.62, lw, 0, pitAccent, { front: [0, 0], top: [0, 0] }, uo);
        if (k % 3 === 0) B.box(x0 - 0.25, x0 + 0.25, hT + 0.52, hT + 0.95, -1.7, D + 1.1, lw, 0, 0x626a74, { front: [9, 0], top: [9, 0] }, uo);
        if (D > 8 && k % 4 === 1) {
          // Lucernarios acristalados y módulos de clima/hospitalidad sobre la cubierta
          B.box(x0 + 0.5, x1 - 0.5, hT + 0.52, hT + 1.35, 3.5, D * 0.48, lw, 0, 0xffffff, { front: [2, k % 5], top: [2, k % 5] }, uo);
          B.box(x0 + 1.1, x1 - 1.1, hT + 0.52, hT + 1.45, D * 0.62, D * 0.86, lw, 0, 0x9aa2ac, { front: [9, 0], top: [8, 0] }, uo);
        }
        B.fine(() => {
          const Q = (x, y, z, u, v) => [x, y, z, lw, 0, u, v];
          // peto metálico en el borde de la cubierta y barandilla en el balcón de la primera planta
          B.quad(Q(x0, hT + 0.5, -1.95, uo + x0, 0), Q(x1, hT + 0.5, -1.95, uo + x1, 0), Q(x1, hT + 1.55, -1.95, uo + x1, 1), Q(x0, hT + 1.55, -1.95, uo + x0, 1), 0xffffff, 13, 0);
          B.quad(Q(x0, 7.9, -0.6, uo + x0, 0), Q(x1, 7.9, -0.6, uo + x1, 0), Q(x1, 8.05, -0.6, uo + x1, 1), Q(x0, 8.05, -0.6, uo + x0, 1), 0x9aa3ad, 0, 0);
          // palcos: la segunda planta lleva delante una cristalera inclinada hacia fuera, como en los paddocks nuevos
          if (D > 8) {
            const zb = 1.9, zt = 0.75, cl = k % 5 + 3;
            B.quad(Q(x0, 10.7, zb, uo + x0, 0), Q(x1, 10.7, zb, uo + x1, 0), Q(x1, 14, zt, uo + x1, 3.3), Q(x0, 14, zt, uo + x0, 3.3), 0xffffff, 2, cl);
            B.box(x0, x1, 10.62, 10.72, zb - 0.05, 2.6, lw, 0, 0x5f666e, { front: [9, 0], top: [9, 0] }, uo);
            if (k === 0 || k === nSeg - 1) for (const x of [x0, x1]) B.quad(Q(x, 10.7, zb, 0, 0), Q(x, 10.7, 2.6, 0, 0), Q(x, 14, 2.6, 0, 0), Q(x, 14, zt, 0, 0), 0x5f666e, 9, 0);
          }
        });
      }, 1.5, D === boxDepths[boxDepths.length - 1])) break; // el último intento (urbanos estrechos) solo tiene que caber de cerca
      // el puesto de cada equipo en el muro del pit-lane (en boxes invertidos, en el muro exterior hacia el puerto)
      // (si en una calle estrecha estorba a los coches, más hacia la pista)
      // Si el muro va pegado a la calzada medida, el puesto se separa de ella mientras quepa antes del carril.
      const pegado = !T.pitInv && apartaMuro(iOf(tc), wallLw) > 0;
      if (open && Math.abs(sc - tc) < segL * 0.55) for (const mueve of [...(pegado ? [-0.9, -0.5] : []), 0, 0.4, 0.8, 1.2]) if (tryAdd(() => B.near(() => {
        B.at(tc, PS);
        const standLw = T.pitInv ? T.pitOff + 0.78 : wallLw, standLm = (T.pitInv ? 0 : apartaMuro(iOf(tc), wallLw)) - mueve;
        const z0Base = T.pitInv ? 0.0 : -0.6, z1Base = T.pitInv ? 1.4 : 0.8;
        const z0Visor = T.pitInv ? -0.7 : -1.3, z1Visor = T.pitInv ? 1.9 : 1.4;
        B.box(-3.2, 3.2, 0, 2.3, z0Base, z1Base, standLw, standLm, 0x2a2e34, { front: [9, 0] });
        B.box(-3.5, 3.5, 2.3, 2.6, z0Visor, z1Visor, standLw, standLm, tm.color, { front: [9, 0] });
      }))) break;
      if (!T.pitInv) {
      // motorhome moderno de 2 plantas y camión tráiler del equipo en el paddock, detrás de su garaje
      if (open && Math.abs(sc - tc) < segL * 0.55 && kMot) {
        // las de Blender: el motorhome mirando a los garajes y dos camiones con el cartel del equipo hacia la pista (todos
        // los equipos: la torre de control, el centro de medios y el helipuerto van al final del paddock; si no caben
        // allí y van al centro, el equipo de en medio no los lleva)
        if (fiaCentro && Math.abs(tc - (sA + sB) / 2) < 17) continue;
        tryAdd(() => {
          B.at(tc, PS);
          B.box(-6.8, 6.8, -3, -0.05, 24.2, 33.6, lw, 0, 0xc9ced4, { front: [9, 0], top: [9, 0] });
          kitPut(kMot, 0, kMot.L, kMot.D, kMot.H, 2.5, lw, 0, pitAccent, 0, SIGN_TEAM0 + ti, 0, PS > 0, tm.color, 28.9);
        });
        const k = Math.min(1, slot * 0.9 / kCam.L);
        if (!street && kCam) for (const zo of [40, 44.6]) tryAdd(() => {
          B.at(tc, PS).enSuelo(terrYFn, lw, zo, kCam.L * k * 0.4);
          kitPut(kCam, 0, kCam.L * k, kCam.D, kCam.H, 2.5, lw, 0, pitAccent, 0, SIGN_TEAM0 + ti, 0, PS > 0, tm.color, zo);
        });
      } else if (open && Math.abs(sc - tc) < segL * 0.55) {
        tryAdd(() => {
          B.at(tc, PS);
          B.box(-6.8, 6.8, -3, 3.4, 24, 33.5, lw, 0, tm.color, { front: [0, 0], top: [9, 0] });
          B.box(-6.4, 6.4, 3.4, 6.8, 24.4, 33.2, lw, 0, 0xffffff, { front: [2, ti], top: [8, 0] });
          B.box(-7.2, 7.2, 6.8, 7.35, 23.6, 33.8, lw, 0, 0xe4e8ee, { front: [0, 0], top: [8, 0] });
          B.box(-7.2, 7.2, 6.9, 7.5, 23.4, 24.0, lw, 0, tm.color, { front: [0, 0], top: [0, 0] });
        });
        // Tráiler / camión de escudería aparcado en fila detrás del motorhome (muy reconocible desde vista aérea)
        if (!street) tryAdd(() => {
          B.at(tc, PS);
          // remolque largo con librea del equipo + techo blanco + cabina
          B.box(-5.8, 2.8, 0.5, 4.1, 38.5, 41.4, lw, 0, tm.color, { front: [0, 0], top: [9, 0] });
          B.box(-5.6, 2.6, 4.1, 4.35, 38.7, 41.2, lw, 0, 0xeceff2, { front: [0, 0], top: [0, 0] });
          B.box(3.0, 5.4, 0.5, 3.6, 38.7, 41.2, lw, 0, 0xe4e8ee, { front: [0, 0], top: [9, 0] });
          B.box(4.8, 5.45, 2.0, 3.1, 38.85, 41.05, lw, 0, 0x202630, { front: [2, 0] });
          // segundo camión paralelo para dar densidad de paddock real
          B.box(-5.2, 3.2, 0.5, 4.0, 43.2, 46.0, lw, 0, 0xdce0e6, { front: [0, 0], top: [9, 0] });
          B.box(-5.2, 3.2, 3.4, 4.1, 43.1, 46.1, lw, 0, tm.color, { front: [0, 0], top: [0, 0] });
        });
      }
      }
    }
    // torre de control de siempre (sin las piezas de Blender), detrás del centro del edificio
    const sc = (sA + sB) / 2, lw = T.pitOff + 1.65;
    if (!T.pitInv && !kTor) tryAdd(() => {
      B.at(sc, PS);
      B.box(-5, 5, -3, 24, 21, 31, lw, 0, 0xe4e7ea, { front: [9, 0], top: [9, 0] });
      B.near(() => B.panel(-4.6, 4.6, 19.8, 22.6, 20.95, lw, 0, 3, 0, 1.6));
      B.box(-6.5, 6.5, 24, 29, 19.5, 32.5, lw, 0, 0xffffff, { front: [2, 3], top: [9, 0] });
      B.box(-7, 7, 29, 29.6, 19, 33, lw, 0, 0x6d747c, { front: [9, 0], top: [8, 0] });
      // Helipuerto del paddock detrás de la torre de control (en circuitos permanentes)
      if (!street) helipad(lw);
      B.near(() => {
        B.box(-0.15, 0.15, 29.6, 36, 25.8, 26.2, lw, 0, 0xb8bec5);
        B.box(-0.5, 0.5, 36, 36.6, 25.5, 26.5, lw, 0, 0xffffff, { front: [10, 0], top: [10, 0] });
      });
      B.fine(() => {
        // la cabina de dirección de carrera con los cristales inclinados hacia fuera, barandilla en la azotea y antenas
        const Q = (x, y, z, u, v) => [x, y, z, lw, 0, u, v];
        B.quad(Q(-6.5, 24, 19.5, 0, 0), Q(6.5, 24, 19.5, 13, 0), Q(6.5, 29, 18.5, 13, 5), Q(-6.5, 29, 18.5, 0, 5), 0xffffff, 2, 3);
        for (const x of [-6.5, 6.5]) B.quad(Q(x, 24, 19.5, 0, 0), Q(x, 24, 19.6, 0, 0), Q(x, 29, 19.6, 0, 0), Q(x, 29, 18.5, 0, 0), 0x6d747c, 9, 0);
        B.box(-6.7, 6.7, 23.8, 24.05, 18.9, 19.6, lw, 0, 0x6d747c, { front: [9, 0], top: [9, 0] });
        B.quad(Q(-7, 29.6, 19.05, 0, 0), Q(7, 29.6, 19.05, 14, 0), Q(7, 30.65, 19.05, 14, 1), Q(-7, 30.65, 19.05, 0, 1), 0xffffff, 13, 0);
        B.beam([-4, 29.6, 30], [-4, 34.5, 30], 0.06, lw, 0, 0xb8bec5);
        B.box(3, 5.4, 29.6, 31.2, 28, 31.5, lw, 0, 0xc9ced4, { front: [9, 0], top: [8, 0] });
      });
    }, 1);
  }
  yield;
  // gradas: el perfil de verdad (muro con publicidad, asientos en pendiente con público, muro trasero y cubierta en
  // voladizo sobre pilares), hecho de tramos que siguen la curva
  if (editorMode) B = B_GRADAS;
  const STAND_COL = [...aficion, 0x8a9099, 0xe9e9ea, 0x1f8a5b, 0xf2c230];
  // Gradas de Blender (PLAN-BLENDER.md, bloque 1): si están cargadas, cada tramo y los extremos salen de las piezas del
  // kit; si no, el perfil de siempre. Estilo: «temporal» en los urbanos, «principal» la de enfrente de boxes y en el
  // resto el del circuito (trackVisuals: «moderna» o «clasica»).
  const standStyle = (main) => (street ? "temporal" : main ? "principal" : vis.gradas || "clasica");
  const kitTramo = (st) => KIT_TPL.get(`gradas/${st}_tramo`) || null;
  B.etapa("Gradas");
  const kitExtremo = (st) => KIT_TPL.get(st === "temporal" ? "gradas/extremo_tubo" : "gradas/extremo_hormigon") || null;
  // Una tela cada tres módulos, colgada del frente de la tribuna.
  const pancarta = (L2, lw, lm, uo, ci, k, alto) => {
    if (!telas.length || k % 3 !== 1) return;
    const x = centroTela(L2, uo, ci, 4.8);
    if (x === null) return;
    const celda = inicioTelas + (Math.floor(k / 3) + ci) % telas.length;
    B.near(() => B.panel(x - 2.4, x + 2.4, alto + 0.08, alto + 1.28, 0.22, lw, lm, celda));
  };
  // Las tiras comparten los bordes. El extremo junto al asta permanece fijo.
  const fanFlags = (L2, D, H, lw, lm, uo, ci, planos = []) => B.near(() => {
    for (let fq = 0; fq < 2; fq++) if (rnd2() < 0.55) {
      const lado = rnd2(), ff = 0.15 + rnd2() * 0.75, seed = Math.floor(rnd2() * 40);
      const ancho = fq ? 1.65 : 2.75, alto = ancho * 0.6;
      const centro = centroTela(L2, uo, ci, ancho);
      if (centro === null) continue;
      const x = centro - ancho / 2;
      // Se apoya el asta en un plano de asientos, incluso si hay palcos entre pisos.
      const [y0, y1, z0, z1] = planos[fq] ?? planos[0] ?? [2.4, H, 0.5, D];
      const t = planos.length > 1 ? ff : (fq + ff) * 0.46;
      const z = z0 + t * (z1 - z0), y = y0 + t * (y1 - y0);
      const pie = y + 1.45 + lado * 0.35;
      B.box(x - 0.028, x + 0.028, y, pie + alto, z - 0.028, z + 0.028, lw, lm, 0x343944);
      const punto = (u, v) => [x + ancho * u, pie + alto * v, z, lw, lm, u, v];
      const pasos = fq ? 3 : 6;
      for (let i = 0; i < pasos; i++) {
        const a = i / pasos, b = (i + 1) / pasos;
        B.quad(punto(a, 0), punto(b, 0), punto(b, 1), punto(a, 1), 0xffffff, 11, seed);
      }
    }
  });
  const grandstand = (s0, s1, sg, D, H, ci, isMain = ci === 0, offsetM = undefined) => {
    const hasOffset = typeof offsetM === "number" && Number.isFinite(offsetM);
    if (!hasOffset && isBusy(sg, s0, s1)) return;
    const nS = Math.max(1, Math.round((s1 - s0) / 10)), paso = (s1 - s0) / nS, sl = Math.hypot(D - 0.5, H - 2.4), seat = STAND_COL[ci % STAND_COL.length];
    let ok = 0;
    for (let k = 0; k < nS; k++) {
      const sc = s0 + (k + 0.5) * (s1 - s0) / nS;
      // Una defensa medida puede abrirse muy deprisa: cuenta la parte más abierta de las que tiene delante la sección.
      const delante = !tramos.length && vis.sinTramos ? [-.7, -.35, 0, .35, .7] : [0];
      const lm = hasOffset ? offsetM : Math.max(...delante.map((d) => run(sg, iOf(sc + d * paso)))) + 4.5;
      const lw = hasOffset ? 1.0 : T.SH - 0.08;
      // Con separación medida el módulo se ensancha por fuera de la curva para no dejar huecos entre gradas.
      const frente = d => { const q = sample(sc + d, mkS()), l = sg * (W_REAL * T.wr[iOf(sc)] + lm + D * 0.5); return [q.x + l * q.rx, q.z + l * q.rz]; };
      const [ax, az] = frente(-paso / 2), [bx, bz] = frente(paso / 2);
      const L2 = (hasOffset ? Math.max(paso, Math.min(paso * 1.8, Math.hypot(bx - ax, bz - az))) : paso) / 2 + 0.15;
      const uo = k * 2 * L2;
      if (tryAdd(() => {
        B.at(sc, sg);
        const st = standStyle(isMain), tT = kitTramo(st);
        pancarta(L2, lw, lm, uo, ci, k, tT ? 2.4 * H / tT.H : 2.4);
        if (tT) {
          const planos = kitPut(tT, -L2, L2, D, H, 2.5, lw, lm, seat, ci, (ci * 5 + k) % 16, uo, sg > 0);
          const tE = kitExtremo(st);
          if (tE && k === 0) kitPut(tE, -L2 - tE.L, -L2, D, H, 2.5, lw, lm, seat, ci, 0, 0, sg > 0);
          if (tE && k === nS - 1) kitPut(tE, L2 + tE.L, L2, D, H, 2.5, lw, lm, seat, ci, 0, 0, sg > 0);
          fanFlags(L2, D, H, lw, lm, uo, ci, planos);
          return;
        }
        B.box(-L2, L2, -2.5, 2.4, 0, 0.5, lw, lm, 0xd5d9de, { front: [9, 0], top: [9, 0] }, uo);
        B.near(() => B.panel(-L2, L2, 0.55, 2.15, -0.02, lw, lm, (ci * 5 + k) % 16, 0, 1));
        const Q = (x, y, z, u, v) => [x, y, z, lw, lm, u, v];
        publico(-L2, L2, 2.4, H, 0.5, D, lw, lm, uo, ci);
        B.quad(Q(-L2, 2.4, 0.5, uo - L2, 0), Q(L2, 2.4, 0.5, uo + L2, 0), Q(L2, H, D, uo + L2, sl), Q(-L2, H, D, uo - L2, sl), seat, 1, ci);
        B.box(-L2, L2, -2.5, H + 1.2, D, D + 0.5, lw, lm, 0xc4c9cf, { front: [9, 0], top: [9, 0] }, uo);
        const ra = [D + 0.9, H + 5.4], rb = [D * 0.28, H + 4.1];
        // Cubierta arquitectónica clara con faldón de color y costillas estructurales visibles desde vista aérea (deja ver graderío y público delante)
        B.quad(Q(-L2, rb[1], rb[0], uo - L2, 0), Q(L2, rb[1], rb[0], uo + L2, 0), Q(L2, ra[1], ra[0], uo + L2, 1), Q(-L2, ra[1], ra[0], uo - L2, 1), 0xe2e6ec, 8, 0);
        B.box(-L2, L2, rb[1] - 0.55, rb[1] + 0.35, rb[0] - 0.22, rb[0] + 0.18, lw, lm, seat, { front: [0, 0], top: [0, 0] }, uo);
        B.box(-L2, L2, ra[1] - 0.45, ra[1] + 0.35, ra[0] - 0.18, ra[0] + 0.22, lw, lm, seat, { front: [0, 0], top: [0, 0] }, uo);
        if (k % 2 === 0) B.box(-0.28, 0.28, rb[1] + 0.05, ra[1] + 0.38, rb[0], ra[0], lw, lm, 0x5d646e, { front: [9, 0], top: [9, 0] }, uo);
        // de lejos, sin la cara de abajo de la cubierta, la viga, los pilares ni las banderas
        B.near(() => {
          B.quad(Q(-L2, rb[1] - 0.35, rb[0], 0, 0), Q(L2, rb[1] - 0.35, rb[0], 0, 0), Q(L2, ra[1] - 0.35, ra[0], 0, 0), Q(-L2, ra[1] - 0.35, ra[0], 0, 0), 0x5a6068, 0, 0);
          B.box(-L2, L2, rb[1] - 0.35, rb[1], rb[0] - 0.05, rb[0] + 0.05, lw, lm, 0x5a6068);
          if (k % 2 === 0) B.box(-0.25, 0.25, H + 1.2, ra[1] - 0.2, D + 0.05, D + 0.45, lw, lm, 0x7a8088, { front: [9, 0] });
          B.fine(() => {
            // la cubierta cuelga de tirantes: un mástil sobre cada pilar, un cable al borde de delante y otro atrás
            if (k % 2 === 0) {
              const top = [0, ra[1] + 5.5, D + 0.25];
              B.beam([0, ra[1] - 0.2, D + 0.25], top, 0.16, lw, lm, 0x7a8088);
              B.beam(top, [0, rb[1] + 0.05, rb[0] + 0.6], 0.035, lw, lm, 0x3a3f45);
              B.beam(top, [0, (rb[1] + ra[1]) / 2 + 0.05, (rb[0] + ra[0]) / 2], 0.035, lw, lm, 0x3a3f45);
              B.beam(top, [0, H - 1.5, D + 6], 0.035, lw, lm, 0x3a3f45);
              B.beam([0, H - 1.5, D + 6], [0, -2.5, D + 6], 0.09, lw, lm, 0x7a8088);
            }
            // frente de la cubierta (el borde que se ve desde la pista) y correas debajo
            B.box(-L2, L2, rb[1] - 0.9, rb[1], rb[0] - 0.12, rb[0], lw, lm, 0xe9ebee, { front: [0, 0], top: [9, 0] });
            for (const t of [0.33, 0.66]) {
              const yy = rb[1] + (ra[1] - rb[1]) * t - 0.45, zz = rb[0] + (ra[0] - rb[0]) * t;
              B.box(-L2, L2, yy, yy + 0.1, zz - 0.06, zz + 0.06, lw, lm, 0x4a5058);
            }
          });
          fanFlags(L2, D, H, lw, lm, uo, ci);
        });
        for (const [kk, x] of [[0, -L2], [nS - 1, L2]]) if (k === kk) B.quad(Q(x, -2.5, 0.5, 0, 0), Q(x, 2.4, 0.5, 0, 0), Q(x, H + 1.2, D, 0, 0), Q(x, -2.5, D, 0, 0), 0xc4c9cf, 9, 0);
      })) {
        ok++;
        const centro = sample(sc, mkS()), lateral = sg * (W_REAL * lw * T.wr[iOf(sc)] + lm + D / 2);
        contacto.marca(centro.x + centro.rx * lateral, centro.z + centro.rz * lateral,
          2 * L2, D, Math.atan2(-centro.tz, centro.tx), 7, 0.52);
      }
    }
    if (ok) { busy[sg === PS ? 0 : 1].push([s0, s1]); standS.push([(s0 + s1) / 2, sg, s1 - s0]); }
  };
  // la grada de OSM más cercana a la línea de salida (a menos de 280 m), enfrente de boxes (-PS) y paralela a la recta es la principal
  let osmMain = -1;
  if (osmGradas) {
    let bestD = 280 * 280;
    const i0 = iOf(track.salida), i1 = (i0 + 1) % n;
    osmGradas.forEach(([gx, gy, , , ang], ci) => {
      const wx = gx - T.cx, wz = -(gy - T.cy);
      const t0x = T.X[i1] - T.X[i0], t0z = T.Z[i1] - T.Z[i0], t0l = Math.hypot(t0x, t0z) || 1;
      const r0x = -t0z / t0l, r0z = t0x / t0l;
      const lat0 = (wx - T.X[i0]) * r0x + (wz - T.Z[i0]) * r0z;
      if (lat0 * PS >= 0 || Math.abs(lat0) > 75) return;
      const align = Math.abs(Math.cos(ang) * (t0x / t0l) - Math.sin(ang) * (t0z / t0l));
      if (align < 0.85) return;
      const d2 = (wx - T.X[i0]) ** 2 + (wz - T.Z[i0]) ** 2;
      if (d2 < bestD) { bestD = d2; osmMain = ci; }
    });
  }
  yield;
  if (osmGradas) {
    // Gradas reales extraídas de OpenStreetMap: posición, longitud, profundidad y orientación exactas
    for (const [ci, [gx, gy, glen, gdep, ang, gname, sube]] of osmGradas.entries()) {
      yield;
      const wx = gx - T.cx, wz = -(gy - T.cy);
      let ux = Math.cos(ang), uz = -Math.sin(ang);
      // v = (-sin(ang), cos(ang)) en XY apunta hacia la pista; en 3D (Z = -Y) hacia atrás (subiendo asientos) es bx = sin(ang), bz = cos(ang)
      let bx = Math.sin(ang), bz = Math.cos(ang);
      const nl = (gname || "").toLowerCase();
      const isMitte = nl.includes("mitte");
      const D = isMitte ? Math.min(gdep, 17) : clamp(gdep, 12, 30), H = clamp(D * 0.56, 9.5, 16.5);
      const seat = nl.includes("red bull") ? 0x1b459c
        : nl.includes("start") ? 0xc8102e
        : nl.includes("steiermark") ? 0x1f8a5b
        : isMitte ? 0xf2c230
        : STAND_COL[ci % STAND_COL.length];
      // Verificar orientación frente al punto de pista más cercano al centro de la grada (siempre mirando hacia el asfalto)
      let nearI = 0, bd2 = 1e12;
      for (let i = 0; i < n; i += 2) {
        const d2 = (T.X[i] - wx) ** 2 + (T.Z[i] - wz) ** 2;
        if (d2 < bd2) { bd2 = d2; nearI = i; }
      }
      const ni1 = (nearI + 1) % n, ntx = T.X[ni1] - T.X[nearI], ntz = T.Z[ni1] - T.Z[nearI], ntl = Math.hypot(ntx, ntz) || 1;
      const angTrk = Math.acos(clamp(Math.abs(ux * (ntx / ntl) + uz * (ntz / ntl)), 0, 1)) * (180 / Math.PI);
      if (!sube && !esGradaOsmValida(Math.sqrt(bd2), angTrk, gname || "")) continue;
      if (sube ? bx * sube[0] + bz * sube[1] < 0 : (-bx) * (T.X[nearI] - wx) + (-bz) * (T.Z[nearI] - wz) < 0) {
        bx = -bx; bz = -bz; ux = -ux; uz = -uz;
      }
      // Empuje suave con uW (lw=1.15, lm=-W_REAL*lw) + retranqueo de seguridad si el frente o la trasera tocan pista, escapatoria o pit-lane
      let fx0 = wx - bx * (D * 0.5), fz0 = wz - bz * (D * 0.5);
      let pushBack = 0;
      const minClear = T.SH * W_REAL + 3.5;
      for (const fl of [-0.48, -0.24, 0, 0.24, 0.48]) {
        for (const fd of [0, D]) {
          const px = fx0 + ux * (fl * glen) + bx * fd, pz = fz0 + uz * (fl * glen) + bz * fd;
          let td2 = 1e12, ti = 0;
          for (let i = 0; i < n; i += 2) {
            const d2 = (T.X[i] - px) ** 2 + (T.Z[i] - pz) ** 2;
            if (d2 < td2) { td2 = d2; ti = i; }
          }
          const td = Math.sqrt(td2);
          const i1 = (ti + 1) % n, ttx = T.X[i1] - T.X[ti], ttz = T.Z[i1] - T.Z[ti], ttl = Math.hypot(ttx, ttz) || 1;
          const rrx = -ttz / ttl, rrz = ttx / ttl;
          const sideS = ((px - T.X[ti]) * rrx + (pz - T.Z[ti]) * rrz) >= 0 ? 1 : -1;
          const req = Math.max(minClear, T.SH * W_REAL * T.wr[ti] + (sideS === PS ? T.rP[ti] : T.rO[ti]) + 3.5);
          if (td < req) pushBack = Math.max(pushBack, Math.min(36, req - td + 1.5));
          if (realPit) {
            const pd = realPit.dist(px, pz);
            if (pd < 13.0) pushBack = Math.max(pushBack, Math.min(36, 13.0 - pd + 1.5));
          }
        }
      }
      if (pushBack > 0) { fx0 += bx * pushBack; fz0 += bz * pushBack; }
      // Desplazar el conjunto de la tribuna para conservar unidos los módulos.
      if(tramos.length){
        // Primero se busca sitio detrás de las defensas; si no lo hay, basta con no pisar las superficies.
        const invade=(retroceso,zona)=>{
          for(let l=-glen/2-2;l<=glen/2+2;l+=1.5){
            for(let f=0;f<=D+1;f+=1.5){
              const x=fx0+ux*l+bx*(f+retroceso),z=fz0+uz*l+bz*(f+retroceso);
              if(tramos.some(({tramo})=>tramo.sinArboles(x,z,1.15)||zona&&tramo.protegido(x,z,.6)))return true;
            }
          }
          return false;
        };
        const sitio=zona=>{for(let d=0;d<=14;d++)if(!invade(d,zona))return d;return -1};
        const d=Math.max(0,[true,false].map(sitio).find(d=>d>=0)??0);
        fx0+=bx*d;fz0+=bz*d;
      }
      const sNear = nearI * T.ds;
      const nearSideS = ((wx - T.X[nearI]) * (-ntz / ntl) + (wz - T.Z[nearI]) * (ntx / ntl)) >= 0 ? 1 : -1;
      // Una grada medida en la foto no choca con otra por compartir metros de pista (en una horquilla los comparten aunque
      // estén a 90 m): solo si se pisan.
      const planta = { x: fx0 + bx * D / 2, z: fz0 + bz * D / 2, ux, uz, largo: glen, fondo: D };
      const ocupado = (s0, s1) => sube ? isBusy(PS, s0, s1, (h) => !h || seTocanPlantas(h, planta)) : isBusy(PS, s0, s1);
      if (nearSideS === PS && Math.sqrt(bd2) < (T.pitOff + 3.5) * W_REAL + D * 0.6 && ocupado(sNear - glen * 0.45, sNear + glen * 0.45)) continue;
      const nS = Math.max(2, Math.round(glen / 12)), segL = glen / nS, L2 = segL * 0.5 + 0.15, sl = Math.hypot(D - 0.5, H - 2.4);
      const lw = 1.15, lm = -W_REAL * lw;
      const covered = true;
      const st = standStyle(ci === osmMain), tT = kitTramo(st), tE = kitExtremo(st);
      let segOk = 0;
      for (let k = 0; k < nS; k++) {
        const offX = (k + 0.5 - nS * 0.5) * segL, uo = k * segL;
        const sx0 = fx0 + ux * offX, sz0 = fz0 + uz * offX;
        let invadida = false;
        for (const sxC of [-L2, L2]) {
          for (const szC of [0, D * 0.5]) {
            const cxP = sx0 + ux * sxC + bx * szC, czP = sz0 + uz * sxC + bz * szC;
            const tdP = trackDist(cxP, czP);
            if (tdP < T.SH * W_REAL * T.wr[tdNear] + 2.5) { invadida = true; break; }
            if (realPit && realPit.dist(cxP, czP) < 11.5) { invadida = true; break; }
          }
          if (invadida) break;
        }
        if (invadida) continue;
        segOk++;
        contacto.marca(sx0 + bx * D / 2, sz0 + bz * D / 2, 2 * L2, D, Math.atan2(-uz, ux), 7, 0.52);
        const wy = terrH(sx0 + bx * D * 0.35, sz0 + bz * D * 0.35);
        B.atWorld(sx0, wy, sz0, ux, uz, bx, bz, sNear);
        pancarta(L2, lw, lm, uo, ci, k, tT ? 2.4 * H / tT.H : 2.4);
        if (tT) {
          const planos = kitPut(tT, -L2, L2, D, H, 4.5, lw, lm, seat, ci, (ci * 5 + k) % 16, uo, true);
          if (tE && k === 0) kitPut(tE, -L2 - tE.L, -L2, D, H, 4.5, lw, lm, seat, ci, 0, 0, true);
          if (tE && k === nS - 1) kitPut(tE, L2 + tE.L, L2, D, H, 4.5, lw, lm, seat, ci, 0, 0, true);
          fanFlags(L2, D, H, lw, lm, uo, ci, planos);
          continue;
        }
        B.box(-L2, L2, -4.5, 2.4, 0, 0.5, lw, lm, 0xd5d9de, { front: [9, 0], top: [9, 0] }, uo);
        B.near(() => B.panel(-L2, L2, 0.55, 2.15, -0.02, lw, lm, (ci * 5 + k) % 16, 0, 1));
        const Q = (x, y, z, u, v) => [x, y, z, lw, lm, u, v];
        publico(-L2, L2, 2.4, H, 0.5, D, lw, lm, uo, ci);
        B.quad(Q(-L2, 2.4, 0.5, uo - L2, 0), Q(L2, 2.4, 0.5, uo + L2, 0), Q(L2, H, D, uo + L2, sl), Q(-L2, H, D, uo - L2, sl), seat, 1, ci);
        B.box(-L2, L2, -4.5, H + 1.2, D, D + 0.6, lw, lm, 0xc4c9cf, { front: [9, 0], top: [9, 0] }, uo);
        if (covered) {
          const ra = [D + 0.9, H + 5.2], rb = [D * 0.32, H + 4.0];
          B.quad(Q(-L2, rb[1], rb[0], uo - L2, 0), Q(L2, rb[1], rb[0], uo + L2, 0), Q(L2, ra[1], ra[0], uo + L2, 1), Q(-L2, ra[1], ra[0], uo - L2, 1), 0xe2e6ec, 8, 0);
          B.box(-L2, L2, rb[1] - 0.5, rb[1] + 0.35, rb[0] - 0.22, rb[0] + 0.18, lw, lm, seat, { front: [0, 0], top: [0, 0] }, uo);
          B.box(-L2, L2, ra[1] - 0.45, ra[1] + 0.35, ra[0] - 0.18, ra[0] + 0.22, lw, lm, seat, { front: [0, 0], top: [0, 0] }, uo);
          if (k % 2 === 0) B.box(-0.28, 0.28, rb[1] + 0.05, ra[1] + 0.38, rb[0], ra[0], lw, lm, 0x5d646e, { front: [9, 0], top: [9, 0] }, uo);
          B.near(() => {
            B.quad(Q(-L2, rb[1] - 0.35, rb[0], 0, 0), Q(L2, rb[1] - 0.35, rb[0], 0, 0), Q(L2, ra[1] - 0.35, ra[0], 0, 0), Q(-L2, ra[1] - 0.35, ra[0], 0, 0), 0x5a6068, 0, 0);
            if (k % 2 === 0) B.box(-0.25, 0.25, H + 1.2, ra[1] - 0.2, D + 0.05, D + 0.45, lw, lm, 0x7a8088, { front: [9, 0] });
          });
        }
        B.near(() => {
          fanFlags(L2, D, H, lw, lm, uo, ci);
        });
        for (const [kk, x] of [[0, -L2], [nS - 1, L2]]) if (k === kk) B.quad(Q(x, -4.5, 0.5, 0, 0), Q(x, 2.4, 0.5, 0, 0), Q(x, H + 1.2, D, 0, 0), Q(x, -4.5, D, 0, 0), 0xc4c9cf, 9, 0);
      }
      if (segOk > 0) {
        busy[nearSideS === PS ? 0 : 1].push([sNear - glen * 0.45, sNear + glen * 0.45, planta]);
        standS.push([sNear, nearSideS, glen]);
      }
    }
  }
  yield;
  if (vis.grandstands?.length) {
    vis.grandstands.forEach((gs, k) => {
      const defD = gs.main ? (street ? 14 : 22) : (street ? 11 : 16);
      const defH = gs.main ? (street ? 10 : 15) : (street ? 8.5 : 12);
      grandstand(gs.s0, gs.s1, gs.side, gs.depth ?? defD, gs.height ?? defH, gs.colorIdx ?? k, !!gs.main, gs.offset);
    });
  } else if (osmGradas) {
    // Si OSM no incluye grada principal junto a la meta, añadir tribuna frente a boxes y gradas de frenada si hay pocas de OSM
    if (osmMain === -1) {
      grandstand(-170, 140, -PS, 16, 12.5, 0, true);
      if (osmGradas.length < 4) {
        const vr2 = brakes.slice().sort((a, b) => vr[a] - vr[b]).slice(0, 4);
        vr2.forEach((bi, k) => { const sg = track.curv[bi] > 0 ? 1 : -1, sb = bi * T.ds; grandstand(sb - 140, sb - 10, sg, 12, 9.5, k + 1, false); });
      }
    }
  } else {
    grandstand(-170, 140, -PS, street ? 12 : 22, street ? 10 : 15, 0, true); // tribuna principal, enfrente de los boxes
    const vr2 = brakes.slice().sort((a, b) => vr[a] - vr[b]).slice(0, street ? 3 : 5);
    vr2.forEach((bi, k) => { const sg = track.curv[bi] > 0 ? 1 : -1, sb = bi * T.ds; grandstand(sb - 150, sb - 10, sg, street ? 10 : 14, street ? 8 : 10.5, k + 1, false); });
  }
  if (editorMode) B = B_OTROS;
  yield;
  // ---- Segunda pasada de vegetación cercana detrás de la valla (6..28 m) en pistas arboladas y parques semiurbanos
  // Reutiliza el mismo InstancedMesh sin draw calls extra; en vista aérea (tiny) se ocultan solo los que pisarían la pista ensanchada.
  if (!bio.arid && !street) {
    const isSemi = (track.urban ?? 0) > 0;
    const isLush = vis.biome === "alpino" || vis.biome === "bosque" || vis.biome === "tropical";
    const hasCorr = !!vis.forestCorridors?.length;
    const nearBudget = q === 0 ? (isSemi ? (hasCorr ? 85 : 45) : 110) : q === 1 ? (isSemi ? (hasCorr ? 175 : 90) : isLush ? 260 : 160) : (isSemi ? (hasCorr ? 290 : 150) : isLush ? 460 : 250);
    const sStep = isSemi ? (hasCorr ? 14 : 24) : isLush ? 15 : 22;
    const nearPts = [];
    const nearRnd = (() => { let s = 54321 + T.n; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();
    const baseTreeUnit = Math.max(1, T.Wov * 1.05);
    const nearS = mkS();
    const pitMarginS = (s) => {
      const sm = mod(s, T.L);
      return sm >= track.pit.entry - 90 || sm <= track.pit.exit + 90 || pitGap(sm);
    };
    const inStandSpan = (sg, s) => standS.some(([sc, ssg, slen]) => ssg === sg && dCirc(s, sc) < slen * 0.56 + 16);
    for (let pass = 0; pass < 2 && nearPts.length < nearBudget; pass++) {
      for (let s = pass * (sStep * 0.5); s < T.L && nearPts.length < nearBudget; s += sStep) {
        yield;
        const sm = mod(s + (nearRnd() - 0.5) * sStep * 0.55, T.L);
        if (enTunel(sm, 20)) continue;
        if (ovp && (dCirc(sm, ovp.sOver) < (ovp.halfSpan ?? 52) + 22 || dCirc(sm, ovp.sUnder) < 34)) continue;
        sample(sm, nearS);
        const idxS = Math.min(n - 1, Math.floor(sm / T.ds));
        for (const sg of [-1, 1]) {
          if (nearPts.length >= nearBudget) break;
          if (sg === PS && pitMarginS(sm)) continue;
          if (inStandSpan(sg, sm)) continue;
          const runM = sg === PS ? T.rP[idxS] : T.rO[idxS];
          const inCorridor = !!vis.forestCorridors?.some(([a, b]) => sm >= a && sm <= b);
          const band = pass === 0 ? ((inCorridor ? 5.2 : 6.5) + nearRnd() * 8.0) : (13.0 + nearRnd() * 14.5);
          const lat = sg * (SH * W_REAL * T.wr[idxS] + runM + band);
          const x = nearS.x + nearS.rx * lat;
          const z = nearS.z + nearS.rz * lat;
          if (isSemi) {
            // En semiurbanos (Melbourne, Montreal, Miami, Madrid), solo vegetación donde hay parque/bosque
            const fv = useOsmForest ? Math.max(T.env.forest(x, z), T.env.forest(x + nearS.rx * sg * 14, z + nearS.rz * sg * 14)) : park(x, z);
            if (!inCorridor && fv < 0.38) continue;
          } else if (useOsmForest) {
            // Respetar la máscara real OSM de bosque (los corredores arbolados declarados como Kemmel/Blanchimont cierran el bosque junto a la valla)
            const fv = Math.max(T.env.forest(x, z), T.env.forest(x + nearS.rx * sg * 16, z + nearS.rz * sg * 16));
            if (!inCorridor && fv < 0.22 && !(fv > 0.10 && nearRnd() < 0.18)) continue;
          } else {
            const cl = vnoise(x / (E * 0.085) + 31, z / (E * 0.085) + 17);
            if (!inCorridor && cl < (isLush ? 0.34 : 0.48)) continue;
          }
          const td = trackDist(x, z);
          const nearRun = Math.max(T.rP[tdNear], T.rO[tdNear]);
          if (td < SH * W_REAL + nearRun + 4.8) continue;
          if (realPit && realPit.dist(x, z) < 14) continue;
          if (T.env && T.env.wet(x, z)) continue;
          if (lmClear.some(([lx, lz, lr]) => (x - lx) ** 2 + (z - lz) ** 2 < (lr + 10) ** 2)) continue;
          if (gradaClear.some(([gx, gz, gr]) => (x - gx) ** 2 + (z - gz) ** 2 < (gr + 6) ** 2)) continue;
          if (inRealBld(x, z)) continue;
          const minGap = inCorridor ? 6.8 : 8.5;
          if (nearPts.some(([px, pz]) => (px - x) ** 2 + (pz - z) ** 2 < minGap * minGap)) continue;
          // Altura realista en metros reales (arbustos 6..10 m pegados a valla, árboles 12..21 m detrás; en corredores arbolados, copas altas desde la valla)
          const realH = inCorridor ? (10.5 + nearRnd() * 9.5) : band < 11.5 ? (6.5 + nearRnd() * 4.8) : (12.0 + nearRnd() * 9.5);
          const sz = realH / baseTreeUnit;
          const aerialSafe = td >= T.SH * T.Wov + 6 ? 1 : 0;
          nearPts.push([x, z]);
          trees.push([x, terrH(x, z) - 0.85, z, sz, nearRnd(), nearRnd() * Math.PI * 2, nearRnd(), aerialSafe]);
        }
      }
    }
  }
  // Zonas despejadas del circuito (vis.noTreeZones). Se quitan al final para no cambiar el sitio de los demás.
  yield;
  if (vis.noTreeZones?.length) for (let i = trees.length - 1; i >= 0; i--) {
    const [x, , z] = trees[i], d = trackDist(x, z), s = tdNear * T.ds, q = sample(s, mkS());
    const lado = (x - q.x) * q.rx + (z - q.z) * q.rz > 0 ? 1 : -1;
    if (vis.noTreeZones.some(([a, b, sg, m]) => d < m && sg !== -lado && mod(s - a, T.L) <= mod(b - a, T.L))) trees.splice(i, 1);
  }
  // Ordenar: primero los visibles en vista aérea (circuito), al final los pegados a la valla (solo visibles de cerca)
  if (tramos.length) {
    for (let i=trees.length-1;i>=0;i--)
      if (tramos.some(({tramo})=>tramo.sinArboles(trees[i][0],trees[i][2],Math.max(4,trees[i][3]*3))||tramo.protegido(trees[i][0],trees[i][2],1.5))) trees.splice(i,1);
  }
  trees.sort((a, b) => (b[7] ?? 1) - (a[7] ?? 1));
  // Grupos a pie de pista. En HD ya los coloca gente.ts. Cada tramo de 3,3 m
  // sigue el terreno por ambos extremos y comparte el material de las gradas.
  if (!publicoHd) {
    if (editorMode) B = B_GRADAS;
    const celdaArbol = (x, z) => Math.floor(x / 2) * 65536 + Math.floor(z / 2);
    const troncos = new Set(trees.map(([x, , z]) => celdaArbol(x, z)));
    const bordePublico = (i, lado) => {
      const defensa = muroEn(i, lado);
      if (Number.isFinite(defensa)) return defensa;
      if (tramos.length) return Infinity;
      const wp = wallPos(i, lado === PS ? "P" : "O");
      return wp.lw * W_REAL * T.wr[i] + wp.lm + wp.thick + 0.55;
    };
    const sitio = (x, z) => {
      if (enFrente.has(celdaFrente(x, z)) || T.env?.puerto?.enHotel(x, z) || troncos.has(celdaArbol(x, z)) || trackDist(x, z) < W_REAL + 3) return false;
      const i = tdNear, p = sample(i * T.ds, mkS()), lat = (x - p.x) * p.rx + (z - p.z) * p.rz;
      return Math.abs(lat) > bordePublico(i, Math.sign(lat)) + 1.8 &&
        !tramos.some(({ tramo }) => tramo.protegido(x, z, 1) || tramo.sinArboles(x, z, 1)) &&
        !T.env?.wet(x, z) && !inRealBld(x, z) && !huecoCalle?.cerca(x, z, 2) &&
        !(realPit && realPit.dist(x, z) < 14) &&
        !lmClear.some(([a, b, r]) => Math.hypot(x - a, z - b) < r + 1) &&
        !gradaClear.some(([a, b, r]) => Math.hypot(x - a, z - b) < r);
    };
    for (let s = 30; s < T.L; s += 58) {
      if (enTunel(s, 18)) continue;
      const p = sample(s, mkS()), i = iOf(s);
      for (const lado of [-1, 1]) {
        if (isBusy(lado, s - 14, s + 14) || pitGap(s, lado * PS) || hairpinTip(i, lado)) continue;
        const muro = bordePublico(i, lado);
        if (!(muro > 1 && muro < 80)) continue;
        const rx = lado * p.rx, rz = lado * p.rz;
        const altura = d => terrH(p.x + rx * d, p.z + rz * d);
        const ladera = !street && altura(muro + 16) > altura(muro + 4) + 1.3;
        const filas = ladera ? (q < 2 ? 5 : 8) : 2;
        for (let fila = 0; fila < filas; fila++) {
          const d = muro + 5.5 + fila * (ladera ? 1.8 : 1.15);
          for (let j = -2; j <= 2; j++) {
            // Bordes irregulares en los corros, sin consumir el azar del resto del circuito.
            const grupo = Math.sin(i + lado * 3 + j * 7);
            if (fila > 0 && fila >= filas - Math.abs(j) * (1 + grupo)) continue;
            const u = 3.3 * j + 0.3 * (fila % 2);
            const x = p.x + rx * d + p.tx * u, z = p.z + rz * d + p.tz * u;
            if (!sitio(x, z)) continue;
            const dx = p.tx * 1.65, dz = p.tz * 1.65;
            if (!sitio(x - dx, z - dz) || !sitio(x + dx, z + dz)) continue;
            const a = terrH(x - dx, z - dz), b = terrH(x + dx, z + dz);
            if (Math.abs(a - b) > 0.9 || Math.abs(terrH(x, z) - (a + b) / 2) > 0.16) continue;
            contacto.marca(x, z, 3.3, 0.8, Math.atan2(-p.tz, p.tx), 2, 0.24);
            B.atWorld(x, (a + b) / 2, z, p.tx, p.tz, rx, rz, s);
            const punto = (signo, h) => [signo * 1.65, signo * (b - a) / 2 + h, 0, 0, 0, u + signo * 1.65, h];
            B.near(() => B.quad(punto(-1, 0), punto(1, 0), punto(1, 2.25), punto(-1, 2.25), 0xffffff, 19, i % 97 + fila));
          }
        }
      }
    }
    if (editorMode) B = B_OTROS;
  }
  yield;
  const aerialTreeCount = trees.reduce((acc, t) => acc + ((t[7] ?? 1) ? 1 : 0), 0);
  {
    let tgc = collect();
    // dos especies mezcladas en la misma malla: frondosa (copa de varios volúmenes) y conífera (tres pisos)
    const blob = (r, x, y, z, shade) => {
      const g = new THREE.IcosahedronGeometry(r, 0), p = g.attributes.position, nrm = g.attributes.normal, cl = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const l = Math.hypot(p.getX(i), p.getY(i), p.getZ(i)) || 1;
        nrm.setXYZ(i, p.getX(i) / l, p.getY(i) / l, p.getZ(i) / l);
        const k = 0.86 + 0.28 * hash2(Math.round(p.getX(i) * 400) * 0.0225 + x, Math.round(p.getY(i) * 400) * 0.0175 + z);
        p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.9, p.getZ(i) * k);
        const wy = y + p.getY(i), out = Math.hypot(x + p.getX(i), z + p.getZ(i));
        const sh = shade * (0.55 + 0.45 * sstep(0.45, 1.15, wy)) * (0.8 + 0.2 * sstep(0.05, 0.45, out));
        cl[i * 3] = cl[i * 3 + 1] = cl[i * 3 + 2] = sh;
      }
      g.setAttribute("color", new THREE.BufferAttribute(cl, 3));
      tgc.raw(g.translate(x, y, z));
    };
    blob(0.36, 0, 0.82, 0, 1); blob(0.27, 0.22, 0.66, 0.1, 0.9); blob(0.26, -0.2, 0.7, -0.12, 1.08); blob(0.22, 0.02, 1.08, 0.06, 1.14); blob(0.2, -0.05, 0.62, 0.22, 0.95);
    tgc.add(new THREE.CylinderGeometry(0.05, 0.07, 0.55, 6).translate(0, 0.27, 0), [0.5, 0.36, 0.26]);
    const treeGeo = tgc.done();
    tgc = collect();
    blob(0.47, 0, 0.8, 0, 1);
    tgc.add(new THREE.CylinderGeometry(0.05, 0.07, 0.45, 3, 1, true).translate(0, 0.22, 0), [0.5, 0.36, 0.26]);
    const treeFar = tgc.done();
    treeMesh = add(new THREE.InstancedMesh(treeGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }), trees.length));
    vientoCopa(treeMesh.material);
    trees.forEach((t, i) => {
      const s = T.Wov * 1.05 * t[3];
      contacto.marca(t[0], t[2], 0, 0, 0, s * 0.81, i < aerialTreeCount ? 0.54 : 0.32);
      m4.compose(tPos.set(t[0], t[1], t[2]), tQuat.setFromAxisAngle(yUp, t[5]), tScl.set(s, s * (0.81 + 0.38 * t[4]), s * (0.90 + 0.2 * t[6])));
      treeMesh.setMatrixAt(i, m4);
      treeMesh.setColorAt(i, col.setHex(bio.treeA).lerp(c2, t[4]));
    });
    treeMesh.frustumCulled = false; treeMesh.castShadow = true; treeMesh.receiveShadow = true; treeMesh.name = "arboles";
    treeMesh.userData = { near: treeGeo, far: treeFar, aerialCount: aerialTreeCount, fullCount: trees.length };
  }
  B.etapa("TV");
  // Objetos de pista de Blender (PLAN-BLENDER.md, bloque 4a): torre de tele, puente, focos y comisarios. Si no han
  // llegado, sale lo de siempre.
  const kTv = KP("torre_tv"), kPil = KP("puente_pilar"), kTab = KP("puente_tablero");
  const kFoc = KP("torre_focos"), kCom = KP("comisarios");
  // torres de las cámaras de tele (en el mismo sitio que la cámara «Tele» a velocidad normal)
  { const nCam = Math.max(3, Math.round(T.L / 360)), sp = T.L / nCam, h = 9 + sp * 0.012 - 1.5;
    for (let k = 0; k < nCam; k++) {
      const cs = k * sp, sg = -PS;
      if (enSalida(sg, cs)) continue;
      if (isBusy(sg, cs - 8, cs + 8)) continue;
      const st = street, lw = st ? T.SH - 0.08 : 1.7, a = st ? 0.6 : 1.2;
      const ancho=lw*W_REAL*arrAt(T.wr,cs);
      const d=proteger(cs,sg*(ancho+run(sg,iOf(cs))+(st?2.3:.9)),a+1.6);
      if(d===null)continue;
      const lm=Math.abs(d)-ancho;
      if (swapAdd(() => {
        B.at(cs, sg);
        B.box(-a, a, -2, h, -a, a, lw, lm, 0xffffff, { front: [7, 0], side: [7, 0], top: [9, 0] });
        B.near(() => {
          B.box(-a - 0.4, a + 0.4, h, h + 0.25, -a - 0.4, a + 0.4, lw, lm, 0x5b6169, { front: [9, 0], top: [9, 0] });
          B.box(-0.3, 0.5, h + 0.25, h + 0.9, -0.3, 0.3, lw, lm, 0x1a1c20);
        });
      }, kTv && (() => {
        const sc = st ? 0.55 : 1;
        B.at(cs, sg); kitPut(kTv, 0, kTv.L * sc, kTv.D * sc, (h + 0.25) * kTv.H / (kTv.H - 3), 2.5, lw, lm, pitAccent, 0, 0, 0, sg > 0, 0xffffff, 0.4 * sc);
      }), st ? -1 : 0.5) && (dObj.tv.push([cs, sg]), st)) busy[1].push([cs - 6, cs + 6]); // en la calle, las casas dejan sitio a la torre
    } }
  B.etapa("Puente");
  // puentes y pórticos icónicos de publicidad sobre las rectas (explícitos por circuito + automáticos)
  const kAbs = blur(Float32Array.from(track.curv, Math.abs), Math.round(45 / T.ds), n);
  { const bridges = (vis.bridges || []).map((b) => ({ ...b, s: mod(b.s, T.L) })).filter((b) => b.right !== undefined || kAbs[iOf(b.s)] <= 0.0045);
    const stp = Math.max(1, Math.round(20 / T.ds));
    // en un circuito reconstruido solo van los que se han visto en la foto
    for (let i = 0; i < n && !tramos.length && bridges.length < 3; i += stp) {
      const s = i * T.ds;
      if (mod(s, T.L) < 220 || mod(-s, T.L) < 140 || ramp(s) > 0.01) continue;
      let ok = true; for (let d = -70; d <= 70; d += 10) if (kAbs[iOf(s + d)] > 0.0016) ok = false;
      if (!ok || bridges.some((b) => dCirc(b.s, s) < T.L / 5)) continue;
      bridges.push({ s, brand: undefined });
    }
    // En las vistas aéreas el pilar engorda con la pista: su cara interior se acerca 0,7 m por cada vez que crece.
    const holgura = Math.max(0.6, 0.7 * T.Wov / W_REAL - 1.6);
    bridges.forEach(({ s, brand, right, left, angle, cantilever: enFoto, cantileverNormal, width }, bk) => {
      // El decorado se abre con la pista según su anchura en ese punto (wr). Donde es más estrecha que la nominal hay
      // que compensarlo (salvo en los automáticos, que siguen solo donde ya cabían), o el pilar acabaría dentro de la pista ensanchada de las vistas aéreas y no se pondría nunca.
      const i = iOf(s), wr = arrAt(T.wr, s), auto = brand === undefined && !width, lw = (T.SH + 0.02) / (auto ? 1 : Math.min(1, wr));
      const base=lw*W_REAL*wr+1.8, reconstruido=sustituido(s/T.ds), medido=right!==undefined;
      const cantilever=reconstruido?enFoto:cantileverNormal??enFoto;
      // con los pilares medidos en la foto no se busca sitio
      const ang=(angle??0)*Math.PI/180, hondo=medido?-6:-2;
      const [der,izq,pilarD,pilarI]=medido?[right,left,cantilever!==1,cantilever!==-1]:reconstruido?apoyosPuente(s,wr):
        [1,-1].map(sg=>base+(sg===PS?T.rP:T.rO)[i]+(auto?0:holgura)).concat(true,true);
      if(!(der>0&&izq>0))return;
      let rR=der-base,rL=izq-base, lados=[[1,rR,pilarD],[-1,rL,pilarI]].filter(q=>q[2]);
      const cell = brand !== undefined ? brand % 16 : (bk * 6 + 2) % 16;
      // de Blender: los pilares (1 m hacia fuera: en las vistas aéreas el decorado crece y no deben pisar la pista) y,
      // si caben, el tablero de uno a otro (va sobre la pista: no se comprueba), con un rótulo cada 10 m o así
      const pilares = !width && kPil && kTab && (() => {
        for (const [sg, r] of lados) { B.atGirado(s, sg, ang); kitPut(kPil, 0, kPil.L, kPil.D, kPil.H, medido ? 6 : 2.5, lw, r + 1.8, pitAccent, 0, 0, 0, sg > 0, 0xffffff, 1.0); }
      });
      const apoyos = () => {
        B.atGirado(s, 1, ang);
        if (width) { for (const [sg, r] of lados) for (const x of [-0.3, 0.3]) B.box(x * width - 0.8, x * width + 0.8, hondo, 7.2, -0.8, 0.8, lw * sg, (r + 1.8) * sg, 0xb9b5ad, { front: [9, 0], top: [9, 0] }); }
        else for (const [sg, r] of lados) B.box(-0.7, 0.7, hondo, 9.8, -0.7, 0.7, lw * sg, (r + 1.8) * sg, 0xd0d4d9, { front: [9, 0], top: [9, 0] });
      };
      const pasarela = () => {
        apoyos();
        const Lq = [-lw, -(rL + 1.8)], Rq = [lw, rR + 1.8], C = (x, y, e, u, v) => [x, y, 0, e[0], e[1], u, v];
        if (width) {
          // de carretera: losa de hormigón con pretil a los dos lados y asfalto encima
          const w = width / 2, c = 0xb9b5ad;
          B.quad(C(-w, 7, Lq, 0, 0), C(-w, 7, Rq, 9, 0), C(-w, 9.4, Rq, 9, 1), C(-w, 9.4, Lq, 0, 1), c, 9, 0);
          B.quad(C(w, 7, Rq, 0, 0), C(w, 7, Lq, 9, 0), C(w, 9.4, Lq, 9, 1), C(w, 9.4, Rq, 0, 1), c, 9, 0);
          B.quad(C(-w, 7, Rq, 0, 0), C(-w, 7, Lq, 0, 0), C(w, 7, Lq, 0, 0), C(w, 7, Rq, 0, 0), 0x77746e, 0, 0);
          B.quad(C(-w, 8.6, Lq, 0, 0), C(-w, 8.6, Rq, 0, 0), C(w, 8.6, Rq, 0, 0), C(w, 8.6, Lq, 0, 0), 0x6d6f72, 0, 0);
          B.quad(C(-w, 9.4, Rq, 9, 0), C(-w, 9.4, Lq, 0, 0), C(-w, 8.6, Lq, 0, 1), C(-w, 8.6, Rq, 9, 1), c, 9, 0);
          B.quad(C(w, 9.4, Lq, 9, 0), C(w, 9.4, Rq, 0, 0), C(w, 8.6, Rq, 0, 1), C(w, 8.6, Lq, 9, 1), c, 9, 0);
          return;
        }
        B.quad(C(-0.75, 7, Lq, 0, 0), C(-0.75, 7, Rq, 3, 0), C(-0.75, 9.5, Rq, 3, 1), C(-0.75, 9.5, Lq, 0, 1), 0xffffff, 4, cell);
        B.quad(C(0.75, 7, Rq, 0, 0), C(0.75, 7, Lq, 3, 0), C(0.75, 9.5, Lq, 3, 1), C(0.75, 9.5, Rq, 0, 1), 0xffffff, 4, (cell + 5) % 16);
        B.quad(C(-0.75, 9.5, Lq, 0, 0), C(-0.75, 9.5, Rq, 9, 0), C(0.75, 9.5, Rq, 9, 1), C(0.75, 9.5, Lq, 0, 1), 0x8d949c, 8, 0);
        B.quad(C(-0.75, 7, Lq, 0, 0), C(-0.75, 7, Rq, 0, 0), C(0.75, 7, Rq, 0, 0), C(0.75, 7, Lq, 0, 0), 0x5a6068, 0, 0);
        // Cubierta superior de pasarela estilizada con arco/celosía y cristal lateral
        B.quad(C(-0.95, 11.4, Lq, 0, 0), C(-0.95, 11.4, Rq, 9, 0), C(0.95, 11.4, Rq, 9, 1), C(0.95, 11.4, Lq, 0, 1), 0xe2e6ec, 8, 0);
        for (const x of [-0.82, 0.82]) B.quad(C(x, 9.5, Lq, 0, 0), C(x, 9.5, Rq, 14, 0), C(x, 11.35, Rq, 14, 1.85), C(x, 11.35, Lq, 0, 1.85), 0xffffff, 2, bk % 5);
        B.fine(() => {
          // pasarela: barandilla a cada lado del tablero
          const span = Math.round((rL + rR + 3.6 + 2 * lw * W_REAL) / 1.2) * 1.2;
          for (const x of [-0.72, 0.72]) B.quad(C(x, 9.5, Lq, 0, 0), C(x, 9.5, Rq, span, 0), C(x, 10.6, Rq, span, 1), C(x, 10.6, Lq, 0, 1), 0xffffff, 13, 0);
        });
      };
      // También en tramos reconstruidos y con apoyos medidos: comprobar la geometría
      // que se va a conservar, incluida la versión sencilla si no cabe la de Blender.
      const colocar = () => {
        const m = B.mark();
        const tipo = (reconstruido ? ponerFijo : swapAdd)(pasarela, pilares, 0.2);
        if (tipo && B.pisaCalle(m, 2.25)) { B.undo(m); return 0; }
        return tipo;
      };
      let r = colocar();
      // En las vistas en las que la pista se ensancha, un pilar medido puede quedar demasiado cerca, o pisar otro tramo.
      // Si no cabe, se aparta lo justo y, si aún así no, acaba en voladizo por un lado. Un voladizo declarado no se alarga.
      if (!r && !auto) {
        const van = lados.map((q) => q[0]);
        for (const p of reajustesPuente(der - base, izq - base, holgura, van, cantilever)) {
          rR = p.der; rL = p.izq;
          lados = p.lados.map((sg) => [sg, sg > 0 ? rR : rL, true]);
          // el tablero va por encima de la pista: solo cuentan los pilares
          const m = B.mark();
          if (tryAdd(pilares || apoyos, 0.2, undefined, 2.25)) {
            B.undo(m);
            r = ponerFijo(pasarela, pilares);
            break;
          }
        }
      }
      if (r === 2 && !width) {
        B.atGirado(s, 1, ang);
        const span = rL + rR + 5.6 + 2 * lw * W_REAL * arrAt(T.wr, s);
        kitSpan(kTab, [-lw, -(rL + 2.8)], [lw, rR + 2.8], pitAccent, cell, Math.max(1, Math.round(span / 10)));
      }
      if (r) dObj.puente.push([s, 1]);
      else if (brand !== undefined && import.meta.env?.DEV) console.warn(`${track.id}: el puente de ${Math.round(s)} m no cabe y no se dibuja`);
    });
  }
  B.etapa("Edificios");
  // Remate de un edificio de calle (solo de cerca y con calidad 2 o 3): tejado a dos aguas de teja con chimeneas
  // sobre el alero; azotea con pretil, casetón y depósito; en las torres, pretil metálico, máquinas de clima, antenas
  // y, en las más altas, un helipuerto.
  const roofTop = (len, h, dd, lw, lm, c, roof, tower) => {
    const Q = (x, y, z, u, v) => [x, y, z, lw, lm, u, v], x0 = -len / 2, x1 = len / 2;
    if (roof) {
      const y0 = h + 0.7, rh = Math.min(3.4, dd * 0.24), zc = dd / 2, sl = Math.hypot(zc + 0.4, rh), e0 = x0 - 0.3, e1 = x1 + 0.3;
      B.quad(Q(e0, y0, -0.4, e0, sl), Q(e1, y0, -0.4, e1, sl), Q(e1, y0 + rh, zc, e1, 0), Q(e0, y0 + rh, zc, e0, 0), 0xffffff, 12, 0);
      B.quad(Q(e1, y0, dd + 0.4, e1, sl), Q(e0, y0, dd + 0.4, e0, sl), Q(e0, y0 + rh, zc, e0, 0), Q(e1, y0 + rh, zc, e1, 0), 0xffffff, 12, 0);
      for (const x of [x0, x1]) B.quad(Q(x, y0, -0.3, 0, 0), Q(x, y0, dd + 0.3, 0, 0), Q(x, y0 + rh - 0.05, zc, 0, 0), Q(x, y0 + rh - 0.05, zc, 0, 0), c, 0, 0);
      const nCh = 1 + Math.floor(rnd3() * 2);
      for (let j = 0; j < nCh; j++) {
        const cx = x0 + 1.5 + rnd3() * (len - 3), cz = zc + (rnd3() - 0.3) * dd * 0.3;
        B.box(cx - 0.35, cx + 0.35, y0 + rh * 0.5, y0 + rh + 1.1, cz - 0.35, cz + 0.35, lw, lm, 0xb9ab98, { front: [9, 0], top: [9, 0] });
      }
    } else if (!tower) {
      B.box(x0, x1, h + 0.35, h + 1.05, -0.33, -0.08, lw, lm, c, { front: [0, 0], top: [9, 0] });
      B.box(x0, x1, h + 0.35, h + 1.05, dd - 0.05, dd + 0.18, lw, lm, c, { front: [0, 0], top: [9, 0] });
      const cx = x0 + 1 + rnd3() * Math.max(0.5, len - 5), cz = 2 + rnd3() * Math.max(0.5, dd - 6);
      B.box(cx, cx + 2.6, h, h + 2.6, cz, cz + 3, lw, lm, 0xd9d0bf, { front: [9, 0], top: [8, 0] });
      if (rnd3() < 0.6) {
        const tx = x0 + 1 + rnd3() * Math.max(0.5, len - 3), tz = 1 + rnd3() * Math.max(0.5, dd - 3);
        B.box(tx, tx + 1.4, h, h + 1.8, tz, tz + 1.4, lw, lm, 0x8d949c, { front: [8, 0], top: [8, 0] });
      }
    } else {
      B.quad(Q(x0, h, -0.05, x0, 0), Q(x1, h, -0.05, x1, 0), Q(x1, h + 1.1, -0.05, x1, 1), Q(x0, h + 1.1, -0.05, x0, 1), 0xffffff, 13, 0);
      B.quad(Q(x1, h, dd + 0.05, -x1, 0), Q(x0, h, dd + 0.05, -x0, 0), Q(x0, h + 1.1, dd + 0.05, -x0, 1), Q(x1, h + 1.1, dd + 0.05, -x1, 1), 0xffffff, 13, 0);
      if (h > 30 && len > 16 && dd > 15 && rnd3() < 0.5) {
        // helipuerto sobre una losa elevada, con su barandilla de malla
        const cx = 0, cz = dd / 2, r = Math.min(len, dd) / 2 - 0.5;
        B.box(cx - r, cx + r, h, h + 1.2, cz - r, cz + r, lw, lm, 0x6d747c, { front: [9, 0], top: [9, 0] });
        B.quad(Q(cx - r, h + 1.22, cz - r, -r, -r), Q(cx + r, h + 1.22, cz - r, r, -r), Q(cx + r, h + 1.22, cz + r, r, r), Q(cx - r, h + 1.22, cz + r, -r, r), 0xffffff, 14, 0);
      } else {
        const n2 = 2 + Math.floor(rnd3() * 4);
        for (let j = 0; j < n2; j++) {
          const ax = x0 + 1.5 + rnd3() * Math.max(0.5, len - 5), az = 1.5 + rnd3() * Math.max(0.5, dd - 5), aw = 1.6 + rnd3() * 2;
          B.box(ax, ax + aw, h, h + 1.3 + rnd3(), az, az + 1.6 + rnd3() * 1.5, lw, lm, 0xa9afb5, { front: [8, 0], top: [8, 0] });
        }
        const mx = x0 + 2 + rnd3() * Math.max(0.5, len - 4), mz = 2 + rnd3() * Math.max(0.5, dd - 4);
        B.beam([mx, h, mz], [mx, h + 6 + rnd3() * 8, mz], 0.08, lw, lm, 0xd0d4d9);
      }
    }
  };
  yield;
  // ---- Hitos icónicos del circuito (Bloque 5.4 / Plan 3D v2): silueta procedural inmediata + carga híbrida .glb bajo demanda
  if (lmPlaced.length) {
    // (de dos caras: los monumentos de Blender tienen cubiertas y lonas de una sola cara)
    const lmMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.14, flatShading: true, side: THREE.DoubleSide });
    lmMat.onBeforeCompile = (sh) => {
      sh.uniforms.uFlood = U.uFlood;
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uFlood;")
        .replace("vec3 totalEmissiveRadiance = emissive;", "vec3 totalEmissiveRadiance = emissive + vColor.rgb * (max(0.0, max(vColor.r, max(vColor.g, vColor.b)) - 0.95) * (0.45 + 1.15 * uFlood) + uFlood * 0.22);");
    };
    lmMat.customProgramCacheKey = () => "hito-placeholder";
    for (const { spec, lx, lz, gy, yaw, px, pz, sc } of lmPlaced) {
      // monumentos rehechos en Blender (bloque 6): con el frente mirando a la pista
      const kh = HITO_TPL.get(`${track.id}_${spec.id}`);
      if (kh) {
        const grp = new THREE.Group(), d = kh.datos, rot = Math.atan2(px - lx, pz - lz);
        // (el sitio y la escala salen de sitioHito, al colocar los monumentos)
        grp.position.set(lx, gy, lz); grp.rotation.y = rot; grp.scale.setScalar(sc ?? spec.height / (d.alto || kh.H));
        grp.name = `hito_${spec.id}`;
        const g = kitGeo(kh, spec.accent); envResDispose.push(g);
        const m = new THREE.Mesh(g, lmMat); m.castShadow = m.receiveShadow = true; grp.add(m);
        const kp = HITO_TPL.get(`${track.id}_${spec.id}_pantalla`);
        if (kp) {
          const gp = kitGeo(kp), mp = spec.id === "flame_towers" ? llamasMat(U.uTime, U.uFlood) : esferaMat([0, 34, 0], U.uTime, U.uFlood);
          envResDispose.push(gp, mp);
          grp.add(new THREE.Mesh(gp, mp));
        }
        add(grp);
        continue;
      }
      // norias de Blender (bloque 5): la base y la rueda van aparte para que gire solo la rueda (alrededor de su eje)
      if (spec.shape === "ferris") {
        const fl = spec.id === "singapore_flyer" ? "flyer" : "noria", kb = KE(`${fl}_base`), kr = KE(`${fl}_rueda`);
        if (kb && kr) {
          const d = kr.datos, grp = new THREE.Group();
          grp.position.set(lx, gy, lz); grp.rotation.y = yaw; grp.scale.setScalar(spec.height / d.alto); grp.name = `hito_${spec.id}`;
          const gb = kitGeo(kb, spec.accent), gr = kitGeo(kr, spec.accent);
          envResDispose.push(gb, gr);
          const base = new THREE.Mesh(gb, lmMat), wheel = new THREE.Mesh(gr, lmMat);
          wheel.position.y = d.eje;
          for (const m of [base, wheel]) { m.castShadow = m.receiveShadow = true; grp.add(m); }
          add(grp); ferrisWheel = wheel;
          continue;
        }
      }
      const phGeo = buildLandmarkPlaceholder(THREE, spec);
      // la silueta sale mientras no llega el monumento, y su sitio está pensado para el centro, no para la huella: en
      // Shanghái el pabellón de repuesto tapaba la curva 1. Si pisa la pista o la escapatoria, mejor nada
      // (el hotel de Yas Marina sí va por encima de la pista)
      if (spec.shape !== "arch_hotel" && pisaPista(phGeo, lx, lz, yaw)) { phGeo.dispose(); continue; }
      const phMesh = add(new THREE.Mesh(phGeo, lmMat));
      phMesh.position.set(lx, gy, lz);
      phMesh.rotation.y = yaw;
      phMesh.castShadow = true;
      phMesh.receiveShadow = true;
      phMesh.frustumCulled = true;
      phMesh.name = `hito_${spec.id}`;
      // Si el .glb existe en public/assets/landmarks/manifest.json, se descarga bajo demanda y sustituye al placeholder
      const modelo = modLoadLandmarkGlb(track.id, spec.id);
      montarHitos.push(() => modelo.then((tpl) => {
        if (!tpl || !alive3d || !world || !all.includes(phMesh)) return;
        const grp = new THREE.Group();
        grp.position.set(lx, gy - 0.5, lz);
        grp.rotation.y = yaw;
        grp.name = `hito_glb_${spec.id}`;
        const modelGrp = new THREE.Group();
        modelGrp.scale.setScalar(spec.height);
        for (const p of tpl.parts) {
          const m = new THREE.Mesh(p.geo, p.mat);
          m.castShadow = true;
          m.receiveShadow = true;
          m.userData.sharedGeo = true;
          m.userData.sharedMat = true;
          modelGrp.add(m);
        }
        // Plaza de piedra clara y zócalo metálico sobrio bajo esculturas monumentales (estilo acero Corten del Toro de Spielberg)
        if (spec.shape === "bull_monument") {
          const pr = Math.max(12, spec.height * 0.44), ph = Math.max(3.6, spec.height * 0.12);
          const plinth = new THREE.Mesh(
            new THREE.CylinderGeometry(pr * 0.90, pr * 1.12, ph + 8, 22),
            new THREE.MeshStandardMaterial({ color: 0xcfd3d6, roughness: 0.86, metalness: 0.04 })
          );
          plinth.position.y = (ph - 8) * 0.5;
          plinth.castShadow = true;
          plinth.receiveShadow = true;
          grp.add(plinth);
          const rim = new THREE.Mesh(
            new THREE.CylinderGeometry(pr * 0.94, pr * 0.96, 0.7, 22),
            new THREE.MeshStandardMaterial({ color: 0x5c4a3e, roughness: 0.65, metalness: 0.35 })
          );
          rim.position.y = ph + 0.05;
          rim.receiveShadow = true;
          grp.add(rim);
          modelGrp.position.y = ph + 0.4;
        }
        grp.add(modelGrp);
        add(grp);
        phMesh.visible = false;
        if (spec.shape === "ferris" && world?.trackKit) world.trackKit.setFerrisTarget(modelGrp);
      }));
    }
  }
  // paleta y textura de las manzanas de cada ciudad (también para los edificios reales de Overture de los semiurbanos)
  const isBay = urbanStyle === "bahia", isNeon = urbanStyle === "neones", isStone = urbanStyle === "piedra";
  const tower = isBay || isNeon;
  const PAL = isNeon ? [0x242834, 0x352e2a, 0x2a3344, 0x3b2c36, 0x2e353d, 0x453a2c, 0x1f2530]
    : isBay ? [0x6f8fa6, 0x8aa5b5, 0x5c7a8c, 0xaab8c2, 0x7d9aa0, 0xd9dcdf, 0x9bb7c9]
    : isStone ? [0xe4d5b7, 0xd8c39e, 0xcfb68e, 0xe8ddc6, 0xcab087, 0xdfd0b2]
    : [0xe9dcc0, 0xd9b77e, 0xe3a68a, 0xefe2a8, 0xf1ede4, 0xe9b9a9, 0xcfc3a8, 0xf0d6b0];
  const BAKU_GLASS = [0x4e7392, 0x6486a0, 0x3f5e78, 0x7693a8];
  const cityPat = isNeon ? 15 : isBay ? 6 : isStone ? 16 : 5;
  const h21js = (x, z) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); };
  /**
   * Edificios reales de Overture (env-tracks/<id>.json, «edificios»: [x, y, ancho, fondo, alto, ángulo] en el plano
   * 2D del mapa) al formato de las manzanas: [x, y, z, ancho, alto, fondo, ángulo, color, holgura]. Pasan los mismos
   * filtros que las manzanas procedurales, comprobados en el centro y en el contorno de la huella (cada 12 m como
   * mucho): lejos de la pista y su escapatoria, de las gradas y de los boxes, fuera del agua y de los hitos. El ángulo
   * se conserva al pasar a 3D: el eje u = (cos a, sen a) del mapa es (cos a, -sen a) en XZ, que es el giro +a en Y.
   */
  function* realCity() {
    let edificios = 0;
    const out = [], sq = mkS();
    const pitZone = (sm) => sm >= track.pit.entry - 40 || sm <= track.pit.exit + 40;
    for (const [gx, gy, w, d, h0, ang] of realBld) {
      if (++edificios % 32 === 0) yield;
      const x = gx - T.cx, z = -(gy - T.cy), rad = Math.hypot(w, d) / 2;
      if (lmClear.some(([lx, lz, lr]) => Math.hypot(x - lx, z - lz) < lr + rad)) continue;
      if (gradaClear.some(([qx, qz, qr]) => Math.hypot(x - qx, z - qz) < qr + rad)) continue;
      const ux = Math.cos(ang), uz = -Math.sin(ang), vx = -uz, vz = ux;
      // centro y contorno de la huella
      const P = [[x, z]], nu = Math.max(1, Math.ceil(w / 12)), nv = Math.max(1, Math.ceil(d / 12));
      for (let k = 0; k <= nu; k++) for (const sv of [-1, 1]) { const a2 = (k / nu - 0.5) * w; P.push([x + ux * a2 + vx * sv * d / 2, z + uz * a2 + vz * sv * d / 2]); }
      for (let k = 1; k < nv; k++) for (const su of [-1, 1]) { const b3 = (k / nv - 0.5) * d; P.push([x + ux * su * w / 2 + vx * b3, z + uz * su * w / 2 + vz * b3]); }
      let ok = true, slack = 1e9, yMin = 1e9;
      for (const [px, pz] of P) {
        const td = trackDist(px, pz), i = tdNear, sm = i * T.ds;
        const need = Math.max(T.SH * T.Wov + 8, T.SH * W_REAL * T.wr[i] + Math.max(T.rP[i], T.rO[i]) + 32);
        if (td < need || T.env.wet(px, pz) || T.env.puerto?.enExplanada(px, pz) || T.env.puerto?.enHotel(px, pz) || enFrente.has(celdaFrente(px, pz))) { ok = false; break; }
        if (realPit && realPit.dist(px, pz) < 25) { ok = false; break; }
        sample(sm, sq);
        const sg = (px - sq.x) * sq.rx + (pz - sq.z) * sq.rz >= 0 ? 1 : -1, run0 = T.SH * W_REAL * T.wr[i] + (sg === PS ? T.rP[i] : T.rO[i]);
        // gradas del lado del punto (las temporales de las calles y las procedurales) y edificio de boxes
        if (td < run0 + 50 && standS.some(([sc, ssg, slen]) => ssg === sg && dCirc(sm, sc) < slen * 0.5 + 20)) { ok = false; break; }
        if (sg === PS && pitZone(sm) && td < run0 + 70) { ok = false; break; }
        slack = Math.min(slack, td - need);
        yMin = Math.min(yMin, terrH(px, pz));
      }
      if (!ok) continue;
      // la base en el punto más bajo de la huella (en ladera no flota) y la azotea a su altura sobre el centro
      const yC = terrH(x, z), h = h0 + Math.min(30, Math.max(0, yC - yMin));
      const hc = h21js(x + 0.7, z - 1.9);
      const bCol = isStone && h0 >= 25 ? BAKU_GLASS[Math.floor(hc * BAKU_GLASS.length)] : PAL[Math.floor(hc * PAL.length)];
      out.push([x, yMin, z, w, h, d, ang, bCol, slack]);
    }
    return out;
  };
  /** Dibuja las manzanas (cubos con tejado y siluetas de Blender, en 4 cuadrantes). Sin calle: cubos de azotea plana. */
  const drawCity = (list, conCalle) => {
    if (!list.length) return;
    if (street) ejes.set(...ejesBarrio(list));
    for (const [x, , z, w, , d, a] of list) contacto.marca(x, z, w, d, a, 7, 0.46);
    // primero las que están cerca de la pista: solo esas dan sombra, con una copia que se dibuja únicamente en la
    // sombra (capa 1; la cámara solo ve la 0). Las de lejos no se ven con detalle y su sombra no se aprecia.
    list.sort((a, b) => a[8] - b[8]);
    // siluetas de Blender (bloque 3b): las manzanas a menos de 250 m de la pista llevan una de las siluetas ligeras del
    // estilo (las de más de 25 m, una «alta»); una de cada cuatro sigue siendo un bloque sencillo con su tejado, igual
    // que las de teja. Las de más lejos, cubos.
    const farV = conCalle ? CITY_FAR.get(urbanStyle) || [] : [], cubo = [], porV = farV.map(() => []);
    list.forEach((b, k) => {
      // las de teja a dos aguas (Mónaco) se quedan como están: su tejado es lo que más se ve desde arriba
      const teja = conCalle && !tower && !isStone && h21js(b[0], b[2]) < 0.55;
      if (!farV.length || b[8] >= 250 || teja || h21js(b[2], b[0]) < 0.25) { cubo.push(k); return; }
      const alta = b[4] > 25, cand = farV.map((_, i) => i).filter((i) => farV[i].alta === alta);
      const pool = cand.length ? cand : farV.map((_, i) => i);
      porV[pool[Math.floor(h21js(b[0] + 1.3, b[2]) * pool.length) % pool.length]].push(k);
    });
    const qq = new THREE.Quaternion(), vv = new THREE.Vector3(), sc3 = new THREE.Vector3(), yAx = new THREE.Vector3(0, 1, 0);
    const pon = ([x, y, z, w, h, d, a]) => m4.compose(vv.set(x, y - CITY_ZOC, z), qq.setFromAxisAngle(yAx, a), sc3.set(w, h + CITY_ZOC, d));
    const setCityBounds = (im, idxs) => {
      const bb = new THREE.Box3();
      for (const k of idxs) {
        const [x, y, z, w, h, d] = list[k], r = Math.hypot(w, d) * 0.55;
        bb.expandByPoint(vv.set(x - r, y - CITY_ZOC, z - r));
        bb.expandByPoint(vv.set(x + r, y + h + 4, z + r));
      }
      im.boundingSphere = bb.getBoundingSphere(new THREE.Sphere());
      im.frustumCulled = true;
    };
    const quadOf = (x, z) => (x >= 0 ? 1 : 0) + (z >= 0 ? 2 : 0);
    // Dividir cubos, tejados y siluetas en 4 cuadrantes espaciales (2×2) con boundingSphere y frustumCulled = true
    const boxGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const cMatBase = cityMat(cityPat);
    const rMatGab = cityMat(cityPat, 1), rMatTop = cityMat(cityPat, 2);
    envResDispose.push(boxGeo, cMatBase, rMatGab, rMatTop);
    const cuboQ = [[], [], [], []];
    cubo.forEach((k) => cuboQ[quadOf(list[k][0], list[k][2])].push(k));
    if (opt.hd) {
      for (const k of cubo) manzanasHd.push({ b: list[k], geo: null, teja: conCalle && !tower && !isStone && h21js(list[k][0], list[k][2]) < 0.55 });
      farV.forEach((fv, i) => { for (const k of porV[i]) manzanasHd.push({ b: list[k], geo: fv.geo, teja: false }); });
    }
    for (const qIdx of cuboQ) {
      if (!qIdx.length) continue;
      const city = add(new THREE.InstancedMesh(boxGeo, cMatBase, qIdx.length));
      city.userData.sharedGeo = true; city.userData.sharedMat = true;
      qIdx.forEach((k, j) => { pon(list[k]); city.setMatrixAt(j, m4); city.setColorAt(j, col.setHex(list[k][7])); });
      city.castShadow = false; city.receiveShadow = true; setCityBounds(city, qIdx);
      const nNear = qIdx.filter((k) => list[k][8] < 140).length;
      if (nNear) {
        const cs = add(new THREE.InstancedMesh(boxGeo, cMatBase, nNear));
        cs.userData.sharedGeo = true; cs.userData.sharedMat = true;
        cs.instanceMatrix = city.instanceMatrix; cs.instanceColor = city.instanceColor; cs.count = nNear; cs.layers.set(1); cs.castShadow = true;
        setCityBounds(cs, qIdx.slice(0, nNear));
      }
      const gab = [], top = [];
      qIdx.forEach((k, j) => ((conCalle && !tower && !isStone && h21js(list[k][0], list[k][2]) < 0.55) ? gab : top).push([k, j]));
      for (const [geo, pairs, rMat] of [[CITY_GABLE, gab, rMatGab], [CITY_TOP, top, rMatTop]]) {
        if (!pairs.length) continue;
        const r = add(new THREE.InstancedMesh(geo, rMat, pairs.length));
        pairs.forEach(([, jSrc], j) => { city.getMatrixAt(jSrc, m4); r.setMatrixAt(j, m4); city.getColorAt(jSrc, col); r.setColorAt(j, col); });
        r.receiveShadow = true; r.visible = q >= 2; r.name = "tejados"; r.userData.sharedGeo = true; r.userData.sharedMat = true;
        setCityBounds(r, pairs.map(([k]) => k));
        cityRoofs.push(r);
      }
    }
    // una malla instanciada por silueta y cuadrante, con su sombra y culling espacial
    farV.forEach((fv, i) => {
      const idx = porV[i];
      if (!idx.length) return;
      const silQ = [[], [], [], []];
      idx.forEach((k) => silQ[quadOf(list[k][0], list[k][2])].push(k));
      for (const qIdx of silQ) {
        if (!qIdx.length) continue;
        const mm = add(new THREE.InstancedMesh(fv.geo, cMatBase, qIdx.length));
        qIdx.forEach((k, j) => { pon(list[k]); mm.setMatrixAt(j, m4); mm.setColorAt(j, col.setHex(list[k][7])); });
        mm.castShadow = true; mm.receiveShadow = true; setCityBounds(mm, qIdx); mm.userData.sharedGeo = true; mm.userData.sharedMat = true; mm.name = "siluetas";
      }
    });
  };
  // calles: una fila de edificios a cada lado, pegados a la acera, y manzanas detrás con identidad por ciudad
  if (street) {
    // edificios de Blender (bloque 3): el que mejor encaja con la altura buscada, sin repetir el de al lado
    const cityK = CITY_TPL.get(urbanStyle) || [], cityT = cityK.filter((c) => c.torre), cityN = cityK.filter((c) => !c.torre);
    let prevCity = null;
    const hashS = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
    const pickCity = (torre, h, j) => {
      const pool = (torre ? cityT : cityN).length ? (torre ? cityT : cityN) : torre ? cityN : cityT;
      let best = null, bd = 1e9;
      for (const c of pool) {
        if (c.k === prevCity) continue;
        const d = Math.abs(c.tpl.H - h) + hashS(j, c.tpl.H) * 4;
        if (d < bd) { bd = d; best = c; }
      }
      prevCity = best?.k ?? null;
      return best;
    };
    for (const sg of [1, -1]) {
      let s = 0;
      while (s < T.L) {
        yield;
        const curvy = Math.abs(track.curv[iOf(s)]) > 0.01, len = curvy ? 7 + rnd2() * 5 : 12 + rnd2() * 14;
        if (rnd2() < 0.12) { s += 8 + rnd2() * 8; continue; } // bocacalle
        const sc = s + len / 2;
        if (!isBusy(sg, s, s + len) && !(sg === PS && ramp(sc) > 0.02)) {
          // Bakú mezcla fachada histórica de piedra caliza (100% en las curvas del casco viejo) con torres de cristal en bulevares rectos
          const bakuModern = isStone && !curvy && rnd2() < 0.24;
          const isT = tower || bakuModern;
          const bPat = isNeon ? 15 : isT ? 6 : isStone ? 16 : 5;
          const h = isNeon ? 18 + rnd2() * 34 : isT ? 16 + rnd2() * 26 : isStone ? 11 + rnd2() * 11 : 10 + rnd2() * 15;
          const D = 12 + rnd2() * 10;
          const c = bakuModern ? BAKU_GLASS[Math.floor(rnd2() * BAKU_GLASS.length)] : PAL[Math.floor(rnd2() * PAL.length)];
          const seed = Math.floor(rnd2() * 50), roof = !isT && !isStone && rnd2() < 0.5;
          const lw = T.SH - 0.08; let lm = run(sg, iOf(sc)) + 3;
          if (tramos.length) {
            // Detrás de la defensa medida, aunque haya que retirarlo de la acera. Si no cabe, no hay edificio.
            // Donde no hay defensa (la entrada a boxes) no se sabe qué queda dentro: tampoco.
            const q = sample(sc, mkS());
            if (distanciaDefensa(tramos, q, sg) > 100) { s += len; continue; }
            const h = Math.hypot(q.tx, q.tz) || 1, aw = lw * W_REAL * arrAt(T.wr, sc), tope = lm + 45;
            while (lm <= tope && !huellaLibre(q.x + q.rx * sg * (aw + lm + D / 2), q.z + q.rz * sg * (aw + lm + D / 2), q.tx / h, q.tz / h, len + 2, D + 4)) lm += 3;
            if (lm > tope) { s += len; continue; }
          }
          // en la orilla no hay edificio: comprobar centro y esquinas de la huella para no invadir dársenas (Mónaco)
          const pc = sample(sc, mkS()), lat0 = sg * (lw * W_REAL + lm), latC = sg * (lw * W_REAL + lm + D / 2), lat1 = sg * (lw * W_REAL + lm + D + 2);
          const ht = Math.hypot(pc.tx, pc.tz) || 1, btx = (pc.tx / ht) * (len * 0.5 + 1), btz = (pc.tz / ht) * (len * 0.5 + 1);
          const wet = T.env && (
            T.env.wet(pc.x + pc.rx * latC, pc.z + pc.rz * latC) ||
            T.env.wet(pc.x + pc.rx * lat0 + btx, pc.z + pc.rz * lat0 + btz) ||
            T.env.wet(pc.x + pc.rx * lat0 - btx, pc.z + pc.rz * lat0 - btz) ||
            T.env.wet(pc.x + pc.rx * lat1 + btx, pc.z + pc.rz * lat1 + btz) ||
            T.env.wet(pc.x + pc.rx * lat1 - btx, pc.z + pc.rz * lat1 - btz) ||
            // ni en el muelle ni en la explanada del puerto
            (enFrente.size && [lat0, latC, lat1].some((l) => [0, 0.5, 1, -0.5, -1].some((k) => enFrente.has(celdaFrente(pc.x + pc.rx * l + btx * k, pc.z + pc.rz * l + btz * k))))) ||
            (T.env.puerto && [lat0, latC, lat1].some((l) => [0, 1, -1].some((k) => !T.env.puerto.casa(pc.x + pc.rx * l + btx * k, pc.z + pc.rz * l + btz * k))))
          );
          // Singapur: en las curvas (el casco antiguo), shophouses de soportales entre las torres
          const ck = cityK.length ? pickCity(isT && !(isBay && curvy && hashS(sc, sg) < 0.6), h, sc * 0.37 + sg) : null;
          const antes = B.mark();
          if (!wet && ck) for (const dd of [D, D * 0.5]) { if (tryAdd(() => {
            B.at(sc, sg);
            // retranqueada lo que vuelan balcones, aleros y marquesinas (hasta 3 m), para no pisar la línea de fachada de siempre
            const vuelo = (ck.tpl.zv ?? 0) * (dd / ck.tpl.D);
            kitPut(ck.tpl, -len / 2, len / 2, dd, ck.tpl.H, 7, lw, lm, c, seed, Math.floor(hashS(sc, 3.1 * sg) * 16), 0, sg > 0, 0xffffff, vuelo);
            if (!isT && !isStone) rnd2(); // el mismo azar que el edificio de siempre: el resto de la ciudad no se mueve
          }, 1)) break; }
          if (!wet && !ck) for (const dd of [D, D * 0.5]) if (tryAdd(() => {
            B.at(sc, sg);
            B.box(-len / 2, len / 2, -4, h, 0, dd, lw, lm, c, { front: [bPat, seed], top: [8, 0] });
            if (roof) B.box(-len / 2 - 0.3, len / 2 + 0.3, h, h + 0.7, -0.4, dd + 0.4, lw, lm, 0xa65a3a, { front: [9, 0], top: [8, 0] });
            else if (!isT) B.near(() => B.box(-len / 2 - 0.25, len / 2 + 0.25, h - 0.5, h + 0.35, -0.35, dd + 0.2, lw, lm, isStone ? 0xcab897 : 0x8f887d, { front: [9, 0], top: [8, 0] }));
            if (!isT) B.near(() => B.box(-len / 2 - 0.1, len / 2 + 0.1, isStone ? 4.25 : 3.85, isStone ? 4.55 : 4.15, -0.22, dd + 0.1, lw, lm, isStone ? 0xd0be9d : 0xa59d8e, { front: [9, 0] }));
            if (!isT && !isStone && rnd2() < 0.25) B.near(() => B.panel(-len / 2 + 1, Math.min(len / 2 - 1, -len / 2 + 9), 4.2, 5.8, -0.05, lw, lm, Math.floor(rnd2() * 16), 0, 1));
            B.fine(() => roofTop(len, h, dd, lw, lm, c, roof, isT));
          }, 1)) break;
          // plazas y jardines (vis.sinCasas): la casa se monta y se quita, para que el azar no mueva las demás
          if (vis.sinCasas?.some(([a, b, l]) => (l === 0 || l === sg) && sc >= a && sc <= b)) B.undo(antes);
        }
        s += len;
      }
    }
    // manzanas lejos de la pista (no se ensanchan). Las calles siguen la pista (cada bloque se orienta como el tramo
    // más cercano); Mónaco crece ladera arriba, Singapur y Las Vegas usan el DSM y Bakú combina piedra histórica y torres.
    // con edificios reales de Overture se usan esos; si no, las manzanas procedurales de siempre
    const list = realBld ? yield* realCity() : [], ext = E * 0.72 + 260, used = new Set(), CS = 12;
    const free = (x, z, r) => { for (let a = Math.floor((x - r) / CS); a <= Math.floor((x + r) / CS); a++) for (let b2 = Math.floor((z - r) / CS); b2 <= Math.floor((z + r) / CS); b2++) if (used.has(a + "," + b2)) return false; return true; };
    const take = (x, z, r) => { for (let a = Math.floor((x - r) / CS); a <= Math.floor((x + r) / CS); a++) for (let b2 = Math.floor((z - r) / CS); b2 <= Math.floor((z + r) / CS); b2++) used.add(a + "," + b2); };
    for (let t = 0; !realBld && t < 14000 && list.length < 2600; t++) {
      if (t % 128 === 0) yield;
      const x = (rnd2() * 2 - 1) * ext, z = (rnd2() * 2 - 1) * ext, w = 12 + rnd2() * 20, d = 12 + rnd2() * 18;
      const dist = trackDist(x, z), near = tdNear, need = Math.max(T.SH * T.Wov + 8, T.SH * W_REAL + 32) + Math.hypot(w, d) / 2;
      const rad = Math.max(w, d) * 0.58;
      const wetBlk = T.env && (
        T.env.wet(x, z) || T.env.wet(x + rad, z + rad) || T.env.wet(x + rad, z - rad) ||
        T.env.wet(x - rad, z + rad) || T.env.wet(x - rad, z - rad)
      );
      if (dist < need || park(x, z) > 0.3 || wetBlk || !free(x, z, rad) || lmClear.some(([lx, lz, lr]) => Math.hypot(x - lx, z - lz) < lr + rad)) continue;
      const nx = (near + 2) % n, ang = Math.atan2(-(T.Z[nx] - T.Z[near]), T.X[nx] - T.X[near]) + (rnd2() - 0.5) * 0.15;
      let h, bCol;
      if (tower) {
        const above = T.env ? T.env.abs(x, z) - (-T.env.sea + 2) : 0;
        h = above > 20 ? above * (0.9 + rnd2() * 0.2) : (isNeon ? 18 + rnd2() * 30 : 14 + rnd2() * 22);
        bCol = PAL[Math.floor(rnd2() * PAL.length)];
      } else if (isStone) {
        const modern = dist - need > 35 && rnd2() < 0.26;
        h = modern ? 27 + rnd2() * 26 : 10 + rnd2() * 11;
        bCol = modern ? BAKU_GLASS[Math.floor(rnd2() * BAKU_GLASS.length)] : PAL[Math.floor(rnd2() * PAL.length)];
      } else {
        h = 9 + rnd2() * 12 + (T.env ? 26 * sstep(15, 110, T.env.abs(x, z)) : 0);
        bCol = PAL[Math.floor(rnd2() * PAL.length)];
      }
      h = Math.min(h, 14 + (dist - need) * (tower || isStone ? 1.3 : 0.6));
      if (isStone && h < 25) bCol = PAL[Math.floor(rnd2() * PAL.length)];
      take(x, z, rad);
      list.push([x, terrH(x, z), z, w, h, d, ang, bCol, dist - need]);
    }
    // Con tramos, las escapatorias medidas llegan más lejos que las del juego normal: fuera las manzanas que las pisen.
    const libres = [];
    if (tramos.length) for (let i = 0; i < list.length; i++) {
      if (i % 16 === 0) yield;
      const [x, , z, w, , d, a] = list[i];
      if (huellaLibre(x, z, Math.cos(a), -Math.sin(a), w, d)) libres.push(list[i]);
    }
    yield;
    drawCity(tramos.length ? libres : list, true);
  } else if (realBld) {
    // semiurbanos (Miami, Madrid, Melbourne, Montreal): pabellones y edificios reales, sin aceras pegadas a la pista
    drawCity(yield* realCity(), false);
  }
  B.etapa("Focos");
  // torres de focos de las carreras de noche: celosía estilizada con batería LED inclinada sobre la pista
  if (night) for (let k = 0; k < Math.floor(T.L / 85); k++) {
    const s0 = 40 + k * 85, sg = k % 2 ? PS : -PS;
    if ((sg === PS && ramp(s0) > 0.02) || enSalida(sg, s0)) continue;
    let s = s0, lw = T.SH - 0.08, lm = run(sg, iOf(s)) + 2.2;
    const reconstruido = sustituido(s / T.ds);
    if (reconstruido) {
      // Detrás de la primera defensa. Si ahí hay un acceso o un quiebro, en el sitio más próximo que valga.
      let d = null;
      for (let k = 0; k <= 36 && d === null; k += 4) for (const c of k ? [s0 + k, s0 - k] : [s0]) {
        if (!sustituido(mod(c, T.L) / T.ds)) continue;
        const q = sample(c, mkS()), x = sitioProtegido(tramos, q, sg);
        if (x !== null && trackDist(q.x + sg * x * q.rx, q.z + sg * x * q.rz) >= W_REAL + 2) { d = x; s = mod(c, T.L); break; }
      }
      if (d === null) continue;
      lw = 0; lm = d;
    }
    if ((reconstruido ? ponerFijo : swapAdd)(() => {
      B.at(s, sg);
      B.box(-0.34, 0.34, -1, 1.2, -0.34, 0.34, lw, lm, 0x626872, { front: [9, 0], top: [9, 0] });
      B.box(-0.22, 0.22, 1.2, 13.4, -0.22, 0.22, lw, lm, 0x454b54, { front: [9, 0], top: [9, 0] });
      B.near(() => {
        B.box(-0.14, 0.14, 12.6, 13.1, -3.5, 0.15, lw, lm, 0x4a505a, { front: [9, 0] });
        B.box(-0.10, 0.10, 10.6, 12.8, -1.6, -0.1, lw, lm, 0x565d68, { front: [9, 0] });
      });
      B.box(-1.35, 1.35, 12.15, 12.75, -3.75, -2.35, lw, lm, 0x24282e, { front: [9, 0], top: [9, 0] });
      B.box(-1.25, 1.25, 12.05, 12.15, -3.65, -2.45, lw, lm, 0xffffff, { front: [10, 0], top: [10, 0] });
    }, kFoc && (() => { B.at(s, sg); kitPut(kFoc, 0, kFoc.L, kFoc.D, kFoc.H, 2.5, lw, lm, 0x454b54, 0, 0, 0, sg > 0); }), -4.5, true)) { towers.push({ s, sg, lw: lw * arrAt(T.wr, s), lm, z: -3.0, y: 12.0 }); dObj.focos.push([s, sg]); }
  }
  function sitioPuesto(s,sg){
    if(!sustituido(s/T.ds))return {lw:T.SH,lm:run(sg,iOf(s))+4};
    const distancia=sitioProtegido(tramos,sample(s,mkS()),sg);
    return distancia===null ? null : {lw:0,lm:distancia};
  }
  B.etapa("Comisarios");
  // puestos de comisarios estilizados (base hormigón, peto naranja, cubierta inclinada y pilares), cada 360 m
  for (let k = 0; k < Math.floor(T.L / 360); k++) {
    const s = 190 + k * 360, sg = -PS, sitio=sitioPuesto(s,sg);
    if(!sitio)continue;
    const {lw,lm}=sitio;
    if (swapAdd(() => {
      B.at(s, sg);
      B.box(-1.45, 1.45, -1, 0.35, -1.15, 1.15, lw, lm, 0x7a8088, { front: [9, 0], top: [9, 0] });
      B.box(-1.35, 1.35, 0.35, 1.65, -1.0, 1.0, lw, lm, 0xe8791f, { front: [9, 0], top: [9, 0] });
      B.box(-1.55, 1.55, 2.75, 2.98, -1.25, 1.25, lw, lm, 0xe6e9ee, { front: [0, 0], top: [8, 0] });
      B.near(() => {
        for (const px of [-1.2, 1.2]) for (const pz of [-0.9, 0.9]) {
          B.box(px - 0.08, px + 0.08, 1.65, 2.75, pz - 0.08, pz + 0.08, lw, lm, 0x383e46, { front: [9, 0] });
        }
      });
    }, kCom && (() => { B.at(s, sg); kitPut(kCom, 0, kCom.L, kCom.D, kCom.H, 2.5, lw, lm, 0xe8791f, 0, 0, 0, sg > 0, 0xffffff, 0.35); }), 0.5)) { posts.push({ s, sg, lw: lw * arrAt(T.wr, s), lm }); dObj.comisarios.push([s, sg]); }
  }
  B.etapa("Casetas");
  // casetas de servicio de Blender (bloque 4b) junto a uno de cada dos puestos de comisarios, en los circuitos
  // permanentes; van al final para no cambiar el sitio de nada de lo de antes
  const kCas = KP("caseta");
  if (kCas && !street) posts.forEach((po, k) => {
    if (k % 2) return;
    const s = po.s + 7, sitio=sitioPuesto(s,po.sg);
    if(!sitio)return;
    if (tryAdd(() => { B.at(s, po.sg); kitPut(kCas, 0, kCas.L, kCas.D, kCas.H, 2.5, sitio.lw, sitio.lm, pitAccent, 0, 0, 0, po.sg > 0, 0xffffff, 0.6); }, 0.5)) casetas.push([s, po.sg]);
  });
  props = add(B_OTROS.mesh());
  propsList = [props];
  if (editorMode) {
    const pBoxes = tagLayer(add(B_BOXES.mesh()), "boxes");
    const pGradas = tagLayer(add(B_GRADAS.mesh()), "gradas");
    propsList.push(pBoxes, pGradas);
  }
  finObjetos=all.length;
  // ---- de noche, luces de pueblos y ciudades en el borde del terreno, en grupos (se encienden con la noche, más abajo)
  townLights = (() => {
    const NP = street ? 900 : 520, pos = [], cols = [];
    let rs3 = 777 + n; const r3 = () => ((rs3 = (rs3 * 1664525 + 1013904223) >>> 0) / 4294967296);
    const towns = Array.from({ length: street ? 22 : 14 }, () => ({ a: r3() * Math.PI * 2, R: E * (2.0 + r3() * 1.0), w: 0.03 + r3() * 0.08 }));
    for (let k = 0; k < NP; k++) {
      const tw = towns[Math.floor(r3() * towns.length)], a = tw.a + (r3() - 0.5) * tw.w * 2, R0 = tw.R * (1 + (r3() - 0.5) * 0.06);
      const x = Math.cos(a) * R0, z = Math.sin(a) * R0;
      if (T.env && T.env.wet(x, z)) continue;
      pos.push(x, terrH(x, z) + E * 0.02 + 4 + r3() * 10, z); // algo por encima: que no las tapen las lomas de delante
      cols.push(...(r3() < 0.75 ? [1, 0.7, 0.4] : [0.85, 0.9, 1]));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    const m = new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, fog: false, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = add(new THREE.Points(g, m)); pts.frustumCulled = false; pts.visible = false; pts.name = "pueblos";
    return pts;
  })();
  entornoHd = { terrH, contacto, terreno: terrain, enCasa: inRealBld, hitos: lmClear };
  } // fin de la construcción del circuito
  const flags = add(new THREE.InstancedMesh(FLAG_GEO, FLAG_MAT, Math.max(1, posts.length)));
  flags.frustumCulled = false; flags.castShadow = true; flags.count = 0;
  opt.fase?.("Preparando la parrilla");
  yield;
  for (let k = 0; k < posts.length; k++) flags.setColorAt(k, col.set(0xffd200));
  const scCar = add(new THREE.Mesh(SC_GEO, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.06 })));
  const scBar = add(new THREE.Mesh(SC_BAR, new THREE.MeshBasicMaterial({ color: 0xffa000 })));
  scCar.userData.sharedGeo = true;
  scBar.userData.sharedGeo = true;
  scCar.matrixAutoUpdate = scBar.matrixAutoUpdate = false; scCar.visible = scBar.visible = false; scCar.castShadow = true; scCar.frustumCulled = scBar.frustumCulled = false;
  const cocheSeguridad = modLoadSafetyCar();

  // ---- coches, ruedas, spray, sombras de reserva, fichas y aros
  const NC = sess.cars.length;
  const inst = (geo, mat, count, order) => { const m = add(new THREE.InstancedMesh(geo, mat, count)); m.frustumCulled = false; m.renderOrder = order; return m; };
  // dos juegos de mallas: la ligera para todos y la fina para los (pocos) coches cercanos con calidad alta
  const cars = inst(CAR_LO, CAR_MAT, NC, 10), wheels = inst(WHEEL_LO, WHEEL_MAT, NC * 4, 10);
  const carsHi = inst(CAR_GEO, CAR_MAT, NC, 10), wheelsHi = inst(WHEEL_GEO, WHEEL_MAT, NC * 4, 10);
  cars.userData.sharedGeo = wheels.userData.sharedGeo = true;
  carsHi.userData.sharedGeo = wheelsHi.userData.sharedGeo = true;
  cars.castShadow = carsHi.castShadow = true; wheels.castShadow = wheelsHi.castShadow = false; cars.receiveShadow = carsHi.receiveShadow = true;
  // Un tirante por buje, hasta cuatro cabinas próximas. Una sola llamada de dibujo.
  const tirantes = inst(new THREE.CylinderGeometry(0.014, 0.012, 1, 5, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x484c52, roughness: 0.42, metalness: 0.68 }), NC * 4 + 16, 10);
  tirantes.count = 0;
  const blobs = inst(BLOB_GEO, BLOB_MAT, NC, 6);
  blobs.userData.sharedGeo = true;
  const sg = new THREE.InstancedBufferGeometry();
  sg.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); sg.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, size] of [["aCar", 3], ["aDir", 3], ["aPar", 4], ["aSpl", 1]]) sg.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(NC * SPRAY_P * size), size).setUsage(THREE.DynamicDrawUsage));
  sg.instanceCount = 0;
  const spray = add(new THREE.Mesh(sg, SPRAY_MAT)); spray.frustumCulled = false; spray.renderOrder = 12;
  // segundo color por coche
  const c2a = new Float32Array(NC * 3);
  sess.cars.forEach((c, i) => { col.set(SECOND[c.team.id] || "#e2e4e8"); c2a.set([col.r, col.g, col.b], i * 3); });
  // el casco de cada piloto, con los colores de su diseño (los mismos que en las pantallas)
  const hla = new Float32Array(NC * 3), hlb = new Float32Array(NC * 3);
  sess.cars.forEach((c, i) => { const d = helmetDesign(c.d.nombre); hla.set(col.set(d.base).toArray(), i * 3); hlb.set(col.set(d.c2).toArray(), i * 3); });
  // empaqueta índice de librea (entero) + cámara en T piloto 2 (+0.25) + pintura mate/satinada (+0.125)
  const seenTeam = new Set();
  const livSrc = Float32Array.from(sess.cars, (c) => {
    const ti = Math.max(0, TEAMS.indexOf(c.team));
    const isCar2 = seenTeam.has(c.team.id);
    seenTeam.add(c.team.id);
    return ti + (isCar2 ? 0.25 : 0) + (MATTE_TEAMS.has(c.team.id) ? 0.125 : 0);
  });
  for (const g of [CAR_LO, CAR_GEO]) {
    const cd = new Float32Array(NC * 4);
    for (let k = 0; k < NC; k++) cd[k * 4] = livSrc[k];
    g.setAttribute("aCol2", new THREE.InstancedBufferAttribute(c2a.slice(), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aCarData", new THREE.InstancedBufferAttribute(cd, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aHelm", new THREE.InstancedBufferAttribute(hla.slice(), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aHelm2", new THREE.InstancedBufferAttribute(hlb.slice(), 3).setUsage(THREE.DynamicDrawUsage));
  }
  // el coche mínimo (vista general) comparte con la ligera los datos de cada coche: se cambia una malla por otra
  for (const a of CAR_INST) CAR_MIN.setAttribute(a, CAR_LO.attributes[a]);
  const loose = inst(WHEEL_GEO.clone(), WHEEL_MAT, NC * 8, 10);
  // alerones arrancados: su malla se saca de la del coche con el primer accidente
  const alasSueltas = ["morro", "ala"].map((cual) => {
    const g = new THREE.BufferGeometry(), m = inst(g, CAR_MAT, NC, 10);
    m.castShadow = true; m.count = 0; m.visible = false; m.setColorAt(0, col.set(0xffffff));
    return { cual, m, de: null, datos: CAR_INST.map((a) => [a, new THREE.InstancedBufferAttribute(new Float32Array(NC * CAR_LO.attributes[a].itemSize), CAR_LO.attributes[a].itemSize).setUsage(THREE.DynamicDrawUsage)]) };
  });
  const brakeH = new THREE.InstancedBufferAttribute(new Float32Array(NC * 4), 1).setUsage(THREE.DynamicDrawUsage);
  const brakeL = new THREE.InstancedBufferAttribute(new Float32Array(NC * 4), 1).setUsage(THREE.DynamicDrawUsage);
  const wheelFxH = new THREE.InstancedBufferAttribute(new Float32Array(NC * 4 * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const wheelFxL = new THREE.InstancedBufferAttribute(new Float32Array(NC * 4 * 4), 4).setUsage(THREE.DynamicDrawUsage);
  WHEEL_GEO.setAttribute("aBrake", brakeH); WHEEL_GEO.setAttribute("aWheelFx", wheelFxH);
  WHEEL_LO.setAttribute("aBrake", brakeL); WHEEL_LO.setAttribute("aWheelFx", wheelFxL);
  STEER_GEO.setAttribute("aDireccion", new THREE.InstancedBufferAttribute(new Float32Array(NC * 2), 2));
  TORSO_GEO.setAttribute("aDireccion", new THREE.InstancedBufferAttribute(new Float32Array(NC * 2), 2));
  const steer = inst(STEER_GEO, STEER_MAT, NC, 10);
  const torso = inst(TORSO_GEO, STEER_MAT, NC, 10);
  CUERPO_GEO.setAttribute("aDireccion", new THREE.InstancedBufferAttribute(new Float32Array(2), 2));
  const cuerpo = inst(CUERPO_GEO, STEER_MAT, 1, 10); // piernas e interior, solo desde los ojos del piloto
  cuerpo.count = 0;
  const crewS = inst(crewAttr(CREW_BODY_GEO.clone(), NC * 20, 0xe2e4e8, true), CREW_ANIM_MAT, NC * 20, 10), crewC = inst(crewAttr(CREW_CROUCH.clone(), NC * 4, 0xe2e4e8), CREW_MAT, NC * 4, 10), jacks = inst(JACK_GEO, JACK_MAT, NC * 2, 10);
  // 20 operarios, cuatro pistolas y dos gatos por coche en un solo lote.
  const contactosBoxes = add(crearContactosBoxes(NC * 26));
  const crewGuns = inst(CREW_GUN_GEO, JACK_MAT, NC * 4, 10);
  crewGuns.userData.sharedGeo = true; crewGuns.castShadow = true; crewGuns.count = 0;
  // Semáforo 3D de salida del pit-lane (pórtico con ópticas roja/verde/azul y línea blanca de salida)
  const pitExitGroup = add(new THREE.Group());
  const pitExitGantry = new THREE.Mesh(PIT_EXIT_GANTRY_GEO, JACK_MAT);
  pitExitGantry.userData.sharedGeo = true; pitExitGantry.castShadow = true; pitExitGantry.frustumCulled = false;
  const pitExitLitMat = crearMaterialLucesSalida();
  const pitExitLit = new THREE.Mesh(PIT_EXIT_LIT_GEO, pitExitLitMat);
  pitExitLit.userData.sharedGeo = true; pitExitLit.renderOrder = 16; pitExitLit.frustumCulled = false;
  // En las calles con relieve la sección puede inclinarse a ambos lados (Interlagos).
  // Proyectar una sola vez cada vértice sobre los mismos triángulos del asfalto.
  const trazadoPit = trazaBoxes(realPit);
  const lineaPit = (d) => {
    const geo = new THREE.PlaneGeometry(.45, 4.4, 1, 8).rotateX(-Math.PI / 2).translate(0, .045, 0);
    const firme = realPit?.firme;
    if (!firme) return geo;
    const { position: base, aGeo, aSide } = firme.attributes, idx = firme.index.array;
    const q = puntoDe(trazadoPit, d, W_REAL, {}), a = puntoDe(trazadoPit, d - 2.5, W_REAL, {}), b = puntoDe(trazadoPit, d + 2.5, W_REAL, {});
    const h = Math.hypot(b.x - a.x, b.z - a.z) || 1, fx = (b.x - a.x) / h, fz = (b.z - a.z) / h;
    const pos = geo.attributes.position, rayo = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
    const vert = (v, i) => {
      const l = aGeo.getX(i) * W_REAL + aGeo.getY(i);
      return v.set(base.getX(i) + aSide.getX(i) * l, base.getY(i) + aGeo.getZ(i), base.getZ(i) + aSide.getZ(i) * l);
    };
    const u = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), corte = new THREE.Vector3();
    for (let j = 0; j < idx.length; j += 3) {
      vert(u, idx[j]);
      if (Math.abs(u.x - q.x) > 15 || Math.abs(u.z - q.z) > 15) continue;
      vert(v, idx[j + 1]); vert(w, idx[j + 2]);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i) * trazadoPit.lado;
        rayo.origin.set(q.x + fx * x - fz * z, q.y + 1, q.z + fz * x + fx * z);
        if (rayo.intersectTriangle(u, v, w, false, corte) && Math.abs(corte.y - q.y) < .6)
          pos.setY(i, corte.y - q.y + .018);
      }
    }
    return geo;
  };
  const pitExitLineGeo = lineaPit(trazadoPit.lineaSalida), pitEntryLineGeo = lineaPit(trazadoPit.lineaEntrada);
  const pitExitLineMat = new THREE.MeshBasicMaterial({ color: 0xf4f6f8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  const pitExitLine = new THREE.Mesh(pitExitLineGeo, pitExitLineMat);
  pitExitLine.frustumCulled = false;
  // El grupo padre refleja la posición lateral. Compensarlo en los discos para leer
  // las cifras y las barras de fin de límite desde el coche en ambos lados.
  const senalFinLim = crearSenalPit(null);
  senalFinLim.group.scale.z = trazadoPit.lado;
  senalFinLim.group.position.set(0, 0, -2.55);
  pitExitGroup.add(pitExitGantry, pitExitLit, pitExitLine, senalFinLim.group);
  pitExitGroup.visible = false;
  // Entrada del pit-lane: línea blanca y señal física del límite de velocidad (60 / 80 km/h)
  const pitEntryGroup = add(new THREE.Group());
  const pitEntryLine = new THREE.Mesh(pitEntryLineGeo, pitExitLineMat);
  pitEntryLine.frustumCulled = false;
  const senalLim = crearSenalPit(Math.round(track.pit.limit * 3.6));
  senalLim.group.scale.z = trazadoPit.lado;
  senalLim.group.position.set(0, 0, 2.55);
  pitEntryGroup.add(pitEntryLine, senalLim.group);
  pitEntryGroup.visible = false;
  // Carrito de neumáticos con mantas térmicas (visible junto al garaje en dobles paradas) y pizarra del muro
  const pitTrolleys = inst(PIT_TROLLEY_GEO, CREW_MAT, NC, 10);
  yield;
  pitTrolleys.userData.sharedGeo = true; pitTrolleys.castShadow = true; pitTrolleys.count = 0;
  for (let i = 0; i < NC; i++) pitTrolleys.setColorAt(i, col.set(0xffffff));
  const pitBoard = add(new THREE.Mesh(PIT_BOARD_GEO, JACK_MAT));
  pitBoard.userData.sharedGeo = true; pitBoard.castShadow = true; pitBoard.frustumCulled = false; pitBoard.visible = false;
  // Carteles 3D de Parc Fermé (1, 2 y 3) al acabar carrera/sprint o clasificación final (Q3/SQ3)
  const parcFermeBoards = ([1, 2, 3] as const).map((pos) => crearCartelParcFerme(pos));
  const parcFermeGroup = add(new THREE.Group());
  for (const b of parcFermeBoards) parcFermeGroup.add(b.group);
  parcFermeGroup.visible = false;
  // Equipamiento vivo de garaje (caballetes, sopladores de frenos/pontones, carro de herramientas y pantallas de telemetría)
  const garageRigs = inst(crewAttr(GARAGE_RIG_GEO.clone(), NC, 0xe2e4e8), CREW_MAT, NC, 10);
  garageRigs.castShadow = true; garageRigs.count = 0;
  for (let i = 0; i < NC; i++) garageRigs.setColorAt(i, col.set(0xffffff));
  const garScrRes = crearPantallaTelemetriaGaraje();
  const garageScreens = inst(garScrRes.geo, garScrRes.mat, NC, 11);
  garageScreens.userData.sharedGeo = garageScreens.userData.sharedMat = true;
  garageScreens.count = 0;
  // Marcas pintadas de cada cajón de boxes en el asfalto: el recuadro blanco y una marca amarilla corta donde para cada rueda
  const pitBoxMarkGeo = (() => {
    const c = collect(), raya = (largo, ancho, x, z, color) => c.add(new THREE.PlaneGeometry(largo, ancho).rotateX(-Math.PI / 2).translate(x, 0.03, z), color);
    const blanco = [0.92, 0.94, 0.96], amarillo = [0.95, 0.76, 0.1];
    for (const l of [1, -1]) { raya(6.28, 0.08, 0, 1.18 * l, blanco); raya(0.08, 2.28, 3.1 * l, 0, blanco); }
    // Topes en T en los cuatro bujes y guía longitudinal para centrar el morro.
    for (const [x, z] of RUEDAS) {
      raya(.12, .48, x, z, amarillo);
      raya(.54, .09, x, z + Math.sign(z) * .25, amarillo);
    }
    raya(1.32, .1, 2.32, 0, amarillo);
    raya(.12, .72, 1.8, 0, amarillo);
    for (const x of [-2.7, -2.05]) raya(.43, .09, x, 0, blanco);
    return c.done();
  })();
  const pitBoxMarkMat = new THREE.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3 });
  const pitBoxMarks = inst(pitBoxMarkGeo, pitBoxMarkMat, Math.max(12, sess.cars.length), 6);
  pitBoxMarks.count = 0;
  envResDispose.push(pitExitLitMat, pitEntryLineGeo, pitExitLineGeo, pitExitLineMat, pitBoxMarkGeo, pitBoxMarkMat, senalLim, senalFinLim, garScrRes, ...parcFermeBoards);
  steer.userData.sharedGeo = torso.userData.sharedGeo = cuerpo.userData.sharedGeo = jacks.userData.sharedGeo = true;
  carLoCur = CAR_LO; // hasta que llegue la del .glb (con los datos de este circuito), la integrada
  // Si el paddock ya lo había bajado, el coche fino llega entre dos tandas, con el mundo sin terminar: se pide ya y se
  // pone al final. Antes se descartaba y la sesión se quedaba con el coche simple.
  const cocheFino = new Promise((listo) => loadCarAssets(listo));
  montarHitos.push(() => cocheFino.then(({ carGeo, wheelGeo, carLoGeo, steer, cam, helmPivot, mirrorPos: mp }) => {
    if (!alive3d || !world) { carGeo?.dispose(); wheelGeo?.dispose(); carLoGeo?.dispose(); return; }
    if (steer) steerPos = steer;
    if (cam) camPos = cam;
    if (helmPivot) U.uHelmPivot.value.set(helmPivot[0], helmPivot[1], helmPivot[2]);
    if (mp) mirrorPos = mp;
    if (carLoGeo) {
      // comparte con la integrada los datos de cada coche (segundo color, librea, daños)
      for (const a of CAR_INST) carLoGeo.setAttribute(a, CAR_LO.attributes[a]);
      if (cars.geometry !== CAR_MIN) cars.geometry = carLoGeo;
      if (extCarLoGeo) extCarLoGeo.dispose();
      extCarLoGeo = carLoCur = carLoGeo;
    }
    if (carGeo) {
      for (const a of CAR_INST) carGeo.setAttribute(a, CAR_GEO.attributes[a]);
      carsHi.geometry = carGeo;
      if (extCarGeo) extCarGeo.dispose();
      extCarGeo = carGeo;
    }
    if (wheelGeo) {
      const looseGeo = wheelGeo.clone();
      loose.geometry.dispose(); loose.geometry = looseGeo;
      wheelGeo.setAttribute("aBrake", brakeH);
      wheelGeo.setAttribute("aWheelFx", wheelFxH);
      wheelsHi.geometry = wheelGeo;
      if (extWheelGeo) extWheelGeo.dispose();
      extWheelGeo = wheelGeo;
    }
  }));
  // tras un accidente: restos, comisarios y la grúa
  const astilla = new THREE.Shape([[-0.26, -0.07], [-0.05, -0.15], [0.25, -0.05], [0.12, 0.03], [0.17, 0.13], [-0.12, 0.09]].map(([x, y]) => new THREE.Vector2(x, y)));
  const debris = inst(new THREE.ExtrudeGeometry(astilla, { depth: 0.022, bevelEnabled: false }).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.6 }), NC * 12, 9);
  // pluma (amarilla) y cable (negro): cajas de 1 m estiradas entre dos puntos
  const beams = inst(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.2 }), NC * 2, 10);
  for (let i = 0; i < NC * 2; i++) beams.setColorAt(i, col.set(0xf2c00d));
  beams.count = 0; beams.castShadow = true;
  // grúa de los accidentes: la de Blender (bloque 4b) si ha llegado; la pluma y el cable se dibujan aparte
  const kGB = KIT_TPL.get("pista/grua_base"), craneGeo = kGB ? kitGeo(kGB, 0xf2c00d) : CRANE_GEO;
  if (kGB) envResDispose.push(craneGeo);
  const marsh = inst(crewAttr(CREW_BODY_GEO.clone(), NC * 3, 0xf2f2f2, true), CREW_ANIM_MAT, NC * 3, 10), crane = inst(craneGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2, side: THREE.DoubleSide }), NC, 10);
  if (!kGB) crane.userData.sharedGeo = true;
  for (let i = 0; i < NC * 12; i++) debris.setColorAt(i, col.set(0x222222));
  for (let i = 0; i < NC * 3; i++) marsh.setColorAt(i, col.set(0xff6a00));
  debris.count = marsh.count = crane.count = 0; marsh.castShadow = crane.castShadow = true;
  // puño en alto de los tres primeros en la vuelta de honor, y el comisario de la bandera a cuadros
  const fists = inst(FIST_GEO, CREW_MAT, 3, 11);
  fists.userData.sharedGeo = true;
  for (let i = 0; i < 3; i++) fists.setColorAt(i, col.set(0xffffff));
  fists.count = 0;
  const chk = add(new THREE.Group());
  let chkMan = null;
  { const cv = document.createElement("canvas"); cv.width = 128; cv.height = 96; const g = cv.getContext("2d");
    for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? "#111" : "#f4f4f4"; g.fillRect(x * 16, y * 16, 16, 16); }
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.0, 10, 3).translate(0.75, 0, 0), new THREE.MeshStandardMaterial({ map: srgb(new THREE.CanvasTexture(cv)), side: THREE.DoubleSide, roughness: 0.8 }));
    cloth.material.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uTime: reduced ? {value: 0} : U.uTime });
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;").replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.z += sin(uTime * 11.0 - position.x * 4.0) * 0.18 * position.x;"); };
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.3, 6).translate(0, 0.65, 0), new THREE.MeshStandardMaterial({ color: 0x222222 }));
    const arm = new THREE.Group(); cloth.position.y = 1.1; arm.add(stick, cloth); arm.position.y = 1.55; arm.name = "brazo";
    chkMan = new THREE.Mesh(CREW_STAND, new THREE.MeshStandardMaterial({ color: 0xff6a00, roughness: 0.8 }));
    chkMan.userData.sharedGeo = true;
    chk.add(chkMan, arm); chk.visible = false; chk.traverse((o) => { o.castShadow = true; o.frustumCulled = false; }); }
  const blank = inst(BLANKET_GEO, CREW_MAT, NC * 4, 10);
  for (let i = 0; i < NC * 4; i++) blank.setColorAt(i, col.set(0xffffff));
  blank.count = 0; blank.castShadow = true;
  const gant = inst(GANTRY_GEO, JACK_MAT, NC, 10), glit = inst(GLIT_GEO, GLIT_MAT, NC, 16);
  blank.userData.sharedGeo = gant.userData.sharedGeo = glit.userData.sharedGeo = true;
  for (let i = 0; i < NC; i++) glit.setColorAt(i, col.set(0xff0000));
  gant.count = glit.count = 0; gant.castShadow = true;
  crewS.castShadow = crewC.castShadow = jacks.castShadow = loose.castShadow = true;
  for (let i = 0; i < NC * 20; i++) crewS.setColorAt(i, col.set(0xffffff));
  for (let i = 0; i < NC * 4; i++) crewC.setColorAt(i, col);
  for (let i = 0; i < NC * 8; i++) loose.setColorAt(i, col);
  crewS.count = crewC.count = jacks.count = loose.count = 0;
  const pg = new THREE.InstancedBufferGeometry();
  pg.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); pg.setIndex([0, 1, 2, 0, 2, 3]);
  pg.setAttribute("aP", new THREE.InstancedBufferAttribute(new Float32Array(PN * 4), 4).setUsage(THREE.DynamicDrawUsage));
  pg.setAttribute("aC", new THREE.InstancedBufferAttribute(new Float32Array(PN * 4), 4).setUsage(THREE.DynamicDrawUsage));
  pg.instanceCount = 0;
  const puffs = add(new THREE.Mesh(pg, PUFF_MAT)); puffs.frustumCulled = false; puffs.renderOrder = 13;
  const spg = new THREE.InstancedBufferGeometry();
  spg.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); spg.setIndex([0, 1, 2, 0, 2, 3]);
  spg.setAttribute("aP", new THREE.InstancedBufferAttribute(new Float32Array(SPN * 4), 4).setUsage(THREE.DynamicDrawUsage));
  spg.setAttribute("aV", new THREE.InstancedBufferAttribute(new Float32Array(SPN * 4), 4).setUsage(THREE.DynamicDrawUsage));
  spg.instanceCount = 0;
  const sparkMesh = add(new THREE.Mesh(spg, SPARK_MAT)); sparkMesh.frustumCulled = false; sparkMesh.renderOrder = 14;
  const mg = new THREE.InstancedBufferGeometry();
  mg.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); mg.setIndex([0, 1, 2, 0, 2, 3]);
  for (const a of ["aA", "aB", "aC"]) mg.setAttribute(a, new THREE.InstancedBufferAttribute(new Float32Array(MK * 4), 4).setUsage(THREE.DynamicDrawUsage));
  mg.instanceCount = 0;
  const markMesh = add(new THREE.Mesh(mg, MARK_MAT)); markMesh.frustumCulled = false; markMesh.renderOrder = 5;
  marks.dirty = true;
  // lámina de dorsales
  const nc = document.createElement("canvas"); nc.width = NUM_COLS * 64; nc.height = NUM_ROWS * 64;
  { const g = nc.getContext("2d"); g.textAlign = "center"; g.textBaseline = "middle"; g.font = "900 46px 'Titillium Web', sans-serif"; g.lineJoin = "round";
    sess.cars.forEach((c, i) => { const x = (i % NUM_COLS) * 64 + 32, y = Math.floor(i / NUM_COLS) * 64 + 34, t = String(c.d.numero ?? ""); g.lineWidth = 8; g.strokeStyle = "#0c0d10"; g.strokeText(t, x, y); g.fillStyle = "#ffffff"; g.fillText(t, x, y); }); }
  const numMat = new THREE.MeshBasicMaterial({ map: srgb(new THREE.CanvasTexture(nc)), transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  numMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aCell;")
      .replace("#include <uv_vertex>", `vMapUv = (uv + vec2(mod(aCell, ${NUM_COLS}.0), ${NUM_ROWS - 1}.0 - floor(aCell / ${NUM_COLS}.0))) / vec2(${NUM_COLS}.0, ${NUM_ROWS}.0);`);
  };
  const dg = DECAL_GEO.clone();
  dg.setAttribute("aCell", new THREE.InstancedBufferAttribute(Float32Array.from(sess.cars, (c, i) => i), 1));
  const decals = inst(dg, numMat, NC, 11);
  const discs = inst(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false, fog: false }), NC, 7);
  yield;
  for (let i = 0; i < NC; i++) { cars.setColorAt(i, col.set(0xffffff)); discs.setColorAt(i, col); }
  for (let i = 0; i < NC * 4; i++) wheels.setColorAt(i, col);
  const rings = [0, 1, 2].map((k) => {
    const r = add(new THREE.Mesh(RING_GEO, new THREE.MeshBasicMaterial({ color: k === 2 ? 0xffd84a : 0xffffff, depthTest: false, depthWrite: false, fog: false })));
    r.renderOrder = 5; r.visible = false; return r;
  });
  const ghostRings = [0, 1].map(() => {
    const r = add(new THREE.Mesh(RING_GEO, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, fog: false })));
    r.userData.sharedGeo = true; r.renderOrder = 6; r.visible = false; return r;
  });
  // el dorsal y el segundo color son de cada coche, pero los coches se dibujan por orden en pista: se copian a su hueco en cada fotograma
  const carIdx = new Map(sess.cars.map((c, i) => [c.id, i]));
  // Guardar la base de cada torre una vez, sin recalcular la spline en cada fotograma.
  for (const torre of towers) torre.base = sample(torre.s, mkS());
  DBG.towers = towers;
  const drsStarts = [];
  if (track.ms?.length) {
    const nm = track.ms.length;
    for (let k = 0; k < nm; k++) {
      const curM = track.ms[k], prevM = track.ms[(k - 1 + nm) % nm];
      const onCur = !!(curM.drs || curM.xZone), onPrev = !!(prevM.drs || prevM.xZone);
      if (onCur && !onPrev) drsStarts.push(curM.s0);
    }
  }
  // el coche médico, pasado el último garaje, en la zona de trabajo
  const calleKit = trazaBoxes(realPit);
  const sitioMedico = (() => {
    const c = calleKit, q = puntoDe(c, c.dB + 14, W_REAL, {}), l = c.lado * (0.55 * W_REAL * q.wr + 2.3);
    return { x: q.x - q.tz * l, y: q.y, z: q.z + q.tx * l, tx: q.tx, tz: q.tz };
  })();
  yield;
  const trackKit = createTrackKit(THREE, {
    sitioMedico,
    desvioBoxes: realPit?.sEntry ?? mod(track.pit.entry - (T.pitLead ?? 0), T.L),
    lineaSalida: puntoDe(calleKit, calleKit.lineaSalida, W_REAL, {}).s,
    estorba:(x,z,r)=>!!huecoCalle?.cerca(x,z,r),
    cortaDefensa: creaCorteDefensas(scene, W_REAL),
    despejar:tramos.length?despejar:undefined,
    fueraDeZona:tramos.length?fueraDeZona:undefined,
    trasDefensa:tramos.length?trasDefensa:undefined,
    tramoPersonalizado: tramos.length ? s => sustituido(s / T.ds) : undefined,
    scene, trackId: track.id, trackName: track.name, L: T.L, ds: T.ds, PS: T.PS, SH: T.SH, W_REAL, street,
    pitEntry: track.pit.entry, pitExit: track.pit.exit, brakes, salidaCruzada: T.pitCruce ? [T.pitTunnel.s1, T.pitTunnel.sMerge] : null, standS, rP: T.rP, rO: T.rO,
    curv: track.curv, vref: track.vref, wr: T.wr, drsStarts, tunnel: tuneles(vis), overpass: ovp ?? null,
    desnivelLateral: (s, lat) => cotaPeralte(lat, W_REAL * arrAt(T.wr, s), arrAt(T.bank, s)),
    sample, terrY: terrYFn, trackDist,
    isWet: T.env ? (x, z) => T.env.wet(x, z) : undefined,
    loadKitGlb: modLoadKitGlb,
    // piezas de Blender del bloque 4b (las que no hayan llegado salen como siempre)
    piezas: {
      led: KP("soporte_led") && kitGeo(KP("soporte_led"), pitAccent),
      clasificacion: KP("torre_clasificacion") && kitGeo(KP("torre_clasificacion"), pitAccent),
      pantalla: KP("pantalla_gigante") && kitGeo(KP("pantalla_gigante"), pitAccent),
      grua: KP("grua") && kitGeo(KP("grua"), 0xf2b71c),
    },
  });
  if(inspeccionar){
    poles.name="Poste nocturno"; lamps.name="Luminaria";
    window.entorno3d={THREE,T,cruce:ovp,trees,all,sample,boxes:realPit,W_REAL,objetos:all.slice(inicioObjetos,finObjetos),kit:scene.getObjectByName("track_kit")};
  }
  dObj.kit = trackKit.sitios; dObj.casetas = casetas;
  if (ferrisWheel) trackKit.setFerrisTarget(ferrisWheel);
  // Sombras de los elementos que realmente se construyeron, también en calidad sin mapa de sombras.
  const cubiertas = dObj.puente.map(([s]) => ({ centro: s, radio: 3.2, margen: 3, sombra: 0.33 }));
  if (ovp) cubiertas.push({ centro: ovp.sUnder, radio: 10, margen: 4, sombra: 0.68 });
  for (const tun of tuneles(vis)) {
    const largo = mod(tun.s1 - tun.s0, T.L);
    cubiertas.push({ centro: mod(tun.s0 + largo / 2, T.L), radio: largo / 2, margen: Math.min(9, Math.max(1, largo / 3)), sombra: 1 });
  }
  const curWorld = { alasSueltas, contactosBoxes, cubiertas, tirantes, pianosVisibles, texturaContacto, barreraTramo, all, trackKit, realPit, cityRoofs, brakeBoards, props, propsList, updateSausages, trees: treeMesh, treeMeshes: treeMesh ? [treeMesh] : [], sectores: [], townLights, sparkMesh, fists, chk, beams, towers, night, lampPos, debris, marsh, crane, blank, gant, glit, pitExitGroup, pitExitLitMat, pitExitGantry, pitEntryGroup, pitExitLine, pitEntryLine, pitTrolleys, pitBoard, parcFermeGroup, parcFermeBoards, garageRigs, garageScreens, pitBoxMarks, pitBoxMarksW: -1, markMesh, posts, flags, scCar, scBar, road, cars, wheels, crewS, crewC, crewGuns, jacks, loose, puffs, blobs, spray, discs, rings, ghostRings, lamps, poles, halos, decals, steer, torso, cuerpo, carIdx, c2src: c2a.slice(), hlsA: hla, hlsB: hlb, hlA: CAR_LO.attributes.aHelm, hlB: CAR_LO.attributes.aHelm2, hlAH: CAR_GEO.attributes.aHelm, hlBH: CAR_GEO.attributes.aHelm2, carsHi, wheelsHi, col2: CAR_LO.attributes.aCol2, livSrc, carData: CAR_LO.attributes.aCarData, col2H: CAR_GEO.attributes.aCol2, carDataH: CAR_GEO.attributes.aCarData, brakeH, brakeL, wheelFxH, wheelFxL, cell: dg.attributes.aCell };
  curWorld.finos = all.filter((o) => o.userData?.tramoLocal && o.castShadow);
  world = curWorld;
  // Los modelos pueden haber llegado entre dos tandas. Aplicarlos solo con el mundo listo.
  for (const montar of montarHitos) montar();
  cocheSeguridad.then(sc => { if (sc && alive3d && world === curWorld) curWorld.scGlb = sc; });
  applyEditorLayers();
  syncTreeShadows();
  // ---- carga asíncrona de los .glb de entorno (árboles del bioma, mecánicos y yates) sin bloquear el arranque
  let arbolesListos = null;
  if (trees.length && bio.species?.length) {
    const spKeys = bio.species.map(([k]) => k);
    arbolesListos = Promise.all(spKeys.map((k) => modLoadEnvTree(k))).then((loaded) => {
      if (!alive3d || world !== curWorld) return;
      const byKey = new Map();
      const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      spKeys.forEach((k, idx) => {
        const tpl = loaded[idx];
        if (!tpl) return;
        const wrapParts = (parts) => parts.map((pt) => {
          const mat = pt.mat.clone();
          if (pt.tintable) {
            vientoCopa(mat);
            // Suaviza el recorte de las hojas solo cuando hay muestras múltiples.
            mat.alphaToCoverage = mat.alphaTest > 0 && !!post?.rt.samples;
          }
          if (pt.mat.map) mat.map = cloneTemplateTex(pt.mat.map, maxAniso, envResDispose);
          envResDispose.push(mat);
          return { geo: pt.geo, mat, tintable: pt.tintable };
        });
        byKey.set(k, { hi: wrapParts(tpl.hi), lo: tpl.lo ? wrapParts(tpl.lo) : null });
      });
      if (!byKey.size) return;
      // repartir árboles entre las especies disponibles del bioma según pesos acumulados
      const buckets = new Map([...byKey.keys()].map((k) => [k, []]));
      const avail = bio.species.filter(([k]) => byKey.has(k));
      const wSum = avail.reduce((a, [, w]) => a + w, 0) || 1;
      for (const t of trees) {
        let r = t[6] * wSum, chosen = avail[avail.length - 1][0];
        for (const [k, w] of avail) { r -= w; if (r <= 0) { chosen = k; break; } }
        buckets.get(chosen).push(t);
      }
      const spScale = ESCALA_ARBOL;
      const tintB = new THREE.Color(bio.tintB), tc = new THREE.Color();
      const tm = new THREE.Matrix4(), tp = new THREE.Vector3(), tq = new THREE.Quaternion(), ts = new THREE.Vector3(), uy = new THREE.Vector3(0, 1, 0);
      const nuevos = [], base = [];
      /** Reparte los árboles por celdas (map3d/sectores.ts). lejos: malla ligera, si la especie la tiene. */
      const planta = (cerca, lejos, list, scMul, k) => {
        const plantados = list.map((t) => {
          const s = T.Wov * 1.05 * scMul * t[3], r = Math.max(12, s * 1.4);
          // Tono compartido por rodales y variación individual sin alterar la semilla ni las instancias.
          const tono = 0.55 * vnoise(t[0] / 65, t[2] / 65) + 0.45 * t[4];
          tc.setHex(bio.tintA).lerp(tintB, tono);
          // Recuperar medios tonos en las hojas oscuras. El tinte base sigue siendo el del bioma.
          tc.r *= 0.68 + 0.48 * tono;
          tc.g *= 0.84 + 0.32 * tono;
          tc.b *= 1.50 - 0.23 * tono;
          return {
            matriz: tm.compose(tp.set(t[0], t[1], t[2]), tq.setFromAxisAngle(uy, t[5]), ts.set(s, s * (0.81 + 0.38 * t[4]), s * (0.90 + 0.2 * t[6]))).clone(),
            x: t[0], y: t[1], z: t[2], radio: r, alto: r * 2.2, tam: s * 1.1, color: tc.clone(), aerea: !!(t[7] ?? 1),
          };
        });
        if (opt.hd) base.push({ especie: k, plantados, cerca });
        nuevos.push(new Sectores("arboles", plantados, cerca, lejos, ARBOL_PX));
      };
      for (const [k, list] of buckets) {
        if (!list.length) continue;
        const tpl = byKey.get(k), scMul = spScale[k] ?? 0.88;
        if (k === "palm" && tpl.lo) {
          // Palmeras cercanas (< 75 m de la pista) usan malla .glb detallada; las de fondo usan LOD ligero (~40 tris)
          const nearPalms = [], farPalms = [];
          for (const t of list) (trackDist(t[0], t[2]) < 75 ? nearPalms : farPalms).push(t);
          if (nearPalms.length) planta(tpl.hi, tpl.lo, nearPalms, scMul, k);
          if (farPalms.length) planta(tpl.lo, null, farPalms, scMul, k);
        } else planta(tpl.hi, tpl.lo, list, scMul, k);
      }
      for (const sec of nuevos) for (const m of sec.mallas) add(m);
      // retirar el sustituto procedural
      scene.remove(treeMesh);
      const idxAll = all.indexOf(treeMesh); if (idxAll >= 0) all.splice(idxAll, 1);
      treeMesh.userData.near?.dispose(); treeMesh.userData.far?.dispose();
      treeMesh.material?.dispose();
      curWorld.trees = null;
      curWorld.treeMeshes = [];
      curWorld.sectores.push(...nuevos.map((sec) => ({ sec, arbol: true })));
      return { byKey, base };
    });
  }
  modLoadCrewModels().then((cr) => {
    if (!cr || !alive3d || world !== curWorld) return;
    // Los comisarios de intervención conservan la malla articulada.
    if (chkMan) { chkMan.geometry = cr.stand; chkMan.userData.sharedGeo = true; }
  });
  if (boatMeshRef) {
    modLoadYachtModel().then((y) => {
      if (!y || !alive3d || world !== curWorld) return;
      const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      const mat = y.mat.clone();
      if (y.mat.map) mat.map = cloneTemplateTex(y.mat.map, maxAniso, envResDispose);
      const matLejos = boatMeshRef.material;
      envResDispose.push(mat, matLejos);
      // De cerca, el yate de Blender (2333 triángulos). De lejos, la silueta con la que arranca el mapa.
      const sec = new Sectores("yates", boatMeshRef.userData.barcos.map(([x, z, L], k) => {
        const matriz = new THREE.Matrix4(); boatMeshRef.getMatrixAt(k, matriz);
        return { matriz, x, y: T.env.sea, z, radio: L * 0.6, alto: L * 0.6, tam: L };
      }), [{ geo: y.geo, mat }], [{ geo: BOAT_GEO, mat: matLejos }],
        // en un puerto medido hay cientos: el modelo entero, solo para los que se ven de cerca
        T.env.puerto ? YATE_PX * 3 : YATE_PX, T.env.puerto ? { lado: 30 } : {});
      scene.remove(boatMeshRef);
      const i = all.indexOf(boatMeshRef); if (i >= 0) all.splice(i, 1);
      boatMeshRef.dispose();
      for (const m of sec.mallas) add(m);
      curWorld.sectores.push({ sec, arbol: false });
    });
  }
  hdPend = null;
  if (publicoHd) {
    const viva = () => alive3d && world === curWorld;
    hdPend = import("./map3d/hd").then(({ montaHd }) => viva() ? montaHd({
      id: track.id, T, E, U, W_REAL, bio, renderer, escena: scene, sol: sun, vnoise, trackDist, cercano: () => tdNear, props, kit: scene.getObjectByName("track_kit"),
      ...entornoHd, texturaContacto, celdasLocales: celdasHd, ajuste: HD[track.id], manzanas: HD[track.id].ciudad ? manzanasHd : [], zocalo: CITY_ZOC, add, sectores: curWorld.sectores, viva, arbolesListos, quita: (m) => { scene.remove(m); const i = all.indexOf(m); if (i >= 0) all.splice(i, 1); m.dispose?.(); }, escalaEspecie: ESCALA_ARBOL,
      camaras: dObj.tv.map(([s, sg]) => { const q = sample(s, mkS()), l = sg * (W_REAL + 6); return [q.x + q.rx * l, q.z + q.rz * l, s]; }),
      borde: (s, lado) => { const q = sample(mod(s, T.L), mkS()), lat = muroEn(Math.floor(mod(s, T.L) / T.ds) % T.n, lado); return lat > 80 || lat < 1 ? null : { ...q, lat }; },
      sitioLibre: (x, z) => {
        if (trackDist(x, z) < W_REAL + 2) return false;
        const i = tdNear, q = sample(i * T.ds, mkS()), l = (x - q.x) * q.rx + (z - q.z) * q.rz, m = muroEn(i, Math.sign(l) || 1);
        return (m > 80 || Math.abs(l) > m) && !tramos.some(({ tramo }) => tramo.sinArboles(x, z, 0.8) || tramo.protegido(x, z, 0.8)) && !T.env?.wet(x, z) && !entornoHd.enCasa(x, z) && !(realPit && realPit.dist(x, z) < 11) && !huecoCalle?.cerca(x, z, 1) && !entornoHd.hitos.some(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 < r * r);
      },
}) : null).then((hd) => {
      if (!hd) return null;
      if (!viva()) { hd.dispose(); return null; }
      curWorld.hd = hd;
      return hd.datos;
    }).catch((e) => { console.warn("capa HD:", e); return null; });
  }
  U.uL.value = T.L; U.uSalida.value = track.salida;
  wetT = -1e9;
  cloudReady = wxReady = false; cloudRow = wxRow = 0;
  lightInit = false; smoothClock = NaN; windInit = false;
  applyQuality();
}

/** Agua en la trazada y fuera de ella (el juego lleva las dos), interpolada entre minisectores para que no haya escalones. */
let wetT = -1e9, wetMap = null, maxAgua = 0;
const wetVis = (w) => clamp(w < 0.02 ? w * 12 : 0.24 + w * 0.76, 0, 1);
function updateWet(now) {
  if (!world?.road || (wetMap?.road === world.road && now - wetT < 400)) return;
  wetT = now;
  const px = aguaTex.image.data, N = px.length / 4, M = track.ms.length;
  if (!wetMap || wetMap.road !== world.road) {
    const A = new Int16Array(N), B = new Int16Array(N), wB = new Float32Array(N), mid = (m) => (m.s0 + m.s1) / 2;
    for (let k = 0; k < N; k++) {
      const s = (k + 0.5) * T.L / N, i = Math.min(T.n - 1, Math.floor(s / T.ds)), m = track.ms[track.msOfPoint[i]], cm = mid(m), nx = s >= cm, o = track.ms[(m.i + (nx ? 1 : M - 1)) % M];
      const span = mod(nx ? mid(o) - cm : cm - mid(o), T.L) || 1;
      px[4 * k + 3] = Math.round(255 * sombraEn(s, T.L, world.cubiertas));
      px[4 * k + 2] = Math.round(255 * Math.max(sstep(0.64, 0.8, vnoise(s / 22, 3.7)), sstep(0.002, 0.006, T.dip[i])));
      A[k] = m.i; B[k] = o.i; wB[k] = clamp(Math.abs(s - cm) / span, 0, 1);
    }
    aguaTex.needsUpdate = true;
    wetMap = { road: world.road, A, B, wB, agua: new Float64Array(M).fill(-1), exterior: new Float64Array(M) };
  }
  // Cuando la sesión no cambia el agua, conservar la textura en la GPU.
  const { A, B, wB, agua, exterior } = wetMap;
  let distinto = false;
  maxAgua = 0;
  for (let i = 0; i < M; i++) {
    maxAgua = Math.max(maxAgua, sess.water[i], sess.waterOff[i]);
    if (agua[i] !== sess.water[i] || exterior[i] !== sess.waterOff[i]) {
      agua[i] = sess.water[i]; exterior[i] = sess.waterOff[i]; distinto = true;
    }
  }
  if (!distinto) return;
  // Una sola textura para la cinta, los tramos reconstruidos y la vista lejana.
  let cambia = false;
  for (let k = 0; k < N; k++) {
    const t = wB[k], i = A[k], j = B[k];
    const r = Math.round(wetVis(agua[i] * (1 - t) + agua[j] * t) * 255);
    const g2 = Math.max(r, Math.round(wetVis(exterior[i] * (1 - t) + exterior[j] * t) * 255));
    if (px[k * 4] !== r || px[k * 4 + 1] !== g2) { px[k * 4] = r; px[k * 4 + 1] = g2; cambia = true; }
  }
  if (cambia) aguaTex.needsUpdate = true;
}

/** Nubes y lluvia del juego en una textura sobre el circuito: R = lluvia, G = sombra de nube.
 *  Se rellena completa en el primer fotograma y después se actualiza por franjas (sin picos de CPU ni saltos). */
const cloudNext = new Uint8Array(CN * CN * 4);
let cloudReady = false, cloudRow = 0, cloudRmax = 0, lluviaMapa = 0, rainHere = 0;
const lluviaEn = (x, z) => rainAt(sess.weather, (x + T.cx) / 1000, (T.cy - z) / 1000);
let windInit = false, windPosX = 0, windPosY = 0, smoothWindDir = 0;
let smoothClock = NaN, smoothCloud = 0, smoothRain = 0;
function updateCloud(dt, now) {
  // Al cambiar de cámara en pausa también cambia el tiempo local.
  rainHere = lluviaEn(cur.look.x, cur.look.z);
  if (cloudReady && isPaused()) return;
  const w = sess.weather, TR = U.uTexR.value;
  // Reloj continuo: el clima de la simulación avanza cada 5 s, aquí interpolamos suavemente entre pasos
  const simDt = isPaused() ? 0 : dt * (replay ? replay.speed : curSpeed());
  if (!isFinite(smoothClock) || Math.abs(w.clock - smoothClock) > 1.5) {
    smoothClock = w.clock;
  } else {
    smoothClock += simDt / 60;
    smoothClock += (w.clock - smoothClock) * (1 - Math.exp(-dt / 2.5));
  }
  // Advectar el viento de forma incremental en cada fotograma: evita los teletransportes al variar windDir
  if (!windInit) {
    smoothWindDir = w.windDir;
    const k0 = (w.clock % 120) * w.windSpeed / 60 / 2.6;
    windPosX = -Math.cos(smoothWindDir) * k0;
    windPosY = Math.sin(smoothWindDir) * k0;
    windInit = true;
  } else {
    let dAng = ((w.windDir - smoothWindDir + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    smoothWindDir += dAng * (1 - Math.exp(-dt / 2.0));
    const adv = simDt * w.windSpeed / 9360; // km/h → unidades de 2,6 km por segundo simulado
    windPosX += -Math.cos(smoothWindDir) * adv;
    windPosY += Math.sin(smoothWindDir) * adv;
  }
  skyU.uWind.value.set(windPosX, windPosY);

  const rows = cloudReady ? 6 : CN;
  const endRow = Math.min(CN, cloudRow + rows);
  if (cloudRow === 0) cloudRmax = 0;
  for (let iz = cloudRow; iz < endRow; iz++) for (let ix = 0; ix < CN; ix++) {
    const X = ((ix + 0.5) / CN * 2 - 1) * TR, Z = ((iz + 0.5) / CN * 2 - 1) * TR;
    const xk = (X + T.cx) / 1000, yk = (-Z + T.cy) / 1000;
    const rain = rainAt(w, xk, yk);
    let cl = 0;
    for (const c of w.cells) cl += cellCloud(c, xk, yk);
    const baseCl = editorEnv.clouds !== undefined ? editorEnv.clouds : w.baseCloud;
    const nx = xk * 1.3 + windPosX * 2.6, ny = yk * 1.3 - windPosY * 2.6;
    const cum = sstep(0, 0.18, baseCl) * sstep(0.70 - 0.54 * baseCl, 0.91 - 0.44 * baseCl, 0.6 * vnoise(nx, ny) + 0.4 * vnoise(nx * 2.3 + 9, ny * 2.3 + 4)) * 0.75;
    const shade = clamp(Math.max(cl * (0.6 + 0.6 * vnoise(nx * 0.7, ny * 0.7)), cum) + Math.min(0.5, rain / 6), 0, 1);
    const o = (iz * CN + ix) * 4;
    cloudNext[o] = clamp(rain / 3, 0, 1) * 255; cloudNext[o + 1] = shade * 255; cloudNext[o + 3] = 255;
    if (rain > cloudRmax) cloudRmax = rain;
  }
  cloudRow = endRow;
  if (cloudRow >= CN) {
    cloudRow = 0;
    if (!cloudReady) {
      cloudData.set(cloudNext);
      cloudReady = true;
    } else {
      for (let i = 0; i < cloudData.length; i += 4) {
        cloudData[i] = Math.round(cloudData[i] + (cloudNext[i] - cloudData[i]) * 0.45);
        cloudData[i + 1] = Math.round(cloudData[i + 1] + (cloudNext[i + 1] - cloudData[i + 1]) * 0.45);
        cloudData[i + 3] = 255;
      }
    }
    cloudTex.needsUpdate = true;
    lluviaMapa = cloudRmax;
  }
  updateSkyWeather(now);
}
/** Lo que se ve en el cielo sale de las mismas células y la misma llovizna que dibuja el radar.
 *  Actualización incremental por franjas para evitar micro-tirones cada 2 s. */
const wxNext = new Uint8Array(WN * WN * 4);
let wxReady = false, wxRow = 0, wxSum = 0, wxMean = 0;
function updateSkyWeather(now) {
  const w = sess.weather;
  const rows = wxReady ? 4 : WN;
  const endRow = Math.min(WN, wxRow + rows);
  if (wxRow === 0) wxSum = 0;
  for (let iz = wxRow; iz < endRow; iz++) for (let ix = 0; ix < WN; ix++) {
    const xk = (((ix + 0.5) / WN * 2 - 1) * WX_R + T.cx) / 1000, yk = (-((iz + 0.5) / WN * 2 - 1) * WX_R + T.cy) / 1000;
    const rain = rainAt(w, xk, yk);
    let cl = editorEnv.clouds !== undefined ? editorEnv.clouds : w.baseCloud;
    for (const c of w.cells) cl += cellCloud(c, xk, yk);
    // donde llueve hay nube siempre, aunque el borde de la célula quede fuera de su mancha
    const cover = clamp(Math.max(cl, rain > 0.05 ? 0.75 + rain * 0.1 : 0), 0, 1), o = (iz * WN + ix) * 4;
    wxNext[o] = Math.sqrt(clamp(rain / 6, 0, 1)) * 255; wxNext[o + 1] = cover * 255; wxNext[o + 3] = 255;
    wxSum += cover;
  }
  wxRow = endRow;
  if (wxRow >= WN) {
    wxRow = 0;
    wxMean = wxSum / (WN * WN);
    if (!wxReady) {
      wxData.set(wxNext);
      wxReady = true;
    } else {
      for (let i = 0; i < wxData.length; i += 4) {
        wxData[i] = Math.round(wxData[i] + (wxNext[i] - wxData[i]) * 0.45);
        wxData[i + 1] = Math.round(wxData[i + 1] + (wxNext[i + 1] - wxData[i + 1]) * 0.45);
        wxData[i + 3] = 255;
      }
    }
    wxTex.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ luz según la hora
let sombraSol = 0;
let lightInit = false, dayK = 1, smoothEnvInt = 0.85, chosenPreset = "dia";
const sunDir = new THREE.Vector3(0.4, 0.7, 0.4), _dayDir = new THREE.Vector3(), _moonDir = new THREE.Vector3(0.35, 0.8, 0.3).normalize();
const C = (h) => new THREE.Color(h), _c1 = C(0), _c2 = C(0), _c3 = C(0), _c4 = C(0);
const SKY = { zDay: C(0x3d7bc8), zDusk: C(0x34447c), zNight: C(0x04060c), zGrey: C(0x7f8a96), hDay: C(0xc3d8ea), hDusk: C(0xf0a56c), hNight: C(0x0c111d), hGrey: C(0xaab3bc) };
// ------------------------------------------------------------------ relámpagos
// Bajo las células de tormenta (más de 15 mm/h a menos de 30 km) caen rayos de vez en cuando: el cielo y la luz
// ambiente destellan ~0,2 s (con un segundo golpe a veces) y el trueno llega después, según lo lejos que esté
// (audio.ts, vía audioView). Solo dibujo: usa Math.random().
let flashAt = -1e9, flash2 = false, stormK = 0, lastStormT = 0;
const thunders = [];
function flashK(now) {
  const t = (now - flashAt) / 1000;
  if (t < 0 || t > 0.6) return 0;
  const a = Math.exp(-t / 0.06) * (t < 0.2 ? 1 : 0.3), b = flash2 && t > 0.12 ? Math.exp(-(t - 0.12) / 0.07) * 0.8 : 0;
  return Math.min(1.2, a + b);
}
function updateStorm(now) {
  const dtr = Math.min(0.25, Math.max(0, (now - lastStormT) / 1000)); lastStormT = now;
  if (replay || opt.paused() || dtr <= 0) return;
  let best = null, bestK = 0;
  for (const c of sess.weather.cells) {
    const d = Math.hypot(c.x, c.y), k = Math.max(0, (c.peak - 15) / 25) * (d < 30 ? 1 : 0);
    if (k > bestK) { bestK = k; best = { d }; }
  }
  stormK = bestK;
  // un rayo cada 6-20 s reales en una tormenta fuerte (a ×1); no más a velocidades altas
  if (best && Math.random() < dtr * Math.min(0.18, 0.05 + 0.1 * bestK)) {
    flashAt = now; flash2 = Math.random() < 0.5;
    const dist = Math.max(0.4, best.d + (Math.random() - 0.5) * 6);
    thunders.push({ dist });
    if (thunders.length > 4) thunders.shift(); // nadie los escucha (2D o sin sonido): no se acumulan
  }
}
function pickHdriPreset(day, warm, cloud, rain) {
  // Histéresis para evitar saltos continuos cuando las nubes, la lluvia o la elevación rozan el umbral
  if (chosenPreset === "noche") { if (day > 0.24) chosenPreset = warm > 0.36 ? "tarde" : (cloud > 0.56 || rain > 0.18) ? "nublado" : "dia"; }
  else if (day < 0.16) chosenPreset = "noche";
  else if (chosenPreset === "tarde") { if (warm < 0.28) chosenPreset = (cloud > 0.56 || rain > 0.18) ? "nublado" : "dia"; }
  else if (warm > 0.40) chosenPreset = "tarde";
  else if (chosenPreset === "nublado") { if (cloud < 0.48 && rain < 0.10) chosenPreset = "dia"; }
  else if (cloud > 0.60 || rain > 0.22) chosenPreset = "nublado";
  return chosenPreset;
}
function updateLight(dt, now) {
  updateStorm(now);
  const rawCloud = editorEnv.clouds !== undefined ? clamp(editorEnv.clouds, 0, 1) : clamp(sess.weather.cloud ?? 0, 0, 1);
  const primeraLuz = !lightInit;
  if (primeraLuz) {
    smoothCloud = rawCloud;
    smoothRain = rainHere;
    lightInit = true;
  } else {
    smoothCloud += (rawCloud - smoothCloud) * (1 - Math.exp(-dt / 1.8));
    smoothRain += (rainHere - smoothRain) * (1 - Math.exp(-dt / 1.5));
  }
  const h = editorEnv.hour !== undefined ? editorEnv.hour : (isFinite(smoothClock) ? smoothClock : sess.weather.clock) / 60, lat = track.def.clima?.latitud ?? 45, DEG = Math.PI / 180;
  // En circuitos nocturnos/crepusculares con focos (Baréin, Yas Marina, Lusail, Singapur, Las Vegas), el ocaso llega hacia las 18:05
  const dayLen = world?.night ? 11.9 : 13.6;
  let el = 62 * DEG * Math.sin(Math.PI * (h - 6.2) / dayLen), az = (h - 13) * 15 * DEG;
  if (hourMode === "tarde") { el = 8 * DEG; az = 78 * DEG; }
  if (hourMode === "noche") { el = -25 * DEG; az = 120 * DEG; }
  const cloud = smoothCloud;
  const day = dayK = sstep(-4 * DEG, 9 * DEG, el), warm = (1 - sstep(4 * DEG, 28 * DEG, el)) * day * (1 - 0.8 * smoothCloud);
  const sunK = sstep(0.0, 0.14, day);
  _dayDir.set(-Math.sin(az) * Math.cos(el), Math.max(0.1, Math.sin(el)), Math.cos(az) * Math.cos(el) * (lat < 0 ? -1 : 1)).normalize();
  sunDir.copy(_moonDir).lerp(_dayDir, sunK).normalize();
  // transición continua entre luz lunar (noche) y luz solar (cálida al atardecer, blanca de día)
  // Sol cálido en claros, luz más neutra bajo las nubes. Se conserva la luz lunar.
  _c4.setHex(0xffedcf).lerp(_c1.setHex(0xfff6eb), cloud).lerp(_c1.setHex(0xff9958), warm);
  sun.color.setHex(0x8fa8ff).lerp(_c4, sunK);
  // intensidades en unidades físicas de three (π ≈ «blanco a pleno sol»); contraste sol/sombra nítido estilo mánager moderno
  // con lluvia no hay sol directo: si no, las sombras nítidas de pórticos y tribunas se ven sobre el asfalto mojado
  // (que hace de espejo) como cortes rectos en la pista. Lo que se quita lo pone el entorno, que es luz difusa.
  const rainDim = sstep(0.05, 1.2, smoothRain);
  // La luz compartida sigue la zona enfocada. El terreno conserva el detalle espacial del mapa.
  const sombra = sombraLocal(cloudData, CN, U.uTexR.value, cur.look.x, cur.look.z);
  sombraSol = pasoNube(sombraSol, sombra, cloud, primeraLuz ? Infinity : dt);
  const solLocal = 1 - .55 * sombraSol * (1 - rainDim);
  const sunTotal = (3.68 * day * solLocal * (1 - 0.78 * cloud) + 0.35 * (1 - sunK)) * (1 - 0.9 * rainDim);
  sunFar.color.copy(sun.color);
  if (csmActive) {
    sun.intensity = sunTotal * 0.65;
    sunFar.intensity = sunTotal * 0.35;
    sunFar.visible = true;
    sunFar.castShadow = true;
  } else {
    sun.intensity = sunTotal;
    sunFar.intensity = 0;
    sunFar.visible = false;
    sunFar.castShadow = false;
  }
  const grey = cloud * 0.85 * day;
  const zen = _c1.copy(SKY.zNight).lerp(_c3.copy(SKY.zDay).lerp(SKY.zDusk, warm), day).lerp(SKY.zGrey, grey);
  const hor = _c2.copy(SKY.hNight).lerp(_c3.copy(SKY.hDay).lerp(SKY.hDusk, warm * 0.8), day).lerp(SKY.hGrey, grey);
  skyU.uOcaso.value = warm * (1 - rainDim);
  skyU.uZen.value.copy(zen); skyU.uHor.value.copy(hor); skyU.uSun.value.copy(sunDir); skyU.uNight.value = 1 - day;
  skyU.uSunCol.value.copy(sun.color).multiplyScalar(day * (1 - 0.7 * cloud) + 0.25 * (1 - sunK));
  skyU.uCloudCol.value.setRGB(1, 1, 1).lerp(hor, 0.3 + 0.4 * cloud).multiplyScalar((0.25 + 0.75 * day) * 1.1);
  // el suelo que ve el entorno: lo que el sol y el cielo sacan del verde (o del gris en los urbanos)
  const arido = getTrackVisual(track.id).biome === "desierto";
  skyU.uGround.value.setHex(T.street ? 0x3a3d42 : arido ? 0x725942 : 0x26381f).multiplyScalar(0.25 + 0.9 * day * (1 - 0.5 * cloud));
  fog.color.copy(hor);
  // Bajo la lluvia, la bruma recibe la luz de la base oscura de las nubes.
  fog.color.lerp(zen, 0.60 * rainDim * day).multiplyScalar(1 - 0.23 * rainDim * day);
  if (!arido && !T.street) fog.color.lerp(zen, 0.16 * day * (1 - rainDim));
  if (arido) fog.color.lerp(_c3.setHex(0xe4c49e), 0.38 * day * (1 - rainDim));
  SPRAY_MAT.uniforms.uCol.value.setRGB(0.8, 0.84, 0.88).lerp(hor, 0.35).multiplyScalar(0.2 + 0.7 * day + (world.night ? 0.22 * (1 - day) : 0));
  renderer.setClearColor(hor, 1);
  // al atardecer y de noche el cielo apenas alumbra: sube un poco lo que aporta el entorno para que se siga viendo
  const preset = pickHdriPreset(day, warm, cloud, smoothRain);
  needHdri(preset);
  const fl = flashK(now);
  const targetEnv = (hdriEnv ? (0.78 + 0.38 * (1 - day) + 0.45 * warm) : (0.94 + 0.62 * (1 - day) + 0.6 * warm)) + 0.3 * rainDim * day;
  // En cielo cubierto la luz difusa recupera el detalle de la vegetación y del coche.
  const contraste = 1 - 0.095 * day * (1 - cloud) * (1 - rainDim) + 0.12 * day * cloud;
  if (primeraLuz) smoothEnvInt = targetEnv * contraste;
  smoothEnvInt += (targetEnv * contraste - smoothEnvInt) * (1 - Math.exp(-dt / 0.55));
  // suaviza brevemente la exposición si acaba de cambiar el HDRI para evitar un fogonazo seco
  const swapT = clamp((now - hdriSwapAt) / 600, 0, 1);
  const swapDip = 1 - 0.08 * Math.sin(swapT * Math.PI);
  scene.environmentIntensity = smoothEnvInt * swapDip * (1 + 2.5 * fl);
  skyU.uFlash.value = fl * (0.6 + 0.6 * (1 - day));
  updateEnv(now, zen, hor, cloud);
  U.uFlood.value = (1 - day) * 0.8;
  U.uDay.value = day * (1 - 0.55 * cloud);
  U.uCloudShade.value = 0.42 * day * (1 - 0.65 * cloud) * (1 - .45 * sombraSol);
  U.uGoma.value = clamp(sess.rubber ?? 0.12, 0, 1);
  const brisa = reduced || q === 0 ? 0 : clamp((sess.weather.surfaceWind ?? 0) / 320, 0, 0.065);
  U.uBrisa.value.set(Math.cos(smoothWindDir) * brisa, -Math.sin(smoothWindDir) * brisa);
  skyU.uCity.value = T.street ? 1 : 0.3;
  if (post?.grade) {
    const gu = post.grade.uniforms;
    gu.uWarm.value = warm;
    gu.uOvercast.value = clamp(cloud * 0.75 + clamp(smoothRain / 2.5, 0, 1) * 0.45, 0, 1) * day;
    gu.uNight.value = 1 - day;
    post.bloom.strength = 0.14 + 0.10 * (1 - day) + 0.04 * warm;
    post.bloom.threshold = 2.25 - 0.52 * (1 - day);
  }
  // luces de los pueblos en el horizonte: con la noche (solo en calidad 2 y 3)
  if (world.townLights) { const k = sstep(0.25, 0.75, 1 - day); world.townLights.visible = q >= 2 && k > 0.01; world.townLights.material.opacity = k; }
  const lampFade = world.night ? 0 : sstep(0.65, 0.22, day);
  world.poles.visible = !world.night && (day < 0.7 || (inspeccionar && window.entorno3d?.postes));
  world.lamps.visible = lampFade > 0.01;
  world.halos.visible = lampFade > 0.01;
  if (lampFade > 0.01) {
    world.lamps.material.color.setHex(0xfff1c9).multiplyScalar(0.35 + 3.65 * lampFade);
    world.halos.material.opacity = lampFade;
  }
}

// postproceso (DOF_SHADER y GRADE_SHADER viven en ./map3d/shaders)
let canPost = renderer.capabilities.isWebGL2 && (renderer.extensions.has("EXT_color_buffer_half_float") || renderer.extensions.has("EXT_color_buffer_float"));
if (!canPost) q = Math.min(q, 1);
let post = null, dofK = 0, dofFocus = 50, aoRadius = 1, vigK = 0, speedBlurK = 0;
let tvK = 0; // 1: «Imagen de TV» en la cámara de ahora
/** La imagen de TV solo va a bordo y en piloto, y necesita el posproceso (calidad 2 o 3). */
const conImagenTv = (modo) => (modo === "abordo" || modo === "piloto") && q >= 2 && !!post && !!opt.imagenTv?.();
function makePost(pr = 1, withHi = false) {
  // En q=2 (móvil por defecto) no se reservan DepthTexture float, GTAO ni DOF: ahorra VRAM y ancho de banda.
  const depth = withHi ? new THREE.DepthTexture(2, 2, THREE.FloatType) : undefined;
  const rtSamples = isDesktop ? 4 : (pr >= 1.5 ? 0 : 2);
  const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: rtSamples, ...(depth ? { depthTexture: depth } : {}) });
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType }));
  let ao = null, dof = null;
  if (withHi && depth) {
    ao = new GTAOPass(scene, camera, 2, 2, { depthTexture: depth });
    ao.blendIntensity = 0.85;
    ao.updateGtaoMaterial({ samples: isDesktop ? 12 : 8, distanceExponent: 1.5, distanceFallOff: 1, thickness: 1, scale: 1.15, screenSpaceRadius: false });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 8 });
    dof = new ShaderPass(DOF_SHADER);
    dof.uniforms.tDepth.value = depth;
  }
  // umbral alto para que solo resplandezcan luces de verdad (sol, focos, pilotos, frenos, chispas) y no pintura blanca;
  // filtramos posibles NaN/Inf del búfer HDR para que un píxel suelto no pueda teñir toda la pantalla en el desenfoque
  const bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.18, 0.45, 2.2);
  bloom.materialHighPassFilter.fragmentShader = bloom.materialHighPassFilter.fragmentShader.replace(
    "vec4 texel = texture2D( tDiffuse, vUv );",
    "vec4 texel = texture2D( tDiffuse, vUv ); texel.r = (texel.r >= 0.0 && texel.r <= 32.0) ? texel.r : 0.0; texel.g = (texel.g >= 0.0 && texel.g <= 32.0) ? texel.g : 0.0; texel.b = (texel.b >= 0.0 && texel.b <= 32.0) ? texel.b : 0.0;"
  );
  const grade = new ShaderPass(GRADE_SHADER);
  const passes = [new TexturePass(rt.texture), ...(ao ? [ao] : []), ...(dof ? [dof] : []), bloom, salidaHDR(), grade];
  for (const p of passes) composer.addPass(p);
  return { rt, composer, ao, dof, bloom, grade, withHi };
}
let _boxW = 0, _boxH = 0, lastInfo = { calls: 0, tris: 0, q }, lastAoRadius = -1, preparando = false;
function render() {
  if (ctxLost || preparando) return;
  renderer.info.autoReset = false; renderer.info.reset();
  try { render2(); } finally { DBG.info = lastInfo = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, q }; renderer.info.autoReset = true; }
}
/** Hay móviles que no saben dibujar en un búfer HDR con suavizado: se nota aquí (no da error) y se sigue sin efectos. */
function hdrValido() {
  if (post.checked) return true;
  const gl = renderer.getContext();
  renderer.setRenderTarget(post.rt);
  const vale = gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  renderer.setRenderTarget(null);
  if (vale) return (post.checked = true);
  console.warn("mapa 3D: este dispositivo no admite el búfer HDR; sigue sin postproceso");
  canPost = false; q = 1; applyQuality();
  return false;
}
function render2() {
  if (q < 2 || !post || !hdrValido()) { renderer.render(scene, camera); return; }
  renderer.setRenderTarget(post.rt); renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  if (post.ao) {
    post.ao.enabled = q >= 3 && prueba.ao !== false;
    if (post.ao.enabled && Math.abs(aoRadius - lastAoRadius) > 1e-4) {
      lastAoRadius = aoRadius;
      post.ao.updateGtaoMaterial({ radius: aoRadius });
    }
  }
  if (post.dof) {
    post.dof.enabled = q >= 3 && dofK > 0.02 && prueba.dof !== false;
    if (post.dof.enabled) {
      const u = post.dof.uniforms, h = post.rt.height;
      u.uNear.value = camera.near; u.uFar.value = camera.far; u.uFocus.value = dofFocus; u.uRange.value = Math.max(10, dofFocus * 0.12);
      u.uMax.value = dofK * h * 0.008; u.uPx.value.set(1 / post.rt.width, 1 / h);
    }
  }
  post.composer.render();
}

/** Pide los shaders de la escena y de los efectos con el mismo destino con el que se van a usar, sin esperar a que acaben. */
function compilaEscena() {
  const hdr = q >= 2 && post && hdrValido();
  try {
    renderer.setRenderTarget(hdr ? post.rt : null);
    renderer.compile(scene, camera);
    if (hdr) {
      const { ao, bloom, dof, grade, composer } = post;
      const intermedios = [composer.passes[0].material, bloom.materialHighPassFilter, ...bloom.separableBlurMaterials, bloom.compositeMaterial, bloom.blendMaterial];
      if (q >= 3 && ao && dof) intermedios.push(ao.gtaoMaterial, ao.pdMaterial, ao.copyMaterial, ao.blendMaterial, dof.material);
      compilaEfectos(renderer, composer, intermedios, grade.material, camera);
    }
  } finally { renderer.setRenderTarget(null); }
}

// ------------------------------------------------------------------ calidad
// 0: sin sombras ni efectos · 1: sombras · 2: + búfer HDR y resplandor · 3: + oclusión ambiental y desenfoque de tele
const Q_SHADOW = [1024, 1024, 2048, 4096];
const treeCastShadowNow = () => q >= 3 || (q >= 2 && (camMode === "abordo" || camMode === "piloto"));
function syncTreeShadows() {
  if (!world) return;
  const cast = treeCastShadowNow();
  for (const tr of world.treeMeshes || []) tr.castShadow = cast;
}
let lastre = null; // carga añadida por setPrueba({ lastre: triángulos })
let prueba = {}; // banco.html: efectos apagados o cambiados a mano (setPrueba)
function applyQuality() {
  if (q >= 2 && !canPost) q = 1;
  const box = opt.box, w = box.clientWidth, h = box.clientHeight;
  // con efectos, antes de quitarlos se prueba a dibujar con algo menos de resolución (prScale)
  const pr = Math.min(devicePixelRatio || 1, Q_PR[q]) * (q >= 2 ? prScale : 1) * (prueba.escala ?? 1);
  // setPixelRatio también redimensiona el lienzo. Evitar el tamaño intermedio
  // y que cada resize sin cambios vuelva a reservar el búfer en el móvil.
  const tam = renderer.getSize(new THREE.Vector2());
  if (tam.x !== w || tam.y !== h || renderer.getPixelRatio() !== pr) renderer.setDrawingBufferSize(w, h, pr);
  if (q >= 2) {
    try {
      const wantHi = q >= 3;
      if (!post || post.withHi !== wantHi) {
        if (post) { post.rt.dispose(); post.composer.renderTarget1?.dispose(); post.composer.renderTarget2?.dispose(); }
        post = makePost(pr, wantHi);
      }
      const pw = Math.max(2, Math.floor(w * pr)), ph = Math.max(2, Math.floor(h * pr));
      post.rt.setSize(pw, ph); post.composer.setSize(pw, ph);
      // GTAO a media resolución: reduce ~4× el coste GPU manteniendo el contacto suave con el filtro bilateral
      if (post.ao) post.ao.setSize(Math.max(2, Math.floor(pw * 0.5)), Math.max(2, Math.floor(ph * 0.5)));
    } catch (e) { console.warn("mapa 3D: sin postproceso", e); post = null; q = 1; applyQuality(); return; }
  }
  sun.castShadow = q > 0;
  skyU.uVol.value = [3, 5, 8, 12][q];
  const useCsm = q >= 3 && isDesktop;
  let ms = useCsm ? 2048 : (!isDesktop ? Math.min(2048, Q_SHADOW[q]) : Q_SHADOW[q]);
  if (prueba.sombra && sun.castShadow) ms = Math.min(prueba.sombra, renderer.capabilities.maxTextureSize);
  if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.set(ms, ms); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  if (useCsm) {
    if (sunFar.shadow.mapSize.x !== 2048) { sunFar.shadow.mapSize.set(2048, 2048); if (sunFar.shadow.map) { sunFar.shadow.map.dispose(); sunFar.shadow.map = null; } }
  } else {
    sunFar.castShadow = false; sunFar.visible = false;
    if (sunFar.shadow.map) { sunFar.shadow.map.dispose(); sunFar.shadow.map = null; }
  }
  if (world) {
    // sombra de contacto suave siempre visible: en calidad 0 sustituye a la del sol; en el resto ancla fondo y ruedas
    world.blobs.visible = true;
    BLOB_MAT.opacity = q === 0 ? 0.72 : 0.52;
    // árboles con sombra en calidad máxima y también en calidad 2 cuando la cámara va a bordo (frustum cercano de 42 m)
    syncTreeShadows();
    for (const r of world.cityRoofs || []) r.visible = q >= 2; // tejados de las manzanas lejanas
  }
  U.uHiQ.value = q >= 2 ? 1 : 0; // interiores detrás de los cristales
}
/** El dispositivo no llega: primero fuera la oclusión y el desenfoque, luego menos resolución, luego sin efectos y al final sin sombras. */
function lowerQuality() {
  if (fixedQ !== undefined) return; // puesta a mano: no se toca
  if (q === 2 && prScale > 0.7) prScale -= 0.15;
  else if (q > 0) { q--; if (q < 2) prScale = 1; }
  else return;
  try { localStorage.setItem(Q_KEY, JSON.stringify({ q, t: Date.now() })); } catch (e) { /* sin memoria */ }
  applyQuality();
}

// ------------------------------------------------------------------ lluvia
const RAIN_N = 1300;
const desplazamientoLluvia = new THREE.Vector2();
const rain = (() => {
  const seed = new Float32Array(RAIN_N * 6), end = new Float32Array(RAIN_N * 2);
  for (let i = 0; i < RAIN_N; i++) { const a = Math.random(), b = Math.random(), c = Math.random(); seed.set([a, b, c, a, b, c], i * 6); end[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(seed, 3));
  g.setAttribute("aEnd", new THREE.BufferAttribute(end, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uDesplazamiento: { value: desplazamientoLluvia }, uCenter: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector3(100, 100, 100) }, uTime: { value: 0 }, uLum: { value: 1 }, uWind: { value: new THREE.Vector2() }, uTex: U.uCloud, uTexR: U.uTexR },
    vertexShader: `attribute float aEnd; uniform vec3 uCenter, uSize; uniform float uTime, uTexR; uniform vec2 uWind, uDesplazamiento; uniform sampler2D uTex; varying float vA, vEnd, vDist;
      void main(){
        float tam = fract(position.x * 71.3 + position.z * 37.2);
        // Desplazamiento acumulado para que al girar el viento las gotas no salten.
        vec3 q = fract(position + vec3(uDesplazamiento.x, -uTime*(.22+.14*tam), uDesplazamiento.y)) - .5;
        vec3 p = uCenter + q * uSize; p.y += uSize.y * .45;
        float intensidad = texture2D(uTex, p.xz / (2.0 * uTexR) + 0.5).r;
        float largo = min(1.35,uSize.y*.018) * (.37+.63*tam) * (.75+.65*intensidad);
        p += aEnd * vec3(uWind.x, -1.0, uWind.y) * largo;
        vA = smoothstep(.0,.25,intensidad) * (.09+.21*tam) * (.55+.65*intensidad);
        vA *= smoothstep(.0,.12,intensidad - .48*fract(position.z*123.7));
        vEnd = aEnd;
        vec4 vista = modelViewMatrix * vec4(p,1.);
        vDist = length(vista.xyz);
        gl_Position = projectionMatrix * vista; }`,
    fragmentShader: `uniform float uLum; varying float vA, vEnd, vDist;
      void main(){ float fade = smoothstep(.0,.83,vEnd) * (1.-smoothstep(.82,1.,vEnd))
                              * smoothstep(2.0, 10.0, vDist) * (1.0 - smoothstep(100.0, 320.0, vDist));
        gl_FragColor = vec4(vec3(.81,.88,.99) * uLum, vA * fade);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    transparent: true, depthWrite: false,
  });
  const l = new THREE.LineSegments(g, m); l.frustumCulled = false; l.renderOrder = 20; scene.add(l);
  return l;
})();

// ------------------------------------------------------------------ motas/estelas de aire a alta velocidad (solo a bordo)
// Unas pocas trazas sutiles de aire y polvo rasante pasan junto a los flancos del coche por encima de 180 km/h (q >= 1).
const MOTE_N = 28;
let motePhase = 0.37;
const speedMotes = (() => {
  const seed = new Float32Array(MOTE_N * 6), end = new Float32Array(MOTE_N * 2);
  let rs = 918273;
  const r = () => ((rs = (rs * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < MOTE_N; i++) {
    const a = r(), b = r(), c = r();
    seed.set([a, b, c, a, b, c], i * 6);
    end[i * 2 + 1] = 1;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(seed, 3));
  g.setAttribute("aEnd", new THREE.BufferAttribute(end, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uCarPos: { value: new THREE.Vector3() },
      uFwd: { value: new THREE.Vector3(1, 0, 0) },
      uRight: { value: new THREE.Vector3(0, 0, 1) },
      uUp: { value: new THREE.Vector3(0, 1, 0) },
      uPhase: { value: 0 },
      uK: { value: 0 },
      uLum: { value: 1 },
    },
    vertexShader: `attribute float aEnd; uniform vec3 uCarPos, uFwd, uRight, uUp; uniform float uPhase, uK; varying float vEnd, vFade;
      void main(){
        float side = position.x < 0.5 ? -1.0 : 1.0;
        float latBand = abs(position.x - 0.5) * 2.0;
        float zFrac = fract(position.z - uPhase * (0.82 + latBand * 0.48));
        float zAlong = 1.4 + zFrac * 18.5;
        float lat = side * (1.05 + latBand * 3.8 + zFrac * 0.9);
        float h = 0.24 + position.y * (1.85 + zFrac * 0.45);
        float streak = aEnd * (0.55 + 1.55 * uK);
        vec3 p = uCarPos + uFwd * (zAlong - streak) + uRight * lat + uUp * h;
        vEnd = aEnd;
        vFade = smoothstep(0.0, 0.14, zFrac) * (1.0 - smoothstep(0.76, 1.0, zFrac));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform float uK, uLum; varying float vEnd, vFade;
      void main(){
        float a = sin(vEnd * 3.14159) * vFade * uK * 0.22;
        gl_FragColor = vec4(vec3(0.88, 0.89, 0.86) * uLum, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
  const l = new THREE.LineSegments(g, m);
  l.frustumCulled = false; l.renderOrder = 19; l.visible = false;
  scene.add(l);
  return l;
})();

// ------------------------------------------------------------------ halo húmedo bajo los focos
// De noche con lluvia, bajo cada uno de los focos más cercanos (los mismos que se reflejan en el agua) se ve el cono de
// luz con las gotas cayendo dentro: un cuadro que mira a la cámara girando solo en vertical, más ancho abajo, que se
// suma a la escena. Solo con calidad 2 o 3 (sale de updateLampRefl).
const SHAFT_N = 16;
const shafts = (() => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute("aTop", new THREE.InstancedBufferAttribute(new Float32Array(SHAFT_N * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({
    uniforms: { uK: { value: 0 }, uTime: { value: 0 }, uWind: { value: new THREE.Vector2() } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aTop; uniform vec2 uWind; varying vec2 vQ; varying float vH;
      void main(){
        vec3 top = aTop.xyz; float H = aTop.w, t = 1.0 - position.y; // t: 0 en el foco, 1 en el suelo
        vec3 toCam = cameraPosition - top; vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), toCam + vec3(1e-3, 0.0, 0.0)));
        float w = H * (0.12 + 0.55 * t);
        vec3 p = top + vec3(uWind.x, 0.0, uWind.y) * H * 0.08 * t - vec3(0.0, H * t, 0.0) + r * position.x * w;
        vQ = vec2(position.x * 2.0, t); vH = H;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform float uK, uTime; varying vec2 vQ; varying float vH;` + GLSL_NOISE + `
      void main(){
        float x = abs(vQ.x), t = vQ.y;
        float cone = pow(max(0.0, 1.0 - x), 2.2) * (1.0 - smoothstep(0.55, 1.0, t)) * smoothstep(0.0, 0.05, t);
        // gotas: rayas finas que caen, iluminadas solo dentro del cono
        float drops = smoothstep(0.55, 0.9, vn(vec2(vQ.x * 38.0, t * vH * 0.9 - uTime * 14.0)));
        float glow = exp(-t * t * 90.0) * (1.0 - x) * 2.2; // el halo justo bajo el foco
        float a = uK * (cone * (0.16 + 0.6 * drops) + glow);
        gl_FragColor = vec4(vec3(1.0, 0.93, 0.8) * a, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 16; mesh.visible = false; scene.add(mesh);
  return mesh;
})();

// ------------------------------------------------------------------ cámara a bordo: gotas y suciedad
// Una capa a pantalla completa delante de todo, solo a bordo: con lluvia, gotas que aparecen, se quedan y se escurren
// (a más velocidad, el aire las arrastra hacia fuera); con las vueltas y cada salida de pista, motas de suciedad.
const LENS_MAT = new THREE.ShaderMaterial({
  uniforms: { uRain: { value: 0 }, uDirt: { value: 0 }, uTime: { value: 0 }, uAsp: { value: 1 }, uSpeed: { value: 0 }, uLum: { value: 1 } },
  transparent: true, depthTest: false, depthWrite: false,
  vertexShader: `varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `uniform float uRain, uDirt, uTime, uAsp, uSpeed, uLum; varying vec2 vUv;` + GLSL_NOISE + `
    void main(){
      vec2 p = vec2((vUv.x - 0.5) * uAsp, vUv.y - 0.5);
      float a = 0.0; vec3 col = vec3(0.0);
      for (int L = 0; L < 3; L++) {
        float sc = 7.0 + float(L) * 5.0;
        vec2 g = p * sc + float(L) * 17.0, c = floor(g);
        float h = h21(c), life = 2.0 + 3.0 * h21(c + 5.0), ph = fract((uTime + h * 9.0) / life);
        if (h21(c + 4.4) < 1.0 - uRain) continue;
        // La gota pequeña se acerca y cede su área a la principal.
        float fusion = smoothstep(0.12, 0.52, ph);
        float pareja = step(0.62, h) * smoothstep(0.15, 0.65, uRain);
        float salida = smoothstep(0.38, 1.0, ph);
        vec2 dirGota = normalize(vec2(sign(c.x + 0.5) * uSpeed * 1.4, -0.7));
        vec2 centro = c + 0.5 + (vec2(h21(c + 1.3), h21(c + 2.7)) - 0.5) * 0.22;
        vec2 delta = g - centro - dirGota * salida * (0.19 + 0.16 * uSpeed);
        float base = (0.023 + 0.073 * h21(c + 8.1)) * smoothstep(0.0, 0.18, ph);
        float r = max(0.001, base * sqrt(1.0 + 0.36 * pareja * fusion));
        float longitudinal = dot(delta, dirGota);
        vec2 localGota = delta - dirGota * longitudinal * salida * (0.16 + 0.28 * uSpeed);
        float d = length(localGota);
        if (pareja > 0.0 && fusion < 1.0) {
          vec2 secundaria = delta + vec2(dirGota.y, -dirGota.x) * (0.21 * (1.0 - fusion));
          float radio2 = base * 0.6 * sqrt(pareja * (1.0 - fusion));
          float d2 = length(secundaria) + r - radio2;
          float puente = max(0.0, 0.34 * r - abs(d - d2));
          d = min(d, d2) - puente * puente / (1.36 * r);
        }
        float m = (1.0 - smoothstep(r * 0.6, r, d)) * smoothstep(0.0, 0.12, ph)
          * (1.0 - smoothstep(0.78 - 0.16 * uSpeed, 1.0, ph));
        // Interior transparente, borde en sombra y reflejo del cielo en el labio inferior.
        vec2 n = localGota / r;
        float rim = smoothstep(.43,.88,d/r);
        float hi = 1. - smoothstep(.04,.32,length(n-vec2(-.28,.39)));
        float arco = smoothstep(.36,.73,d/r) * smoothstep(.08,.58,-n.y);
        float brillo = hi + .66*arco;
        col += m * (vec3(.065,.092,.13)*rim + vec3(.83,.91,1.)*brillo);
        a = max(a, m * (.075 + .52*rim + .72*brillo));
      }
      // suciedad: motas pardas, más hacia los bordes
      float e = smoothstep(0.15, 0.55, length(p * vec2(0.8, 1.2)));
      vec2 du = vUv * vec2(110.0 * uAsp, 110.0);
      float dt = step(1.0 - 0.07 * uDirt * (0.3 + e), h21(floor(du))) * (1.0 - smoothstep(0.2, 0.5, length(fract(du) - 0.5))) * (0.5 + 0.5 * vn(vUv * 9.0));
      // Restos de goma alargados en los bordes, sin tapar la trazada.
      if (uDirt > 0.02 && e > 0.05) {
        vec2 celda = vUv * vec2(uAsp * 46.0, 33.0);
        vec2 trazo = fract(celda) - 0.5;
        trazo.x += 0.36 * trazo.y;
        float mancha = smoothstep(0.96, 1.0, h21(floor(celda))) * e * uDirt;
        dt = max(dt, mancha * (1.0 - smoothstep(0.09, 0.24, length(trazo * vec2(2.6, 0.8)))));
      }
      col = mix(col, vec3(0.16, 0.12, 0.08), dt * (1.0 - a)); a = max(a, dt * 0.32);
      gl_FragColor = vec4(col * uLum, a * (.42 + .48 * e));
      #include <colorspace_fragment>
    }`,
});
const lens = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), LENS_MAT);
lens.frustumCulled = false; lens.renderOrder = 999; lens.visible = false; scene.add(lens);
const dirtOf = new Map(); // suciedad acumulada por coche (0..1)
const TV_CAMS = ["tele", "seguir", "boxes", "grua"]; // cámaras de tele que se mojan con la lluvia (sin heli: a 150 m no tiene sentido)

// ------------------------------------------------------------------ carrera
const visible = (c) => c.loc === "track" || c.loc === "pit";
/** ¿Se le puede seguir? También por la calle de boxes en libres y clasificación, y hasta que lo dejan dentro del garaje. */
const seSigue = (c) => {
  if (visible(c) || c.loc === "lane_in" || c.loc === "lane_out") return true;
  const p = c.loc === "garage" && pose.get(c.id);
  return !!p && p.enBoxes && p.gar < 0.98;
};
function followCar() {
  const s = opt.selId() === null ? null : sess.cars.find((c) => c.id === opt.selId());
  if (s && seSigue(s)) return s;
  return opt.mine().find(seSigue) || sess.cars.find(visible) || null;
}
/**
 * El fov de three es vertical: en una pantalla en vertical (móvil) el a bordo se quedaba con ~40° de horizontal, un
 * teleobjetivo en el que el coche lo llena todo y la pista parece estrechísima. Se abre el vertical hasta recuperar el
 * horizontal que tendría en una pantalla 16:10 (con tope, para no deformar demasiado arriba y abajo).
 */
function onboardFov(v, frontal) {
  const a = camera.aspect, R = Math.PI / 180;
  if (!(a > 0) || a >= 1.48) return v;
  const h = 2 * Math.atan(Math.tan(v * R / 2) * 1.48);
  // En vertical el límite fijo absorbía todo el aumento de perspectiva al acelerar.
  const limite = frontal ? 79 + 3 * tvK + Math.min(3, fovBoost * 0.65) : 82;
  return clamp(2 * Math.atan(Math.tan(h / 2) / a) / R, v, limite);
}
/** 0 en apaisado (16:10 o más ancho), 1 en un móvil en vertical: cuánto hay que adaptar el a bordo. */
const portraitK = () => clamp((1.6 - camera.aspect) / 1.1, 0, 1);
/** En planos cercanos una unidad es un metro, también en circuitos estrechos. */
function carK(W) { return escalaMonoplaza(W, W_REAL, T.Wov); }

const PIT_A = 0.4, PIT_B = 0.6, WRECK_T = 150;
const fxDur = (fx) => (fx.k === "crash" ? WRECK_T : fx.k === "lock" ? 0.9 : clamp(2.5 + (fx.loss ?? 3) / 0.6, 3, 11));
/** Giro del trompo de un coche, siempre el mismo para el mismo percance (y en la repetición). */
const giroTrompo = (p) => trompo(p.fxTau, p.fxPierde ?? Math.max(1, p.fxDur - 2.5), p.fxH ?? 0.5, p.fxV0 ?? 50, p.fxSide || 1);
/** Cuánto se ha ido hacia fuera (0..1) y hacia qué ángulo gira el coche en cada percance. */
function fxShape(p) {
  const t = p.fxTau, D = p.fxDur;
  switch (p.fxK) {
    case "off": return [perfilSalida(t, D), 0];
    case "spin": { const g = giroTrompo(p); return [g.fuera, g.giro]; }
    case "lock": return [0.12 * Math.sin(Math.PI * Math.min(1, t / D)), 0.04 * Math.sin(t * 9)];
  }
  return [0, 0];
}
/** Coordenada lateral con signo de la barrera más cercana en el lado `sg` (unidades `W`), usando defensas reales si existen. */
function barreraEn(s, sg, W) {
  const i = Math.min(T.n - 1, Math.floor(mod(s, T.L) / T.ds));
  const c = lateralDe(T, s, 0, W), wr = (lateralDe(T, s, 1, W) - c) / W;
  const r = (sg === T.PS ? T.rP : T.rO)[i];
  let muroReal = NaN;
  if (world?.barreraTramo) {
    for (let d = -1; d <= 1; d++) {
      const m = world.barreraTramo(i + d, sg);
      if (Number.isFinite(m)) {
        if (!Number.isFinite(muroReal) || (sg > 0 ? m < muroReal : m > muroReal)) muroReal = m;
      }
    }
  }
  return limiteMuro(c, wr, T.SH, r, muroReal, sg, W_REAL, W);
}
/** Hasta dónde se va: escapatoria real sin atravesar la barrera; en los urbanos, rozando el muro. */
function fxLat(p, W, tipoOverride) {
  const i = Math.min(T.n - 1, Math.floor(mod(p.s, T.L) / T.ds)), sg = p.fxSide, r = (sg === T.PS ? T.rP : T.rO)[i];
  const c = lateralDe(T, p.s, 0, W), wr = (lateralDe(T, p.s, 1, W) - c) / W, k = carK(W);
  const tipo = tipoOverride ?? p.fxK ?? "off";
  return objetivoPercance({
    tipo,
    cCentro: c,
    medioW: W * wr,
    rProc: r,
    limLado: barreraEn(p.s, sg, W),
    sg,
    street: T.street,
    k,
  });
}
/** Lado por el que se va un coche: por fuera de la curva y, en recta, hacia donde hay más sitio. */
function ladoPercance(c, s) {
  const kap = arrAt(track.curv, s);
  if (Math.abs(kap) > 0.002) return kap > 0 ? 1 : -1;
  const cPista = lateralDe(T, s, 0, W_REAL), der = barreraEn(s, 1, W_REAL) - cPista, izq = cPista - barreraEn(s, -1, W_REAL);
  return Math.abs(der - izq) > 1.5 ? (der > izq ? 1 : -1) : (c.id & 1 ? 1 : -1);
}
/** La última velocidad de cada coche en marcha: al retirarlo, la simulación la pone a cero. */
const vViva = new Map(), accidentes = new WeakMap();
/** Barreras por las que puede acabar un coche que pierde el control en `s0`, en el plano del mapa. */
function murosCerca(s0) {
  const cerca = (a, b) => { const d = mod(a - s0 + 150, T.L); return d < 750 || d + (b - a) > T.L; };
  // solo las de su tramo: en un cruce a distinta altura no cuentan las del otro nivel
  const reales = perfilesLocales.filter((p) => p.desde === undefined || cerca(p.desde, p.hasta));
  const r = reales.flatMap((p) => p.vallado.flatMap((l) => l.slice(1).map((q, i) => [l[i][0], -l[i][1], q[0], -q[1]])));
  // con defensas medidas basta; en un urbano, además, los sitios sin medir también tienen pared (el túnel de Mónaco)
  if (reales.length && !T.street) return r;
  const i0 = Math.floor((s0 - 60) / T.ds), n = Math.ceil(560 / T.ds), q = mkS();
  for (const sg of [1, -1]) for (let i = 0, x0, z0; i <= n; i++) {
    const s = (i0 + i) * T.ds, l = barreraEn(s, sg, W_REAL);
    sample(s, q);
    const x = q.x + q.rx * l, z = q.z + q.rz * l;
    const medida = reales.length > 0 && Number.isFinite(world?.barreraTramo?.(i0 + i, sg) ?? NaN);
    if (i && !medida) r.push([x0, z0, x, z]);
    x0 = x; z0 = z;
  }
  return r;
}
/** Metro y lateral de un punto del mapa, buscando desde el metro `s` (inversa de `sitioCoche`). */
const _locA = { x: 0, z: 0 }, _locB = { x: 0, z: 0 };
function localiza(x, z, s, o) {
  let l = o.l ?? 0;
  for (let k = 0; k < 6; k++) {
    sitioCoche(T, s, l, _locA); sitioCoche(T, s, l + 1, _locB);
    const rx = _locB.x - _locA.x, rz = _locB.z - _locA.z, dx = x - _locA.x, dz = z - _locA.z;
    // hacia delante es la perpendicular a la derecha
    const ds = dx * rz - dz * rx;
    s += clamp(ds, -4, 4) * 0.8; l += dx * rx + dz * rz;
    if (Math.abs(ds) < 0.01) break;
  }
  o.s = s; o.l = l; o.rumbo = Math.atan2(-(_locB.x - _locA.x), _locB.z - _locA.z);
  return o;
}
/** Trayectoria del accidente de un coche, calculada una sola vez por golpe: metros recorridos, lateral y giro. */
function accidenteDe(c) {
  const fx = c.fx;
  if (fx?.k !== "crash") return null;
  let a = accidentes.get(fx);
  if (a) return a;
  const s0 = c.s, i = Math.min(T.n - 1, Math.floor(mod(s0, T.L) / T.ds)), en = {};
  // si el mapa se abre con el coche ya fuera, la velocidad normal de ese punto
  const ms = track.ms.find((m) => mod(s0, T.L) < m.s1) ?? track.ms[0];
  const u = clamp(arrAt(T.line, s0) * (sess.lineFactor ? sess.lineFactor(s0) : 1) + (c.latOff ?? 0), T.limiteIzq[i], T.limiteDer[i]);
  const l0 = lateralDe(T, s0, u, W_REAL), p0 = { x: 0, z: 0 };
  sitioCoche(T, s0, l0, p0);
  const muros = murosCerca(s0);
  let lado = ladoPercance(c, s0), h2 = hash2(c.id + 0.7, fx.t), h = hash2(fx.t, c.id);
  // si viene de un toque, sale girando y, en recta, hacia el lado contrario al del otro coche
  const tFx = reloj.de(fx.t), toque = toques.find((r) => (r.id === c.id || r.otro === c.id) && Math.abs(r.t - tFx) < 0.2);
  if (toque && resuelveToque(toque, curW)) {
    const dl = toque.punto.dl * (toque.id === c.id ? 1 : -1);
    if (Math.abs(arrAt(track.curv, s0)) <= 0.002 && Math.abs(dl) > 0.3) lado = dl > 0 ? -1 : 1;
    h = 0.42 + 0.56 * h; h2 = Math.min(1, h2 + 0.35);
  }
  const calcula = (lado) => calculaAccidente({
    ...p0, rumbo: localiza(p0.x, p0.z, s0, { l: l0 }).rumbo, v: vViva.get(c.id) || ms.vAvg / 3.6, lado,
    h, h2, muros,
    suelo: (x, z, empieza) => {
      if (empieza) { en.s = s0; en.l = l0; }
      localiza(x, z, en.s, en);
      return fxGround(en, W_REAL, en.l);
    },
  });
  let r = calcula(lado);
  // junto a la entrada de boxes no hay barrera y acabaría en la calle: si la hay al otro lado, se va por ahí
  if (!r.golpes.length) { const otro = calcula(-lado); if (otro.golpes.length) { r = otro; lado = -lado; } }
  const n = r.estados.length, S = new Float32Array(n), L = new Float32Array(n), Y = new Float32Array(n), o = { s: s0, l: l0 };
  const golpes = [];
  r.estados.forEach((e, j) => {
    // donde la pista se cierra sobre el coche hay varios metros posibles: que no salte de uno a otro
    const sA = o.s, lA = o.l, tope = j ? Math.hypot(e.x - r.estados[j - 1].x, e.z - r.estados[j - 1].z) * 2 + 0.02 : 1;
    localiza(e.x, e.z, o.s, o);
    if (Math.abs(o.s - sA) > tope) { o.s = sA + clamp(o.s - sA, -tope, tope); o.l = lA + clamp(o.l - lA, -tope, tope); }
    S[j] = o.s - s0; L[j] = o.l;
    const y = e.rumbo - o.rumbo, antes = j ? Y[j - 1] : 0;
    Y[j] = antes + Math.atan2(Math.sin(y - antes), Math.cos(y - antes));
    while (golpes.length < r.golpes.length && r.golpes[golpes.length].t <= j * r.paso + 1e-6) {
      const g = r.golpes[golpes.length], q = localiza(g.x, g.z, o.s, { l: o.l });
      golpes.push({ t: g.t, fuerza: g.fuerza, ds: q.s - s0, l: q.l });
    }
  });
  // las piezas arrancadas, con la cota del suelo por donde pasan
  const dano = danoAccidente(r.golpes), piezas = piezasAccidente(r, dano, muros, h);
  for (const z of piezas) {
    const e0 = Math.min(n - 1, Math.round(z.t / r.paso)), q = { s: s0 + S[e0], l: L[e0] }, pt = {};
    z.suelo = Float32Array.from(z.estados, (e) => {
      localiza(e.x, e.z, q.s, q); sample(q.s, pt);
      return pt.y + cotaPeralte(q.l, W_REAL * arrAt(T.wr, q.s), arrAt(T.bank, q.s));
    });
  }
  a = {
    golpes, dano, piezas, paso: r.paso, dura: r.dura, lado: Math.sign(L[n - 1] - lateralDe(T, s0 + S[n - 1], 0, W_REAL)) || lado,
    en(t) {
      const x = clamp(t / r.paso, 0, n - 1), j = Math.floor(x), k = Math.min(n - 1, j + 1), f = x - j, m = (v) => v[j] + (v[k] - v[j]) * f;
      const A = r.estados[j], B = r.estados[k];
      return { ds: m(S), l: m(L), yaw: m(Y), x: A.x + (B.x - A.x) * f, z: A.z + (B.z - A.z) * f, rumbo: A.rumbo + (B.rumbo - A.rumbo) * f, v: j === n - 1 ? 0 : A.v + (B.v - A.v) * f };
    },
  };
  accidentes.set(fx, a);
  return a;
}
/** Segundos que han pasado desde el último golpe contra la barrera (negativo si aún no ha llegado). */
function traGolpe(p) {
  const a = accidenteDe(p.c), t = p.fxTau;
  if (!a) return t;
  if (!a.golpes.length) return -1;
  let g = a.golpes[0].t;
  for (const x of a.golpes) if (x.t <= t) g = x.t;
  return t - g;
}
/** ¿Pisa grava (1), hierba (0,5), escapatoria pintada (0,3) o nada? */
function fxGround(p, W, l0) {
  if (T.street) return 0;
  const i = Math.min(T.n - 1, Math.floor(mod(p.s, T.L) / T.ds)), r = (Math.sign(l0 - lateralDe(T, p.s, 0, W)) === T.PS ? T.rP : T.rO)[i], c = lateralDe(T, p.s, 0, W), a = Math.abs(l0 - c) / (lateralDe(T, p.s, 1, W) - c);
  if (a < 1.05) return 0;
  if (a > 1.28 && r > 3) return getTrackVisual(track.id).runoff.mode === "asfalto" ? 0.3 : 1;
  return 0.5;
}
// ------------------------------------------------------------------ fotos de los momentos clave
// Durante una carrera en 3D se hacen fotos (cámara de tele, de cerca) de los adelantamientos, las paradas de tus pilotos
// y los percances, para el resumen. Cada foto es un fotograma aparte: se dibuja desde su cámara, se copia y se vuelve a
// dibujar la vista normal en el mismo fotograma, así que no se nota.
const reloj = new RelojVisual();
const MAX_PHOTOS = 10, photos = [], photoQ = [], toques = [], incidentes = [];
let ultimaGrada = -Infinity, gradaMeta = false;
const puntoGrada = mkS();
let evSeen = 0, photoNow = null, incUid = 1;
function detalleIncidente(e) {
  if (e.code === "carambola") return "Carambola";
  if (e.code === "pinchazoRestos") return "Restos en pista";
  if (e.code === "pinchazo") return "Pinchazo";
  if (e.code === "trompo") return "Trompo";
  if (e.code === "salida") return "Salida";
  if (e.code === "abandono") return "Choque";
  if (/pinchazo/i.test(e.text)) return "Pinchazo";
  if (/largos/i.test(e.text)) return "Se van largos";
  if (/aler[oó]n/i.test(e.text)) return "Alerón";
  return "Toque";
}
function scanEvents() {
  const esCarrera = sess.kind === "RACE" || sess.kind === "SPRINT";
  const ev = sess.events;
  for (; evSeen < ev.length; evSeen++) {
    const e = ev[evSeen];
    if (e.carId === undefined || sess.t - e.t > 10) continue;
    if (!reduced && esCarrera && (e.code === "adelanta" || e.code === "meta")) {
      const auto = pose.get(e.carId);
      if (auto || e.code === "meta") {
        gradaMeta = e.code === "meta";
        ultimaGrada = e.t;
        sample(gradaMeta ? 0 : auto.s, puntoGrada);
        U.uGrada.value.set(puntoGrada.x, puntoGrada.z, 0, gradaMeta ? 220 : 135);
      }
    }
    const c = sess.cars.find((x) => x.id === e.carId);
    if (!c) continue;
    const otro = e.other !== undefined ? sess.cars.find((x) => x.id === e.other) : null;
    if ((e.code === "toque" || e.code === "carambola" || (e.code === "abandono" && e.choque && e.other !== undefined)) && e.other !== undefined) {
      toques.push({
        t: reloj.de(e.t),
        id: c.id,
        otro: e.other,
        color: c.team.color,
        ala: clamp(Math.max(c.wing || 0, otro?.wing || 0) / 0.025, 0, 1),
        fuerza: e.choque ? 1.35 : e.code === "carambola" ? 1.15 : 1.0,
        humoT: -1,
      });
    }
    const esInc = esIncidenteVisual(e, c.fx?.k);
    if (esInc) {
      const esChoque = e.code === "abandono" && (e.choque === true || c.fx?.k === "crash");
      const tag = esChoque ? (otro ? `Choque ${c.d.abrev}–${otro.d.abrev}` : `Accidente ${c.d.abrev}`)
        : e.code === "toque" ? `Toque ${c.d.abrev}${otro ? `–${otro.d.abrev}` : ""}`
        : e.code === "carambola" ? `Carambola ${c.d.abrev}`
        : e.code === "pinchazoRestos" ? `Pinchazo restos ${c.d.abrev}`
        : e.code === "pinchazo" ? `Pinchazo ${c.d.abrev}`
        : e.code === "trompo" ? `Trompo ${c.d.abrev}`
        : `Salida ${c.d.abrev}`;
      const short = otro ? `${c.d.abrev}–${otro.d.abrev}` : c.d.abrev;
      incidentes.push({
        uid: incUid++,
        id: c.id,
        otro: otro?.id ?? null,
        abrev: c.d.abrev,
        t: reloj.de(e.t),
        tInc: reloj.de(e.t),
        lap: e.lap,
        code: e.code,
        choque: esChoque,
        player: !!(c.player || otro?.player),
        label: `${tag} · V${e.lap}`,
        short,
        detail: detalleIncidente(e),
        clip: null,
        clipDone: false,
      });
      while (incidentes.length > 24) incidentes.shift();
    }
    if (!esCarrera || sess.t - e.t > 3) continue;
    // la foto de un accidente, en el golpe contra la barrera
    const tv = reloj.de(e.t), golpe = e.choque ? accidenteDe(c)?.golpes[0]?.t : undefined;
    const clean = e.text.replace(/^[^\p{L}\p{N}]+/u, "");
    if (e.kind === "incident" && (esInc || /trompo|se sale|toque|tocan|carambola|abandona|pinchazo|restos/i.test(e.text))) photoQ.push({ id: c.id, due: tv + (golpe !== undefined ? golpe + 0.2 : 0.7), text: clean, lap: e.lap, until: tv + 6 });
    else if (e.kind === "info" && /adelanta a/.test(e.text) && (c.player || /P[1-3]\b/.test(e.text))) photoQ.push({ id: c.id, due: tv + 0.3, text: clean, lap: e.lap, until: tv + 4 });
    else if (e.kind === "pit" && /entra a boxes/.test(e.text) && c.player) photoQ.push({ id: c.id, pit: true, due: tv, text: clean, lap: e.lap, until: tv + 60 });
  }
}
/** ¿Toca hacer una foto en este fotograma? (la del primero de la cola que ya esté en su momento) */
function pickPhoto() {
  if (photos.length >= MAX_PHOTOS || replay || opt.debug?.view) return null;
  const t = reloj.ahora(sess);
  for (let j = 0; j < photoQ.length; j++) {
    const r = photoQ[j], p = pose.get(r.id);
    if (t > r.until) { photoQ.splice(j--, 1); continue; }
    if (!p || t < r.due) continue;
    if (r.pit && !(p.pf > (p.pA ?? PIT_A) + 0.04 && p.pf < (p.pB ?? PIT_B) - 0.03)) continue; // la parada: con el coche en los gatos
    photoQ.splice(j, 1);
    return r;
  }
  return null;
}
function grabPhoto(r) {
  const cv = renderer.domElement, w = 400, h = 225, out = document.createElement("canvas");
  out.width = w; out.height = h;
  const sc = Math.max(w / cv.width, h / cv.height), sw = w / sc, sh = h / sc;
  out.getContext("2d").drawImage(cv, (cv.width - sw) / 2, (cv.height - sh) / 2, sw, sh, 0, 0, w, h);
  try { photos.push({ src: out.toDataURL("image/jpeg", 0.78), text: r.text, lap: r.lap }); } catch (e) { /* lienzo no legible */ }
}

// ------------------------------------------------------------------ repetición
// Se guardan los últimos 45 s de sesión (posición real en pista, lado, rumbo, velocidad, alerón y daños de cada coche)
// y hasta 8 clips congelados de incidentes reales (toque, carambola, pinchazo, trompo, salida o choque). Incluye
// pausa, marcador de impacto en la barra, salto entre incidentes, tres ángulos y extrapolación si la auto-pausa cortó el golpe.
const REPLAY_SPEEDS = [0.5, 0.25, 1], REPLAY_CAMS = ["seguir", "tele", "abordo"], rec = [];
const REPLAY_CAM_LBL = { seguir: "Seguir", tele: "Tele", abordo: "A bordo" };
let replay = null, lastRecT = -1, recForce = false;
const isPaused = () => (replay ? replay.paused : opt.paused());
const curSpeed = () => (replay ? replay.speed : opt.speed());
const FX_CODE = { spin: 1, off: 2, lock: 3, crash: 4 }, FX_NAME = [null, "spin", "off", "lock", "crash"];
function congelarClips() {
  if (!rec.length) return;
  const tMin = rec[0].t;
  let conClip = 0;
  for (let i = incidentes.length - 1; i >= 0; i--) {
    const ev = incidentes[i];
    if (!ev.clipDone && (lastRecT >= ev.tInc + CLIP_POST || tMin > ev.tInc - 3.2 + 0.5)) {
      const sub = recortarClip(rec, ev.tInc);
      if (sub.length >= 2) {
        ev.clip = sub;
        if (lastRecT >= ev.tInc + CLIP_POST) ev.clipDone = true;
      }
    }
    if (ev.clip) {
      conClip++;
      if (conClip > MAX_CLIPS && (!replay || replay.uid !== ev.uid)) ev.clip = null;
    }
  }
}
function pushRecFrame(t, cars) {
  rec.push({ t, cars, sc: scVivo() });
  lastRecT = t;
  congelarClips();
  while (rec.length && t - rec[0].t > REC_T) rec.shift();
}
function record(list, W) {
  if (replay || !list.length) return;
  const t = list[0].tn;
  const forced = opt.paused() && recForce && t > lastRecT;
  if (opt.paused() && !forced) return;
  recForce = false;
  if (rec.length && !forced && t - lastRecT < 0.048) return;
  const cars = new Map();
  for (const p of list) cars.set(p.c.id, [
    p.s,
    p.l0 / (W * arrAt(T.wr, p.s)),
    (p.yaw || 0) + (p.deriva || 0),
    FX_CODE[p.fxK] || 0,
    p.fxTau || 0,
    p.gnd || 0,
    p.fxSide || 1,
    p.fxW || 0,
    p.fxH || 0,
    p.yUp ? p.yUp / Math.max(1, W / W_REAL) : 0,
    p.enBoxes && p.b ? { d: p.b.d, lat: p.b.lat, giro: p.b.giro, curva: p.b.curva, gar: p.b.gar } : null,
    p.pinchada,
    p.fondo,
    p.vDib ?? p.c.v ?? 0,
    p.sGolpe ?? p.s,
    p.acc ?? 0,
    p.roll ?? 0,
    p.kap ?? 0,
    p.spin ?? 0,
    p.spinD ?? p.spin ?? 0,
    p.spinI ?? p.spin ?? 0,
    p.wing ?? p.c.wing ?? 0,
    p.enPista ?? (p.c.loc === "track" ? 1 : 0),
  ]);
  pushRecFrame(t, cars);
}
/** Muestreo ligero directo desde la simulación en beforeStep() para conservar ≥10 Hz a velocidades altas (8×–32×). */
function recordFromSim() {
  const t = reloj.ahora(sess);
  if (replay || !T || t - lastRecT < 0.1) return;
  const cars = new Map();
  for (const c of sess.cars) {
    const enPista = c.loc === "track";
    const fx = c.fx, tau = fx ? t - reloj.de(fx.t) : -1;
    const fxOn = fx && tau >= 0 && tau < fxDur(fx);
    if (!enPista && c.loc !== "pit" && c.loc !== "lane_in" && c.loc !== "lane_out" && !(c.loc === "out" && fxOn && fx.k === "crash")) continue;
    const p = pose.get(c.id);
    const ln = arrAt(T.line, c.s) * (sess.lineFactor ? sess.lineFactor(c.s) : 1);
    const off = c.latOff ?? 0;
    const lNorm = clamp(ln * (1 - Math.min(1, Math.abs(off) / 0.3) * 0.65) + off, -1.6, 1.6);
    const kap = arrAt(track.curv, c.s);
    // el estrellado va por su trayectoria: la simulación lo deja donde perdió el control
    const acc = fxOn && fx.k === "crash" ? accidenteDe(c) : null, ea = acc?.en(tau);
    const fxSide = acc?.lado ?? p?.fxSide ?? ladoPercance(c, c.s);
    // en un percance, un toque o al rodear a otro, lo dibujado no coincide con la simulación: se graba lo que se ve
    const visto = !ea && enPista && p && !p.enBoxes && t - p.tn >= 0 && t - p.tn < 0.5 && Number.isFinite(p.l0) && Math.abs(p.s - p.sSim) < 90
      && (p.fxK === "spin" || p.fxK === "off" || p.fxResto || Math.abs(p.jS || 0) > 0.1 || Math.abs(p.esq || 0) > 0.1);
    const s = ea ? c.s + ea.ds : visto ? c.s + p.s - p.sSim : c.s;
    const giro = visto && p.fxK === "spin" && p.fxRef === fx ? giroTrompo({ ...p, fxTau: tau }).giro : p?.yaw || 0;
    cars.set(c.id, [
      s,
      ea ? ea.l / (W_REAL * arrAt(T.wr, s)) : visto ? p.l0 / (p.wL0 * arrAt(T.wr, p.s)) : lNorm,
      ea ? ea.yaw : giro,
      fxOn ? (FX_CODE[fx.k] || 0) : 0,
      fxOn ? tau : 0,
      p?.gnd || 0,
      fxSide,
      p?.fxW || 0,
      p?.fxH || 0,
      0,
      null,
      ruedaPinchada(c),
      c.floor || 0,
      ea ? ea.v : visto && p.fxK !== null ? p.vDib : c.v || 0,
      p?.sGolpe ?? c.s,
      p?.acc ?? 0,
      p?.roll ?? 0,
      kap,
      p?.spin ?? 0,
      p?.spinD ?? p?.spin ?? 0,
      p?.spinI ?? p?.spin ?? 0,
      c.wing || 0,
      enPista ? 1 : 0,
    ]);
  }
  if (cars.size) pushRecFrame(t, cars);
}
function resetReplayFx() {
  parts.n = 0;
  sparks.n = 0;
  for (const r of toques) r.humoT = -1;
  for (const p of pose.values()) { p.fxLatCur = undefined; p.fxVLat = 0; }
}
/** Lista de incidentes reproducibles, del más reciente al más antiguo (clips congelados o cubiertos por rec). */
function listIncidents() {
  if (!rec.length) return [];
  const tMin = rec[0].t, tMax = rec[rec.length - 1].t;
  const out = [];
  for (let i = incidentes.length - 1; i >= 0; i--) {
    const ev = incidentes[i];
    if (!pose.has(ev.id) && !rec[rec.length - 1].cars.has(ev.id)) continue;
    const tieneClip = !!(ev.clip && ev.clip.length >= 2);
    const enRec = ev.tInc >= tMin + 0.3 && tMax - ev.tInc < REC_T - 0.5;
    if (!tieneClip && !enRec) continue;
    const frames = tieneClip ? ev.clip : rec;
    const tieneAccion = ev.choque || ev.code === "toque" || ev.code === "carambola" || ev.code === "trompo" || ev.code === "salida";
    if (!ventanaReplay(frames, ev.tInc, tieneAccion)) continue;
    out.push(ev);
    if (out.length >= MAX_CLIPS) break;
  }
  // Respaldo por efecto visual (por si ocurrió sin evento de texto o en pruebas)
  for (const p of pose.values()) {
    if (!(p.fxK === "spin" || p.fxK === "off" || p.fxK === "crash")) continue;
    const tInc = p.tn - p.fxTau;
    if (tInc < tMin + 0.3 || p.fxTau >= REC_T - 2) continue;
    if (out.some((ev) => ev.id === p.c.id && Math.abs(ev.tInc - tInc) < 2.5)) continue;
    const tag = p.fxK === "crash" ? "Accidente" : p.fxK === "spin" ? "Trompo" : "Salida";
    out.push({
      uid: -(p.c.id * 100000 + Math.round(tInc * 10)),
      id: p.c.id,
      otro: null,
      abrev: p.c.d.abrev,
      t: tInc,
      tInc,
      lap: sess.lap || 1,
      code: p.fxK === "crash" ? "abandono" : p.fxK === "spin" ? "trompo" : "salida",
      choque: p.fxK === "crash",
      player: !!p.c.player,
      label: `${tag} ${p.c.d.abrev}`,
      short: p.c.d.abrev,
      detail: tag,
      clip: null,
      clipDone: false,
    });
  }
  out.sort((a, b) => b.tInc - a.tInc);
  return out.slice(0, MAX_CLIPS);
}
/** El percance más reciente que se puede repetir. */
function lastIncident() {
  return listIncidents()[0] ?? null;
}
function updRepUi() {
  if (!replay) return;
  repUi.lbl.textContent = replay.label;
  repUi.cam.textContent = REPLAY_CAM_LBL[replay.camMode];
  repUi.spd.textContent = `${String(replay.speed).replace(".", ",")}×`;
  repUi.play.textContent = replay.paused ? "▶" : "⏸";
  repUi.play.title = replay.paused ? "Reanudar" : "Pausar";
  const dur = Math.max(0.1, replay.t1 - replay.t0);
  repUi.bar.value = String(Math.round(clamp((replay.t - replay.t0) / dur, 0, 1) * 1000));
  const mark = clamp((replay.tInc - replay.t0) / dur, 0, 1) * 100;
  repUi.mark.style.left = `${mark.toFixed(1)}%`;
  const incs = listIncidents();
  const multi = incs.length > 1;
  repUi.prev.hidden = !multi;
  repUi.next.hidden = !multi;
  if (multi) {
    const idx = incs.findIndex((e) => e.uid === replay.uid);
    repUi.prev.disabled = idx < 0 || idx >= incs.length - 1;
    repUi.next.disabled = idx <= 0;
  }
}
function startReplay(uidOrCarId, onEnd) {
  if (!rec.length) return false;
  const incs = listIncidents();
  let inc = incs.find((e) => e.uid === uidOrCarId) || incs.find((e) => e.id === uidOrCarId) || null;
  const id = inc ? inc.id : uidOrCarId;
  const p = pose.get(id);
  if (!p) return false;
  const frames = inc?.clip?.length >= 2 ? inc.clip : rec;
  const tInc = inc ? inc.tInc : (p.fxK ? p.tn - p.fxTau : frames[frames.length - 1].t - 2.5);
  const tieneAccion = !!(inc ? (inc.choque || inc.code === "toque" || inc.code === "carambola" || inc.code === "trompo" || inc.code === "salida") : p.fxK);
  const win = ventanaReplay(frames, tInc, tieneAccion);
  if (!win) return false;
  const f = frames.find((r) => r.t >= tInc) || frames[frames.length - 1], d = f.cars.get(id);
  if (!d) return false;
  // cámara tele fija elevada POR DELANTE del incidente, en el lado contrario a los boxes (más cercana para ver daños y contacto)
  const golpe = inc?.choque && p.c.fx?.k === "crash" && Math.abs(reloj.de(p.c.fx.t) - tInc) < 0.5 ? accidenteDe(p.c)?.golpes[0] : null;
  const sInc = golpe ? p.c.s + golpe.ds : d[0], sCam = mod(sInc + 26, T.L), ci = Math.min(T.n - 1, Math.floor(sCam / T.ds));
  const q = sample(sCam, mkS()), out = -T.PS * tvLat(ci);
  const alt = (T.street ? 8.2 : 6.4) + cotaPeralte(out, W_REAL * T.wr[ci], T.bank[ci]);
  const prevCb = replay?.onEnd;
  replay = {
    uid: inc?.uid ?? 0,
    id,
    otro: inc?.otro ?? null,
    choque: !!(inc?.choque),
    code: inc?.code ?? null,
    t0: win.t0,
    t1: win.t1,
    t: win.t0,
    tInc,
    onEnd: onEnd ?? prevCb,
    label: inc?.label ?? `Repetición ${p.c.d.abrev}`,
    frames,
    camMode: replay?.camMode ?? "seguir",
    speed: replay?.speed ?? REPLAY_SPEEDS[0],
    paused: false,
    teleCam: new THREE.Vector3(q.x + q.rx * out, q.y + alt, q.z + q.rz * out),
    followPos: null,
    directo: replay?.directo ?? Array.from(pose.values(), (p) => ({ p, acc: p.acc, roll: p.roll, kap: p.kap, spin: p.spin, spinD: p.spinD, spinI: p.spinI, brk: p.brk, fxW: p.fxW, fxSide: p.fxSide, fxH: p.fxH, sGolpe: p.sGolpe, wing: p.wing, enPista: p.enPista, impactPitch: p.impactPitch, deriva: p.deriva, dDeriva: p.dDeriva })),
  };
  resetReplayFx();
  repEl.hidden = false; camSnap = true; updRepUi();
  return true;
}
function stopReplay() {
  if (!replay) return;
  for (const { p, ...estado } of replay.directo) Object.assign(p, estado);
  const cb = replay.onEnd; replay = null; repEl.hidden = true; camSnap = true;
  resetReplayFx();
  cb && cb();
}
/** Poses de la repetición: interpoladas (con envoltura en meta) o extrapoladas tras una auto-pausa. */
function replayPoses(dtReal) {
  const simDt = replay.paused ? 0 : dtReal * replay.speed;
  if (!replay.paused) {
    replay.t += simDt;
    if (replay.t >= replay.t1) { stopReplay(); return null; }
  }
  const hit = interpolarFrame(replay.frames, replay.t);
  if (!hit) { stopReplay(); return null; }
  const { a, b, w, extraDt } = hit, list = [];
  const sc = a.sc, scB = b.sc ?? sc;
  scRepetido = sc && { ...sc, s: Math.abs(scB.s - sc.s) < 200 ? sc.s + (scB.s - sc.s) * w : sc.s };
  for (const [id, A] of a.cars) {
    const Bv = b.cars.get(id) || A, p = pose.get(id);
    if (!p) continue;
    const lerp = (x, y) => x + (y - x) * w, dy = Math.atan2(Math.sin(Bv[2] - A[2]), Math.cos(Bv[2] - A[2]));
    let ds = Bv[0] - A[0];
    if (ds > T.L / 2) ds -= T.L; else if (ds < -T.L / 2) ds += T.L;
    const bA = A[10], bB = Bv[10];
    p.enBoxes = !!(bA || bB); p.b = p.enBoxes ? { ...(bA ?? bB) } : null;
    if (bA && bB) for (const k of ["d", "lat", "giro", "curva", "gar"]) p.b[k] = lerp(bA[k], bB[k]);
    p.vDib = lerp(A[13] ?? 0, Bv[13] ?? 0);
    p.sGolpe = A[14] ?? A[0];
    p.fxK = FX_NAME[A[3]]; p.fxTau = lerp(A[4], Bv[4]) + extraDt; p.fxSide = A[6]; p.fxW = A[7]; p.fxH = A[8]; p.pf = -1; p.gar = p.b?.gar ?? 0; p.cool = -1;
    p.pinchada = A[11]; p.fondo = A[12];
    p.acc = lerp(A[15] ?? 0, Bv[15] ?? 0);
    p.roll = lerp(A[16] ?? 0, Bv[16] ?? 0);
    p.kap = lerp(A[17] ?? 0, Bv[17] ?? 0);
    p.wing = A[21] ?? 0;
    p.enPista = A[22] ?? (p.enBoxes ? 0 : 1);
    p.impactPitch = 0;
    // Si la auto-pausa cortó la grabación justo en el choque, extrapolar la física visual del golpe/trompo/salida
    if (extraDt > 0 && replay.choque && id === replay.id && p.fxK !== "crash") {
      p.fxK = "crash";
      p.fxTau = Math.max(0, replay.t - replay.tInc);
      p.fxDur = fxDur({ k: "crash" });
      p.sGolpe = A[14] ?? A[0];
    }
    if (extraDt > 0 && !p.enBoxes && (p.fxK === "crash" || p.fxK === "spin" || p.fxK === "off")) {
      p.fxDur = fxDur({ k: p.fxK, loss: 3.5 });
      if (p.fxK !== "crash") p.s = mod(A[0] + p.vDib * extraDt * 0.55, T.L);
      p.rp = null;
    } else if (extraDt > 0 && !p.enBoxes) {
      p.s = mod(A[0] + p.vDib * extraDt, T.L);
      p.rp = { l: A[1], yaw: A[2], gnd: A[5], yUp: A[9] };
    } else {
      p.s = mod(A[0] + ds * w, T.L);
      p.rp = p.enBoxes ? null : { l: lerp(A[1], Bv[1]), yaw: A[2] + dy * w, gnd: A[5], yUp: lerp(A[9], Bv[9]) };
    }
    // el que se estrella va siempre por su trayectoria, que es más fina que la grabación
    const ea = p.fxK === "crash" ? accidenteDe(p.c)?.en(p.fxTau) : null;
    if (ea) { p.rp = null; p.s = mod(p.sGolpe + ea.ds, T.L); p.vDib = ea.v; p.enPista = 0; }
    p.tn = replay.t; p.simDt = simDt;
    if (extraDt > 0 && simDt > 0) {
      const pasoRueda = p.fxK === "crash" ? 0 : Math.min(p.vDib / 0.36, 13) * simDt;
      const bloqueada = p.fxK === "lock" && p.fxTau < 0.7 ? p.fxW : -1;
      p.spinD = avanzaRueda(p.spinD ?? A[19] ?? 0, pasoRueda, 0, bloqueada);
      p.spinI = avanzaRueda(p.spinI ?? A[20] ?? 0, pasoRueda, 1, bloqueada);
      p.spin = avanzaRueda(p.spin ?? A[18] ?? 0, pasoRueda, 2, bloqueada);
    } else if (extraDt === 0) {
      p.spin = giroGrabado(A[18] ?? 0, Bv[18] ?? 0, w);
      p.spinD = giroGrabado(A[19] ?? A[18] ?? 0, Bv[19] ?? Bv[18] ?? 0, w);
      p.spinI = giroGrabado(A[20] ?? A[18] ?? 0, Bv[20] ?? Bv[18] ?? 0, w);
    }
    list.push(p);
  }
  updRepUi();
  return list;
}

// posición dibujada de cada coche: interpolada entre los dos últimos pasos de la simulación y llevada a la trazada
const pose = new Map(), _a = mkS(), _b = mkS(); DBG.pose = pose;
const paralelos = new Paralelos();
// paso por boxes: recorrido y fases en map3d/boxes.ts (se rehace con el mundo, porque el carril sale de él)
let paso = null, recorrido = null;
const trazaBoxes = (rp) => (recorrido ??= crearRecorrido(T, track, rp ? calleReal(T, rp.sample, rp.totL) : calleSintetica(T, track), defensasLocales));
function boxes() {
  if (paso) return paso;
  return (paso = DBG.boxes = new PasoBoxes({ T, track, sess, R: trazaBoxes(world.realPit), fracciones: gaV, hueco: gSlot }));
}
/** Metros que se corre el muro de boxes (a `o` medias anchuras) para salir de la calzada medida, mientras quepa antes del carril. */
function apartaMuro(i, o, g = 1) {
  if (!T.calzada) return 0;
  const w = W_REAL * T.wr[i], lado = T.PS * g, borde = lado > 0 ? T.calzada.der[i] : -T.calzada.izq[i];
  let m = Math.max(0, Math.min(borde + 0.4, T.pitOff * w - 2.9) - o * w);
  // ni pegado a los coches: el carril no va siempre a la misma distancia de la pista
  const q = sample(i * T.ds, mkS()), cerca = () => distanciaCalle(recorrido, q.x + q.rx * lado * (o * w + m), q.z + q.rz * lado * (o * w + m)) < 2.7;
  while (recorrido && m > 0 && cerca()) m = Math.max(0, m - 0.25);
  return m;
}
function metroDibujado(p, s) {
  return s + arrSuave(T.avance, s) * (sess.lineFactor ? sess.lineFactor(s) : 1) * p.pesoLinea;
}
/** Metros del eje (derecha +) a los que va el coche. Se cuenta desde la trazada, que es lisa; el eje tiene quiebros. */
function latAt(p, s, W, far) {
  // (la trazada de ahora: en mojado, la simulación la aparta del vértice)
  const peso = (sess.lineFactor ? sess.lineFactor(s) : 1) * (1 - 0.45 * far) * p.pesoLinea;
  const medio = T.medio ? arrSuave(T.medio, s) : W_REAL * arrSuave(T.wr, s);
  const micro = (p.pesoVar ?? 0) * (1 - far) * variacionTrazada(p.c.id, p.c.lapTimes?.length ?? 0, s, T.L, arrAt(track.curv, s), Math.max(p.c.tyres?.F?.wear ?? 0, p.c.tyres?.R?.wear ?? 0), p.c.push ?? 2);
  const aparte = clamp((peso - 1) * arrSuave(T.desvioLiso, s) + p.lat * medio + micro, arrSuave(T.margenIzq, s), arrSuave(T.margenDer, s));
  return lateralTrazada(T, s, W) + (aparte * W) / W_REAL;
}
function updatePoses(dtReal) {
  if (replay) { const l = replayPoses(dtReal); if (l) return l; }
  for (const p of pose.values()) p.rp = null;
  const alpha = opt.alpha(), tNow = reloj.ahora(sess) - (1 - alpha) * sess.dt;
  const list = [];
  for (const c of sess.cars) {
    // un coche que se ha estrellado se queda un rato donde acabó
    const wreck = c.loc === "out" && c.fx?.k === "crash" && tNow - reloj.de(c.fx.t) < WRECK_T;
    // en el garaje: los de libres y clasificación que no están en pista y los que han abandonado por avería
    const inGarage = enGarajeVisual(c, wreck);
    const lane = enCalleBoxesVisual(c), fin = c.loc === "fin" && isFinite(c.finishT);
    if (!visible(c) && !wreck && !inGarage && !lane && !fin) { pose.delete(c.id); continue; }
    let p = pose.get(c.id);
    if (!p) { p = mkS(); p.c = c; p.lat = 0; p.latV = 0; p.acc = 0; p.roll = 0; p.vAnt = c.v; pose.set(c.id, p); }
    const sAnterior = p.s, vAnterior = p.vDib;
    const p0 = prevS.get(c.id), jump = p0 === undefined || Math.abs(c.s - p0) > 40;
    p.s = jump ? c.s : p0 + (c.s - p0) * alpha; p.sSim = p.s;
    // lo que se aparta de la trazada: de la simulación (Car.latOff), interpolado como la distancia
    const l0 = prevL.get(c.id), lNow = c.latOff ?? 0;
    p.lat = jump || l0 === undefined ? lNow : l0 + (lNow - l0) * alpha;
    const psi0 = prevPsi.get(c.id), psiNow = c.psi;
    p.psiSim = psiNow === undefined ? undefined : (jump || psi0 === undefined ? psiNow : psi0 + (psiNow - psi0) * alpha);
    // la sesión sigue corriendo con bandera roja, aunque su reloj de carrera se pare
    const falta = (1 - alpha) * sess.dt, bx = wreck ? null : boxes().coche(c, p.s, sess.wall - falta, falta);
    if (wreck) boxes().olvida(c.id);
    p.b = bx; p.enBoxes = !!bx && !bx.pista; p.pf = bx ? bx.pf : -1; p.gar = bx ? bx.gar : 0; p.vDib = bx ? bx.v : c.v;
    if (bx) { p.s = bx.s; p.lat += bx.lado; p.pA = bx.pA; p.pB = bx.pB; }
    // Los cambios de lado de instantáneas antiguas o boxes pasan por suavizaLado; la cinemática 2D de sim ya es C1.
    const dtLat = sess.wall - falta - p.w;
    if (!jump && dtLat >= 0 && dtLat < 0.5) {
      if (psiNow === undefined || bx || Math.abs(p.lat - (p.latAnterior ?? p.lat)) >= 0.25) {
        const meta = p.lat;
        p.lat = p.latAnterior; suavizaLado(p, meta, dtLat, 0.8);
      } else p.latV = 0;
    } else p.latV = 0;
    p.latAnterior = p.lat;
    p.pinchada = ruedaPinchada(c); p.fondo = c.floor;
    p.wing = c.wing ?? 0; p.enPista = enPistaVisual(c) ? 1 : 0; p.impactPitch = 0;
    // En la parrilla manda la casilla de salida, aunque la trazada de la recta pase por un borde.
    p.pesoLinea = (1 - Math.min(1, Math.abs(p.lat))) * (c.gridSide ? sstep(0, 120, p.s - c.gridS) : 1);
    // el compuesto que traía: la simulación cambia el juego al acabar el servicio
    if (c.loc === "pit" && c.pit) {
      if (!c.pit.changed && c.tyres) p.oldC = c.tyres.c;
      p.newC = c.e.sets.find((x) => x.id === c.pit.setId)?.c ?? c.tyres?.c;
    } else if (c.tyres) p.oldC = c.tyres.c;
    p.cool = fin ? Math.max(0, tNow - reloj.de(c.finishT)) : -1;
    // percances (trompo, salida, bloqueo, accidente): solo dibujo, con el reloj de la sesión
    const fx = c.fx, tau = fx ? tNow - reloj.de(fx.t) : -1;
    p.fxK = null;
    if (fx && tau >= 0 && tau < fxDur(fx)) {
      if (p.fxRef !== fx) {
        p.fxRef = fx;
        p.fxLatCur = undefined; p.fxVLat = 0;
        // Si aún se estaba incorporando, el golpe parte del coche que se veía, no de la posición
        // que ya había alcanzado en la simulación. También los restos se quedan en ese punto.
        if (fx.k === "crash") p.sGolpe = !jump && dtLat >= 0 && dtLat < 0.5 && tau <= dtLat + 0.001
          ? sAnterior + vAnterior * Math.max(0, dtLat - tau) : c.s;
        p.fxSide = fx.k === "off" && (c.offWide?.side === 1 || c.offWide?.side === -1) ? c.offWide.side : ladoPercance(c, c.s);
        p.fxPierde = duraPerdida(fx.loss ?? 3);
        if (fx.k !== "crash" && !p.fxResto) { p.fxSW = p.w; p.fxSDib = sAnterior ?? p.s; } // desde donde se le veía
        p.fxV0 = vViva.get(c.id) ?? c.v; p.fxL0 = undefined;
        // si se van largos dos juntos, el de dentro se queda más corto y no acaban uno encima del otro
        const par = fx.k === "off" && sess.cars.find((x) => x !== c && x.fx?.k === "off" && x.fx.t === fx.t), pq = par && pose.get(par.id);
        const dPar = pq ? Math.abs(mod(pq.s - p.s + T.L / 2, T.L) - T.L / 2) : 99, dentro = pq ? (p.l0 - pq.l0) * p.fxSide : 0;
        p.fxHueco = dPar < 7 && (dentro < 0 || (dentro === 0 && c.id < par.id)) ? 2.7 : 0;
        p.fxW = hash2(c.id * 3.7, fx.t) > 0.5 ? 0 : 1; p.fxH = hash2(fx.t, c.id);
      }
      p.fxK = fx.k; p.fxTau = tau; p.fxDur = fxDur(fx);
      if (fx.k === "crash") p.b = null, p.enBoxes = false, p.gar = 0;
      if (fx.k === "crash") { const ea = accidenteDe(c).en(tau); p.s = p.sGolpe + ea.ds; p.vDib = ea.v; }
    } else {
      p.fxLatCur = undefined; p.fxVLat = 0;
    }
    const libreVar = !p.enBoxes && c.loc === "track" && !p.fxK && !c.maneuver && c.duelDe === undefined && sess.flag === "green" && (c.followGap ?? 99) > 0.45 && !(c.gridSide && p.s - c.gridS < 180);
    const objVar = libreVar ? 1 : 0;
    if (p.pesoVar === undefined || jump || !(dtLat >= 0 && dtLat < 0.5)) p.pesoVar = objVar;
    else if (dtLat > 0) p.pesoVar += (objVar - p.pesoVar) * (1 - Math.exp(-dtLat / 0.8));
    p.tn = tNow; p.w = sess.wall - falta;
    list.push(p);
  }
  paralelos.escalonar(T, list);
  const simDt = dtReal * (isPaused() ? 0 : Math.min(8, curSpeed())), k2 = 1 - Math.exp(-simDt / 0.2);
  for (const p of list) {
    const c = p.c;
    if (!p.enBoxes && p.fxK !== "crash") p.s = metroDibujado(p, p.s);
    if (!p.enBoxes && (p.fxK === "spin" || p.fxK === "off")) {
      // La simulación puede echarlo atrás unos metros cuando le pasan: aquí sigue rodando y lo recupera poco a poco.
      const marcha = marchaPercance(p.fxK, Math.min(p.fxV0, 70), p.fxTau, p.fxPierde);
      p.vDib = c.v * marcha.ritmo; p.s = sigueRodando(p, p.s + marcha.adelanto, p.vDib, c.v);
    } else if (p.fxResto && !p.enBoxes && !p.fxK) p.s = sigueRodando(p, p.s, c.v, c.v);
    else p.fxResto = 0;
    const v0 = prevV.get(c.id), dW = sess.wall - (p.wDib ?? 0);
    // en boxes, la aceleración de lo que se ve; en la pista, la de la simulación
    const acc = p.b ? (dW > 0 && dW < 1 ? (p.vDib - p.vAnt) / dW : p.accB || 0) : v0 === undefined || c.loc !== "track" ? 0 : (c.v - v0) / sess.dt;
    if (dW > 0) { p.accB = p.b ? acc : 0; p.vAnt = p.vDib; p.wDib = sess.wall; }
    p.acc += (clamp(acc, -55, 20) - p.acc) * k2;
    const kap = p.enBoxes ? p.b.curva : arrAt(track.curv, p.s);
    p.kap = kap;
    p.roll += (clamp((p.vDib * p.vDib * kap) / 45, -1, 1) - p.roll) * k2;
    // giro de las ruedas: real hasta unas 2 vueltas por segundo; más deprisa solo parpadearía
    const pasoRueda = c.loc === "out" && !p.b ? 0 : Math.min(p.vDib / 0.36, 13) * simDt;
    const bloqueada = p.fxK === "lock" && p.fxTau < 0.7 ? p.fxW : -1;
    p.spinD = avanzaRueda(p.spinD ?? 0, pasoRueda, 0, bloqueada);
    p.spinI = avanzaRueda(p.spinI ?? 0, pasoRueda, 1, bloqueada);
    p.spin = avanzaRueda(p.spin ?? 0, pasoRueda, 2, bloqueada);
    p.simDt = simDt;
  }
  juntaToques(list, curW);
  return list;
}
/** Punto y forma de un toque: en directo, de los coches que se ven; si no, de la grabación. */
function resuelveToque(r, W) {
  if (r.punto) return r.punto;
  const a = pose.get(r.id), b = pose.get(r.otro), ahora = replay ? replay.t : reloj.ahora(sess), edad = ahora - r.t;
  if (!replay && a && b && edad <= 0.5 && Number.isFinite(a.l0) && Number.isFinite(b.l0)) {
    r.punto = puntoDeToque(a, b, T.L, W / W_REAL, edad);
    // el alerón se rompe por el lado del otro coche
    a.ladoAla = b.l0 < a.l0 ? -1 : 1; b.ladoAla = -a.ladoAla;
  } else r.punto = resolverPuntoDesdeRec(replay ? replay.frames : rec, r.t, r.id, r.otro, T.L, W_REAL, (s) => arrAt(T.wr, s));
  return r.punto;
}
/** Lo que hace ahora un coche por el último toque que ha tenido, o null. */
function reaccionDe(p, W) {
  const t = replay ? replay.t : p.tn;
  for (let j = toques.length - 1; j >= 0; j--) {
    const r = toques[j], soy = r.id === p.c.id ? 1 : r.otro === p.c.id ? -1 : 0, edad = t - r.t;
    if (!soy || edad < 0 || edad >= DURA_TOQUE) continue;
    const q = resuelveToque(r, W);
    if (!q) return null;
    const dl = q.dl * soy, lado = Math.abs(dl) > 0.05 ? -Math.sign(dl) : p.c.id & 1 ? 1 : -1;
    return reaccionToque(papelToque(q.ds * soy, dl), edad, lado, (r.fuerza ?? 1) * (0.7 + 0.6 * clamp(q.dv / 8, 0, 1)));
  }
  return null;
}
/**
 * Los que se van a tocar se juntan de verdad. La simulación da por hecho el toque cuando están cerca o, si no llegan, a
 * los dos segundos y medio, y se veían chispas con los coches a 15 metros. Solo es dibujo.
 */
function juntaToques(list, W) {
  for (const p of list) {
    const antes = p.tocaCon;
    p.tocaCon = undefined;
    p.jS ??= 0; p.jL ??= 0;
    const dt = p.w - (p.jT ?? -9), seguido = dt >= 0 && dt < 0.5;
    p.jT = p.w;
    if (!seguido || p.enBoxes || p.fxK === "crash") { p.jS = p.jL = 0; continue; }
    const mv = p.c.maneuver;
    let otro = mv?.touch ? mv.a : undefined;
    // se va acercando durante lo que la simulación espera como mucho (2,5 s) y llega justo para el golpe
    let cerca = otro === undefined ? 1 : clamp((sess.t - mv.t0) / 2.4, 0, 1) ** 2;
    if (otro === undefined) for (let j = toques.length - 1; j >= 0; j--) {
      const r = toques[j], edad = p.tn - r.t;
      if (edad < 0 || edad >= 0.3 || (r.id !== p.c.id && r.otro !== p.c.id)) continue;
      otro = r.id === p.c.id ? r.otro : r.id;
      break;
    }
    // el que recibe se arrima también, si el otro está a su lado
    if (otro === undefined) for (const q of list) if (q.c.maneuver?.touch && q.c.maneuver.a === p.c.id) { otro = q.c.id; cerca = clamp((sess.t - q.c.maneuver.t0) / 2.4, 0, 1) ** 2; }
    // entre el último paso de la maniobra y el aviso del toque puede quedar un fotograma suelto
    if (otro !== undefined) p.tocaHasta = p.w + 0.15; else if (antes !== undefined && p.w < p.tocaHasta) otro = antes;
    const q = otro === undefined ? null : pose.get(otro);
    let quiereS = 0, quiereL = 0;
    if (q && !q.enBoxes && q.c.loc === "track" && Number.isFinite(q.l0) && Number.isFinite(p.l0)) {
      let ds = mod(q.s - p.s + T.L / 2, T.L) - T.L / 2;
      const dl = (q.l0 - p.l0) * W_REAL / W;
      if (ds > 4.6 && ds < 8.5) {
        quiereS = Math.min(2.5, Math.max(0, ds - 5.45)) * cerca; p.tocaCon = otro;
        // si hay otro coche en medio, hasta él y no más
        for (const x of list) if (x !== p && x !== q && !x.enBoxes) {
          const d = mod(x.s - p.s + T.L / 2, T.L) - T.L / 2;
          if (d > -1 && d < ds) quiereS = Math.min(quiereS, Math.max(0, d - 5.8));
        }
        // de atrás, además, se pone más o menos detrás
        quiereL = p.jL + Math.sign(dl) * Math.max(0, Math.abs(dl) - 0.9) * cerca;
      }
      else if (Math.abs(ds) <= 4.6) { quiereL = p.jL + Math.sign(dl) * Math.max(0, Math.abs(dl) - 1.98) / 2 * cerca; p.tocaCon = otro; }
    }
    if (p.tocaCon !== undefined) {
      p.jS += clamp(quiereS - p.jS, -3 * dt, 13 * dt); p.jL += clamp(quiereL - p.jL, -5 * dt, 5 * dt);
    } else { const f = Math.exp(-dt / 0.9); p.jS *= f; p.jL *= f; }
    p.s += p.jS;
  }
}
/**
 * Metro dibujado de un coche que ha tenido un percance. La simulación lo echa atrás varios metros cada vez que le pasa
 * otro; aquí sigue rodando a `v`, nunca hacia atrás, y va recuperando la diferencia (`fxResto`) poco a poco.
 */
function sigueRodando(p, meta, v, vPunta) {
  const dt = p.w - (p.fxSW ?? -9);
  p.fxResto ??= 0;
  if (!(dt >= 0 && dt < 0.5)) p.fxResto = 0;
  else if (dt > 0) {
    const falta = meta - p.fxSDib;
    if (p.fxResto === 0 && Math.abs(falta) < 0.8 && meta >= p.fxSDib) {
      p.s = meta; p.fxSDib = meta; p.fxSW = p.w;
      return meta;
    }
    p.fxResto = Math.abs(falta) > 90 ? 0 : p.fxSDib + clamp(v + (falta - v * dt) / 0.7, 0.03 * vPunta, Math.max(1.12 * vPunta, v + 6)) * dt - meta;
  }
  if (Math.abs(p.fxResto) < 0.05) p.fxResto = 0;
  p.s = meta + p.fxResto; p.fxSDib = p.s; p.fxSW = p.w;
  return p.s;
}
/** Punto del recorrido de boxes: en sus extremos se funde con la trazada del coche. */
const _xA = {}, _xB = {}, _xC = {}, _bT = mkS(), _sit = { x: 0, z: 0 }, _sitA = { x: 0, z: 0 }, _sitB = { x: 0, z: 0 };
function baseBoxes(p, d, W, far, o) {
  const R = boxes().o.R;
  if (d < 0 || d > R.largo) { // un poco antes o después: la pista
    puntoDe(R, d, W, o); o.s = d < 0 ? R.sIni + d : R.sFin + d - R.largo; o.wr = arrAt(T.wr, o.s); o.mezcla = 1;
  } else puntoDe(R, d, W, o);
  if (o.mezcla > 0) {
    // Los metros de la calle no siempre avanzan al mismo ritmo que los del eje. Al fundirse con
    // la pista hay que recuperar también su escala, sobre todo si la salida termina en una curva.
    const enPista = d < R.largo / 2 ? R.sIni + d : R.sFin + d - R.largo;
    o.s += (enPista - o.s) * o.mezcla;
    o.s = metroDibujado(p, o.s);
    sample(o.s, _bT);
    const l = latAt(p, o.s, W, far), m = o.mezcla;
    const y = _bT.y + cotaPeralte(l * W_REAL / W, W_REAL * o.wr, arrAt(T.bank, o.s));
    sitioCoche(T, o.s, l, _sit);
    o.x += (_sit.x - o.x) * m; o.z += (_sit.z - o.z) * m; o.y += (y - o.y) * m;
  }
  return o;
}
function ponEnBoxes(p, W, far) {
  const b = p.b, lado = boxes().o.R.lado, q = baseBoxes(p, b.d, W, far, _xA), u = baseBoxes(p, b.d + 2.5, W, far, _xB), v = baseBoxes(p, b.d - 2.5, W, far, _xC);
  let dx = u.x - v.x, dz = u.z - v.z, h = Math.hypot(dx, dz) || 1; const dy = u.y - v.y;
  // de cerca, la dirección del nodo: gira más seguido que la diferencia entre dos puntos
  if (W < W_REAL * 1.3) { const m = q.mezcla; dx = dx / h * m + q.tx * (1 - m); dz = dz / h * m + q.tz * (1 - m); const g = 5 / (Math.hypot(dx, dz) || 1); dx *= g; dz *= g; h = 5; }
  const l = Math.hypot(h, dy);
  const lat = b.lat * lado * W * q.wr;
  p.mezcla = q.mezcla;
  p.fx = dx / l; p.fy = dy / l; p.fz = dz / l; p.sx = -dz / h; p.sz = dx / h;
  p.x = q.x; p.y = q.y; p.z = q.z; p.tx = p.fx; p.ty = p.fy; p.tz = p.fz; p.rx = p.sx; p.rz = p.sz;
  p.px = q.x + p.sx * lat; p.py = q.y + 0.02; p.pz = q.z + p.sz * lat;
  sample(p.s, _bT);
  p.l0 = (p.px - _bT.x) * _bT.rx + (p.pz - _bT.z) * _bT.rz;
  p.yaw = b.giro; p.gnd = 0; p.yUp = 0; p.bank = q.mezcla * Math.atan(Math.tan(arrAt(T.bank, p.s)) * W_REAL / W);
}
/**
 * Cuando un coche cambia de la pista a la calle (o al revés) lejos de los extremos del recorrido —pide parar encima de
 * la entrada, bandera roja—, reparte la diferencia en unos metros en vez de dar un salto de lado.
 */
function coser(p) {
  const w = p.w, dt = w - (p.cW ?? -9), en = (p.enBoxes ? 1 : 0) + 2 * (p.b?.cose ?? p.cCose ?? 0);
  p.cCose = p.b?.cose ?? p.cCose;
  if (dt > 0) {
    if (dt < 0.5 && p.cEn !== undefined && p.cEn !== en && !p.fxK) {
      const dx = p.cX + p.cVx * dt - p.px, dz = p.cZ + p.cVz * dt - p.pz, h = Math.hypot(dx, dz);
      p.cos = h > 0.15 && h < 60 ? { dx, dz, x: 0, largo: Math.max(20, 4.5 * h) } : null;
    }
    p.cNueva = true;
  }
  if (p.cos) {
    if (dt > 0 && dt < 0.5) p.cos.x += Math.max(p.vDib, 4) * dt / p.cos.largo; else if (dt >= 0.5) p.cos.x = 1;
    const f = 1 - sstep(0, 1, p.cos.x);
    if (f > 0) { p.px += p.cos.dx * f; p.pz += p.cos.dz * f; } else p.cos = null;
  }
  if (p.cNueva) {
    p.cNueva = false;
    if (dt < 0.5) { p.cVx = (p.px - p.cX) / dt; p.cVz = (p.pz - p.cZ) / dt; } else p.cVx = p.cVz = 0;
    p.cFx = p.cVx; p.cFz = p.cVz;
    p.cW = w; p.cEn = en;
  }
  // mientras cruza, el morro mira hacia donde va
  const v = Math.hypot(p.cFx || 0, p.cFz || 0);
  if (p.cos && v > 8) {
    const x = p.cos.x, h = Math.hypot(p.fx, p.fz) || 1, fx = p.fx / h, fz = p.fz / h;
    const a = clamp(Math.atan2(fx * p.cFz - fz * p.cFx, fx * p.cFx + fz * p.cFz), -0.5, 0.5) * sstep(0, 0.12, x) * (1 - sstep(0.88, 1, x)), c = Math.cos(a), s = Math.sin(a);
    p.fx = (fx * c - fz * s) * h; p.fz = (fz * c + fx * s) * h; p.sx = -(fz * c + fx * s); p.sz = fx * c - fz * s;
  }
  p.cX = p.px; p.cZ = p.pz;
}
/** Coloca cada coche en su trazada con la anchura de pista del fotograma. */
// Medir cada eje por separado, también al cruzar la meta o entrar en diagonal al piano.
function apoyoEje(p, x, via) {
  const s = mod(p.s + x, T.L);
  const lateral = p.l0 + x * (p.fx * p.rx + p.fz * p.rz) - lateralDe(T, p.s, 0, W_REAL);
  const borde = lateralDe(T, s, 1, W_REAL) - lateralDe(T, s, 0, W_REAL);
  if (Math.abs(lateral) + via < borde - 0.12) return 0;
  const i = Math.min(T.n - 1, Math.floor(s / T.ds)), ladoP = lateral * T.PS > 0;
  const ancho = arrAt(ladoP ? T.kWP : T.kWO, s);
  if (!ancho || !(world.pianosVisibles[i] & (ladoP ? 1 : 2))) return 0;
  return apoyoPiano(lateral, borde, via, ancho, arrAt(ladoP ? T.kHP : T.kHO, s), (ladoP ? T.kStyleP : T.kStyleO)[i]);
}

/** Accidentados cuya trayectoria visual (accidenteDe) puede diferir de c.lat. Los trompos ya se esquivan en sim. */
function obstaculos(list, W) {
  const r = [], e = W_REAL / W;
  for (const p of list) {
    if (p.fxK !== "crash" || p.rp || !Number.isFinite(p.l0) || p.wL0 !== W || !(p.fxTau < 72)) continue;
    const l = p.l0 * e, yaw = p.yaw || 0, co = Math.abs(Math.cos(yaw)), se = Math.abs(Math.sin(yaw)), ancho = 0.95 * co + 2.7 * se;
    const o = { id: p.c.id, s: p.s, medio: 2.7 * co + 0.95 * se, min: l - ancho, max: l + ancho, paso: 1 };
    const a = accidenteDe(p.c), fin = a.en(a.dura), s = p.sGolpe + fin.ds;
    o.paso = lateralDe(T, s, 1, W_REAL) - fin.l > fin.l - lateralDe(T, s, -1, W_REAL) ? 1 : -1;
    if (p.fxTau > 6 && p.fxTau < 60) { if (o.paso > 0) o.max += 1.1; else o.min -= 1.1; }
    r.push(o);
  }
  return r;
}
/** Se aparta deprisa y vuelve a su línea con calma (m/s de lado). */
const acercaDesvio = (a, meta, dt) => a + clamp(meta - a, ...(Math.abs(meta) > Math.abs(a) ? [-8 * dt, 8 * dt] : [-3.5 * dt, 3.5 * dt]));
/** Por qué lado pasa este coche. Lo decide al verlo y ya no cambia: el que va casi a su altura sigue por el suyo. */
function ladoPaso(p, o, ds, l) {
  const v = p.pasos ??= {};
  if (v[o.id] !== undefined) return v[o.id];
  if (Math.abs(ds) < o.medio + 9) return (v[o.id] = l > (o.min + o.max) / 2 ? 1 : -1);
  return (v[o.id] = o.paso);
}
/** Metros que se aparta un coche en `s` para no llevarse por delante a ninguno. */
function desvio(p, s, l, obs, W) {
  let r = l;
  const antes = Math.max(50, 1.8 * (p.c.v || 0)); // a más velocidad, antes se aparta
  for (const o of obs) {
    if (o.id === p.c.id) continue;
    const ds = mod(o.s - s + T.L / 2, T.L) - T.L / 2;
    if (Math.abs(ds) > antes + 10) continue;
    // hasta el borde del asfalto y un poco más, sin llegar al muro
    const der = Math.min(lateralDe(T, s, 1, W_REAL) + 0.6, barreraEn(s, 1, W_REAL) - 1.15), izq = Math.max(lateralDe(T, s, -1, W_REAL) - 0.6, barreraEn(s, -1, W_REAL) + 1.15);
    r = esquiva(r, ds, { ...o, paso: ladoPaso(p, o, ds, l) }, izq, der, antes);
  }
  return r - l;
}
function placeCars(list, W, kScale = carK(W)) {
  const obs = replay ? [] : obstaculos(list, W);
  const far = clamp((W - 10) / Math.max(1, T.Wov * 0.8 - 10), 0, 1);
  for (const p of list) {
    if (p.enBoxes && !p.rp) { ponEnBoxes(p, W, far); continue; }
    const golpe = reaccionDe(p, W);
    if (golpe && !p.rp && p.fxK !== "crash") p.s += golpe.dS;
    sample(p.s, p);
    let l0 = latAt(p, p.s, W, far);
    if (!p.rp && !p.fxK) l0 += (p.jL ?? 0) * W / W_REAL;
    // rodear al que está parado o cruzado
    let apartado = 0;
    if (!obs.length) p.pasos = undefined;
    if (!replay && (!p.fxK || p.fxK === "lock") && p.c.loc === "track" && !p.enBoxes) {
      const quiere = obs.length ? desvio(p, p.s, l0 * W_REAL / W, obs, W) : 0, dt = p.w - (p.esqT ?? -9);
      p.esq = dt >= 0 && dt < 0.5 ? acercaDesvio(p.esq || 0, quiere, dt) : quiere;
      p.esqT = p.w; apartado = p.esq; l0 += apartado * W / W_REAL;
      // y que al hacer sitio a los de al lado no lo empujen contra él
      p.libreIzq = -Infinity; p.libreDer = Infinity;
      for (const o of obs) {
        const ds = Math.abs(mod(o.s - p.s + T.L / 2, T.L) - T.L / 2);
        if (o.id === p.c.id || ds > o.medio + 25) continue;
        if (ladoPaso(p, o, ds, l0 * W_REAL / W) > 0) p.libreIzq = Math.max(p.libreIzq, Math.min(l0, (o.max + 1.1) * W / W_REAL)); else p.libreDer = Math.min(p.libreDer, Math.max(l0, (o.min - 1.1) * W / W_REAL));
      }
    } else { p.esq = 0; p.libreIzq = -Infinity; p.libreDer = Infinity; }
    const lBase = l0;
    p.yaw = 0; p.gnd = 0;
    p.yUp = 0;
    let holgura = 0.35, enPlano = null;
    if (p.fxK === "crash") {
      const a = accidenteDe(p.c), ea = a?.en(p.fxTau);
      if (ea) {
        // empieza donde se le veía, aunque ahí el dibujo aún no coincidiera con la simulación
        if (p.fxL0 === undefined) p.fxL0 = p.fxTau < 0.5 && Number.isFinite(p.l0) ? clamp(p.l0 * W_REAL / (p.wL0 || W) - ea.l, -3, 3) : 0;
        const desfase = (replay ? 0 : p.fxL0) * (1 - sstep(0, Math.min(0.6, 0.8 * (a.golpes[0]?.t ?? 1)), p.fxTau));
        l0 = (ea.l + desfase) * W / W_REAL;
        p.fxSide = a.lado; p.yaw = ea.yaw; enPlano = ea; p.gnd = fxGround(p, W, l0); holgura = HOLGURA_GOLPE;
      }
    } else if (p.fxK) {
      const [o, yw] = fxShape(p);
      const lObj = lBase + (fxLat(p, W) - p.fxSide * (p.fxHueco ?? 0) * W / W_REAL - lBase) * o;
      if (p.fxK === "off" && !p.rp) {
        const limDer = barreraEn(p.s, 1, W), limIzq = barreraEn(p.s, -1, W);
        const lPrev = Number.isFinite(p.fxLatCur) ? p.fxLatCur : p.fxTau < 0.3 && p.wL0 === W && Number.isFinite(p.l0) ? p.l0 : lBase;
        const dtPaso = p.simDt ?? 0;
        const maxVel = 6.2 * (W / W_REAL);
        l0 = suavizarLateral(lPrev, lObj, dtPaso, maxVel);
        l0 = contenerEnMuro(l0, limDer, limIzq, margenCocheMuro(0.25, kScale));
        if (dtPaso > 0.001 && dtPaso < 0.5) {
          const vInst = ((l0 - lPrev) / dtPaso) * (W_REAL / W);
          const alphaV = 1 - Math.exp(-dtPaso / 0.14);
          p.fxVLat = (p.fxVLat ?? 0) + (vInst - (p.fxVLat ?? 0)) * alphaV;
        }
        p.gnd = fxGround(p, W, l0);
        p.yaw = rumboSalida(p.fxVLat ?? 0, p.vDib ?? p.c?.v ?? 25, p.gnd, p.fxSide, p.fxTau, p.fxDur);
        l0 = contenerEnMuro(l0, limDer, limIzq, margenCocheMuro(p.yaw, kScale));
        p.fxLatCur = l0;
      } else {
        l0 = lObj;
        if (p.fxK === "spin" && !p.rp) { // la barrera cambia de sitio de un metro a otro: que el coche no salte con ella
          const dt = p.simDt ?? 0, u = W / W_REAL;
          if (Number.isFinite(p.fxLatCur) && dt < 0.5) l0 = p.fxLatCur + clamp(l0 - p.fxLatCur, -13 * u * dt, 13 * u * dt);
          p.fxLatCur = l0;
        }
        p.yaw = yw; p.gnd = fxGround(p, W, l0);
      }
    }
    if (p.fxK === "crash") {
      // la grúa lo levanta, lo pasa por encima de la barrera y lo deja detrás
      const t = p.fxTau, us = Math.max(1, W / W_REAL);
      p.yUp = (sstep(60, 72, t) - sstep(95, 105, t) * 0.85) * 3.6 * us;
      l0 += (barreraEn(p.s, p.fxSide, W) + p.fxSide * 4.5 * us - l0) * sstep(74, 94, t);
    }
    // averiado: apartado fuera de la pista, al otro lado de los boxes
    if (p.b?.arcen) { p.fxSide = -T.PS; l0 += (fxLat(p, W, "arcen") - l0) * p.b.arcen; }
    if (p.rp) { l0 = p.rp.l * W * arrAt(T.wr, p.s); p.yaw = p.rp.yaw; p.gnd = p.rp.gnd; p.yUp = p.rp.yUp * Math.max(1, W / W_REAL); }
    // sacudida física amortiguada en toques y choques (en directo y en repetición)
    p.impactPitch = 0; p.impactRoll = 0; p.salto = 0;
    const huboToque = !!golpe;
    if (golpe) {
      // la grabación ya trae el desplazamiento y el giro
      if (!p.rp) { l0 += golpe.dLat * (W / W_REAL); p.yaw += golpe.yaw; }
      p.impactPitch += golpe.cabeceo; p.impactRoll = golpe.alabeo; p.salto = p.fxK === "crash" ? 0 : golpe.salto;
    }
    // (la trayectoria de un accidente ya respeta la barrera; ampliado en el mapa, el coche ocupa más)
    if (!p.rp && !p.enBoxes && !(p.yUp > 0.05) && !(p.fxK === "crash" && (p.fxTau >= 60 || kScale < 1.15)) && (p.fxK || p.b?.arcen || huboToque)) {
      l0 = contenerEnMuro(l0, barreraEn(p.s, 1, W), barreraEn(p.s, -1, W), margenCocheMuro(p.yaw, kScale, holgura));
      if (p.fxK === "off") p.fxLatCur = l0;
    }
    if (p.fxK === "crash") { const g = traGolpe(p); if (g >= 0) p.impactPitch -= 0.03 * Math.exp(-g * 6) * Math.cos(g * 22); }
    p.l0 = l0; p.wL0 = W;
    const bk = arrAt(T.bank, p.s);
    p.bank = Math.atan(Math.tan(bk) * W_REAL / W);
    const bankY = cotaPeralte(l0 * W_REAL / W, W_REAL * arrAt(T.wr, p.s), bk);
    sitioCoche(T, p.s, l0, _sit);
    p.px = _sit.x; p.py = p.y + bankY; p.pz = _sit.z; p.rx = _sit.nx; p.rz = _sit.nz; // para separar a dos en paralelo: la del eje gira a saltos en sus quiebros
    sample(p.s + 2.5, _a); sample(p.s - 2.5, _b);
    let la = latAt(p, p.s + 2.5, W, far), lb = latAt(p, p.s - 2.5, W, far);
    if (apartado) { // el morro mira hacia donde se aparta
      const u = W / W_REAL, d = desvio(p, p.s + 2.5, la / u, obs, W) - desvio(p, p.s - 2.5, lb / u, obs, W);
      la += clamp(d, -1, 1) * u / 2; lb -= clamp(d, -1, 1) * u / 2;
    }
    const dyBank = cotaPeralte(la * W_REAL / W, W_REAL * arrAt(T.wr, p.s + 2.5), arrAt(T.bank, p.s + 2.5))
      - cotaPeralte(lb * W_REAL / W, W_REAL * arrAt(T.wr, p.s - 2.5), arrAt(T.bank, p.s - 2.5));
    sitioCoche(T, p.s + 2.5, la, _sitA); sitioCoche(T, p.s - 2.5, lb, _sitB);
    let fx = _sitA.x - _sitB.x, fy = _a.y - _b.y + dyBank, fz = _sitA.z - _sitB.z;
    const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
    const hl = Math.hypot(fx, fz) || 1;
    p.fx = fx; p.fy = fy; p.fz = fz; p.sx = -fz / hl; p.sz = fx / hl;
    // el giro se dibuja sobre la dirección de la trazada, y el rumbo del accidente va en el plano
    if (enPlano) {
      const y = enPlano.rumbo - Math.atan2(fz, fx) - enPlano.yaw;
      p.yaw += Math.atan2(Math.sin(y), Math.cos(y));
      // lo que se aparta de la trayectoria: el arranque, la sacudida del toque y la grúa
      if (kScale < 1.15) { const d = l0 * W_REAL / W - enPlano.l; p.px = enPlano.x + p.sx * d; p.pz = enPlano.z + p.sz * d; }
    }
  }
  for (const p of list) p.lBaseSim = p.l0;
  if (!replay) {
    for (const p of list) coser(p);
    paralelos.colocar(T, list, W, kScale);
  }
  for (const p of list) {
    // En el mapa ampliado los coches son símbolos sobredimensionados.
    const cerca = kScale < 1.15 && !p.enBoxes && !p.yaw && !p.yUp;
    const peso = cerca ? clamp((1.15 - kScale) / 0.15, 0, 1) : 0;
    p.apoyoDel = cerca ? apoyoEje(p, 1.8, 0.83) * peso : 0;
    p.apoyoTras = cerca ? apoyoEje(p, -1.7, 0.82) * peso : 0;
    if (!replay && !p.rp && !p.enBoxes && (!p.fxK || p.fxK === "lock")) {
      const usaSim = p.psiSim !== undefined;
      const lMedido = usaSim ? (p.l0 - (p.lBaseSim ?? p.l0)) * (W_REAL / W) : p.l0 * (W_REAL / W);
      const dt = p.w - (p.rumboW ?? -9);
      if (dt > 0.001 && dt < 0.5 && Number.isFinite(p.rumboL)) {
        const vLatInst = clamp((lMedido - p.rumboL) / dt, -6, 6);
        const kLat = 1 - Math.exp(-dt / 0.16);
        p.vLatVisual = (p.vLatVisual ?? 0) + (vLatInst - (p.vLatVisual ?? 0)) * kLat;
      } else if (!(dt >= 0 && dt <= 0.001 && Number.isFinite(p.rumboL))) {
        p.vLatVisual = 0;
      }
      p.rumboL = lMedido; p.rumboW = p.w;
      const derivaAnt = p.deriva ?? 0;
      const derivaRes = rumboDesplazamiento(p.vLatVisual ?? 0, p.vDib ?? 0, p.enBoxes, p.fxK, p.kap ?? 0);
      const tV = clamp(((p.vDib ?? 0) - 3) / 9, 0, 1);
      const pesoV = tV * tV * (3 - 2 * tV);
      const kCurva = 1 / (1 + Math.abs(p.kap || 0) * 28);
      const derivaObj = usaSim ? clamp((p.psiSim * pesoV + derivaRes) * kCurva, -0.24, 0.24) : derivaRes;
      let deriva = derivaObj;
      if (dt > 0.001 && dt < 0.5) {
        const kDer = 1 - Math.exp(-dt / 0.14);
        const maxPaso = 0.85 * dt;
        deriva = derivaAnt + clamp((derivaObj - derivaAnt) * kDer, -maxPaso, maxPaso);
        const dInst = clamp((deriva - derivaAnt) / dt, -1.2, 1.2);
        p.dDeriva = (p.dDeriva ?? 0) + (dInst - (p.dDeriva ?? 0)) * (1 - Math.exp(-dt / 0.12));
      } else if (dt >= 0 && dt <= 0.001) {
        deriva = derivaAnt;
      } else {
        p.dDeriva = 0;
      }
      p.deriva = deriva;
      if (deriva) {
        const cD = Math.cos(deriva), sD = Math.sin(deriva);
        const nfx = p.fx * cD + p.sx * sD, nfz = p.fz * cD + p.sz * sD;
        const nsx = p.sx * cD - p.fx * sD, nsz = p.sz * cD - p.fz * sD;
        const hl = Math.hypot(nsx, nsz) || 1;
        p.fx = nfx; p.fz = nfz;
        p.sx = nsx / hl; p.sz = nsz / hl;
      }
    } else if (!replay) {
      p.deriva = 0; p.dDeriva = 0; p.vLatVisual = 0; p.rumboL = NaN;
    }
  }
  return far;
}

// ------------------------------------------------------------------ cámara
let swayT = 0, busyUntil = 0;
let curW = 20, curVisualW = 20, camFrom = null, camT = 1, camSnap = true, yaw = 0, teleIdx = -1;
const cur = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 36 };
const want = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 36 };
const ov = { az: 0, dist: 4000, shift: 0, el: 54 * Math.PI / 180 };
const orb = { dAz: 0, dEl: 0, zoom: 1, active: false };
const _v = new THREE.Vector3(), probe = new THREE.PerspectiveCamera(36, 1, 5, 80000);
function ovPose(az, dist, shift, out, el = ov.el, lookAz = az) {
  const ch = Math.cos(el), sh = Math.sin(el), dx = Math.cos(az), dz = Math.sin(az);
  out.look.set(Math.cos(lookAz) * shift, T.hmean, Math.sin(lookAz) * shift);
  out.pos.set(out.look.x + dx * ch * dist, T.hmean + sh * dist, out.look.z + dz * ch * dist);
}
/** Encaja el circuito entero en el hueco: gira para que el eje largo coincida con el lado largo y busca la distancia justa. */
function fitOverview() {
  if (!T) return;
  const box = opt.box, asp = box.clientWidth / Math.max(1, box.clientHeight);
  ov.az = asp < 1 ? T.axis : T.axis + Math.PI / 2;
  probe.aspect = asp; probe.fov = 36; probe.updateProjectionMatrix();
  const tp = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  const bounds = (dist, shift) => {
    ovPose(ov.az, dist, shift, tp);
    probe.position.copy(tp.pos); probe.lookAt(tp.look); probe.updateMatrixWorld(); probe.matrixWorldInverse.copy(probe.matrixWorld).invert();
    let x1 = 0, y0 = 9, y1 = -9;
    for (let i = 0; i < T.n; i += 12) { _v.set(T.X[i], T.H[i], T.Z[i]).project(probe); x1 = Math.max(x1, Math.abs(_v.x)); y0 = Math.min(y0, _v.y); y1 = Math.max(y1, _v.y); }
    return { x1, y0, y1 };
  };
  let dist = T.E * 2, shift = 0;
  for (let it = 0; it < 4; it++) {
    let lo = T.E * 0.2, hi = T.E * 12;
    for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2, b = bounds(m, shift); if (b.x1 > 0.9 || b.y1 - b.y0 > 1.7) lo = m; else hi = m; }
    dist = hi;
    let a = -T.E, b2 = T.E; const mid = (o) => o.y0 + o.y1 - 0.1, sa = Math.sign(mid(bounds(dist, a)));
    for (let k = 0; k < 22; k++) { const m = (a + b2) / 2; if (Math.sign(mid(bounds(dist, m))) === sa) a = m; else b2 = m; }
    shift = (a + b2) / 2;
  }
  ov.dist = dist; ov.shift = shift;
}
const isAutoTv = () => (opt.autoTv ? !!opt.autoTv() : true);
const tvDir = { rivalId: null, carId: null, shot: "tele", reason: "", prio: 0, since: -1e9, holdMs: 7000 };
let camFocusCar = null, rivalEnPlano = null;
function clearOrbit() { orb.dAz = 0; orb.dEl = 0; orb.zoom = 1; orb.active = false; }
function setCam(m) {
  if (m === camMode) return;
  camMode = m; teleIdx = -1;
  clearOrbit();
  syncTreeShadows();
  if (m === "tele") { tvDir.carId = null; tvDir.shot = "tele"; tvDir.reason = ""; tvDir.prio = 0; tvDir.since = -1e9; }
  camFrom = { pos: cur.pos.clone(), look: cur.look.clone(), fov: cur.fov }; camT = 0;
}
const _tp = mkS(), _tq = mkS(), _hv = new THREE.Vector3(), heliPos = new THREE.Vector3(), segPos = new THREE.Vector3();
let heliOn = false, segOn = false, fovBoost = 0;
const _up = new THREE.Vector3(0, 1, 0), _sr = new THREE.Vector3(), _su = new THREE.Vector3(), _sc = new THREE.Vector3();
/** Distancia (m, de cerca) del eje a la torre de la cámara de tele: en los urbanos, en la acera entre la valla y las casas. */
// En torres, situar la óptica delante del vallado, incluso en los
// estrechamientos. En escapatorias anchas se limita la distancia al eje.
function tvLat(i) {
  const borde = W_REAL * T.wr[i];
  const muro = (T.SH - .08) * borde + T.rO[i] + T.wOffO[i];
  return clamp(muro - 1.35, borde + .35, 18);
}
/** La parada de un coche: sus tiempos y cuándo va. Se calcula una vez por parada. */
function paradaDe(p) {
  const P = p.c.pit;
  if (!(p.pf >= 0) || !P) return (p.par = null);
  // Una retención por tráfico ocurre con las ruedas ya puestas. Mantener el coche
  // abajo y la luz en ámbar sin volver a animar la última rueda como si se atascara.
  const parada = (p.pB - p.pA) * P.total, espera = Math.min(P.releaseWait ?? 0, Math.max(0, parada - 1.4));
  const dura = parada - espera, r = p.par ??= { T: null, dura: -1 };
  if (Math.abs(r.dura - dura) > 0.02) { r.dura = dura; r.T = tiemposParada(dura, P.pen ?? 0, !!P.noseChange, hash2(p.c.id, P.entryS)); }
  const t = (p.pf - p.pA) * P.total;
  r.t = t - clamp(t - (dura - .12), 0, espera);
  // doble parada: los mecánicos son los mismos, así que solo se dibujan con uno de los dos coches
  let mate = null;
  for (const o of pose.values()) if (o !== p && o.c.team === p.c.team && o.pf >= 0 && o.c.pit) mate = o;
  const tm = mate ? (mate.pf - mate.pA) * mate.c.pit.total : NaN, dm = mate ? (mate.pB - mate.pA) * mate.c.pit.total : 0;
  r.espera = false; r.estaban = false; r.otro = false;
  if (mate && r.t < tm) { r.otro = tm < dm; r.estaban = !r.otro; } // detrás del compañero: trabajan en el de delante y se quedan
  else if (mate && tm > T_SALEN) { r.espera = true; r.otro = t >= parada; }
  return r;
}
/** Demasiado lejos para distinguir a un mecánico. */
const crewLejos = (p, k) => camera.position.distanceToSquared(_ws.set(p.px, p.py, p.pz)) > (260 * k) ** 2;
/** En el cajón (o llegando a él o saliendo) o entrando y saliendo del garaje: lo que merece la cámara de boxes. */
const enFaena = (p) => {
  if (!p?.enBoxes) return false;
  if (p.pf >= 0 && p.c.pit) { const t = (p.pf - p.pA) * p.c.pit.total; return t > -5 && t < (p.pB - p.pA) * p.c.pit.total + 3; }
  return p.b.empuja >= 0 ? p.gar < 0.98 : p.gar > 0 && p.gar < 1;
};
const isPitPose = (p) => !!p && (p.pf >= 0 || p.enBoxes);
/** Realización automática en Tele (con histéresis): salida en grúa, boxes de tus pilotos, incidentes y batallas. */
function resolveTvShot(now) {
  const isRace = sess.kind === "RACE" || sess.kind === "SPRINT";
  const ord = typeof sess.order === "function" ? sess.order() : [];
  const lead = ord[0] && pose.has(ord[0].id) ? ord[0] : followCar();
  const leadP = lead ? pose.get(lead.id) : null;
  const inStart = isRace && !sess.chequered && (
    (sess.isPreStart?.() ?? false)
    || (sess.startLights ? sess.startLights() > 0 : false)
    || (sess.t === 0 && sess.flag === "green")
    || !!sess.restartHold
    || (sess.t > 0 && sess.t < 20 && (sess.leaderLap ?? 0) === 0 && !!leadP && leadP.s - (sess.track?.salida ?? 0) < Math.min(480, T.L * 0.16))
    || ((sess.launchT ?? 0) > 0 && sess.t - sess.launchT < 14)
  );
  let cand = null;
  if (inStart && lead) {
    cand = { carId: lead.id, shot: "grua", reason: "start", prio: 5, holdMs: 7000 };
  }
  if (!cand) {
    let inc = null, bt = 1e9;
    for (const p of pose.values()) {
      if (!p.fxK || p.fxK === "lock") continue;
      if (p.fxTau < (p.fxK === "crash" ? 8 : 5) && (p.fxTau < bt || (p.fxTau === bt && p.c.player))) { inc = p; bt = p.fxTau; }
    }
    if (inc) cand = { carId: inc.c.id, shot: "tele", reason: "incident", prio: 4, holdMs: 6500 };
    else if (incidentes.length) {
      const ev = incidentes[incidentes.length - 1];
      if (reloj.ahora(sess) - ev.t < 5 && pose.has(ev.id)) cand = { carId: ev.id, shot: "tele", reason: "incident", prio: 4, holdMs: 6500 };
    }
  }
  if (!cand) {
    for (const c of opt.mine()) {
      const p = pose.get(c.id);
      if (enFaena(p)) {
        cand = { carId: c.id, shot: "boxes", reason: "pit", prio: 3, holdMs: 3000 };
        break;
      }
    }
  }
  if (!cand && isRace) {
    for (let i = 0; i < Math.min(3, ord.length); i++) {
      const c = ord[i], p = pose.get(c.id);
      if (enFaena(p)) {
        cand = { carId: c.id, shot: "boxes", reason: "pit", prio: 2.5, holdMs: 3000 };
        break;
      }
    }
  }
  if (!cand && isRace && ord.length > 1 && typeof sess.gapBetween === "function") {
    let bestCar = null, rivalId = null, bestScore = -1e9;
    for (let i = 1; i < ord.length; i++) {
      const a = ord[i - 1], b = ord[i];
      if (a.loc !== "track" || b.loc !== "track" || !pose.has(a.id) || !pose.has(b.id)) continue;
      const gap = sess.gapBetween(a, b);
      const maniobra = !!a.maneuver || !!b.maneuver;
      const dueloActivo = !!a.duel || !!b.duel;
      if (!(gap > 0 && (gap < 0.55 || (gap < 0.85 && (maniobra || dueloActivo))))) continue;
      const hasMe = a.player || b.player;
      const ritmoCierre = Math.max(0, (b.v ?? 0) - (a.v ?? 0)) * 0.25;
      const sc = puntuacionDueloTv({ pos: i, gap, esJugador: hasMe, maniobra, dueloActivo, ritmoCierre });
      if (sc > bestScore) { bestScore = sc; bestCar = b.player ? b : a.player ? a : b; rivalId = bestCar === a ? b.id : a.id; }
    }
    if (bestCar) cand = { carId: bestCar.id, rivalId, shot: "tele", reason: "battle", prio: 2, holdMs: 7500 };
  }
  if (!cand) {
    const fc = followCar();
    if (fc) cand = { carId: fc.id, shot: "tele", reason: "follow", prio: 1, holdMs: 7000 };
  }
  const curP = tvDir.carId !== null ? pose.get(tvDir.carId) : null;
  if (opt.paused() && curP) return { car: curP.c, shot: tvDir.shot, cut: false };
  const valid = !!curP && (tvDir.shot !== "boxes" || enFaena(curP)) && (tvDir.reason !== "start" || inStart);
  let cut = false;
  if (cand && (!valid || cand.prio > tvDir.prio || (now - tvDir.since >= tvDir.holdMs && (cand.carId !== tvDir.carId || cand.shot !== tvDir.shot || cand.reason !== tvDir.reason || (cand.rivalId ?? null) !== tvDir.rivalId)))) {
    if (tvDir.carId !== cand.carId || tvDir.shot !== cand.shot) cut = true;
    tvDir.carId = cand.carId;
    tvDir.rivalId = cand.rivalId ?? null;
    tvDir.shot = cand.shot;
    tvDir.reason = cand.reason;
    tvDir.prio = cand.prio;
    tvDir.since = now;
    tvDir.holdMs = cand.holdMs;
    if (cut) teleIdx = -1;
  }
  const fp = tvDir.carId !== null ? pose.get(tvDir.carId) : null;
  return { car: fp ? fp.c : followCar(), shot: fp ? tvDir.shot : "tele", cut };
}
/** En la cámara de tele, como en la realización: si alguien acaba de trompear, salirse o estrellarse, se corta a él. */
function camTarget() {
  if (camMode === "tele") {
    if (isAutoTv()) {
      const fp = tvDir.carId !== null ? pose.get(tvDir.carId) : null;
      if (fp) return fp.c;
    } else {
      return followCar();
    }
    let best = null, bt = 1e9;
    for (const p of pose.values()) if (p.fxK && p.fxK !== "lock" && p.fxTau < (p.fxK === "crash" ? 7 : 4.5) && p.fxTau < bt) { best = p.c; bt = p.fxTau; }
    if (best) return best;
  }
  return followCar();
}
const cuello = new Amortiguador(), apoyo = new Amortiguador(), vibracion = new Vibracion();
let ultimoPiloto = null;
let obCalle = 0, obLookLat = 0, obPitch = 0, obLift = 0, obRoll = 0, obLatShift = 0, obRumbleY = 0, obRumbleS = 0, obOnKerb = 0, obOffTrk = 0;
let segInDist = 0, segInFov = 0, segInLat = 0, segInLook = 0;
function updateCamera(dt, now) {
  let tgt = followCar(), mode = camMode, cut = false, onboard = false;
  if (mode === "tele") {
    if (isAutoTv() && !replay && !photoNow && !opt.debug?.view) {
      const res = resolveTvShot(now);
      tgt = res.car; mode = res.shot; cut = res.cut;
    } else if (!isAutoTv()) {
      tgt = followCar();
    } else {
      tgt = camTarget();
    }
  } else {
    tgt = camTarget();
  }
  let p = tgt && pose.get(tgt.id);
  if (!p && mode !== "circuito") mode = "circuito";
  const frontal = mode === "abordo" || mode === "piloto";
  const cambioPiloto = frontal && ultimoPiloto !== p;
  ultimoPiloto = frontal ? p : null;
  camFocusCar = p ? p.c : null;
  rivalEnPlano = null;
  // pit-lane: siempre disponible; prioriza cola del semáforo rojo, parada activa o cajón de tu equipo
  const inPits = p && (p.pf >= 0 || p.enBoxes);
  if (mode !== "heli") heliOn = false;
  if (mode !== "seguir" || orb.active) segOn = false;
  const fast = Math.sqrt(Math.max(1, opt.speed() / 4));
  if (mode === "circuito") {
    if (orb.active) {
      ovPose(ov.az + orb.dAz, ov.dist * 1.03 * orb.zoom, ov.shift, want, clamp(ov.el + orb.dEl, 0.24, 1.43), ov.az);
    } else {
      if (!opt.paused()) swayT += dt; // en pausa la vista se queda quieta
      const sway = reduced ? 0 : 0.11 * Math.sin(swayT * 2 * Math.PI / 48);
      ovPose(ov.az + sway, ov.dist * 1.03, ov.shift, want);
    }
    want.fov = 36;
  } else if (mode === "seguir" && orb.active) {
    sample(p.s + 28, _tp);
    const yt = Math.atan2(_tp.tz, _tp.tx);
    let d = yt - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    yaw += d * (1 - Math.exp(-dt / 0.95));
    const D0 = (T.street ? 32 : 62) * fast, el0 = T.street ? 0.42 : 0.4;
    const D = clamp(D0 * orb.zoom, 10, 220), el = clamp(el0 + orb.dEl, 0.1, 1.38);
    const ang = yaw + orb.dAz, cx = Math.cos(ang), cz = Math.sin(ang);
    want.look.set(p.px + p.fx * 4, p.py + 1, p.pz + p.fz * 4);
    want.pos.set(want.look.x - cx * D * Math.cos(el), want.look.y + D * Math.sin(el), want.look.z - cz * D * Math.cos(el));
    want.fov = T.street ? 40 : 38;
  } else if (mode === "seguir" && T.street) {
    // en urbanos, la cámara sigue el corredor abierto de la calzada (y se agacha suavemente dentro del túnel de Mónaco)
    const tun = tuneles(getTrackVisual(track.id)).find((x) => p.s >= x.s0 - 14 && p.s <= x.s1 + 14);
    const inTun = !!tun;
    const snapSeg = !segOn || camSnap || cut || reduced || (camT < 0.02 && camFrom);
    const vSeg = p.vDib || 0;
    const kAheadSeg = arrAt(track.curv, p.s + 24) * 0.5 + arrAt(track.curv, p.s + 38) * 0.5;
    const inSeg = inerciaSeguir({ v: vSeg, acc: p.acc || 0, curv: arrAt(track.curv, p.s), kAhead: kAheadSeg, fast, reduced: reduced || inTun });
    const kSm = snapSeg ? 1 : 1 - Math.exp(-Math.max(0, dt) / 0.28);
    segInDist += (inSeg.dDist - segInDist) * kSm;
    segInFov += (inSeg.dFov - segInFov) * kSm;
    segInLat += (inSeg.dLat - segInLat) * kSm;
    segInLook += (inSeg.lookLat - segInLook) * kSm;
    sample(p.s - (inTun ? 14 : 26 * fast + segInDist * 0.5), _tq);
    sample(p.s + 18, _tp);
    const lat = clamp(p.l0, -W_REAL * 0.6, W_REAL * 0.6) * 0.4 + segInLat * 0.5;
    const camH = inTun ? Math.min(3.8, (tun.height ?? 6.4) - 2.2) : 13.5 * fast;
    _hv.set(_tq.x + _tq.rx * lat, _tq.y + camH, _tq.z + _tq.rz * lat);
    if (!segOn || camSnap || (camT < 0.02 && camFrom)) { segPos.copy(_hv); segOn = true; }
    else segPos.lerp(_hv, 1 - Math.exp(-dt / 0.35));
    const h = Math.hypot(_tp.x - p.px, _tp.z - p.pz) || 1;
    want.pos.copy(segPos);
    want.look.set(p.px + ((_tp.x - p.px) / h) * 8 + p.sx * segInLook * 0.5, p.py + 0.9, p.pz + ((_tp.z - p.pz) / h) * 8 + p.sz * segInLook * 0.5);
    want.fov = (inTun ? 48 : 40) + (inTun ? 0 : segInFov * 0.7);
  } else if (mode === "seguir") {
    const snapSeg = !segOn || camSnap || cut || reduced || (camT < 0.02 && camFrom);
    const vSeg = p.vDib || 0;
    const kAheadSeg = arrAt(track.curv, p.s + 26) * 0.5 + arrAt(track.curv, p.s + 42) * 0.5;
    const inSeg = inerciaSeguir({ v: vSeg, acc: p.acc || 0, curv: arrAt(track.curv, p.s), kAhead: kAheadSeg, fast, reduced });
    const kSm = snapSeg ? 1 : 1 - Math.exp(-Math.max(0, dt) / 0.28);
    segInDist += (inSeg.dDist - segInDist) * kSm;
    segInFov += (inSeg.dFov - segInFov) * kSm;
    segInLat += (inSeg.dLat - segInLat) * kSm;
    segInLook += (inSeg.lookLat - segInLook) * kSm;
    segOn = true;
    sample(p.s + 28, _tp);
    const yt = Math.atan2(_tp.tz, _tp.tx);
    let d = yt - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    if (camSnap || (camT < 0.02 && camFrom)) yaw = yt; else yaw += d * (1 - Math.exp(-dt / 0.95));
    const D = 43 * fast + segInDist, el = .32, cx = Math.cos(yaw), cz = Math.sin(yaw);
    const avance = 9 * Math.max(.22, cx * p.fx + cz * p.fz);
    want.look.set(p.px + cx * avance + p.sx * segInLook, p.py + 1, p.pz + cz * avance + p.sz * segInLook);
    // En bajadas y horquillas la cámara sigue el eje que ya ha recorrido el coche.
    sample(p.s - D, _tq);
    want.pos.set(_tq.x + _tq.rx * (p.l0 * .22 + segInLat), Math.max(_tq.y, p.py) + D * Math.sin(el), _tq.z + _tq.rz * (p.l0 * .22 + segInLat));
    want.fov = 34 + segInFov;
  } else if (mode === "abordo" || mode === "piloto") {
    // a bordo: T-Cam (encima de la toma de aire) o Piloto / Halo (a la altura del casco), con inercia G y mirada al ápice
    const isHalo = mode === "piloto";
    const k = carK(curW);
    tvK = conImagenTv(mode) ? 1 : 0;
    const ux = -p.sz * p.fy, uy = p.sz * p.fx - p.sx * p.fz, uz = p.sx * p.fy;
    // en boxes, la velocidad y la curva de lo que se ve: las de la simulación son las de la pista de al lado
    const enCalle = p.enBoxes && !!p.b;
    const vNow = p.vDib || 0;
    const dipHere = enCalle ? 0 : arrAt(T.dip, p.s);
    const curvNow = enCalle ? p.kap : arrAt(track.curv, p.s);
    // mirada anticipada al vértice combinando curvatura a 22..46 m
    const kAhead = enCalle ? p.kap : arrAt(track.curv, p.s + 22) * 0.45 + arrAt(track.curv, p.s + 34) * 0.35 + arrAt(track.curv, p.s + 46) * 0.20;
    const snapOb = cut || camSnap || reduced || cambioPiloto;
    const paso = opt.paused() ? 0 : dt;
    const sm = (curV, tgtV, tau) => (snapOb ? tgtV : curV + (tgtV - curV) * (1 - Math.exp(-paso / tau)));
    const lookLatTgt = reduced ? 0 : clamp(-kAhead * 115, -1, 1) * velocidadVisual(vNow, 2, 38) * (isHalo ? 2.25 : 1.45);
    obLookLat = sm(obLookLat, lookLatTgt, 0.22);
    // cabeceo longitudinal por frenada/aceleración, compresión vertical en badenes (Eau Rouge) y balanceo lateral en curva
    const pitchTgt = reduced ? 0 : clamp(p.acc / 48, -1, 0.45) * 0.085;
    const compTgt = reduced ? 0 : clamp(dipHere * vNow * vNow * 0.018, 0, 1);
    const latG = reduced ? 0 : clamp((vNow * vNow * curvNow) / 42, -1, 1);
    obPitch = cuello.mover(pitchTgt * (isHalo ? 1 : 0.52), paso, 16, snapOb);
    obLift = sm(obLift, -0.042 * compTgt + obPitch * 0.21, 0.12);
    obRoll = apoyo.mover(latG * (isHalo ? 0.036 : 0.018), paso, 13, snapOb);
    obLatShift = sm(obLatShift, -latG * (isHalo ? 0.042 : 0.030), 0.18);
    const th = obPitch * 0.86 - compTgt * 0.026;
    const ph = reduced ? 0 : p.roll * 0.025;
    const hx = ux - p.fx * th + p.sx * ph, hy = uy - p.fy * th, hz = uz - p.fz * th + p.sz * ph;
    const pk = portraitK();
    // en vertical la imagen es más alta y estrecha: se ajusta levemente avance e inclinación sin deformar el horizonte
    const cfBase = isHalo ? U.uHelmPivot.value.x + 0.10 : camPos[0] + 0.42 * pk - 0.10 * tvK;
    // los ojos: en la visera, por debajo del aro del halo
    const chBase = isHalo ? U.uHelmPivot.value.y + 0.09 : camPos[1] - 0.06 * pk + 0.07 * tvK;
    const cf = cfBase - obPitch * 0.42;
    const ch = chBase + obLift;
    const lookY = (isHalo ? 0.45 - 0.25 * pk : 0.54 - 1.15 * pk) + obPitch * 2.2 + compTgt * 0.45;
    want.pos.set(
      p.px + p.fx * cf * k + hx * ch * k + p.sx * obLatShift * k,
      p.py + hy * ch * k + p.fy * cf * k,
      p.pz + p.fz * cf * k + hz * ch * k + p.sz * obLatShift * k
    );
    sample(p.s + 24, _tp);
    const la = latAt(p, p.s + 24, curW, 0);
    let gx = _tp.x + _tp.rx * la, gy = _tp.y, gz = _tp.z + _tp.rz * la;
    // dentro de boxes se mira a la calle, no a la pista; al entrar, la vista pasa de una a otra poco a poco
    obCalle = sm(obCalle, enCalle ? 1 : 0, 0.3);
    if (enCalle) {
      const q = baseBoxes(p, p.b.d + 24, curW, 0, _xA), l = p.b.lat * boxes().o.R.lado * curW * q.wr;
      gx += (q.x + q.rx * l - gx) * obCalle; gy += (q.y - gy) * obCalle; gz += (q.z + q.rz * l - gz) * obCalle;
    }
    const guia = enCalle ? 1 - clamp(p.gar || 0, 0, 1) : 1; // al salir del garaje, de frente
    const lx = p.px + p.fx * 18 * k + hx * lookY * k + p.sx * obLookLat * k;
    const ly = p.py + p.fy * 18 * k + hy * lookY * k;
    const lz = p.pz + p.fz * 18 * k + hz * lookY * k + p.sz * obLookLat * k;
    want.look.set(
      lx + (gx - lx) * 0.26 * guia,
      ly + (gy + (isHalo ? 0.65 : 0.55) - ly) * 0.34 * guia,
      lz + (gz - lz) * 0.26 * guia
    );
    want.fov = (isHalo ? 64 : 60) + 5 * tvK + fovDrsVisual(p.drs ?? 0, vNow, reduced); // la lente de TV amplía el centro: se abre el campo para no perder el volante
    onboard = true;
  } else if (mode === "heli") {
    // helicóptero: alto, detrás y a un lado, que deriva despacio alrededor del coche y se acerca con suavidad
    const drift = reduced ? 0.6 : 0.6 + 0.35 * Math.sin(now / 9000);
    const hl = Math.hypot(p.fx, p.fz) || 1, ax = p.fx / hl, az = p.fz / hl;
    const H = T.street ? 185 + 35 * (0.5 + 0.5 * Math.sin(now / 13000)) : 120 + 50 * (0.5 + 0.5 * Math.sin(now / 13000));
    const heliSign = isPitPose(p) ? -(T.pitInv ? -T.PS : T.PS) : 1;
    const back = 110 * Math.cos(drift), side = 110 * Math.abs(Math.sin(drift)) * heliSign;
    const hx0 = p.px - ax * back - az * side, hz0 = p.pz - az * back + ax * side;
    const minH = T.street && T.env ? Math.max(p.py + H, T.env.at(hx0, hz0) + 45) : p.py + H;
    _hv.set(hx0, minH, hz0);
    if (!heliOn) { heliPos.copy(_hv); heliOn = true; } else heliPos.lerp(_hv, 1 - Math.exp(-dt / 1.6));
    want.pos.copy(heliPos); want.look.set(p.px + ax * 6, p.py, p.pz + az * 6);
    want.fov = clamp(2 * Math.atan(22 * fast / want.pos.distanceTo(want.look)) * 180 / Math.PI, 6, 30);
  } else if (mode === "boxes") {
    // pit-lane inteligente: Parc Fermé P1/P2/P3 → cola del semáforo rojo → coche en boxes → cajón de tu equipo
    const pb = boxes(), R = pb.o.R, boxW = Math.min(curW, W_REAL * 1.25);
    const colaLuz = sess.pitExitQueue ? sess.pitExitQueue() : [];
    const pfOn = parcFermeActivo(sess) && top3ParcFerme(sess).length > 0;
    const verSemaforo = !!sess.pitExitClosed?.() || colaLuz.length > 0;
    if (pfOn) {
      const plazas = plazasParcFerme(R);
      const qCam = puntoDe(R, plazas[0].dCartel + 11, boxW, _xA);
      const qLook = puntoDe(R, plazas[1].dCoche + 1.5, boxW, _xB);
      const wl = -R.lado * Math.max(4.6, 0.56 * boxW * qCam.wr);
      const latLook = plazas[1].lat * R.lado * boxW * qLook.wr;
      want.pos.set(qCam.x + qCam.rx * wl, qCam.y + 2.7, qCam.z + qCam.rz * wl);
      want.look.set(qLook.x + qLook.rx * latLook, qLook.y + 0.75, qLook.z + qLook.rz * latLook);
      want.fov = 36;
    } else if (verSemaforo && (!inPits || p?.c?.lane?.waitLight)) {
      const qCam = puntoDe(R, R.lineaSalida + 14, boxW, _xA);
      const qLook = puntoDe(R, Math.max(R.dB, R.lineaSalida - 6 - Math.min(4, colaLuz.length) * 3.5), boxW, _xB);
      const wl = -R.lado * Math.max(4.4, 0.55 * boxW * qCam.wr);
      want.pos.set(qCam.x + qCam.rx * wl, qCam.y + 3.4, qCam.z + qCam.rz * wl);
      want.look.set(qLook.x, qLook.y + 1.35, qLook.z);
      want.fov = 38;
    } else {
      const pitCar = inPits ? p : [...pose.values()].find((x) => x.c?.loc === "pit") ?? p;
      const teamId = pitCar?.c?.team?.id ?? (opt.mine?.()?.[0]?.team?.id ?? sess.cars[0]?.team?.id);
      const dC = pb.cajon(teamId);
      const q = puntoDe(R, dC - 15, boxW, _xA);
      const wl = -R.lado * Math.max(4.6, 0.58 * boxW * q.wr);
      want.pos.set(q.x + q.rx * wl, q.y + 3.0, q.z + q.rz * wl);
      if (pitCar && (pitCar.pf >= 0 || pitCar.enBoxes)) {
        want.look.set(pitCar.px, pitCar.py + 0.7, pitCar.pz);
      } else {
        const qBox = puntoDe(R, dC, boxW, _xB);
        want.look.set(qBox.x + qBox.rx * (R.cajon * R.lado * boxW * qBox.wr * 0.6), qBox.y + 0.8, qBox.z + qBox.rz * (R.cajon * R.lado * boxW * qBox.wr * 0.6));
      }
      want.fov = clamp(2 * Math.atan(5.2 / Math.max(4, want.pos.distanceTo(want.look))) * 180 / Math.PI, 18, 52);
    }
  } else if (mode === "trasera") {
    // alerón trasero: en la deriva, mirando hacia atrás (se ve al que viene detrás)
    const k = carK(curW);
    const ux = -p.sz * p.fy, uy = p.sz * p.fx - p.sx * p.fz, uz = p.sx * p.fy;
    want.pos.set(p.px - p.fx * 1.7 * k + ux * 1.4 * k, p.py + uy * 1.4 * k, p.pz - p.fz * 1.7 * k + uz * 1.4 * k);
    sample(p.s - 40, _tp);
    want.look.set(_tp.x + _tp.rx * p.l0, _tp.y + 1.6 * k, _tp.z + _tp.rz * p.l0);
    want.fov = 58;
    onboard = true;
  } else if (mode === "grua") {
    // grúa de meta: elevada y despejada sobre el borde de la recta principal; se eleva si el coche está en colinas lejanas para no chocar con boxes ni laderas
    const ds = mod(p.s + T.L / 2, T.L) - T.L / 2; // dónde está el coche respecto a la línea (m)
    sample(clamp(ds, -70, 110) * 0.48, _tq);
    const out = -T.PS * (T.SH * curW + 2.5);
    const farK = sstep(180, 420, Math.abs(ds));
    const hCrane = Math.max(22, (p.py - _tq.y) + 28 * farK + 18, 22 + 34 * farK);
    want.pos.set(_tq.x + _tq.rx * out, _tq.y + hCrane, _tq.z + _tq.rz * out);
    want.look.set(p.px, p.py + 0.8, p.pz);
    want.fov = clamp(2 * Math.atan(13 * fast / want.pos.distanceTo(want.look)) * 180 / Math.PI, 6, 48);
  } else {
    // cámaras fijas en torres junto a la pista, como la realización de la tele: giran, hacen zoom y se corta de una a otra
    const spacing = (T.street ? 110 : 185) * Math.max(1, opt.speed() / 2), nCam = Math.max(3, Math.round(T.L / spacing)), sp = T.L / nCam;
    const idx = Math.floor(mod(p.s + sp * 0.74, T.L) / sp) % nCam;
    if (idx !== teleIdx) { teleIdx = idx; cut = true; }
    // En Marina Bay el cartel del km 3,497 tapa la torre. La distancia sigue siendo válida al cambiar la velocidad de reproducción.
    const torre = idx * sp;
    const cs = track.id === "singapur" && Math.abs(torre - 3497) < 3 ? torre - 14 : torre;
    const ci = Math.min(T.n - 1, Math.floor(cs / T.ds));
    sample(cs, _tq);
    // siempre en el lado contrario a los boxes
    const out = -T.PS * tvLat(ci);
    const altura = 6.8 + (idx % 3) * 1.45 + cotaPeralte(out, W_REAL * T.wr[ci], T.bank[ci]);
    want.pos.set(_tq.x + _tq.rx * out, _tq.y + altura, _tq.z + _tq.rz * out);
    // Mantener al rival en plano durante el adelantamiento, incluso al invertirse el orden.
    const rival = !replay && isAutoTv() && tvDir.reason === "battle" ? pose.get(tvDir.rivalId) : null;
    const separacion = rival && !rival.enBoxes && rival.c.loc === "track"
      ? Math.hypot(rival.px - p.px, rival.py - p.py, rival.pz - p.pz) : Infinity;
    const peso = 1 - sstep(24, 40, separacion);
    const adelanto = clamp(p.vDib * 0.045, 0, 3.2) * (1 - 0.7 * peso);
    want.look.set(p.px + p.fx * adelanto, p.py + 0.85, p.pz + p.fz * adelanto);
    if (peso > 0) {
      rivalEnPlano = rival;
      want.look.x += (rival.px - p.px) * peso * 0.5;
      want.look.y += (rival.py - p.py) * peso * 0.5;
      want.look.z += (rival.pz - p.pz) * peso * 0.5;
    }
    const dist = want.pos.distanceTo(want.look);
    const encuadre = planoDuelo(dist, peso > 0 ? separacion * peso : 0, camera.aspect);
    want.fov = clamp(2 * Math.atan(encuadre * fast / dist) * 180 / Math.PI, 4, 70);
  }
  // sensación de velocidad: ligero aumento dinámico de FOV y vibración multi-frecuencia por asfalto, frenada y pianos (activo hasta ×4)
  obRumbleY = 0; obRumbleS = 0; obOnKerb = 0; obOffTrk = 0;
  if (p) {
    const onKerbNow = Math.min(1, Math.max(Math.abs(p.apoyoDel), Math.abs(p.apoyoTras)) / 0.075);
    const offTrkNow = p.gnd > 0 ? clamp(p.gnd, 0, 1) : 0;
    if (mode === "abordo" || mode === "piloto") { obOnKerb = onKerbNow; obOffTrk = offTrkNow; }
    if (!reduced && (frontal || !opt.paused()) && !opt.debug?.view && !photoNow && !replay && opt.speed() <= 4) {
      const spDamp = 1 / Math.sqrt(Math.max(1, opt.speed()));
      const vNorm = clamp((p.c.v || 0) / 88, 0, 1.15);
      const spdV = vNorm * vNorm;
      const brkV = clamp((-p.acc - 11) / 30, 0, 1);
      const fovWant = frontal ? (mode === "piloto" ? 4.6 : 5.2) * velocidadVisual(p.vDib || 0) : mode === "trasera" ? 3.8 * spdV : mode === "seguir" && !orb.active ? 2.8 * spdV : 0;
      fovBoost += (fovWant - fovBoost) * (cut || camSnap || cambioPiloto ? 1 : opt.paused() ? 0 : 1 - Math.exp(-dt / 0.35));
      want.fov += fovBoost;
      const tS = now * 0.001, kc = carK(curW);
      const shakeScale = (onboard ? 1.0 : mode === "seguir" && !orb.active ? 0.28 : 0) * spDamp;
      const amp = shakeScale * (0.0055 * spdV + 0.011 * brkV + 0.022 * onKerbNow + 0.032 * offTrkNow) * kc;
      if (frontal) {
        const reinicio = cut || camSnap || cambioPiloto;
        vibracion.actualizar(p.vDib || 0, p.apoyoDel, p.apoyoTras, offTrkNow, opt.paused() ? 0 : Math.min(dt, 0.05), reinicio);
        const escala = kc * spDamp * (mode === "piloto" ? 0.78 : 1);
        obRumbleY = vibracion.vertical * escala;
        obRumbleS = vibracion.lateral * escala;
        want.pos.x += p.sx * obRumbleS; want.pos.y += obRumbleY; want.pos.z += p.sz * obRumbleS;
      } else if (amp > 0.0004) {
        const kWave = Math.sin(p.s * 14.5) * 0.65 + Math.sin(p.s * 29.0 + 0.7) * 0.35;
        const kRumble = onKerbNow + offTrkNow > 0.01 ? kWave * (0.018 * onKerbNow + 0.026 * offTrkNow) * kc * shakeScale : 0;
        const jY = (Math.sin(tS * 47.3) * 0.45 + Math.sin(tS * 83.1) * 0.35 + Math.sin(tS * 127.4) * 0.20) * amp + kRumble;
        const jS = (Math.sin(tS * 37.7 + 1.3) * 0.55 + Math.sin(tS * 67.9) * 0.30 + Math.sin(tS * 109.2) * 0.15) * amp * 0.8 + kRumble * 0.32;
        want.pos.x += p.sx * jS; want.pos.y += jY; want.pos.z += p.sz * jS;
        want.look.x += p.sx * jS * 0.38; want.look.y += jY * 0.38; want.look.z += p.sz * jS * 0.38;
      }
    } else {
      fovBoost += (0 - fovBoost) * (cut || camSnap ? 1 : 1 - Math.exp(-dt / 0.3));
      if (Math.abs(fovBoost) > 0.01) want.fov += fovBoost;
    }
  } else {
    fovBoost += (0 - fovBoost) * (cut || camSnap ? 1 : 1 - Math.exp(-dt / 0.3));
    if (Math.abs(fovBoost) > 0.01) want.fov += fovBoost;
  }
  if (photoNow) {
    // foto: cámara de tele cercana, tres cuartos por detrás y un poco por encima
    const pp = pose.get(photoNow.id);
    if (pp) {
      const sd = photoNow.pit ? -boxes().o.R.lado : (pp.l0 > 0 ? -1 : 1), hl = Math.hypot(pp.fx, pp.fz) || 1, ax = pp.fx / hl, az = pp.fz / hl; // del lado del centro de la pista
      want.pos.set(pp.px - ax * 11 + pp.sx * sd * 6, pp.py + 3.6, pp.pz - az * 11 + pp.sz * sd * 6);
      want.look.set(pp.px + ax * 1.5, pp.py + 0.6, pp.pz + az * 1.5); want.fov = 34; onboard = false;
      cur.pos.copy(want.pos); cur.look.copy(want.look); cur.fov = want.fov; camFrom = null; camT = 1; camSnap = true;
    }
  }
  if (replay) {
    // repetición: tres ángulos limpios (Seguir tres cuartos, Tele elevada por delante o A bordo)
    const rp = pose.get(replay.id);
    const op = replay.otro !== null ? pose.get(replay.otro) : null;
    if (rp) {
      const tieneOtro = !!op && Math.hypot(op.px - rp.px, op.pz - rp.pz) < 35;
      const mx = tieneOtro ? (rp.px + op.px) * 0.5 : rp.px;
      const my = tieneOtro ? (rp.py + op.py) * 0.5 : rp.py;
      const mz = tieneOtro ? (rp.pz + op.pz) * 0.5 : rp.pz;
      if (replay.camMode === "abordo") {
        const k = carK(W_REAL);
        const ux = -rp.sz * rp.fy, uy = rp.sz * rp.fx - rp.sx * rp.fz, uz = rp.sx * rp.fy;
        want.pos.set(rp.px + rp.fx * 0.1 * k + ux * 1.15 * k, rp.py + rp.fy * 0.1 * k + uy * 1.15 * k, rp.pz + rp.fz * 0.1 * k + uz * 1.15 * k);
        want.look.set(rp.px + rp.fx * 22 * k + ux * 0.7 * k, rp.py + rp.fy * 22 * k + uy * 0.7 * k, rp.pz + rp.fz * 22 * k + uz * 0.7 * k);
        want.fov = 60; onboard = true;
      } else if (replay.camMode === "tele") {
        want.pos.copy(replay.teleCam);
        want.look.set(mx, my + 0.9, mz);
        const dist = want.pos.distanceTo(want.look);
        want.fov = clamp(2 * Math.atan((tieneOtro ? 11 : 8) / Math.max(4, dist)) * 180 / Math.PI, 8, 46);
        onboard = false;
      } else {
        // Seguir tres cuartos elevado: más cercano y despejado, encuadrando ambos coches si es un toque
        const hl = Math.hypot(rp.fx, rp.fz) || 1, ax = rp.fx / hl, az = rp.fz / hl;
        const side = rp.l0 > 0 ? -1 : 1;
        const back = tieneOtro ? 12.2 : 10.5, latOff = side * (tieneOtro ? 4.6 : 3.6), alt = tieneOtro ? 4.0 : 3.4;
        _hv.set(mx - ax * back + rp.sx * latOff, my + alt, mz - az * back + rp.sz * latOff);
        if (!replay.followPos || camSnap) replay.followPos = _hv.clone();
        else replay.followPos.lerp(_hv, 1 - Math.exp(-dt / 0.18));
        want.pos.copy(replay.followPos);
        want.look.set(mx + ax * 1.6, my + 0.78, mz + az * 1.6);
        want.fov = tieneOtro ? 41 : 36;
        onboard = false;
      }
    }
    cur.pos.copy(want.pos); cur.look.copy(want.look); cur.fov = want.fov; camFrom = null; camT = 1;
  }
  if (opt.debug?.view) { // solo para pruebas: cámara puesta a mano, relativa al coche seguido
    const v = opt.debug.view, b = v.s === undefined ? p || { px: 0, py: 0, pz: 0, fx: 1, fz: 0, sx: 0, sz: 1 }
      : (() => { const q = sample(v.s, mkS()); return { px: q.x, py: q.y, pz: q.z, fx: q.tx, fz: q.tz, sx: q.rx, sz: q.rz }; })();
    const W2 = (a) => [b.px + b.fx * a[0] + b.sx * a[2], b.py + a[1], b.pz + b.fz * a[0] + b.sz * a[2]];
    want.pos.set(...W2(v.pos)); want.look.set(...W2(v.look)); want.fov = v.fov || 30; camSnap = true;
  }
  if (editorCam) {
    onboard = false;
    if (editorCam.mode === "abordo") {
      const q = sample(editorCam.s ?? 0, _tq);
      const lat = editorCam.lateral ?? 0;
      const wrLoc = arrAt(T.wr, editorCam.s ?? 0);
      const peralte = arrAt(T.bank, editorCam.s ?? 0);
      const yBase = q.y + cotaPeralte(lat, W_REAL * wrLoc, peralte) + (editorCam.altura ?? 0.96);
      const px = q.x + q.rx * lat, pz = q.z + q.rz * lat;
      const yawR = ((editorCam.yaw ?? 0) * Math.PI) / 180;
      const pitchR = ((editorCam.pitch ?? -3) * Math.PI) / 180;
      const cy = Math.cos(yawR), sy = Math.sin(yawR), cp = Math.cos(pitchR), sp = Math.sin(pitchR);
      const fx = (q.tx * cy + q.rx * sy) * cp;
      const fy = q.ty * cp + sp;
      const fz = (q.tz * cy + q.rz * sy) * cp;
      want.pos.set(px, yBase, pz);
      want.look.set(px + fx * 30, yBase + fy * 30, pz + fz * 30);
      want.fov = editorCam.fov ?? 60;
      camSnap = true;
    } else if (editorCam.mode === "heli") {
      const q = sample(editorCam.s ?? 0, _tq);
      const dist = editorCam.dist ?? 110, alt = editorCam.altura ?? 125;
      want.pos.set(q.x - q.tx * dist * 0.7 - q.rx * dist * 0.55, q.y + alt, q.z - q.tz * dist * 0.7 - q.rz * dist * 0.55);
      want.look.set(q.x, q.y, q.z);
      want.fov = editorCam.fov ?? 24;
      camSnap = true;
    } else if (editorCam.mode === "cenital") {
      if (editorCam.s === undefined) {
        const span = editorCam.span ?? Math.max(280, T.E * 1.1);
        want.pos.set(0, T.hmean + span, 0.5);
        want.look.set(0, T.hmean, 0);
      } else {
        const q = sample(editorCam.s, _tq);
        const span = editorCam.span ?? 130;
        const [x,z] = editorCam.centro ?? [q.x,q.z];
        want.pos.set(x, q.y + span * 1.45, z + (editorCam.centro ? .001 : .5));
        want.look.set(x, q.y, z);
      }
      want.fov = editorCam.fov ?? 44;
      camSnap = true;
    } else if (editorCam.mode === "boxes") {
      const visNow = getTrackVisual(track.id);
      const pbr = visNow.pitBoxVisual ?? visNow.pitBoxRange;
      const sMid = pbr ? (pbr[0] <= pbr[1] ? (pbr[0] + pbr[1]) * 0.5 : mod(pbr[0] + mod(pbr[1] - pbr[0], T.L) * 0.5, T.L)) : mod(track.pit.entry + (T.pitBoxA + T.pitBoxB) * 0.5, T.L);
      const q = sample(sMid, _tq);
      const sideSign = T.PS * (T.pitInv ? -1 : 1);
      const lat = sideSign * (T.pitOff * W_REAL * arrAt(T.wr, sMid) - 3.5);
      want.pos.set(q.x + q.rx * lat - q.tx * 28, q.y + 7.5, q.z + q.rz * lat - q.tz * 28);
      want.look.set(q.x + q.rx * (lat + sideSign * 6) + q.tx * 24, q.y + 3.2, q.z + q.rz * (lat + sideSign * 6) + q.tz * 24);
      want.fov = 44;
      camSnap = true;
    } else if (editorCam.mode === "libre") {
      const d = editorCam.dist ?? 85, az = editorCam.az ?? 0.6, el = editorCam.el ?? 0.58;
      want.look.set(editorCam.tx ?? 0, editorCam.ty ?? 0, editorCam.tz ?? 0);
      want.pos.set(
        want.look.x + Math.cos(az) * Math.cos(el) * d,
        want.look.y + Math.sin(el) * d,
        want.look.z + Math.sin(az) * Math.cos(el) * d,
      );
      want.fov = editorCam.fov ?? 40;
      camSnap = true;
    }
  }
  if (cut || camSnap) { camFrom = null; camT = 1; }
  if (camFrom) {
    camT = Math.min(1, camT + dt / 0.9);
    const e = camT * camT * (3 - 2 * camT);
    cur.pos.lerpVectors(camFrom.pos, want.pos, e); cur.look.lerpVectors(camFrom.look, want.look, e); cur.fov = camFrom.fov + (want.fov - camFrom.fov) * e;
    if (camT >= 1) camFrom = null;
  } else if ((mode === "tele" || mode === "grua" || mode === "boxes") && !cut && !camSnap) {
    // A cámara rápida se recorre más pista por fotograma. Abrir antes de cerrar evita perder al perseguidor.
    const seguimiento = mode === "tele" ? 0.055 / Math.max(1, opt.speed()) : 0.08;
    const zoom = mode === "tele" ? (want.fov > cur.fov ? 0.055 : 0.16) / fast : 0.3;
    cur.pos.copy(want.pos);
    cur.look.lerp(want.look, 1 - Math.exp(-dt / seguimiento));
    cur.fov += (want.fov - cur.fov) * (1 - Math.exp(-dt / zoom));
  } else { cur.pos.copy(want.pos); cur.look.copy(want.look); cur.fov = want.fov; }
  camera.position.copy(cur.pos); camera.fov = onboard ? onboardFov(cur.fov, frontal && !replay && !editorCam && !opt.debug?.view) : cur.fov;
  const obTilt = (mode === "abordo" || mode === "piloto") ? obRoll : 0;
  const totalTilt = (onboard && p ? (p.bank || 0) * 0.55 : 0) + obTilt;
  if (onboard && p && Math.abs(totalTilt) > 0.003 && !opt.debug?.view) {
    camera.up.set(-p.sx * Math.sin(totalTilt), Math.cos(totalTilt), -p.sz * Math.sin(totalTilt));
  } else {
    camera.up.set(0, 1, 0);
  }
  const dist = cur.pos.distanceTo(cur.look);
  camera.near = onboard || mode === "piloto" || editorCam?.mode === "abordo"
    ? recorteCabina(mode === "piloto", camFrom ? cur.pos.y - want.pos.y : 0)
    : Math.max(0.35, dist * 0.04);
  camera.far = Math.max(dist * 6, Math.min(18000, T.E * 4.5));
  camera.updateProjectionMatrix(); camera.lookAt(cur.look);
  camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  skyU.uCam.value.set(cur.pos.x, cur.pos.z);
  // escala de maqueta: de lejos la pista y los coches engordan para leerse; de cerca (y en GLB 1:1 / editor), tamaño real
  const halfH = dist * Math.tan(cur.fov * Math.PI / 360);
  const wVisT = (opt.scale1a1 && !trazadoLejano) || onboard || replay || mode === "boxes" ? W_REAL : clamp(halfH * 0.0195, W_REAL, T.Wov);
  curVisualW = (opt.scale1a1 && !trazadoLejano) || cut || camSnap ? wVisT : curVisualW + (wVisT - curVisualW) * (1 - Math.exp(-dt / 0.2));
  const wT = opt.scale1a1 ? W_REAL : wVisT;
  curW = opt.scale1a1 || cut || camSnap ? wT : curW + (wT - curW) * (1 - Math.exp(-dt / 0.2));
  if (trazadoLejano?.malla) {
    // sube poco a poco, para tapar defensas y hierba sin dar un salto al aparecer
    const k = curVisualW / W_REAL;
    trazadoLejano.malla.visible = k > 1.05; trazadoLejano.uW.value = curVisualW; trazadoLejano.uS.value = Math.max(0.01, (k - 1) * 2);
  }
  // calima atmosférica exponencial: despega los planos lejanos según clima y lluvia; en vista general se abre para leer todo
  const wxHaze = 1 + 0.55 * (lightInit ? smoothCloud : clamp(sess.weather.cloud ?? 0, 0, 1)) + 0.8 * clamp((lightInit ? smoothRain : rainHere) / 2, 0, 1);
  const bioma = getTrackVisual(track.id).biome;
  const bioHaze = bioma === "alpino" ? 1.18 : bioma === "tropical" ? 1.14 : bioma === "desierto" ? 1 + 0.36 * dayK * sstep(2, 24, sess.weather.surfaceWind) : 1;
  // La humedad separa los planos del bosque. En la vista general manda la distancia.
  const bruma = Math.min(0.00070 + 0.00036 * dayK, 0.00046 * 460 / Math.max(1, dist));
  fog.density = bruma * wxHaze * bioHaze * (editorCam?.mode === "cenital" ? 0.18 : 1);
  // el sol ilumina (y da sombra) alrededor de lo que mira la cámara
  // el tamaño va a saltos y el centro se mueve de téxel en téxel: así el borde de las sombras no tiembla al mover la cámara
  // con el sol bajo (atardecer) las sombras son largas: la caja de sombras se agranda para que no se corten
  // en calidad 3 de escritorio (fuera de vista general), 2 cascadas: cerca muy nítida (sun) + media/lejana amplia (sunFar)
  const lowSun = 1 + 0.9 * (1 - sstep(0.18, 0.55, sunDir.y));
  csmActive = q >= 3 && isDesktop && mode !== "circuito";
  const S0 = (csmActive ? (onboard ? 42 : clamp(halfH * 1.15, 24, 130)) : (onboard ? (q >= 2 ? 42 : 70) : clamp(halfH * 2.1, 40, T.E * 0.9))) * lowSun;
  const S = Math.pow(2, Math.ceil(Math.log2(S0) * 3) / 3), sc = sun.shadow.camera;
  const texel = (2 * S) / sun.shadow.mapSize.x;
  _sr.crossVectors(_up, sunDir).normalize(); _su.crossVectors(sunDir, _sr);
  _sc.copy(sunDir).multiplyScalar(cur.look.dot(sunDir)).addScaledVector(_sr, Math.round(cur.look.dot(_sr) / texel) * texel).addScaledVector(_su, Math.round(cur.look.dot(_su) / texel) * texel);
  sun.target.position.copy(_sc); sun.position.copy(_sc).addScaledVector(sunDir, S * 3.2);
  sc.left = sc.bottom = -S; sc.right = sc.top = S; sc.near = 1; sc.far = S * 8; sc.updateProjectionMatrix();
  sun.shadow.normalBias = texel * 0.85;
  if (csmActive) {
    const SF0 = clamp(halfH * 3.4, 180, T.E * 1.1) * lowSun;
    const SF = Math.pow(2, Math.ceil(Math.log2(SF0) * 3) / 3), scF = sunFar.shadow.camera;
    const texelF = (2 * SF) / sunFar.shadow.mapSize.x;
    _sc.copy(sunDir).multiplyScalar(cur.look.dot(sunDir)).addScaledVector(_sr, Math.round(cur.look.dot(_sr) / texelF) * texelF).addScaledVector(_su, Math.round(cur.look.dot(_su) / texelF) * texelF);
    sunFar.target.position.copy(_sc); sunFar.position.copy(_sc).addScaledVector(sunDir, SF * 3.2);
    scF.left = scF.bottom = -SF; scF.right = scF.top = SF; scF.near = 1; scF.far = SF * 8; scF.updateProjectionMatrix();
    sunFar.shadow.normalBias = texelF * 0.95;
  }
  // postproceso: oclusión ambiental pegada a los contactos (sin halos enormes); el desenfoque, solo en tele
  aoRadius = clamp(halfH * 0.055, 0.45, 28);
  dofFocus = dist; dofK += ((mode === "tele" ? 1 : 0) - dofK) * (cut || camSnap ? 1 : 1 - Math.exp(-dt / 0.4));
  const vigTgt = mode === "tele" || mode === "abordo" || mode === "piloto" || mode === "trasera" ? 0.15 : mode === "circuito" ? 0.0 : 0.10;
  vigK += (vigTgt - vigK) * (cut || camSnap ? 1 : 1 - Math.exp(-dt / 0.4));
  const sbTgt = (mode === "abordo" || mode === "piloto") && p && !reduced && !opt.debug?.view && !replay ? velocidadVisual(p.c.v || 0, 42, 94) : 0;
  speedBlurK += (sbTgt - speedBlurK) * (cut || camSnap ? 1 : 1 - Math.exp(-dt / 0.25));
  tvK = conImagenTv(mode) ? 1 : 0;
  if (post?.grade) {
    post.grade.uniforms.uVig.value = vigK;
    post.grade.uniforms.uSpeedBlur.value = speedBlurK;
    const gu = post.grade.uniforms;
    gu.uTv.value = tvK;
    gu.uPlano.value = onboard ? 1 : mode === "tele" ? 0.65 : 0;
    gu.uCalor.value = !reduced && !replay && mode === "tele" && !opt.debug?.view
      ? sstep(37, 55, sess.weather.trackT) * dayK * (1 - smoothCloud) * (1 - sstep(0, 0.3, smoothRain)) : 0;
    gu.uTiempo.value = reduced ? 0 : U.uTime.value;
  }
  // La calzada se oscurece bajo la cubierta. La vista se adapta y vuelve a la luz sin saltos.
  let expTgt = 0.94;
  if (frontal && p && !reduced && !opt.debug?.view && !editorCam && !photoNow && !p.enBoxes) {
    const s = mod(p.s, T.L);
    const dentro = sombraEn(s, T.L, world.cubiertas);
    const anterior = sombraEn(s - clamp(p.vDib * 0.24, 0, 22), T.L, world.cubiertas);
    expTgt = exposicion(dentro, anterior, 0.32 + 0.68 * U.uDay.value);
  }
  const tauExp = expTgt > renderer.toneMappingExposure ? 0.12 : 0.29;
  renderer.toneMappingExposure += (expTgt - renderer.toneMappingExposure) * (cut || camSnap || cambioPiloto ? 1 : isPaused() ? 0 : 1 - Math.exp(-dt / tauExp));
  camSnap = false;
  return halfH;
}

// ------------------------------------------------------------------ dibujo 3D
const _ws = new THREE.Vector3(), mS = new THREE.Matrix4();
const m4 = new THREE.Matrix4(), mL = new THREE.Matrix4(), mW = new THREE.Matrix4(), _col = new THREE.Color();
const WHEELS = [[1.8, 0.83, 1, 0.92], [1.8, -0.83, 1, 0.92], [-1.7, 0.82, 0, 1.18], [-1.7, -0.82, 0, 1.18]]; // x, z, ¿gira?, ancho
const mG = new THREE.Matrix4(), _e = new THREE.Vector3();
/** Humo de goma, polvo de la grava o de la hierba y la nube de un accidente, según el percance. */
function emitFx(p, c, m, k, fx, fz) {
  const dt = p.simDt, t = p.fxTau, R = Math.random, vCar = p.fxK === "lock" && !replay ? (c.v ?? 0) : (p.vDib ?? 0), vf = vCar * 0.12;
  const at = (lx, ly, lz) => _e.set(lx, ly, lz).applyMatrix4(m);
  const burst = (rate, fn) => { const x = rate * dt, nn = Math.min(14, Math.floor(x) + (R() < x % 1 ? 1 : 0)); for (let j = 0; j < nn; j++) fn(); };
  if (p.fxK === "lock" && t < 0.7) { const wd = WHEELS[p.fxW]; burst(80, () => { const q = at(wd[0], 0.1, wd[1]); emit(q.x, q.y, q.z, fx * vf + R() - 0.5, 0.4 + R() * 0.6, fz * vf + R() - 0.5, 0.35 * k, 2.2 * k, 1.3, 0.85, 0.86, 0.88, 0.5, 0.5); }); }
  if (p.fxK === "spin" && giroTrompo(p).patina) for (const w of [2, 3]) { const wd = WHEELS[w]; burst(55, () => { const q = at(wd[0], 0.1, wd[1]); emit(q.x, q.y, q.z, R() - 0.5, 0.5 + R() * 0.8, R() - 0.5, 0.6 * k, 4 * k, 2.4, 0.85, 0.86, 0.88, 0.55, 0.45); }); }
  if ((p.fxK === "off" || p.fxK === "spin") && p.gnd > 0 && vCar > 4) {
    const g = p.gnd, cl = g >= 1 ? [0.62, 0.5, 0.32] : [0.32, 0.3, 0.2];
    for (const w of [2, 3]) { const wd = WHEELS[w]; burst(50 * g, () => { const q = at(wd[0], 0.05, wd[1]); emit(q.x, q.y, q.z, (R() - 0.5) * 2.5, 1 + R() * 1.5, (R() - 0.5) * 2.5, 0.7 * k, 4.5 * k, 2.6, cl[0], cl[1], cl[2], 0.6 * g, 0.1); }); }
  }
  if (p.fxK === "crash") {
    const g = traGolpe(p), v = p.vDib ?? 0;
    // resbalando: humo de goma en el asfalto y polvo o tierra fuera
    if (v > 4) {
      const cl = p.gnd >= 1 ? [0.62, 0.5, 0.32] : p.gnd === 0.5 ? [0.32, 0.3, 0.2] : [0.85, 0.86, 0.88], f = Math.min(1, v / 25);
      for (const wd of WHEELS) burst((p.gnd >= 1 ? 45 : 28) * f, () => { const q = at(wd[0], 0.08, wd[1]); emit(q.x, q.y, q.z, (R() - 0.5) * 2.5, 0.6 + R() * 1.2, (R() - 0.5) * 2.5, 0.6 * k, 4 * k, 2, cl[0], cl[1], cl[2], 0.34 * f, 0.3); });
    }
    if (g >= 0 && g < 0.5) burst(260 * (1 - g / 0.5), () => { const q = at((R() - 0.5) * 4, 0.3, (R() - 0.5) * 2.5); const d = R() < 0.5; emit(q.x, q.y, q.z, (R() - 0.5) * 5, 1 + R() * 3, (R() - 0.5) * 5, 0.8 * k, 5.5 * k, 3, d ? 0.6 : 0.5, d ? 0.5 : 0.5, d ? 0.34 : 0.52, 0.55, d ? 0.05 : 0.5); });
    if (g >= 0 && t < 30) burst(3, () => { const q = at(-1.6, 0.6, 0); emit(q.x, q.y, q.z, R() - 0.5, 0.6, R() - 0.5, 0.8 * k, 5 * k, 4, 0.38, 0.38, 0.4, 0.35, 0.7); });
  }
}
/** Un toque queda anclado al asfalto. Calcular el vuelo a partir del instante del golpe permite
 * pausarlo, fotografiarlo y repetirlo sin volver a generar chispas. Usa los huecos libres de los
 * mismos lotes que el patín y los accidentes, que tienen prioridad. */
function pintarToques(t, W, k) {
  const { debris, sparkMesh } = world, { aP, aV } = sparkMesh.geometry.attributes;
  let n = sparks.n;
  // Conservar toques mientras sigan cubiertos por rec o por algún clip guardado
  const tKeep = rec.length ? rec[0].t - 4 : reloj.ahora(sess) - REC_T - 4;
  for (let i = toques.length - 1; i >= 0; i--) {
    const r = toques[i];
    if (r.t >= tKeep) continue;
    const enClip = incidentes.some((ev) => ev.clip && Math.abs(ev.tInc - r.t) <= 6);
    if (!enClip) toques.splice(i, 1);
  }
  for (const r of toques) {
    const edad = t - r.t;
    if (edad < 0 || edad >= 4.2) continue;
    if (!resuelveToque(r, W)) continue;
    const { s, lado, v } = r.punto;
    // Bocanada breve de humo/polvo en el instante del golpe (una sola vez por reproducción)
    if (edad < 0.22 && r.humoT !== r.t && !isPaused()) {
      r.humoT = r.t;
      sample(s, _cq); sitioCoche(T, s, lado * W / W_REAL, _sit);
      const yH = _cq.y + cotaPeralte(lado, W_REAL * arrAt(T.wr, s), arrAt(T.bank, s)) + 0.35 * k;
      for (let j = 0; j < 6; j++) {
        const u = hash2(r.t + 3, j), h = hash2(j, r.id + 1.1);
        emit(_sit.x + (u - 0.5) * 1.2 * k, yH, _sit.z + (h - 0.5) * 1.2 * k,
          (u - 0.5) * 3.5, 0.9 + h * 1.4, (h - 0.5) * 3.5, 0.55 * k, 2.8 * k, 0.95, 0.78, 0.76, 0.74, 0.5, 0.35);
      }
    }
    for (let j = 0; j < 10 && cs.d < debris.instanceMatrix.count; j++) {
      const u = hash2(r.t, j), h = hash2(j, r.id + 0.3);
      const vuelo = 0.45 + 0.38 * u;
      const f = Math.min(1, edad / (1.6 * vuelo)), avance = 1 - (1 - f) ** 2;
      const m = s + avance * (2.2 + v * (0.05 + h * 0.17)), l = lado + (u - 0.5) * 5.6 * avance;
      const y = reduced ? 0 : alturaResto(edad, vuelo), tam = (0.46 + 0.52 * u) * k * (1 - sstep(3.6, 4.2, edad));
      sample(m, _cq); sitioCoche(T, m, l * W / W_REAL, _sit);
      const suelo = _cq.y + cotaPeralte(l, W_REAL * arrAt(T.wr, m), arrAt(T.bank, m));
      m4.makeRotationY(6.28 * (h + avance * u)).multiply(mS.makeRotationZ(6.28 * f))
        .scale(_ws.set(tam * (j === 0 ? 1 + 1.8 * r.ala : 1), tam * 0.6, tam)).setPosition(_sit.x, suelo + 0.04 + y * k, _sit.z);
      debris.setMatrixAt(cs.d, m4); debris.setColorAt(cs.d++, _c3.set(j % 3 ? 0x1b1c20 : r.color));
    }
    if (edad >= 0.85) continue;
    sample(s, _cq); sitioCoche(T, s, lado * W / W_REAL, _sit);
    const y = _cq.y + cotaPeralte(lado, W_REAL * arrAt(T.wr, s), arrAt(T.bank, s)) + 0.28 * k;
    const d = (1 - Math.exp(-2.2 * edad)) / 2.2;
    const nSp = q > 0 ? 36 : 18;
    for (let j = 0; j < nSp && n < SPN; j++) {
      const u = hash2(r.t + 1, j), h = hash2(j, r.otro + 0.7), vida = 0.3 + u * 0.55;
      if (edad >= vida) continue;
      const vl = (u - 0.5) * 18, vf = v * (0.1 + h * 0.62), vy = 1.8 + 5.8 * hash2(u, h);
      const vx = _cq.tx * vf + _cq.rx * vl, vz = _cq.tz * vf + _cq.rz * vl;
      aP.setXYZW(n, _sit.x + vx * d, y + edad * (vy - 4.9 * edad), _sit.z + vz * d, (0.09 + h * 0.07) * k);
      aV.setXYZW(n++, vx, vy - 9.8 * edad, vz, 1 - edad / vida);
    }
  }
  return n;
}
/** Restos persistentes de la simulación (sess.debris): piezas de fibra de carbono en el asfalto hasta que se limpian. */
function pintarRestosPista(t, W, k) {
  const activos = sess.debris;
  if (!activos?.length) return;
  const { debris } = world;
  for (const d of activos) {
    if (t >= reloj.de(d.until) || (replay && t < reloj.de(d.t0))) continue;
    const m = track.ms[d.ms];
    if (!m) continue;
    const s0 = m.s0, len = Math.max(15, m.s1 - m.s0);
    for (let j = 0; j < 8 && cs.d < debris.instanceMatrix.count; j++) {
      const h1 = hash2(d.ms * 3.7 + d.t0, j), h2 = hash2(j * 2.3 + d.ms, d.t0 + 0.5);
      const s = mod(s0 + h1 * len, T.L), wr = arrAt(T.wr, s);
      const lReal = (h2 - 0.5) * 1.5 * W_REAL * wr;
      sample(s, _cq);
      sitioCoche(T, s, lReal * W / W_REAL, _sit);
      const suelo = _cq.y + cotaPeralte(lReal, W_REAL * wr, arrAt(T.bank, s));
      const a = h1 * 6.28, tam = (0.45 + 0.55 * h2) * k;
      m4.makeRotationY(a).scale(_ws.set(tam, tam * 0.45, tam * 0.7)).setPosition(_sit.x, suelo + 0.04, _sit.z);
      debris.setMatrixAt(cs.d, m4);
      debris.setColorAt(cs.d++, _c3.set(j % 4 ? 0x1b1c20 : 0x3a3d45));
    }
  }
}

/** Después de un accidente: trozos de coche en la pista, comisarios que llegan andando y la grúa que se lo lleva. */
const cs = { d: 0, m: 0, c: 0, b: 0 }, _cq = mkS(), _cm = mkS(), _bA = new THREE.Vector3(), _bB = new THREE.Vector3(), _bD = new THREE.Vector3(), _bQ = new THREE.Quaternion(), _bZ = new THREE.Vector3(0, 0, 1);
function crashScene(p, c, k, W) {
  const t = p.fxTau, us = Math.max(1, W / W_REAL), sg = p.fxSide, wr = arrAt(T.wr, p.s);
  const golpe = accidenteDe(c)?.golpes[0], desde = golpe ? t - golpe.t : -1, tras = traGolpe(p);
  const { debris, marsh, crane } = world;
  // chispas naranjas del impacto contra la barrera
  if (tras >= 0 && tras < 0.45 && p.simDt > 0) {
    const x = 160 * p.simDt, nn = Math.min(10, Math.floor(x) + (Math.random() < x % 1 ? 1 : 0));
    for (let j = 0; j < nn; j++) {
      emitSpark(
        p.px + (Math.random() - 0.5) * 1.4 * k,
        p.py + (0.25 + Math.random() * 0.5) * k,
        p.pz + (Math.random() - 0.5) * 1.4 * k,
        (Math.random() - 0.5) * 11,
        2 + Math.random() * 5.5,
        (Math.random() - 0.5) * 11,
        (0.08 + Math.random() * 0.08) * k,
        0.25 + Math.random() * 0.35,
      );
    }
  }
  // restos: siete trozos que saltan de donde golpeó, hacia delante y hacia la pista
  if (golpe && desde > 0) for (let j = 0; j < 7 && cs.d < debris.instanceMatrix.count; j++) {
    const h1 = hash2(c.id * 7.1 + j, j * 3.3), h2 = hash2(j * 1.7, c.id + 0.5), vuelo = 0.45 + h2 * 0.42;
    const edad = desde, f = reduced ? 1 : Math.min(1, edad / (1.6 * vuelo));
    const avance = f * (2 - f), ss = p.sGolpe + golpe.ds + avance * (h1 * 22 - 2) * (0.35 + golpe.fuerza);
    const la = (golpe.l - sg * (0.5 + avance * (0.4 + 6 * h2) * (0.5 + golpe.fuerza))) * W / W_REAL;
    const altura = reduced ? 0 : alturaResto(edad, vuelo);
    sample(ss, _cq);
    const a = h1 * 6.28 + (1 - f) * (8 + 14 * h2), ca = Math.cos(a) * k, sa = Math.sin(a) * k, sc = 0.6 + h2;
    m4.set(ca * sc, 0, -sa * sc, _cq.x + _cq.rx * la, 0, k, 0, _cq.y + (0.05 + altura) * k + cotaPeralte(la, W * arrAt(T.wr, ss), arrAt(T.bank, ss)), sa * sc, 0, ca * sc, _cq.z + _cq.rz * la, 0, 0, 0, 1);
    debris.setMatrixAt(cs.d, m4); debris.setColorAt(cs.d++, _c3.set(j % 3 ? 0x1b1c20 : c.team.color));
  }
  sample(p.s, _cq);
  const h = Math.hypot(_cq.tx, _cq.tz) || 1, tx = _cq.tx / h, tz = _cq.tz / h, rx = _cq.rx * sg, rz = _cq.rz * sg;
  const barrier = Math.max(W * wr, sg * barreraEn(p.s, sg, W));
  const at = (lat, along, y, yaw, mesh, idx, scl) => {
    const L = sg * lat, cy = Math.cos(yaw), sy = Math.sin(yaw);
    // ejes: x a lo largo de la pista, z hacia fuera (lado del accidente)
    const ax = tx * cy - rx * sy, az = tz * cy - rz * sy, bx = rx * cy + tx * sy, bz = rz * cy + tz * sy;
    m4.set(ax * scl, 0, bx * scl, _cq.x + _cq.rx * L + tx * along, 0, scl, 0, _cq.y + y, az * scl, 0, bz * scl, _cq.z + _cq.rz * L + tz * along, 0, 0, 0, 1);
    mesh.setMatrixAt(idx, m4);
  };
  // La defensa no siempre es paralela a la pista: cada comisario anda junto a la del metro en el que está.
  const defensa = (s) => {
    const i = Math.floor(s / T.ds), f = s / T.ds - i, b = (j) => Math.max(W * arrAt(T.wr, j * T.ds), sg * barreraEn((j + 0.5) * T.ds, sg, W));
    return b(i) * (1 - f) + b(i + 1) * f;
  };
  const ponComisario = (lat, along, yaw, idx) => {
    sample(p.s + along, _cm);
    const n = Math.hypot(_cm.tx, _cm.tz) || 1, ux = _cm.tx / n, uz = _cm.tz / n, vx = _cm.rx * sg, vz = _cm.rz * sg, cy = Math.cos(yaw), sy = Math.sin(yaw);
    m4.set((ux * cy - vx * sy) * k, 0, (vx * cy + ux * sy) * k, _cm.x + vx * lat, 0, k, 0, _cm.y, (uz * cy - vz * sy) * k, 0, (vz * cy + uz * sy) * k, _cm.z + vz * lat, 0, 0, 0, 1);
    // Las instancias con determinante negativo invierten las caras de la persona.
    if (sg < 0) m4.scale(_ws.set(1, 1, -1));
    marsh.setMatrixAt(idx, m4);
  };
  const dx = p.px - _cq.x, dz = p.pz - _cq.z;
  const puesto = puestoAsistencia(Math.atan2(p.fx * rx + p.fz * rz, p.fx * tx + p.fz * tz), dx * tx + dz * tz, dx * rx + dz * rz, k);
  // Llegan por el margen, sin atravesar la barrera. Se retiran antes del izado.
  if (t > 6 && t < 60) for (let j = 0; j < 3; j++) {
    const entrada = avanceComisario(t, j);
    const salida = sstep(52 + j * 0.6, 58 + j * 0.6, t);
    if (!entrada || salida >= 1) continue;
    const cerca = entrada - salida, lado = j === 2 ? 1 : -1;
    const along = (j === 1 ? puesto.largo : (j - 1) * 3.45 * k) + lado * (1 - cerca) * (6.6 + j * 0.45) * k;
    const muro = defensa(p.s + along) - 0.65 * k;
    // el que atiende al piloto se abre antes de llegar, para rodear el coche
    const lat = j === 1 ? muro + (Math.min(muro, puesto.lado) - muro) * sstep(0, 0.65, cerca) : muro - cerca * k;
    const frente = lado > 0 ? Math.PI : 0;
    const alCoche = j === 1 ? puesto.rumbo : frente - lado * 0.12;
    const giro = sstep(0.82, 1, entrada);
    const vuelta = sstep(51 + j * 0.6, 52.5 + j * 0.6, t);
    const yaw = frente + (alCoche - frente) * giro + (frente + Math.PI - alCoche) * vuelta;
    ponComisario(lat, along, yaw, cs.m);
    const paso = reduced ? 0 : (entrada + salida) * (6.6 + j * 0.45) * 5.4;
    const andar = reduced ? 0 : Math.sqrt(Math.max(0, 4 * cerca * (1 - cerca)));
    const accion = giro * (1 - vuelta);
    const aviso = reduced ? 0 : sstep(15, 16, t) - sstep(18, 19, t) + sstep(46, 47, t) - sstep(50, 51, t);
    marsh.geometry.attributes.aPose.setXYZW(cs.m, 7, paso, andar, j === 1 ? accion : j === 2 ? -aviso : 0);
    marsh.setColorAt(cs.m++, _c3.set(0xff6a00));
  }
  // grúa detrás de la barrera; la pluma va del pivote a un punto sobre el coche y el cable baja hasta él
  if (t > 25) {
    // si la barrera va en diagonal, detrás de su punto más salido
    const fondo = Math.max(barrier, defensa(p.s - 3), defensa(p.s + 3)) + 4.5 * us;
    at(fondo, 0, 0, 0, crane, cs.c++, us);
    const L = sg * fondo;
    _bA.set(_cq.x + _cq.rx * L, _cq.y + 2.6 * us, _cq.z + _cq.rz * L);                        // pivote
    const carTop = p.py + (p.yUp || 0) + 1.2 * k;
    _bB.set(p.px, Math.max(carTop + 3.2 * us, _bA.y + 2 * us), p.pz);                            // punta, sobre el coche
    const beam = (A, Bp, th, hex) => {
      _bD.subVectors(Bp, A); const len = _bD.length() || 1;
      _bQ.setFromUnitVectors(_bZ, _bD.divideScalar(len));
      m4.compose(A, _bQ, _ws.set(th, th, len)); world.beams.setMatrixAt(cs.b, m4); world.beams.setColorAt(cs.b++, _c3.set(hex));
    };
    beam(_bA, _bB, 0.5 * us, 0xf2c00d);
    beam(_bB, _ws.set(p.px, carTop, p.pz).clone(), 0.06 * us, 0x111111);
  }
}
/** Ruedas y alerones arrancados: vuelan, botan y ruedan. Los comisarios los recogen antes de que llegue la grúa. */
const _pM = new THREE.Matrix4(), _pR = new THREE.Matrix4();
function pintaPiezas(acc, tau, c, nL) {
  acc.piezas.forEach((z, j) => {
    const edad = tau - z.t, recoge = 1 - sstep(44 + j * 1.5, 45 + j * 1.5, tau);
    if (edad < 0 || recoge <= 0) return;
    const x = clamp(edad / acc.paso, 0, z.estados.length - 1), i = Math.floor(x), f = x - i;
    const A = z.estados[i], B = z.estados[Math.min(z.estados.length - 1, i + 1)], m = (v) => A[v] + (B[v] - A[v]) * f;
    const y = z.suelo[i] + (z.suelo[Math.min(z.suelo.length - 1, i + 1)] - z.suelo[i]) * f + m("y");
    // el rumbo gira hacia la derecha, al revés que el eje vertical
    _pM.makeRotationY(-m("rumbo")).setPosition(m("x"), y, m("z")).multiply(_pR.makeScale(recoge, recoge, recoge));
    if (z.tipo === "rueda") {
      const { loose } = world;
      if (nL >= loose.instanceMatrix.count) return;
      _pM.multiply(_pR.makeRotationX(m("cae") * Math.PI / 2 * (z.rueda & 1 ? 1 : -1))).multiply(_pR.makeRotationZ(-m("giro"))).multiply(_pR.makeScale(1, 1, WHEELS[z.rueda][3]));
      loose.setMatrixAt(nL, _pM); loose.setColorAt(nL++, _c3.set(COMPOUND[c.tyres?.c] || "#888888"));
      return;
    }
    const pz = world.alasSueltas[z.tipo === "morro" ? 0 : 1], n = pz.m.count, ci = world.carIdx.get(c.id);
    if (n >= pz.m.instanceMatrix.count) return;
    if (pz.de !== carLoCur) {
      pz.de = carLoCur; pz.m.geometry.dispose(); pz.m.geometry = piezaCoche(carLoCur, pz.cual);
      for (const [a, d] of pz.datos) pz.m.geometry.setAttribute(a, d);
    }
    _pM.multiply(_pR.makeRotationX(m("giro"))).multiply(z.tipo === "morro" ? _pR.makeTranslation(-2.45, -0.2, 0) : _pR.makeTranslation(2.25, -0.75, 0));
    pz.m.setMatrixAt(n, _pM); pz.m.setColorAt(n, _c3.set(c.team.color));
    const d = Object.fromEntries(pz.datos);
    d.aCarData.setXYZW(n, world.livSrc[ci], 0, 0, 0);
    copiaColor(d.aCol2, n, world.c2src, ci); copiaColor(d.aHelm, n, world.hlsA, ci); copiaColor(d.aHelm2, n, world.hlsB, ci);
    pz.m.count = n + 1;
  });
  return nL;
}
/** Semáforo de salida: paneles azules en Pre-Start (2027+, Art. B5.7.2b), 5 rojas una a una y apagado. Rojas con bandera roja. */
function updateStartLights() {
  if (!startL) return;
  if (sess.flag !== "red" && sess.isPreStart?.()) {
    const on = Math.floor(sess.startHold * 4) % 2 === 0;
    for (let j = 0; j < 10; j++) startL.setColorAt(j, _c3.setRGB(...(on ? [0.15, 0.65, 2.0] : [0.01, 0.02, 0.04])));
    startL.instanceColor.needsUpdate = true;
    return;
  }
  const lit = sess.flag === "red" ? 5 : sess.startLights ? sess.startLights() : 0;
  for (let j = 0; j < 10; j++) startL.setColorAt(j, _c3.setRGB(...(Math.floor(j / 2) < lit ? [1.8, 0, 0] : [0.03, 0.01, 0.01])));
  startL.instanceColor.needsUpdate = true;
}
/** Semáforo 3D de salida del pit-lane: colocado en lineaSalida, con luz roja (cerrado), verde (abierto) y azul intermitente (tráfico en pista). */
function updatePitExitLight(W, k, now) {
  if (!world?.pitExitGroup) return;
  const pb = boxes(), R = pb.o.R;
  const q = puntoDe(R, R.lineaSalida, W, _xA), u1 = puntoDe(R, R.lineaSalida + 2.5, W, _xB), v1 = puntoDe(R, R.lineaSalida - 2.5, W, _xC);
  const bh = Math.hypot(u1.x - v1.x, u1.z - v1.z) || 1;
  const bfx = (u1.x - v1.x) / bh, bfz = (u1.z - v1.z) / bh, brx = -bfz, brz = bfx;
  const g = world.pitExitGroup;
  g.visible = true;
  g.matrixAutoUpdate = false;
  const lado = R.lado || 1;
  g.matrix.set(bfx * k, 0, brx * k * lado, q.x, 0, k, 0, q.y, bfz * k, 0, brz * k * lado, q.z, 0, 0, 0, 1);
  // Las líneas siguen la pendiente local. Los postes deben permanecer verticales.
  if (!world.realPit?.firme) world.pitExitLine.rotation.z = Math.atan2(u1.y - v1.y, bh);
  const est = estadoSemaforoSalida(sess);
  const parpadeoAzul = est.azul && (Math.floor(now / 180) % 2 === 0) ? 1 : 0;
  world.pitExitLitMat.uniforms.uEstado.value.set(est.rojo ? 1 : 0, est.verde ? 1 : 0, parpadeoAzul);
  // Brillo de lluvia en los monos y cascos de los mecánicos de boxes
  const pitW = Math.max(lluviaEn(T.X[0], T.Z[0]) * 0.85, (sess.water?.[0] ?? 0) * 1.4);
  if (CREW_ANIM_MAT.userData?.uWet) CREW_ANIM_MAT.userData.uWet.value = clamp(pitW, 0, 1);
  // Entrada del pit-lane (línea blanca + señal 60/80) y marcas pintadas de cajones (se recolocan solo si cambia W)
  if (world.pitEntryGroup) {
    const qe = puntoDe(R, R.lineaEntrada, W, _xA), ue = puntoDe(R, R.lineaEntrada + 2.5, W, _xB), ve = puntoDe(R, R.lineaEntrada - 2.5, W, _xC);
    const he = Math.hypot(ue.x - ve.x, ue.z - ve.z) || 1;
    const efx = (ue.x - ve.x) / he, efz = (ue.z - ve.z) / he, erx = -efz, erz = efx;
    if (!world.realPit?.firme) world.pitEntryLine.rotation.z = Math.atan2(ue.y - ve.y, he);
    world.pitEntryGroup.visible = true;
    world.pitEntryGroup.matrixAutoUpdate = false;
    world.pitEntryGroup.matrix.set(efx * k, 0, erx * k * lado, qe.x, 0, k, 0, qe.y, efz * k, 0, erz * k * lado, qe.z, 0, 0, 0, 1);
  }
  // Pizarra luminosa del muro de boxes: sale cuando un coche tuyo pasa cerca de la recta de meta
  if (world.pitBoard) {
    const mioCerca = (opt.mine?.() ?? []).some((mc) => {
      if (mc.loc !== "track") return false;
      const dMeta = mod(mc.s + T.L / 2, T.L) - T.L / 2;
      return dMeta > -140 && dMeta < 65;
    });
    world.pitBoard.visible = mioCerca;
    if (mioCerca) {
      const mTeam = opt.mine?.()?.[0]?.team?.id ?? sess.cars[0]?.team?.id;
      const dB = pb.cajon(mTeam), qp = puntoDe(R, dB, W, _xA), up = puntoDe(R, dB + 2.5, W, _xB), vp = puntoDe(R, dB - 2.5, W, _xC);
      const hp = Math.hypot(up.x - vp.x, up.z - vp.z) || 1;
      const pfx = (up.x - vp.x) / hp, pfz = (up.z - vp.z) / hp, prx = -pfz, prz = pfx;
      const wallLat = -lado * Math.max(3.6, 0.48 * W * qp.wr);
      world.pitBoard.matrixAutoUpdate = false;
      world.pitBoard.matrix.set(pfx * k, 0, prx * k * lado, qp.x + prx * wallLat, 0, k, 0, qp.y + 0.3, pfz * k, 0, prz * k * lado, qp.z + prz * wallLat, 0, 0, 0, 1);
    }
  }
  // Carteles 3D de Parc Fermé (1, 2, 3): visibles al terminar carrera/sprint o Q3/SQ3
  if (world.parcFermeGroup && world.parcFermeBoards) {
    const pfOn = parcFermeActivo(sess);
    world.parcFermeGroup.visible = pfOn;
    if (pfOn) {
      const plazas = plazasParcFerme(R);
      plazas.forEach((pl, idx) => {
        const b = world.parcFermeBoards[idx]?.group;
        if (!b) return;
        const qp = puntoDe(R, pl.dCartel, W, _xA), up = puntoDe(R, pl.dCartel + 2, W, _xB), vp = puntoDe(R, pl.dCartel - 2, W, _xC);
        const hp = Math.hypot(up.x - vp.x, up.z - vp.z) || 1;
        const pfx = (up.x - vp.x) / hp, pfz = (up.z - vp.z) / hp, prx = -pfz, prz = pfx;
        const latM = pl.lat * lado * W * qp.wr;
        const ang = lado * 0.14, ca = Math.cos(ang), sa = Math.sin(ang);
        const rfx = pfx * ca + prx * sa, rfz = pfz * ca + prz * sa;
        const rrx = prx * ca - pfx * sa, rrz = prz * ca - pfz * sa;
        b.matrixAutoUpdate = false;
        b.matrix.set(rfx * k, 0, rrx * k, qp.x + prx * latM, 0, k, 0, qp.y + 0.01, rfz * k, 0, rrz * k, qp.z + prz * latM, 0, 0, 0, 1);
      });
    }
  }
  if (world.pitBoxMarks && Math.abs(W - world.pitBoxMarksW) > 0.02) {
    world.pitBoxMarksW = W;
    let nb = 0;
    for (const eq of pb.o.fracciones.keys()) {
      const dC = pb.cajon(eq), qb = puntoDe(R, dC, W, _xA), ub = puntoDe(R, dC + 2.5, W, _xB), vb = puntoDe(R, dC - 2.5, W, _xC);
      const h = Math.hypot(ub.x - vb.x, ub.z - vb.z) || 1, fx = (ub.x - vb.x) / h, fz = (ub.z - vb.z) / h, rx = -fz, rz = fx;
      const lat = R.cajon * R.lado * W * qb.wr;
      // Se apoya en el firme de los garajes, que sigue la cota y el peralte de la pista y no los del carril (Interlagos, Austin)
      const cx = qb.x + rx * lat, cz = qb.z + rz * lat, firme = (dx, dz) => {
        const q = sample(qb.s + dx, _xB), x = cx + fx * dx + rx * dz, z = cz + fz * dx + rz * dz;
        return q.y + cotaPeralte((x - q.x) * q.rx + (z - q.z) * q.rz, W * arrAt(T.wr, qb.s + dx), arrAt(T.bank, qb.s + dx));
      };
      const del = firme(3, 0), tras = firme(-3, 0), dy = (del - tras) / 6, dl = (firme(0, 1) - firme(0, -1)) / 2;
      mG.set(fx * k, 0, rx * k, cx, dy * k, k, dl * k, (del + tras) / 2 + 0.01, fz * k, 0, rz * k, cz, 0, 0, 0, 1);
      world.pitBoxMarks.setMatrixAt(nb++, mG);
    }
    world.pitBoxMarks.count = nb;
    world.pitBoxMarks.instanceMatrix.needsUpdate = true;
  }
}
/** Huellas que deja cada rueda: goma al bloquear o trompear, tierra en la hierba y grava al volver al asfalto. */
const _mw = new THREE.Vector3();
function trackMarks(p, c, m, k) {
  const W = curW, wr = arrAt(T.wr, p.s), t = p.tn;
  if (p.gnd >= 1) p.gravT = t;
  const kinds = [-1, -1, -1, -1];
  if (p.fxK === "lock" && p.fxTau < 0.7) kinds[p.fxW] = 0;
  if (p.fxK === "spin" && giroTrompo(p).patina) kinds[2] = kinds[3] = 0;
  const Pbox = p.pf >= 0 ? paradaDe(p) : null;
  if (Pbox && ((Pbox.t > -0.65 && Pbox.t < -0.04) || (Pbox.t >= Pbox.T.dura && Pbox.t < Pbox.T.dura + 0.55))) kinds[2] = kinds[3] = 0;
  if (p.gnd > 0 && p.gnd < 1) kinds[2] = kinds[3] = 2;
  if (p.gnd === 0 && p.gravT !== undefined && t - p.gravT < 2.5 && t >= p.gravT) kinds[0] = kinds[1] = kinds[2] = kinds[3] = 1;
  if (p.fxK === "crash" && p.gnd < 0.5) kinds[0] = kinds[1] = kinds[2] = kinds[3] = 0;
  p.mk = p.mk || [null, null, null, null];
  for (let w = 0; w < 4; w++) {
    if (kinds[w] < 0 || (p.fxK === "crash" || p.fxK === "spin" ? p.vDib : c.v) < 2) { p.mk[w] = null; continue; }
    const wd = WHEELS[w];
    _mw.set(wd[0], 0, wd[1]).applyMatrix4(m);
    const dx = _mw.x - p.px, dz = _mw.z - p.pz, h = Math.hypot(p.tx, p.tz) || 1;
    let sN = p.s + (dx * p.tx + dz * p.tz) / h, lN = (p.l0 + dx * p.rx + dz * p.rz) / (W * wr);
    if (p.fxK === "crash") { // lejos de la pista, la perpendicular exacta de donde se va a pintar
      for (let j = 0; j < 5; j++) {
        sample(sN, _cq);
        const ex = _mw.x - _cq.x, ez = _mw.z - _cq.z, ht = Math.hypot(_cq.tx, _cq.tz) || 1;
        sN += clamp((ex * _cq.tx + ez * _cq.tz) / ht, -3, 3) * 0.7; lN = (ex * _cq.rx + ez * _cq.rz) / (W * arrAt(T.wr, sN));
      }
      sample(sN, _cq);
      // si no hay un sitio claro (dentro de una curva cerrada), mejor sin huella
      const l = lN * W * arrAt(T.wr, sN);
      if (Math.hypot(_cq.x + _cq.rx * l - _mw.x, _cq.z + _cq.rz * l - _mw.z) > 0.4) { p.mk[w] = null; continue; }
    }
    const q = p.mk[w];
    if (q && q.kind === kinds[w]) {
      const ds = Math.abs(sN - q.s);
      if (ds < 0.5 * k) continue;
      if (ds < 30 * k) addMark(q.s, q.l, sN, lN + (kinds[w] === 1 ? (Math.random() - 0.5) * 0.04 : 0), kinds[w] === 1 ? 0.55 : 0.3, t, kinds[w]);
    }
    p.mk[w] = { s: sN, l: lN, kind: kinds[w] };
  }
}
let mkW = 0, mkT = -1e9;
function updateMarks(now, W, k) {
  const M = marks;
  if (!M.n || (!M.dirty && Math.abs(W - mkW) < W * 0.02 && now - mkT < 600)) return;
  M.dirty = false; mkW = W; mkT = now;
  const g = world.markMesh.geometry, A = g.attributes.aA.array, Bb = g.attributes.aB.array, C = g.attributes.aC.array, tn = reloj.ahora(sess);
  let j = 0;
  for (let i = 0; i < M.n; i++) {
    const life = MK_LIFE[M.k[i]], f = (tn - M.t[i]) / life;
    if (f >= 1 || f < -0.01) continue;
    sample(M.s0[i], _sa); const la = M.l0[i] * W * arrAt(T.wr, M.s0[i]);
    sample(M.s1[i], _sb); const lb = M.l1[i] * W * arrAt(T.wr, M.s1[i]);
    const cl = MK_COL[M.k[i]];
    A.set([_sa.x + _sa.rx * la, _sa.y, _sa.z + _sa.rz * la, M.w[i] * k], j * 4);
    Bb.set([_sb.x + _sb.rx * lb, _sb.y, _sb.z + _sb.rz * lb, 0], j * 4);
    C.set([cl[0], cl[1], cl[2], cl[3] * (1 - f) * (1 - f)], j * 4);
    j++;
  }
  g.instanceCount = j; DBG.marks = j;
  g.attributes.aA.needsUpdate = g.attributes.aB.needsUpdate = g.attributes.aC.needsUpdate = true;
}
/** Los 16 focos más cerca de lo que se mira, para sus reflejos en el asfalto mojado (de noche o con lluvia en urbanos). */
const focosCerca = new ReflejosCercanos(16), pilotosCerca = new ReflejosCercanos(6);
function updateLampRefl(W, piloto) {
  const acabado = U.uAcabado.value;
  acabado.set(piloto?.residuos ?? 0, 0, 0, 0);
  const reflejar = piloto && q > 0 && !reduced && U.uFlood.value > 0.05 && (world.night || world.lamps.visible);
  const u = U.uLamps.value;
  const wetMax = maxAgua;
  const lampK = T.street && wetMax > 0.03 ? clamp((1 - dayK) * 0.9 + clamp(rainHere / 4, 0, 0.35), 0, 0.45) : 0;
  U.uLampK.value = Math.max(U.uFlood.value, lampK);
  // halo húmedo: con lluvia de noche (o al anochecer) y focos encendidos
  const wetGlow = q >= 2 && !reduced ? clamp(rainHere / 1.2, 0, 1) * sstep(0.3, 0.8, 1 - dayK) * (world.night || world.lamps.visible ? 1 : 0) : 0;
  if (world.halos) world.halos.material.size = 26 * (1 + 0.9 * wetGlow);
  if ((q < 2 || U.uLampK.value < 0.05 || wetMax < 0.03) && wetGlow < 0.01 && !reflejar) { U.uNL.value = 0; shafts.visible = false; return wetMax; } // en calidad baja, sin reflejos de los focos
  const us = Math.max(1, W / W_REAL);
  focosCerca.cantidad = 0;
  if (world.night) for (const t of world.towers) {
    const L = t.sg * (t.lw * W + t.lm + t.z * us);
    const b = t.base;
    focosCerca.incluir(cur.look, b.x + b.rx * L, b.y + t.y * us, b.z + b.rz * L, t.y * us);
  } else for (const l of world.lampPos) focosCerca.incluir(cur.look, l.x, l.y, l.z, 16);
  const nL = focosCerca.cantidad, list = focosCerca.luces;
  // Se aprovecha la selección de focos del asfalto. Una sola dirección media
  // evita saltos al cambiar el foco más próximo y no requiere luces de Three.
  if (reflejar) {
    let suma = 0, lateral = 0, avance = 0;
    for (let j = 0; j < nL; j++) {
      const l = list[j], x = l.x - piloto.px, z = l.z - piloto.pz;
      const peso = pesoFoco(x * x + z * z);
      suma += peso;
      lateral += peso * (x * piloto.sx + z * piloto.sz);
      avance += peso * (x * piloto.fx + z * piloto.fz);
    }
    const divisor = 20 * (0.25 + suma);
    acabado.set(acabado.x, U.uFlood.value * suma / (1 + suma), lateral / divisor, avance / divisor);
  }
  if (q >= 2 && U.uLampK.value >= 0.05 && wetMax >= 0.03) { for (let j = 0; j < nL; j++) u[j].set(list[j].x, list[j].y, list[j].z, 1); U.uNL.value = nL; }
  else U.uNL.value = 0;
  shafts.visible = wetGlow > 0.01;
  if (shafts.visible) {
    const a = shafts.geometry.attributes.aTop, nS = Math.min(SHAFT_N, nL);
    for (let j = 0; j < nS; j++) a.setXYZW(j, list[j].x, list[j].y - 0.3, list[j].z, list[j].valor);
    a.needsUpdate = true; shafts.geometry.instanceCount = nS;
    const su = shafts.material.uniforms;
    su.uK.value = wetGlow * 0.9; su.uTime.value = U.uTime.value;
    su.uWind.value.set(Math.cos(sess.weather.windDir), -Math.sin(sess.weather.windDir));
  }
  return wetMax;
}
/** Los 6 pilotos traseros más cercanos, para su reflejo rojo en el asfalto mojado. */
function updateTailRefl(list, k, wetMax) {
  const u = U.uTails.value;
  if (q < 2 || wetMax < 0.03) { U.uNT.value = 0; return; }
  pilotosCerca.cantidad = 0;
  for (const p of list) {
    if (p.c.loc !== "track" || !(p.tail > 0.15)) continue;
    pilotosCerca.incluir(cur.look, p.px - p.fx * 2.65 * k, p.py + 0.45 * k, p.pz - p.fz * 2.65 * k, p.tail);
  }
  for (let j = 0; j < pilotosCerca.cantidad; j++) {
    const l = pilotosCerca.luces[j];
    u[j].set(l.x, l.y, l.z, l.valor);
  }
  U.uNT.value = pilotosCerca.cantidad;
}
/** Coche de seguridad, banderas de los comisarios y la zona en amarillo sobre la pista. */
const _sa = mkS(), _sb = mkS();
/** El coche de seguridad en este fotograma: dónde está (s absoluta), de dónde salió, si se está metiendo en boxes y si ya no se ve. */
function scVivo() {
  const fl = sess.flag;
  if (fl !== "sc" && fl !== "sc_in") return null;
  const lp = pose.get(sess.leaderId);
  // (sin dar ningún paso desde que se puso la bandera, como en el visor en pausa: delante del líder)
  const c = sess.scCoche ?? (lp && lp.c.loc === "track" ? { s: lp.s + SC_HUECO, fase: "pista" } : null);
  if (!c || !lp) return null;
  const s = prevSc !== null && Math.abs(c.s - prevSc) < 40 ? prevSc + (c.s - prevSc) * opt.alpha() : c.s;
  if (c.fase === "boxes") return { s, s0: s, fin: s + mod(track.pit.exit - s, T.L), entra: false, oculto: false };
  return { s, s0: c.s0, fin: c.fin, ...scEnBoxes(T, track, sess, lp.c, s) };
}
const scPose = { lat: 0, pesoLinea: 0.5 };
/** Punto de la calzada por el que pasa el coche de seguridad en `s`: del hueco tras el último garaje al carril de boxes y a la pista. */
function puntoSc(sc, s, W, o) {
  const R = boxes().o.R, far = clamp((W - 10) / Math.max(1, T.Wov * 0.8 - 10), 0, 1);
  const base = sc.s0 === undefined ? 0 : R.sIni + mod(sc.s0 - R.sIni, T.L) - sc.s0; // a los metros del recorrido
  if (sc.s0 !== undefined && s + base < R.sFin) {
    // (el último garaje dibujado no siempre está en el metro que usa la simulación: se reparte la diferencia hasta la salida)
    const x = (s - sc.s0) / (sc.fin - sc.s0);
    baseBoxes(scPose, x < 1 ? R.dB + x * (R.dSalida - R.dB) : recorridoDe(R, s + base), W, far, o);
    const l = R.cajon * (1 - sstep(0, 18, s - sc.s0)) * R.lado * W * o.wr;
    o.x += o.rx * l; o.z += o.rz * l;
    return;
  }
  if (sc.entra) { baseBoxes(scPose, recorridoDe(R, R.sIni + mod(s - R.sIni + T.L / 2, T.L) - T.L / 2), W, far, o); return; }
  const sd = metroDibujado(scPose, s), l = latAt(scPose, sd, W, far);
  sample(sd, o);
  sitioCoche(T, sd, l, _sit);
  o.x = _sit.x; o.z = _sit.z;
  o.y += cotaPeralte(l * W_REAL / W, W_REAL * arrAt(T.wr, sd), arrAt(T.bank, sd));
}
function drawFlags(now, W, k) {
  const fl = sess.flag, L = T.L, us = Math.max(1, W / W_REAL);
  // tramo con bandera amarilla: con coche de seguridad o VSC, toda la pista; si no, antes del último percance
  let zc = 0, zh = 0, zon = 0, red = fl === "red";
  if (fl === "sc" || fl === "sc_in" || fl === "vsc") { zh = L; zon = 1; }
  else if (!red) {
    let best = null;
    for (const p of pose.values()) if ((p.fxK === "crash" || ((p.fxK === "off" || p.fxK === "spin") && p.fxTau < 9)) && (!best || p.fxTau < best.fxTau)) best = p;
    if (best) { zc = best.s - 110; zh = 170; zon = 1; }
  }
  U.uYel.value.set(mod(zc, L), zh, zon);
  // banderas: amarillas en el tramo, rojas con bandera roja; si no hay nada, guardadas
  const { flags, posts } = world;
  let nf = 0;
  for (const po of posts) {
    const inZone = zon && Math.abs(mod(po.s - zc + L / 2, L) - L / 2) < zh + 60;
    if (!red && !inZone) continue;
    sample(po.s, _sa);
    const h = Math.hypot(_sa.tx, _sa.tz) || 1, tx = _sa.tx / h, tz = _sa.tz / h, lat = po.sg * (po.lw * W + po.lm), rx = _sa.rx * po.sg, rz = _sa.rz * po.sg;
    m4.set(tx * us, 0, rx * us, _sa.x + _sa.rx * lat + rx * 0.4 * us, 0, us, 0, _sa.y + 2.3 * us, tz * us, 0, rz * us, _sa.z + _sa.rz * lat + rz * 0.4 * us, 0, 0, 0, 1);
    if (!reduced) {
      const fase = U.uTime.value * (red ? 5.1 : 4.3) + po.s * 0.13;
      m4.multiply(mL.makeRotationZ(0.32 * Math.sin(fase) + 0.06 * Math.sin(2 * fase)));
    }
    flags.setMatrixAt(nf, m4); flags.setColorAt(nf++, _col.set(red ? 0xe0201a : 0xffd200));
  }
  flags.count = nf; flags.instanceMatrix.needsUpdate = true; if (flags.instanceColor) flags.instanceColor.needsUpdate = true;
  // coche de seguridad: dónde está lo lleva la sesión (sim/cocheSeguridad.ts); con «entra en esta vuelta» (o llevando a
  // la parrilla tras la roja) se mete por el pit-lane (ver `scEnBoxes`)
  const { scCar, scBar } = world;
  const sc = replay ? scRepetido : scVivo();
  const show = !!sc && !sc.oculto;
  if (show) {
    // (con la pista ensanchada los coches se dibujan más grandes: se aleja otro tanto del líder)
    const ss = sc.s + 7 * (k - 1) * (sc.s0 === undefined ? 1 : sstep(0, 400, sc.s - sc.s0));
    puntoSc(sc, ss, W, _sa); puntoSc(sc, ss + 3, W, _sb);
    const x0 = _sa.x, z0 = _sa.z;
    let fx = _sb.x - x0, fy = _sb.y - _sa.y, fz = _sb.z - z0; const fl2 = Math.hypot(fx, fy, fz) || 1; fx /= fl2; fy /= fl2; fz /= fl2;
    const hl = Math.hypot(fx, fz) || 1, rx = -fz / hl, rz = fx / hl;
    // el del .glb, fino de cerca y ligero de lejos (si no ha cargado, el de siempre)
    const g = world.scGlb && (camera.position.distanceToSquared(_ws.set(x0, _sa.y, z0)) < (90 * k) ** 2 ? world.scGlb.hi : world.scGlb.lo);
    if (g && scCar.geometry !== g.car) { scCar.geometry = g.car; scCar.userData.sharedGeo = true; scBar.geometry = g.bar ?? SC_BAR; scBar.userData.sharedGeo = !!g.bar; }
    scCar.matrix.set(fx * k, 0, rx * k, x0, fy * k, k, 0, _sa.y + 0.03 * k, fz * k, 0, rz * k, z0, 0, 0, 0, 1);
    scBar.matrix.copy(scCar.matrix);
    scBar.material.color.setRGB(...(Math.floor(now / 250) % 2 ? [8, 3.5, 0] : [0.3, 0.12, 0]));
  }
  scCar.visible = scBar.visible = show;
  // bandera a cuadros: el comisario, subido al muro del pit-lane en la línea de meta, la agita hasta que acaban todos
  const chk = world.chk, on = sess.chequered && (sess.kind === "RACE" || sess.kind === "SPRINT") && !sess.finished;
  chk.visible = !!on;
  if (on) {
    sample(0, _sa);
    const oM = T.pitInv ? T.SH - 0.08 : 1.0 + (T.pitOff - 0.55 - 1.0) * 0.5;
    const lat = T.PS * (oM * W * arrAt(T.wr, 0) + (T.pitInv ? 0 : apartaMuro(0, oM)));
    chk.position.set(_sa.x + _sa.rx * lat, _sa.y + 0.9 * us, _sa.z + _sa.rz * lat);
    chk.scale.setScalar(us); chk.rotation.y = Math.atan2(-_sa.rz * T.PS, _sa.rx * T.PS) + Math.PI;
    const brazo = chk.getObjectByName("brazo"), fase = U.uTime.value * 5.6;
    brazo.rotation.x = reduced ? 0 : 0.57 * Math.sin(fase);
    brazo.rotation.z = reduced ? 0 : 0.15 * Math.sin(fase * 2 - 0.5);
  }
}
// Niveles de detalle del decorado: cada fotograma se mira qué tramos caen en la vista o en la caja de sombras y, de
// esos, cuáles están lejos (la distancia se divide por lo que ha crecido la maqueta). Solo si algo cambia se rehacen los
// índices: sigue siendo una única llamada de dibujo (y otra para la sombra).
const PROP_FAR = [170, 220, 300, 380]; // metros (a escala real) a partir de los que un tramo va sin detalle, por calidad
const ARBOL_PX = 46, YATE_PX = 50; // píxeles CSS por debajo de los que basta la malla ligera (árbol, eslora)
let hdPend = null; // capa HD en camino (opt.hd)
const ESCALA_ARBOL = { leaf: 1.05, pine: 1.16, palm: 0.72 };
const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4();
let sinSectores = false; // banco.html: dibuja como antes de recortar por sectores, para comparar
/** Lo que ven la cámara y las luces con sombra en este fotograma. */
function vistaActual() {
  _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm);
  const sombras = [];
  for (const l of [sun, sunFar]) if (l.castShadow && l.visible) { l.updateMatrixWorld(); l.target.updateMatrixWorld(); l.shadow.updateMatrices(l); sombras.push(l.shadow.getFrustum()); }
  return { camara: _fr, sombras, posicion: camera.position, pxPorMetro: _boxH / (2 * Math.tan(camera.fov * Math.PI / 360)), aerea: world.cars.geometry === CAR_MIN, clasico: sinSectores };
}
/** Árboles y yates por celdas, y las defensas y vallas de los tramos que de lejos no llegan a verse. */
function sectoresLod(v) {
  const arbolSombra = treeCastShadowNow();
  world.hd?.fotograma(v);
  for (const { sec, arbol } of world.sectores) sec.actualiza({ ...v, sombras: arbol && !arbolSombra ? [] : v.sombras, entero: !arbol });
  // La sombra de un muro o de una valla se pierde cuando un téxel del mapa de sombras mide más que ellos.
  const texel = 2 * sun.shadow.camera.right / sun.shadow.mapSize.x;
  finoSinSombra = lejosDe(1 / texel, TEXEL_FINO, finoSinSombra);
  for (const o of world.finos) {
    o.castShadow = sinSectores || !finoSinSombra;
    if (o.userData.editorLayer !== "vallas") continue;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const e = o.geometry.boundingSphere, px = v.pxPorMetro / Math.max(1, e.center.distanceTo(v.posicion) - e.radius);
    o.userData.lejos = lejosDe(px, VALLA_PX, o.userData.lejos ?? null);
    o.visible = editorLayers.vallas !== false && (sinSectores || !o.userData.lejos);
  }
}
const TEXEL_FINO = 1, VALLA_PX = 0.8; // téxeles de sombra y píxeles CSS por metro por debajo de los que ya no se ven
let finoSinSombra = null;
function propLod(uS, v) {
  const list = world?.propsList || (world?.props ? [world.props] : []);
  if (!list.length) return;
  const far2 = ((DBG.propFar ?? PROP_FAR[q]) * uS) ** 2;
  const fineQ = q >= 2 ? 1 : 0;
  for (const pm of list) {
    if (!pm?.userData?.lod) continue;
    const L = pm.userData.lod, { chunks, state } = L;
    let changed = false;
    for (let c = 0; c < chunks.length; c++) {
      const ch = chunks[c], b = ch.box;
      const st = b.isEmpty() || !(DBG.noCull || _fr.intersectsBox(b) || v.sombras.some((f) => f.intersectsBox(b))) ? 0
        : b.distanceToPoint(camera.position) ** 2 > far2 * (sinSectores ? 1 : state[c] === 1 ? 0.8 : state[c] === 2 ? 1.25 : 1) ? 1 : 2; // entra y sale a distancias distintas
      if (st !== state[c]) { state[c] = st; changed = true; }
    }
    if (L.fine !== fineQ) { L.fine = fineQ; changed = true; }
    if (!changed) continue;
    const idx = pm.geometry.index, a = idx.array;
    let k = 0;
    for (let c = 0; c < chunks.length; c++) {
      if (!state[c]) continue;
      const ch = chunks[c], e = ch.start + ch.n0 + (state[c] === 2 ? ch.n1 + (fineQ ? ch.n2 : 0) : 0);
      for (let i = ch.start; i < e; i++) a[k++] = i;
    }
    pm.geometry.setDrawRange(0, k);
    idx.clearUpdateRanges(); idx.addUpdateRange(0, Math.max(1, k)); idx.needsUpdate = true;
    DBG.props = { verts: L.nv, drawn: k, state: Array.from(state).join("") };
  }
}
let screenPts = [], rainClock = 0;
/** Solo pruebas: coloca los coches como en un fotograma, sin dibujar nada (scripts/reconstruccion/carrera-boxes.mjs). */
DBG.accidenteDe = accidenteDe; DBG.vViva = vViva;
DBG.sitio = (s, l) => { const o = { x: 0, z: 0 }; sitioCoche(T, s, l, o); return o; };
DBG.colocar = (dt) => { const l = updatePoses(dt); placeCars(l, W_REAL); return l; };
// Reutilizar la lista corta de modelos detallados entre fotogramas.
const cercanos = [], volumenCoche = new THREE.Sphere();
function proyectaSombra(vista) {
  for (const f of vista.sombras) if (f.intersectsSphere(volumenCoche)) return true;
  return false;
}
function copiaColor(destino, indice, datos, coche) {
  const offset = coche * 3;
  destino.setXYZ(indice, datos[offset], datos[offset + 1], datos[offset + 2]);
}

function draw3d(dt, now) {
  const list = updatePoses(dt);
  U.uGrada.value.z = replay || reduced ? 0 : animacionGrada(sess.t - ultimaGrada, gradaMeta);
  if (camSnap && camMode !== "circuito") { curW = W_REAL; curVisualW = W_REAL; }
  const W0 = curW;
  const k0Vis = trazadoLejano ? escalaMonoplazaAerea1a1(curVisualW, W_REAL, T.Wov) : carK(W0);
  const far0 = placeCars(list, W0, k0Vis);
  const halfH = updateCamera(dt, now);
  const W = curW;
  const k = trazadoLejano ? escalaMonoplazaAerea1a1(curVisualW, W_REAL, T.Wov) : carK(W);
  const farProc = (W === W0 && k === k0Vis) ? far0 : placeCars(list, W, k);
  const farVis = clamp((curVisualW - 10) / Math.max(1, T.Wov * 0.8 - 10), 0, 1);
  const far = farProc;
  record(list, W);
  U.uW.value = W; U.uS.value = Math.max(1, W / W_REAL);
  world.updateSausages?.(W);
  U.uDetail.value = clamp((T.Wov * 0.8 - curVisualW) / Math.max(1, T.Wov * 0.8 - W_REAL), 0, 1);
  updateWet(now); updateCloud(dt, now); updateLight(dt, now);
  if (!isPaused()) U.uTime.value = (U.uTime.value + dt * (replay ? replay.speed : 1)) % 1000;
  // la luz trasera va por coche en aTail (recarga ERS vs lluvia); uLight queda en 0 para no pisarla
  U.uLight.value = 0;
  const rainPulse = Math.floor(now / 340) % 2 ? 1.0 : 0.42;
  const hasErs = !sess.era || sess.era.ers > 0;
  const NC = sess.cars.length;
  const { cars, wheels, blobs, spray, discs } = world;
  // malla fina solo de cerca y con calidad alta; de muy lejos (vista general), la mínima con las ruedas dentro
  const tiny = far > (cars.geometry === CAR_MIN ? 0.6 : 0.7);
  if ((cars.geometry === CAR_MIN) !== tiny) {
    cars.geometry = tiny ? CAR_MIN : carLoCur; wheels.visible = !tiny;
    const tr = world.trees;
    if (tr) {
      tr.geometry = tiny ? tr.userData.far : tr.userData.near; // los árboles, igual
      if (tr.userData.aerialCount !== undefined) tr.count = tiny ? tr.userData.aerialCount : tr.userData.fullCount;
    }
    for (const b of world.brakeBoards || []) b.visible = !tiny;
  }
  const fine = q >= 2 && far < 0.5, { carsHi, wheelsHi } = world;
  const isOnboardMode = (camMode === "abordo" || camMode === "piloto") && !replay;
  reflejos[0].visible = reflejos[1].visible = false;
  const fcDash = isOnboardMode ? followCar() : null;
  const rangoVolante2 = fcDash ? (alcanceCabina(q, true) * k) ** 2 : 35 ** 2;
  const rangoTorso2 = fcDash ? (alcanceCabina(q, false) * k) ** 2 : 65 ** 2;
  const fcMain = camFocusCar ?? followCar();
  const vista = DBG.noLod ? null : vistaActual();
  // El coche puede quedar fuera de plano y seguir proyectando sombra o dejando spray a la vista.
  volumenCoche.radius = 3.8 * k;
  for (const p of list) {
    volumenCoche.center.set(p.px, p.py + (p.yUp || 0) + 0.6 * k, p.pz);
    p.enPlano = !vista || DBG.noCull || vista.camara.intersectsSphere(volumenCoche);
    p.dibujarChasis = p.enPlano || proyectaSombra(vista);
  }
  let nTirantes = 0;
  const hiCap = isOnboardMode ? 4 : 5;
  cercanos.length = 0;
  if (fine) {
    for (const p of list) {
      if (!p.enPlano) continue;
      // La cámara de TV puede seguir una batalla distinta a la selección del jugador.
      const d2 = p.c === fcMain ? -2 : p === rivalEnPlano ? -1 : camera.position.distanceToSquared(_ws.set(p.px, p.py, p.pz));
      if (d2 >= 65 * 65) continue;
      let j = cercanos.length;
      while (j > 0 && cercanos[j - 1].distanciaCam > d2) j--;
      if (j === hiCap) continue;
      for (let h = Math.min(cercanos.length, hiCap - 1); h > j; h--) cercanos[h] = cercanos[h - 1];
      p.distanciaCam = d2;
      cercanos[j] = p;
    }
  }
  const nH = cercanos.length;
  const dr = W * 0.6 * far;
  const sombras = world.contactosBoxes;
  const posesSombra = sombras.geometry.attributes.aPose;
  sombras.count = 0;
  const sombraHerramienta = (matriz, tipo, altura = 0) => {
    sombras.setMatrixAt(sombras.count, matriz);
    posesSombra.setXYZW(sombras.count++, tipo, altura, 0, 0);
  };
  for (const a of world.alasSueltas) a.m.count = 0;
  let i = 0, nLo = 0, nSt = 0, nTo = 0, ns = 0, nS = 0, nC = 0, nGun = 0, nTr = 0, nGar = 0, nJ = 0, nL = 0, nG = 0, nB = 0, nF = 0;
  const { fists } = world, podium = sess.chequered ? sess.cars.filter((o) => o.loc === "fin" && isFinite(o.finishT)).sort((a, b) => a.finishT - b.finishT).slice(0, 3).map((o) => o.id) : [];
  cs.d = cs.m = cs.c = cs.b = 0;
  const { crewS, crewC, crewGuns, pitTrolleys, garageRigs, garageScreens, jacks, loose, gant, glit, blank } = world;
  dashMesh.visible = seriMesh.visible = false;
  world.cuerpo.count = 0;
  mirrorL.visible = false;
  mirrorR.visible = false;
  U.uOnboard.value = isOnboardMode && !!fcDash ? 1 : 0;
  U.uOjos.value = camMode === "piloto" ? U.uOnboard.value : 0;
  const seguido = fcDash ? pose.get(fcDash.id) : null;
  const cargaAire = seguido && !reduced && !seguido.enBoxes ? cargaAero(seguido.vDib) : 0;
  const faseAire = U.uTime.value * 2 * Math.PI;
  const vibracionAire = cargaAire * (0.65 * Math.sin(7.3 * faseAire) + 0.35 * Math.sin(11.1 * faseAire));
  const golpe = seguido && !reduced && seguido.fxK === "crash" ? latigazo(traGolpe(seguido)) : 0;
  U.uFlexion.value.set(cargaAire, vibracionAire, golpe, golpe * (seguido?.fxSide || 0));
  U.uHeadYaw.value = isOnboardMode && !!fcDash ? clamp(-obLookLat * 0.09, -0.26, 0.26) : 0;
  for (const p of list) {
    const c = p.c;
    const vCar = p.vDib ?? 0;
    const onTrack = replay ? (p.enPista ?? (p.enBoxes ? 0 : 1)) : (enPistaVisual(c) ? 1 : 0);
    const wingDmg = replay ? (p.wing ?? 0) : c.wing;
    // base del coche: delante, lado y arriba, con cabeceo al frenar o acelerar y balanceo en curva
    let fx = p.fx, fy = p.fy, fz = p.fz, rx = p.sx, ry = 0, rz = p.sz;
    if (p.yaw) { // trompo, salida o accidente: el coche gira sobre sí mismo
      const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), nfx = fx * cy + rx * sy, nfz = fz * cy + rz * sy;
      rx = rx * cy - fx * sy; rz = rz * cy - fz * sy; fx = nfx; fz = nfz;
    }
    // parada: tp, segundos desde que se detiene; la coreografía entera está en map3d/parada.ts
    const P = paradaDe(p), tp = P ? P.t : -99;
    const lift = P ? enGatos(P.T, tp) : 0;
    // de muy lejos no se distinguen: no se dibujan
    const crewOn = P && tp > T_SALEN && tp < P.T.dura + T_VUELVEN && !crewLejos(p, k);
    let ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
    const bx = rx, bz = rz;
    // Con la rueda deshinchada cae esa esquina del chasis. Los gatos lo nivelan y la rueda nueva sale sana.
    const pinchada = p.pinchada >= 0 && P && tp >= P.T.ruedas[p.pinchada][1] ? -1 : p.pinchada;
    // coche accidentado: lo que se le ha roto hasta ahora
    const acc = p.fxK === "crash" ? accidenteDe(c) : null, dano = acc?.dano ?? null;
    const roto = (x) => (x && p.fxTau >= x.t ? x.grado : 0);
    let sinDel = 0, sinLado = 0;
    if (dano) for (let w = 0; w < 4; w++) if (roto(dano.ruedas[w]) === 2) { sinDel += w < 2 ? 1 : -1; sinLado += w & 1 ? -1 : 1; }
    const caida = pinchada >= 0 ? 1 - lift : 0;
    const cojeo = caida > 0 && vCar > 2 ? Math.sin(p.spin) * 0.014 * caida : 0;
    const cabeceo = (pinchada < 2 ? -1 : 1) * 0.013 * caida, balanceo = (pinchada & 1 ? -1 : 1) * 0.046 * caida + cojeo;
    // La suspensión absorbe parte del desnivel. Solo el chasis cabecea y balancea con la carga.
    // El buje sigue el suelo sin retardo. Solo se filtra la respuesta de la masa suspendida.
    let del = Math.abs(p.apoyoDel), tras = Math.abs(p.apoyoTras);
    let apoyo = p.apoyoDel + p.apoyoTras;
    if (!reduced && !replay && !p.enBoxes && (del || tras || p.muelles)) {
      const ms = p.muelles ??= new Float32Array(8);
      const derD = muelle(ms, 0, Math.max(0, p.apoyoDel), p.simDt);
      const izqD = muelle(ms, 1, Math.max(0, -p.apoyoDel), p.simDt);
      const derT = muelle(ms, 2, Math.max(0, p.apoyoTras), p.simDt);
      const izqT = muelle(ms, 3, Math.max(0, -p.apoyoTras), p.simDt);
      del = derD + izqD; tras = derT + izqT;
      apoyo = derD - izqD + derT - izqT;
    } else if (p.enBoxes && !replay && p.muelles) p.muelles.fill(0);
    const respuesta = reduced ? 0 : 1;
    const subida = (del + tras) * 0.16 * respuesta;
    const th = clamp(p.acc / 55, -1, .4) * .012 + cabeceo + (del - tras) * 0.08 * respuesta + (p.impactPitch || 0) - 0.02 * clamp(sinDel, -1, 1);
    const inclinacion = p.roll * .016 + balanceo + 0.055 * clamp(sinLado, -1, 1) + (p.impactRoll || 0) - apoyo * 0.13 * respuesta;
    const bAng = inclinacion - (p.bank || 0) * (1 - p.gar);
    const cb = Math.cos(bAng), sb = Math.sin(bAng);
    const f2x = fx + ux * th, f2y = fy + uy * th, f2z = fz + uz * th;
    const u2x = ux * cb + rx * sb - fx * th, u2y = uy * cb + ry * sb - fy * th, u2z = uz * cb + rz * sb - fz * th;
    const r2x = rx * cb - ux * sb, r2y = ry * cb - uy * sb, r2z = rz * cb - uz * sb;
    rx = r2x; ry = r2y; rz = r2z;
    m4.set(f2x * k, u2x * k, rx * k, p.px,
      f2y * k, u2y * k, ry * k, p.py + (0.03 + (p.salto || 0) + subida - 0.035 * caida + 0.09 * lift + (p.gar >= 0.999 ? 0.08 : 0)) * k + (p.yUp || 0),
      f2z * k, u2z * k, rz * k, p.pz,
      0, 0, 0, 1);
    const d2Cam = camera.position.distanceToSquared(_ws.set(p.px, p.py, p.pz));
    const hi = cercanos.indexOf(p);
    const lo = hi < 0 && p.dibujarChasis ? nLo++ : -1;
    const colC = _col.set(c.team.color);
    if (hi >= 0) { carsHi.setMatrixAt(hi, m4); carsHi.setColorAt(hi, colC); }
    else if (lo >= 0) { cars.setMatrixAt(lo, m4); cars.setColorAt(lo, colC); }
    const giroObjetivo = giroDireccion(p.kap, p.deriva ?? 0, p.dDeriva ?? 0);
    // Las manos y las ruedas delanteras comparten el ángulo incluso al cambiar de cámara.
    const steer = p.direccion = replay || p.direccion === undefined ? giroObjetivo
      : p.direccion + (giroObjetivo - p.direccion) * (1 - Math.exp(-Math.max(0, p.simDt) / 0.085));
    const brkT = onTrack ? clamp((-p.acc - 10) / 26, 0, 1) : 0;
    p.brk = p.brk === undefined ? brkT : p.brk + (brkT - p.brk) * (1 - Math.exp(-dt / 0.18));
    _col.set(COMPOUND[compuestoActual(c)] || "#888888");
    const spd01 = clamp(vCar / 85, 0, 1);
    const desgasteMax = desgasteMaxCoche(c);
    const i3 = Math.min(T.n - 1, Math.floor(mod(p.s, T.L) / T.ds)), miL = track.msOfPoint[i3];
    const desvio = p.rp ? p.rp.l - T.line[i3] : p.lat;
    const wet = onTrack ? aguaBajoCoche(sess.water[miL], sess.waterOff[miL], desvio) : 0;
    p.aguaRueda = wet;
    if (!replay) {
      if (p.juegoGoma !== c.tyres) { p.juegoGoma = c.tyres; p.barro = 0; }
      p.barro = suciedad(p.barro || 0, p.gnd, wet, vCar, p.simDt);
    }
    // Se separan el calor residual y la presión instantánea sobre la rueda.
    const calor = replay ? p.brk : (p.calor = calorDisco(p.calor ?? 0, brkT, vCar, wet, p.simDt));
    const brkBoost = 1 + 0.35 * (1 - dayK);
    for (let w = 0; p.dibujarChasis && w < 4; w++) {
      const wd = WHEELS[w];
      // Cada neumático conserva el contacto aunque se mueva la carrocería.
      const brkGlow = (w < 2 ? calor : calor * 0.72) * brkBoost;
      const eje = wd[2] ? c.tyres?.F : c.tyres?.R;
      const carga = (1 - lift) * cargaRueda(wd[2] ? p.brk : p.brk * 0.55, p.roll, wd[1], spd01);
      const goma = estadoGoma(carga, eje?.grain ?? 0, p.barro || 0);
      const radio = w === pinchada ? 0.24 : 0.36 - 0.009 * carga;
      const desgaste = w === pinchada ? -1 : clamp(eje?.wear ?? 0, 0, 1);
      const buje = radio + 0.035 * caida + recorridoBuje(wd[0], wd[1], wd[2] ? p.apoyoDel : p.apoyoTras, subida, th, inclinacion);
      const giro = w === 0 ? p.spinD : w === 1 ? p.spinI : p.spin;
      const velocidadRueda = p.fxK === "lock" && p.fxTau < 0.7 && p.fxW === w ? -1 : spd01;
      const rueda = dano ? roto(dano.ruedas[w]) : 0, haciaFuera = Math.sign(wd[1]);
      mL.makeRotationY((wd[2] ? steer : 0) + (rueda === 1 ? haciaFuera * (wd[2] ? 0.55 : -0.3) : 0));
      if (rueda === 1) mL.multiply(mS.makeRotationX(haciaFuera * 0.3)); // suspensión rota: la rueda queda torcida
      mL.multiply(mS.makeRotationZ(-giro)).scale(_ws.set(1, 1, wd[3])).setPosition(wd[0], buje, wd[1]);
      if (rueda === 2 || (tp > 0 && P && !ruedaEn(P.T, w, tp, 1).puesta)) mW.makeScale(0, 0, 0); else mW.multiplyMatrices(m4, mL);
      if (hi >= 0) {
        wheelsHi.setMatrixAt(hi * 4 + w, mW); wheelsHi.setColorAt(hi * 4 + w, _col);
        world.brakeH.array[hi * 4 + w] = brkGlow;
        world.wheelFxH.setXYZW(hi * 4 + w, velocidadRueda, desgaste, aroEquipo(c.team), goma);
      } else {
        wheels.setMatrixAt(lo * 4 + w, mW); wheels.setColorAt(lo * 4 + w, _col);
        world.brakeL.array[lo * 4 + w] = brkGlow;
        world.wheelFxL.setXYZW(lo * 4 + w, velocidadRueda, desgaste, aroEquipo(c.team), goma);
      }
      if (fcDash && hi >= 0 && d2Cam < 24 ** 2 && !p.enBoxes && w !== pinchada && rueda !== 2) {
        const lado = Math.sign(wd[1]);
        // Dos triángulos articulados en el coche seguido. Un tirante en los rivales.
        const brazos = c === fcDash && q > 0 ? 4 : 1;
        for (let brazo = 0; brazo < brazos; brazo++) {
          const alto = brazo < 2;
          const anclaje = brazos === 1 ? wd[0] * 0.91 : wd[0] + (brazo % 2 ? 0.21 : -0.31);
          _bA.set(anclaje, alto ? 0.49 : 0.23, 0.21 * lado);
          _bB.set(wd[0], buje + (alto ? 0.075 : -0.085), 0.65 * lado);
          _bD.subVectors(_bB, _bA);
          const largo = _bD.length();
          _bQ.setFromUnitVectors(_up, _bD.divideScalar(largo));
          mL.compose(_bA.lerp(_bB, 0.5), _bQ, _ws.set(1, largo, 1));
          world.tirantes.setMatrixAt(nTirantes++, mW.multiplyMatrices(m4, mL));
        }
      }
      if (p.gar >= 0.999) { blank.setMatrixAt(nB, mW); blank.setColorAt(nB++, _c3.set(c.team.color)); } // en el garaje, con las mantas puestas
    }
    if (crewOn) {
      const pb = boxes(), R = pb.o.R, dC = pb.cajon(c.team.id), q = puntoDe(R, dC, W, _xA), u1 = puntoDe(R, dC + 2.5, W, _xB), v1 = puntoDe(R, dC - 2.5, W, _xC);
      const bh = Math.hypot(u1.x - v1.x, u1.z - v1.z) || 1, bLat = R.cajon * R.lado * W * q.wr;
      const bfx = (u1.x - v1.x) / bh, bfz = (u1.z - v1.z) / bh, brx = -bfz, brz = bfx, bWr = q.wr;
      const bx0 = q.x + brx * bLat, by0 = q.y + 0.02, bz0 = q.z + brz * bLat;
      mG.set(bfx * k, 0, brx * k, bx0, 0, k, 0, by0, bfz * k, 0, brz * k, bz0, 0, 0, 0, 1);
      const eqCrew = equipacionDe(c.team.id, c.team.color, c.team.librea?.color2, c.team.nombre);
      const tc = _col.set(eqCrew.mono.base);
      const gs = T.pitInv ? -T.PS : T.PS;
      const gz = (gs * (0.83 * W * bWr + 3.2)) / k;
      _c3.set(eqCrew.mono.acento);
      const c2 = [_c3.r, _c3.g, _c3.b]; // acento del mono de boxes del equipo
      const lado = Math.sign(gs), T2 = P.T;
      let puesto = 0;
      const pon = (m) => {
        if (nS >= NC * 20) return;
        const idx = nS++;
        mL.makeRotationY(m.giro).setPosition(m.x, 0, m.z); mW.multiplyMatrices(mG, mL);
        crewS.setMatrixAt(idx, mS.copy(mW).scale(tallaMecanico(c.id, puesto++))); crewS.setColorAt(idx, tc);
        crewS.geometry.attributes.aCrew2?.array.set(c2, idx * 3);
        crewS.geometry.attributes.aPose?.array.set(poseDeMecanico(m), idx * 4);
        if (m.rol === "pistola" && m.agachado && nGun < NC * 4) {
          // La boquilla acompaña al buje y sube con las manos al incorporarse.
          const altura = 0.36 + 0.09 * lift + 0.48 * (1 - m.flexion);
          sombraHerramienta(mW, -1, altura);
          mL.setPosition(m.x - 0.13 * Math.cos(m.giro), altura - 0.66, m.z + 0.13 * Math.sin(m.giro));
          mW.multiplyMatrices(mG, mL);
          crewGuns.setMatrixAt(nGun++, mW);
          // Soplo sutil de aire comprimido de la pistola neumática al aflojar o apretar la tuerca
          if (m.accion > 0.5 && p.simDt > 0 && Math.random() < p.simDt * 18) {
            _e.set(m.x + Math.cos(m.giro) * 0.62, altura, m.z - Math.sin(m.giro) * 0.62).applyMatrix4(mG);
            emit(_e.x, _e.y, _e.z, (Math.random() - 0.5) * 0.6, 0.65 + Math.random() * 0.5, (Math.random() - 0.5) * 0.6, 0.14 * k, 0.55 * k, 0.35, 0.92, 0.94, 0.97, 0.32, 0.35);
          }
        }
      };
      const { otro, espera } = P;
      if (!otro) for (const m of mecanicos(T2, tp, lado, gz, espera, P.estaban)) pon(m);
      // gatos articulados: la palanca baja al levantar el coche y el delantero gira al apartarse (swivel jack)
      if (tp > -0.25 && tp < T2.dura + 0.25) {
        const eg = estadoGato(T2, tp, lado);
        // gato delantero
        mL.makeRotationY(eg.giroDel).setPosition(3.0, 0, lado * 2.1 * eg.retiroDel);
        sombraHerramienta(mW.multiplyMatrices(mG, mL), -2);
        mW.multiply(mS.makeRotationZ(-eg.palanca * 0.3));
        jacks.setMatrixAt(nJ, mW); jacks.setColorAt(nJ++, tc);
        // gato trasero
        if (tp > -0.1) {
          mL.makeRotationY(Math.PI).setPosition(-2.7, 0, 0);
          sombraHerramienta(mW.multiplyMatrices(mG, mL), -2);
          mW.multiply(mS.makeRotationZ(-eg.palanca * 0.28));
          jacks.setMatrixAt(nJ, mW); jacks.setColorAt(nJ++, tc);
        }
      }
      if (!otro) WHEELS.forEach((wd, i) => {
        const r = ruedaEn(T2, i, tp, lado, gz, espera, P.estaban);
        const pinta = (a, yy, cmp) => { if (!a) return; mL.makeScale(1, 1, wd[3]).setPosition(a[0], yy, a[1]); mW.multiplyMatrices(mG, mL); loose.setMatrixAt(nL, mW); loose.setColorAt(nL++, _c3.set(COMPOUND[cmp] || "#888888")); };
        pinta(r.vieja, r.yVieja, p.oldC); pinta(r.nueva, r.yNueva, p.newC);
      });
      if (!otro) {
        mL.makeScale(1, 1, gs).setPosition(2.7, 0, 0); mW.multiplyMatrices(mG, mL); gant.setMatrixAt(nG, mW);
        mL.makeTranslation(2.7, 0, 0); mW.multiplyMatrices(mG, mL); glit.setMatrixAt(nG, mW);
        const luz = semaforo(T2, tp);
        glit.setColorAt(nG++, _c3.setRGB(luz === "rojo" ? 1 : 0, luz === "ambar" ? 1 : 0, luz === "verde" ? 1 : 0));
        // En doble parada (espera === true), carrito con el segundo juego de neumáticos listo junto al garaje
        if (espera && pitTrolleys && nTr < NC) {
          mL.makeRotationY(lado > 0 ? Math.PI : 0).setPosition(-1.2, 0, lado * 2.55);
          mW.multiplyMatrices(mG, mL);
          pitTrolleys.setMatrixAt(nTr, mW);
          pitTrolleys.setColorAt(nTr++, tc);
        }
      }
      // Humo sutil de patinaje al salir de los gatos y marcas de goma en el cajón
      if (tp >= T2.dura && tp < T2.dura + 0.55 && p.simDt > 0 && Math.random() < p.simDt * 14) {
        for (const wz of [0.82, -0.82]) {
          _e.set(-1.7, 0.14, wz).applyMatrix4(m4);
          emit(_e.x, _e.y, _e.z, -fx * 1.4 + (Math.random() - 0.5) * 0.6, 0.35 + Math.random() * 0.4, -fz * 1.4 + (Math.random() - 0.5) * 0.6, 0.22 * k, 1.15 * k, 0.65, 0.85, 0.87, 0.9, 0.34, 0.3);
        }
      }
    }
    // Salida insegura del box: humo de frenazo brusco visible en 3D
    if (c.unsafeReleaseT !== undefined && sess.t - c.unsafeReleaseT >= 0 && sess.t - c.unsafeReleaseT < 0.7 && p.simDt > 0 && Math.random() < p.simDt * 20) {
      for (const wz of [0.83, -0.83]) {
        _e.set(1.8, 0.16, wz).applyMatrix4(m4);
        emit(_e.x, _e.y, _e.z, -fx * 1.2 + (Math.random() - 0.5) * 0.7, 0.4 + Math.random() * 0.45, -fz * 1.2 + (Math.random() - 0.5) * 0.7, 0.25 * k, 1.25 * k, 0.7, 0.88, 0.9, 0.93, 0.42, 0.35);
      }
    }
    // Spray suave en el pit-lane mojado (a velocidad de boxes)
    if (p.enBoxes && p.gar < 0.1 && (p.vDib ?? 0) > 4 && p.simDt > 0 && (rainHere > 0.12 || (sess.water?.[0] ?? 0) > 0.08) && Math.random() < p.simDt * 12) {
      const wz = Math.random() < 0.5 ? 0.82 : -0.82;
      _e.set(-1.95, 0.18, wz).applyMatrix4(m4);
      emit(_e.x, _e.y, _e.z, -fx * 1.6, 0.25 + Math.random() * 0.3, -fz * 1.6, 0.18 * k, 0.85 * k, 0.45, 0.82, 0.86, 0.92, 0.22, 0.2);
    }
    if (p.b?.empuja >= 0 && p.gar < 0.999 && !crewLejos(p, k)) {
      // de vuelta en el garaje: cuatro empujadores inclinados + guía delantero caminando al paso del coche
      const lado = boxes().o.R.lado, eqCrew = equipacionDe(c.team.id, c.team.color, c.team.librea?.color2, c.team.nombre);
      const tc = _col.set(eqCrew.mono.base);
      _c3.set(eqCrew.mono.acento);
      const c2 = [_c3.r, _c3.g, _c3.b];
      let puesto = 0;
      for (const m of empujadores(p.b.empuja, T_ESPERA, lado, p.gar > 0, p.b.metrosRamal)) {
        if (nS >= NC * 20) break;
        const idx = nS++;
        mL.makeRotationY(m.giro).setPosition(m.x, 0, m.z); mW.multiplyMatrices(m4, mL);
        crewS.setMatrixAt(idx, mS.copy(mW).scale(tallaMecanico(c.id, puesto++))); crewS.setColorAt(idx, tc);
        crewS.geometry.attributes.aCrew2?.array.set(c2, idx * 3);
        crewS.geometry.attributes.aPose?.array.set(poseDeMecanico(m), idx * 4);
      }
    } else if (p.gar >= 0.999 && !crewLejos(p, k)) {
      // Interior vivo del garaje: caballetes, sopladores de pontones/frenos, pantalla de telemetría y mecánicos trabajando
      const tc = _col.set(c.team.color);
      mG.set(f2x * k, u2x * k, rx * k, p.px, f2y * k, u2y * k, ry * k, p.py + 0.01 * k, f2z * k, u2z * k, rz * k, p.pz, 0, 0, 0, 1);
      if (garageRigs && nGar < NC) {
        garageRigs.setMatrixAt(nGar, mG); garageRigs.setColorAt(nGar, tc);
        if (garageScreens) garageScreens.setMatrixAt(nGar, mG);
        nGar++;
      }
      const lado = boxes().o.R.lado, ci2 = world.carIdx.get(c.id) * 3, c2 = world.c2src.subarray(ci2, ci2 + 3);
      const completo = c.player || d2Cam < 65 * 65;
      let puesto = 0;
      for (const m of mecanicosGaraje(now * 0.001, lado, c.id, completo)) {
        if (nS >= NC * 20) break;
        const idx = nS++;
        mL.makeRotationY(m.giro).setPosition(m.x, 0, m.z); mW.multiplyMatrices(mG, mL);
        crewS.setMatrixAt(idx, mS.copy(mW).scale(tallaMecanico(c.id, puesto++))); crewS.setColorAt(idx, tc);
        crewS.geometry.attributes.aCrew2?.array.set(c2, idx * 3);
        crewS.geometry.attributes.aPose?.array.set(poseDeMecanico(m), idx * 4);
      }
    }
    if (p.fxK && p.simDt > 0) emitFx(p, c, m4, k, fx, fz);
    if (q > 0 && !reduced && onTrack && !p.enBoxes && p.simDt > 0) {
      if (!p.fxK && p.gnd > 0.25 && vCar > 12) {
        const rateG = Math.min(28, 10 + p.gnd * vCar * 0.45) * p.simDt;
        const nnG = Math.min(2, Math.floor(rateG) + (Math.random() < rateG % 1 ? 1 : 0));
        for (let j = 0; j < nnG; j++) {
          const wzG = j % 2 ? 0.82 : -0.82;
          _e.set(-1.75, 0.12, wzG).applyMatrix4(m4);
          emit(_e.x, _e.y, _e.z, -fx * 1.8 + (Math.random() - 0.5) * 0.9, 0.35 + Math.random() * 0.45, -fz * 1.8 + (Math.random() - 0.5) * 0.9, 0.24 * k, 1.35 * k, 0.72, 0.66, 0.58, 0.44, Math.min(0.42, 0.16 + p.gnd * 0.22), 0.35);
        }
      }
      const apoyoTot = Math.abs(p.apoyoDel || 0) + Math.abs(p.apoyoTras || 0);
      if (k < 1.15 && apoyoTot > 0.045 && vCar > 30 && Math.random() < p.simDt * 10) {
        const sideK = (p.kap || 0) >= 0 ? -0.82 : 0.82;
        _e.set(-1.65, 0.10, sideK).applyMatrix4(m4);
        emit(_e.x, _e.y, _e.z, -fx * 1.5 + (Math.random() - 0.5) * 0.5, 0.22 + Math.random() * 0.25, -fz * 1.5 + (Math.random() - 0.5) * 0.5, 0.16 * k, 0.78 * k, 0.40, 0.72, 0.66, 0.56, 0.20, 0.25);
      }
    }
    if (pinchada >= 0 && onTrack && !p.enBoxes && p.simDt > 0 && vCar > 4) {
      // humo gris oscuro de goma deshilachada en la rueda pinchada para distinguirlo también desde lejos
      const wd = WHEELS[pinchada], xP = 22 * p.simDt, nnP = Math.min(4, Math.floor(xP) + (Math.random() < xP % 1 ? 1 : 0));
      for (let j = 0; j < nnP; j++) {
        _e.set(wd[0], 0.14, wd[1]).applyMatrix4(m4);
        emit(_e.x, _e.y, _e.z, -fx * 1.5 + (Math.random() - 0.5) * 0.9, 0.45 + Math.random() * 0.65, -fz * 1.5 + (Math.random() - 0.5) * 0.9, 0.35 * k, 1.9 * k, 1.15, 0.32, 0.33, 0.36, 0.48, 0.4);
      }
    }
    if (!replay) trackMarks(p, c, m4, k);
    const fondo = p.fondo > 0 ? chispasFondo(p.fondo, vCar, p.kap) : 0;
    if (onTrack && !p.enBoxes && p.simDt > 0 && ((q > 0 && vCar > 62) || fondo > 0)) {
      // más en las rectas rápidas y donde toca abajo; menos con la pista mojada (el agua las apaga)
      const i2 = Math.min(T.n - 1, Math.floor(mod(p.s, T.L) / T.ds)), wetK = 1 - Math.min(1, (sess.water[track.msOfPoint[i2]] || 0) * 2);
      // el reglaje: un coche bajo toca más el suelo (el doble con dos pasos por debajo de 0) y uno alto, casi nada
      const ride = c.setup ? clamp(1 - 0.45 * c.setup.r, 0.2, 2) : 1;
      const patin = q > 0 && vCar > 62 ? (sstep(62, 88, vCar) * 18 + Math.min(60, T.dip[i2] * 9000)) * ride : 0;
      const rate = (patin + fondo * (q > 0 ? 1 : 0.5)) * wetK, x = rate * p.simDt;
      // En una pantalla pequeña se distingue mejor la estela del fondo con chispas algo más anchas.
      const tam = k * (1 + Math.min(0.4, fondo / 120));
      const nn = Math.min(10, Math.floor(x) + (Math.random() < x % 1 ? 1 : 0));
      for (let j = 0; j < nn; j++) {
        _mw.set(-0.9 - Math.random() * 1.1, 0.03, (Math.random() - 0.5) * 0.8).applyMatrix4(m4);
        const sp = vCar * (0.45 + Math.random() * 0.25);
        emitSpark(_mw.x, _mw.y, _mw.z, fx * sp + (Math.random() - 0.5) * 6, 1 + Math.random() * 3, fz * sp + (Math.random() - 0.5) * 6, (0.05 + Math.random() * 0.05) * tam, 0.15 + Math.random() * 0.25);
      }
    }
    if (p.fxK === "crash") {
      // la escena usa la misma matriz de trabajo: sin guardarla, el dorsal salía volando con el último trozo
      _pM.copy(m4); crashScene(p, c, k, W); m4.copy(_pM);
    }
    if (acc?.piezas.length && k < 1.15) nL = pintaPiezas(acc, p.fxTau, c, nL);
    if (p.cool >= 0 && p.cool < 45 && !p.gar && nF < 3 && podium.includes(c.id)) { fists.setMatrixAt(nF, m4); fists.setColorAt(nF++, _c3.set(c.team.color)); }
    // sombra de contacto pegada al suelo (sin cabeceo ni balanceo); si la grúa lo levanta, se encoge
    const shS = p.yUp ? Math.max(0.2, 1 - p.yUp / (5 * k)) : 1;
    mL.set(fx * k * shS, ux * k, bx * k * shS, p.px,
      fy * k * shS, uy * k, Math.tan(p.bank || 0) * k * shS, p.py + 0.04 * k,
      fz * k * shS, uz * k, bz * k * shS, p.pz,
      0, 0, 0, 1);
    blobs.setMatrixAt(i, mL);
    world.decals.setMatrixAt(i, m4);
    const ci = world.carIdx.get(c.id);
    world.cell.array[i] = ci;
    // daños: el alerón tocado se ve descolgado; en un cambio de morro se quita mientras trabajan
    const nose = P && sinMorro(P.T, tp);
    if (!(wingDmg > 0.004)) p.ladoAla = undefined;
    const danoAla = clamp(wingDmg / 0.025, 0, 1) * (wingDmg > 0.004 ? 1 : 0), morroRoto = dano ? roto(dano.morro) : 0;
    const cuelga = morroRoto === 1 ? Math.max(danoAla, dano.morro.cuanto) : danoAla, ladoRoto = morroRoto === 1 ? dano.morro.lado : p.ladoAla ??= p.fxSide || 1;
    const dmgVal = nose || morroRoto === 2 ? -1 : cuelga > 0 && ladoRoto < 0 ? 1 + cuelga : cuelga;
    const alaMovil = dano && roto(dano.alaTrasera) ? -1 : 0; // -1: sin alerón trasero
    // alerón móvil: en 2026 (aero activa) abre en Modo X en rectas secas y cierra en Modo Z en curvas/lluvia; en 2011-2025, con DRS
    const drsT = onTrack && (sess.era.activeAero ? !!c.xMode : !!c.drs) ? 1 : 0;
    p.drs = p.drs === undefined || dt <= 0 ? drsT : p.drs + (drsT - p.drs) * (1 - Math.exp(-dt / 0.08));
    // luz trasera: parpadeo rápido de recarga ERS (~4,5 Hz) distinto de la luz de lluvia (~1,5 Hz con base fija)
    const wetL = onTrack ? Math.max(sess.water[miL] || 0, sess.waterOff[miL] || 0) : 0;
    const lluviaCoche = lluviaMapa > 0 ? lluviaEn(p.px, p.pz) : 0;
    const wetRain = lluviaCoche > 0.25 || wetL > 0.06;
    const ersHarvest = hasErs && onTrack && vCar > 25 && (c.ers === 0 || (c.soc < 3.85 && p.acc < -15));
    const ersFast = Math.floor((now + c.id * 73) / 110) % 2 ? 1.25 : 0.04;
    const tailVal = ersHarvest && wetRain ? (ersFast > 0.5 ? 1.3 : 0.36)
      : ersHarvest ? ersFast
      : wetRain ? rainPulse
      : (1 - dayK) * 0.22;
    p.tail = tailVal;
    // Cada coche conserva sus gotas al cambiar de cámara. La librea usa múltiplos de 1/8.
    p.humedad = humedadCarroceria(p.humedad, p.gar > 0.9 ? 0 : lluviaCoche, p.simDt);
    if (!replay) p.residuos = p.gar > 0.9 ? 0 : residuos(p.residuos ?? 0, p.gnd, vCar, lluviaCoche, p.simDt);
    const livVal = world.livSrc[ci] + p.humedad / 16;
    // Escribir sobre los atributos existentes evita arrays y vistas por coche y fotograma.
    if (lo >= 0) {
      world.carData.setXYZW(lo, livVal, dmgVal, alaMovil || p.drs, tailVal);
      copiaColor(world.col2, lo, world.c2src, ci);
      copiaColor(world.hlA, lo, world.hlsA, ci);
      copiaColor(world.hlB, lo, world.hlsB, ci);
    }
    if (hi >= 0) {
      world.carDataH.setXYZW(hi, livVal, dmgVal, alaMovil || p.drs, tailVal);
      copiaColor(world.col2H, hi, world.c2src, ci);
      copiaColor(world.hlAH, hi, world.hlsA, ci);
      copiaColor(world.hlBH, hi, world.hlsB, ci);
    }
    const bigDash = fcDash && c === fcDash;
    const wantSteer = bigDash || (p.enPlano && d2Cam < rangoVolante2 && nSt < 4);
    const wantTorso = bigDash || (p.enPlano && d2Cam < rangoTorso2 && nTo < 6);
    // el color del mono sirve para las manos y para el torso, que se ve desde más lejos
    const colMonoCabina = wantSteer || wantTorso ? equipacionDe(c.team.id, c.team.color, c.team.librea?.color2, c.team.nombre).mono.base : null;
    if (wantSteer || bigDash) {
      const rVibY = bigDash ? obRumbleY * 0.35 : 0;
      const rVibZ = bigDash ? obRumbleS * 0.35 : 0;
      const angulo = -steer * 2.4;
      if (bigDash) {
        const cambioPiloto = c !== ultimoTablero;
        const marcha = vCar < 1 ? 1 : gearFor(vCar, cambioPiloto ? 1 : dashGear);
        if (cambioPiloto || reduced || vCar < 1) { saltoMarcha = 0; edadMarcha = 1; }
        else if (!isPaused() && marcha !== dashGear) {
          saltoMarcha = marcha - dashGear;
          edadMarcha = 0;
        }
        if (!isPaused()) edadMarcha += Math.min(dt, 0.04);
        dashGear = marcha;
      }
      STEER_GEO.attributes.aDireccion.setXY(nSt, angulo, bigDash ? pulsacionLeva(saltoMarcha, edadMarcha) : 0);
      mL.copy(mTilt).multiply(mS.makeRotationX(angulo));
      if (bigDash && camMode !== "piloto") mL.scale(_ws.set(DASH_K, DASH_K, DASH_K));
      // desde los ojos del piloto, el volante del modelo taparía la pista: ahí va 7 cm más bajo y 4 cm más lejos
      const ojos = bigDash && camMode === "piloto" ? 1 : 0;
      mL.setPosition(steerPos[0] + 0.04 * ojos, steerPos[1] + rVibY - 0.07 * ojos, steerPos[2] + rVibZ); mW.multiplyMatrices(m4, mL);
      if (wantSteer) { const si = nSt++; world.steer.setMatrixAt(si, mW); world.steer.setColorAt(si, _col.set(colMonoCabina)); }
      if (bigDash) {
        dashMesh.matrix.copy(mW); dashMesh.visible = true;
        seriMesh.matrix.copy(mW); seriMesh.visible = true;
        if (ojos) {
          world.cuerpo.setMatrixAt(0, m4); world.cuerpo.setColorAt(0, _col.set(colMonoCabina)); world.cuerpo.count = 1;
          world.cuerpo.instanceMatrix.needsUpdate = world.cuerpo.instanceColor.needsUpdate = true;
        }
        if (c !== ultimoTablero || (!isPaused() && (now - dashT > 65 || edadMarcha <= 0.04))) {
          dashT = now;
          drawDash(c, now, vCar, avisoCoche(wingDmg, pinchada >= 0, desgasteMax));
        }
        // retrovisores dinámicos en el coche seguido
        mMirL.makeTranslation(mirrorPos[0], mirrorPos[1] + rVibY * 0.5 + 0.0016 * vibracionAire, -mirrorPos[2]);
        mirrorL.matrix.multiplyMatrices(m4, mMirL); mirrorL.visible = true;
        mMirR.makeTranslation(mirrorPos[0], mirrorPos[1] + rVibY * 0.5 - 0.0016 * vibracionAire, mirrorPos[2]);
        mirrorR.matrix.multiplyMatrices(m4, mMirR); mirrorR.visible = true;
        const intervalo = q > 0 && (avisosEspejo[0] || avisosEspejo[1]) ? 48 : 90;
        if (c !== ultimoTablero || (!isPaused() && now - mirT > intervalo)) { mirT = now; drawMirrors(p, list); }
        encuadrarEspejos();
        ultimoTablero = c;
      }
    }
    // torso del piloto (hombros, HANS y arneses): solo cerca de cámara para ahorrar triángulos
    if (wantTorso) {
      mL.copy(mTilt);
      mL.setPosition(steerPos[0], steerPos[1], steerPos[2]); mW.multiplyMatrices(m4, mL);
      const ti = nTo++;
      world.torso.setMatrixAt(ti, mW); world.torso.setColorAt(ti, _col.set(colMonoCabina));
    }
    mL.makeScale(dr, dr, dr).setPosition(p.px, p.py + 0.3, p.pz); discs.setMatrixAt(i, mL); discs.setColorAt(i, _col.set(c.team.color));
    // spray: estela de agua detrás de cada coche sobre asfalto mojado
    p.caudal = caudalVisual(c.tyres?.c, wet, vCar);
    const velocidad = vCar;
    const pud = wet > 0.04 ? sstep(0.45, 0.85, wetVis(wet)) * Math.max(sstep(0.64, 0.8, vnoise(mod(p.s, T.L) / 22, 3.7)), sstep(0.002, 0.006, T.dip[i3])) : 0;
    const pudV = DBG.splash ?? pud;
    p.spl = p.spl === undefined ? pudV : p.spl + (pudV - p.spl) * (1 - Math.exp(-p.simDt / (pudV > p.spl ? 0.08 : 0.35)));
    if (wet > 0.025 && velocidad > 12 && q > 0) {
      const L = (6 + velocidad * 0.4) * k * (0.6 + 0.4 * Math.min(1, wet * 1.6));
      volumenCoche.center.set(p.px - fx * L * 0.5, p.py + 3 * k - fy * L * 0.5, p.pz - fz * L * 0.5);
      volumenCoche.radius = L * 0.5 + 13 * k;
      const visible = p.enPlano || vista.camara.intersectsSphere(volumenCoche);
      const n = visible ? particulasEstela(q, d2Cam / (k * k)) : 0;
      const str = n ? p.caudal * Math.sqrt(SPRAY_P / n) : 0;
      const sa = spray.geometry.attributes, spl = p.spl * clamp((velocidad - 12) / 36, 0, 1);
      for (let j = 0; j < n; j++, ns++) {
        sa.aCar.setXYZ(ns, p.px, p.py, p.pz); sa.aDir.setXYZ(ns, fx, fy, fz);
        sa.aPar.setXYZW(ns, str, k, ci * 0.173 + (j + 0.5) / SPRAY_P, L);
        sa.aSpl.array[ns] = spl;
      }
    }
    // vórtices finos de condensación en las puntas del alerón trasero con lluvia o humedad alta
    if (hi >= 0 && q > 0 && onTrack && p.simDt > 0 && vCar > 46 && (wet > 0.03 || lluviaCoche > 0.35)) {
      const hum = clamp(Math.max(wet * 2.5, lluviaCoche * 0.8), 0, 1) * clamp((vCar - 46) / 36, 0, 1);
      const rateV = 28 * hum * p.simDt;
      if (Math.random() < rateV) {
        for (const sgV of [-1, 1]) {
          _e.set(-2.55, 0.98, 0.58 * sgV).applyMatrix4(m4);
          emit(_e.x, _e.y, _e.z, -fx * 1.6, 0.15, -fz * 1.6, 0.07 * k, 0.28 * k, 0.26, 0.88, 0.91, 0.96, 0.20 * hum, 0.25);
        }
      }
    }
    i++;
  }
  cars.count = nLo; wheels.count = nLo * 4;
  blobs.count = discs.count = world.decals.count = i;
  world.tirantes.count = nTirantes;
  if (nTirantes) world.tirantes.instanceMatrix.needsUpdate = true;
  if (nSt) STEER_GEO.attributes.aDireccion.needsUpdate = true;
  world.steer.count = nSt; world.torso.count = nTo; spray.geometry.instanceCount = ns;
  stepSparks(dt * (isPaused() ? 0 : Math.min(8, curSpeed())));
  const tNow = list[0]?.tn ?? reloj.ahora(sess);
  const nChispas = pintarToques(tNow, W, k);
  pintarRestosPista(tNow, W, k);
  for (const a of world.alasSueltas) {
    a.m.visible = a.m.count > 0;
    if (a.m.visible) { a.m.instanceMatrix.needsUpdate = a.m.instanceColor.needsUpdate = true; for (const [, d] of a.datos) d.needsUpdate = true; }
  }
  crewS.count = nS; crewC.count = nC; crewGuns.count = nGun; if (pitTrolleys) pitTrolleys.count = nTr; if (garageRigs) garageRigs.count = nGar; if (garageScreens) garageScreens.count = nGar; jacks.count = nJ; loose.count = nL; gant.count = glit.count = nG; blank.count = nB; fists.count = nF; world.debris.count = cs.d; world.marsh.count = cs.m; world.crane.count = cs.c; world.beams.count = cs.b;
  completarContactosBoxes(sombras, crewS);
  for (const m of [crewS, crewC, crewGuns, pitTrolleys, garageRigs, garageScreens, jacks, loose, gant, glit, blank, fists, world.debris, world.marsh, world.crane, world.beams]) { if (m && m.count > 0) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } }
  if (world.marsh.count > 0) world.marsh.geometry.attributes.aPose.needsUpdate = true;
  if (crewS.count > 0) {
    crewS.geometry.attributes.aCrew2.needsUpdate = true;
    crewS.geometry.attributes.aPose.needsUpdate = true;
  }
  if (crewC.count > 0) crewC.geometry.attributes.aCrew2.needsUpdate = true;
  // humo y polvo: avanzan con el reloj de la sesión (en pausa se quedan quietos)
  stepParts(dt * (isPaused() ? 0 : Math.min(8, curSpeed())));
  { const pa = world.puffs.geometry.attributes.aP, pc = world.puffs.geometry.attributes.aC, P = parts;
    for (let j = 0; j < P.n; j++) {
      const f = P.age[j] / P.life[j];
      pa.array.set([P.x[j * 3], P.x[j * 3 + 1], P.x[j * 3 + 2], P.s0[j] + (P.s1[j] - P.s0[j]) * Math.sqrt(f)], j * 4);
      pc.array.set([P.c[j * 3], P.c[j * 3 + 1], P.c[j * 3 + 2], P.a[j] * sstep(0, 0.06, f) * (1 - f) ** 1.4], j * 4);
    }
    world.puffs.geometry.instanceCount = P.n; if (P.n > 0) { pa.needsUpdate = pc.needsUpdate = true; }
    PUFF_MAT.uniforms.uLum.value = 0.18 + 0.82 * dayK + 0.3 * U.uFlood.value; }
  { const g = world.sparkMesh.geometry, pa = g.attributes.aP, aa = g.attributes.aV, P = sparks;
    for (let j = 0; j < P.n; j++) { pa.array.set([P.x[j * 3], P.x[j * 3 + 1], P.x[j * 3 + 2], P.sz[j]], j * 4); aa.array.set([P.v[j * 3], P.v[j * 3 + 1], P.v[j * 3 + 2], 1 - P.age[j] / P.life[j]], j * 4); }
    g.instanceCount = nChispas; if (nChispas > 0) { pa.needsUpdate = aa.needsUpdate = true; } SPARK_MAT.uniforms.uNight.value = 1 - dayK; }
  if (ns > 0) for (const a of Object.values(spray.geometry.attributes)) if (a.isInstancedBufferAttribute) {
    a.clearUpdateRanges(); a.addUpdateRange(0, ns * a.itemSize); a.needsUpdate = true;
  }
  discs.visible = far > 0.02;
  if (nLo > 0) { world.cell.needsUpdate = world.col2.needsUpdate = world.carData.needsUpdate = world.hlA.needsUpdate = world.hlB.needsUpdate = world.brakeL.needsUpdate = world.wheelFxL.needsUpdate = true; }
  carsHi.count = nH; wheelsHi.count = nH * 4;
  if (nH > 0) { world.carDataH.needsUpdate = world.col2H.needsUpdate = world.brakeH.needsUpdate = world.wheelFxH.needsUpdate = world.hlAH.needsUpdate = world.hlBH.needsUpdate = true; }
  for (const m of [cars, wheels, carsHi, wheelsHi, blobs, discs, world.decals, world.steer, world.torso]) { if (m.count > 0) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } }
  const sel = opt.selId() === null ? null : pose.get(opt.selId());
  const ringFor = [...opt.mine().map((c) => (c.id === opt.selId() ? null : pose.get(c.id))), sel];
  world.rings.forEach((r, j) => {
    const p = ringFor[j];
    r.visible = !!p && far > 0.25;
    if (p) { r.position.set(p.px, p.py + 0.4, p.pz); r.scale.setScalar(k * 3.9); }
  });
  drawFlags(now, W, k); updateStartLights(); updatePitExitLight(W, k, now); updateTailRefl(list, k, updateLampRefl(W, fcDash ? pose.get(fcDash.id) : null));
  if (world.trackKit) {
    const top5 = sess.order ? sess.order().slice(0, 5).map((c) => ({ abrev: c.d.abrev, color: c.team.color }))
      : sess.cars.slice(0, 5).map((c) => ({ abrev: c.d.abrev, color: c.team.color }));
    const lp = pose.get(sess.leaderId);
    world.trackKit.update({
      dt, now, q, paused: isPaused(), W, uFlood: U.uFlood.value,
      flag: sess.flag, lap: sess.lap || 1, laps: sess.laps || track.laps || 50, kind: sess.kind || "RACE",
      yelCenter: U.uYel.value.x, yelHalf: U.uYel.value.y, yelOn: U.uYel.value.z,
      top5, leaderPos: lp ? { x: lp.px, y: lp.py, z: lp.pz } : null,
    });
  }
  // a bordo: gotas y suciedad del coche que se sigue
  { const fc2 = followCar(), on = (camMode === "abordo" || camMode === "piloto") && !!fc2;
    let dirt = 0, gotas = 0;
    if (on && replay) {
      gotas = clamp(rainHere / 2.5, 0, 0.85);
      dirt = dirtOf.get(fc2.id) || 0;
    } else if (on) {
      const pp = pose.get(fc2.id), prev = dirtOf.get(fc2.id) || 0;
      if (pp && !pp.enBoxes) {
        let nube = 0;
        for (const o of list) {
          if (o === pp || !o.caudal || o.enBoxes || mod(o.s - pp.s, T.L) > 44) continue;
          const dx = o.px - pp.px, dz = o.pz - pp.pz;
          nube = Math.max(nube, rocio(dx * pp.fx + dz * pp.fz, dx * pp.sx + dz * pp.sz, o.caudal));
        }
        const objetivo = clamp(rainHere / 2.5 + nube * 0.72, 0, 0.92);
        gotas = pp.gotas = nivelLente(pp.gotas ?? objetivo, objetivo, pp.vDib, pp.simDt);
        dirt = residuos(prev, pp.gnd, pp.vDib, gotas * 2 + nube, pp.simDt);
      } else if (pp) {
        pp.gotas = 0;
        dirt = pp.gar > 0.9 ? 0 : prev;
      }
      dirtOf.set(fc2.id, dirt);
    }
    // con calidad 2 o 3, también al objetivo de las cámaras de tele le caen gotas (menos y sin que el aire las arrastre)
    const tv = !on && q >= 2 && !reduced && rainHere > 0.25 && TV_CAMS.includes(camMode);
    lens.visible = (on && (gotas > 0.015 || dirt > 0.02)) || tv;
    if (lens.visible) {
      const u2 = LENS_MAT.uniforms;
      u2.uRain.value = tv ? clamp(rainHere / 12, 0, 0.16) : gotas; u2.uDirt.value = tv ? 0 : dirt; u2.uAsp.value = (_boxW || opt.box.clientWidth) / Math.max(1, _boxH || opt.box.clientHeight);
      u2.uSpeed.value = tv || !fc2 || reduced ? 0 : clamp((pose.get(fc2.id)?.vDib ?? 0) / 80, 0, 1); u2.uLum.value = 0.25 + 0.75 * dayK + 0.3 * U.uFlood.value;
      if (!isPaused() && !reduced) u2.uTime.value += dt * (1 + 1.65 * u2.uSpeed.value);
    }
  }
  updateMarks(now, W, k);
  // lluvia: cae alrededor de lo que se mira, solo donde la textura dice que llueve
  rain.visible = q > 0 && lluviaMapa > 0.15 && !reduced;
  if (rain.visible) {
    if (!isPaused()) rainClock += dt * 1.6 * (replay ? replay.speed : 1);
    const u = rain.material.uniforms, sz = clamp(halfH * 3.2, 60, 4000);
    u.uTime.value = rainClock; u.uLum.value = 0.28 + 0.65 * dayK + 0.25 * U.uFlood.value; u.uCenter.value.copy(cur.look); u.uSize.value.set(sz, sz * 0.75, sz);
    const deriva = inclinacionLluvia(sess.weather.surfaceWind ?? 0);
    u.uWind.value.set(Math.cos(smoothWindDir) * deriva, -Math.sin(smoothWindDir) * deriva);
    if (!isPaused()) desplazamientoLluvia.addScaledVector(u.uWind.value, dt * .32 * (replay ? replay.speed : 1));
  }
  // motas rápidas de aire/polvo junto a la cámara a alta velocidad (solo en cámara a bordo / piloto con q >= 1)
  {
    const fcM = (camMode === "abordo" || camMode === "piloto") && !replay && !opt.debug?.view ? followCar() : null;
    const fpM = fcM ? pose.get(fcM.id) : null;
    const vM = fpM ? (fpM.c.v || 0) : 0;
    const moteK = q > 0 && !reduced && !!fpM ? clamp((vM - 50) / 38, 0, 1) : 0;
    speedMotes.visible = moteK > 0.02;
    if (speedMotes.visible) {
      if (!isPaused()) motePhase = (motePhase + dt * (vM / 18) * Math.min(4, curSpeed())) % 1000;
      const mu = speedMotes.material.uniforms;
      const ux = -fpM.sz * fpM.fy, uy = fpM.sz * fpM.fx - fpM.sx * fpM.fz, uz = fpM.sx * fpM.fy;
      mu.uCarPos.value.set(fpM.px, fpM.py, fpM.pz);
      mu.uFwd.value.set(fpM.fx, fpM.fy, fpM.fz);
      mu.uRight.value.set(fpM.sx, 0, fpM.sz);
      mu.uUp.value.set(ux, uy, uz);
      mu.uPhase.value = motePhase;
      mu.uK.value = moteK;
      mu.uLum.value = 0.35 + 0.65 * dayK + 0.25 * U.uFlood.value;
    }
  }
  if (vista) { propLod(U.uS.value, vista); sectoresLod(vista); }
  render();
  // rótulos tocables y enriquecidos de cerca (posición + compuesto)
  const w = _boxW || opt.box.clientWidth, h = _boxH || opt.box.clientHeight, close = W < 12;
  screenPts = [];
  const placed = [], fc = camFocusCar || followCar(), fp = fc && pose.get(fc.id), selIdNow = opt.selId();
  const posMap = close && typeof sess.order === "function" ? new Map(sess.order().map((c, idx) => [c.id, idx + 1])) : null;
  const lblList = list.slice().sort((a, b) => {
    const ka = a.c.id === selIdNow ? 0 : a.c.player ? 1 : 2;
    const kb = b.c.id === selIdNow ? 0 : b.c.player ? 1 : 2;
    return ka - kb;
  });
  for (const p of lblList) {
    _v.set(p.px, p.py + 1.6 * k, p.pz).project(camera);
    if (tvK) deLenteTv(_v, camera.aspect);
    const ok = _v.z < 1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05;
    const x = (_v.x * 0.5 + 0.5) * w, y = (-_v.y * 0.5 + 0.5) * h;
    if (ok) screenPts.push({ id: p.c.id, x, y });
    const rec = labels.get(p.c.id);
    if (!rec) continue;
    const el = rec.el;
    const isObCam = camMode === "abordo" || camMode === "piloto" || camMode === "trasera";
    const near = close && fp && Math.min(mod(p.s - fp.s, T.L), mod(fp.s - p.s, T.L)) < 22 * k;
    // En cámaras a bordo, ocultar etiquetas de coches lejanos o en garaje para no ensuciar el horizonte
    const obOk = !isObCam || (p !== fp && p.c.loc === "track" && ((p.px - camera.position.x) ** 2 + (p.pz - camera.position.z) ** 2) < 160 * 160);
    if (ok && obOk && (p.c.player || p.c.id === selIdNow || near) && !(isObCam && p === fp)) {
      if (close) {
        const pos = posMap ? posMap.get(p.c.id) : undefined;
        const cmp = p.c.tyres?.c || "";
        const key = `${pos ?? ""}|${cmp}`;
        if (rec.key !== key) {
          rec.key = key;
          rec.lp.textContent = pos ? `P${pos}` : "";
          rec.lc.textContent = cmp;
          rec.lc.style.background = COMPOUND[cmp] || "";
          rec.lc.style.color = cmp === "M" || cmp === "H" ? "#111" : "#fff";
          rec.lc.hidden = !cmp;
        }
        el.classList.add("rich");
      } else {
        if (rec.key !== "") {
          rec.key = "";
          rec.lp.textContent = "";
          rec.lc.textContent = "";
          rec.lc.hidden = true;
        }
        el.classList.remove("rich");
      }
      el.hidden = false;
      const bw = close ? 76 : 36, bh = close ? 16 : 14;
      const lx = clamp(x - bw * 0.5, 4, Math.max(4, w - bw - 4));
      let ly = clamp(y - (close ? 24 : 19), 30, Math.max(30, h - bh - 4));
      for (let tries = 0; tries < 4 && placed.some((o) => Math.abs(o.x - lx) < bw && Math.abs(o.y - ly) < bh); tries++) {
        const up = ly - (bh + 2);
        ly = up >= 30 ? up : Math.min(Math.max(30, h - bh - 4), ly + (bh + 2));
      }
      placed.push({ x: lx, y: ly });
      el.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0)`;
      el.classList.toggle("sel", p.c.id === selIdNow);
    } else if (!el.hidden) el.hidden = true;
  }
  for (const [id, rec] of labels) if (!pose.has(id) && !rec.el.hidden) rec.el.hidden = true;
  // fantasma de parada: dónde estaría tu piloto si parase ahora (etiqueta + aro en pista)
  const gs = layers.fantasma && opt.ghosts ? opt.ghosts() : [];
  ghostEls.forEach((el, j) => {
    const g = gs[j], gr = world.ghostRings?.[j];
    if (g) {
      sample(g.s, _a);
      _v.set(_a.x, _a.y + 1, _a.z).project(camera);
      if (tvK) deLenteTv(_v, camera.aspect);
      if (gr) {
        gr.visible = true;
        gr.position.set(_a.x, _a.y + 0.25, _a.z);
        const pulse = reduced ? 1 : 0.92 + 0.14 * Math.sin(now * 0.005 + j * 1.5);
        gr.scale.setScalar(Math.max(W * 0.62, k * 2.4) * pulse);
        gr.material.color.set(g.color);
      }
    } else if (gr) {
      gr.visible = false;
    }
    const ok = !!g && _v.z < 1 && Math.abs(_v.x) < 1 && Math.abs(_v.y) < 1;
    if (el.hidden !== !ok) el.hidden = !ok;
    if (!ok) return;
    if (el.textContent !== g.text) el.textContent = g.text;
    el.style.borderColor = g.color;
    el.style.transform = `translate3d(${((_v.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-_v.y * 0.5 + 0.5) * h).toFixed(1)}px, 0) translate(-50%, -50%)`;
  });
}


// ------------------------------------------------------------------ arranque y lo que se ofrece fuera
const layers = { drs: false, agua: false, fantasma: true };
function applyLayers(l) {
  if (l && typeof l === "object") {
    if (typeof l.drs === "boolean") layers.drs = l.drs;
    if (typeof l.agua === "boolean") layers.agua = l.agua;
    if (typeof l.fantasma === "boolean") layers.fantasma = l.fantasma;
  }
  U.uTacDrs.value = layers.drs ? 1 : 0;
  U.uTacWet.value = layers.agua ? 1 : 0;
}
applyLayers(opt.layers);
opt.fase?.("Trazando el circuito");
yield;
T = buildTrackData(track, track.id, opt.env, pitCalibrado ?? PIT_OFF, tramos);
W_REAL = T.W_REAL;
const remember = () => { for (const c of sess.cars) { prevS.set(c.id, c.s); prevV.set(c.id, c.v); prevL.set(c.id, c.latOff ?? 0); prevPsi.set(c.id, c.psi ?? 0); } prevSc = sess.scCoche?.s ?? null; };
yield;
yield* buildWorld();
remember();
for (const c of sess.cars) {
  const el = document.createElement("div");
  el.className = "lbl3" + (c.player ? " me" : ""); el.hidden = true;
  el.dataset.car = String(c.id);
  el.setAttribute("role", "button");
  el.innerHTML = `<i style="background:${c.team.color}"></i><em class="lp"></em><span class="ln">${c.d.abrev}</span><b class="lc" hidden></b>`;
  opt.labels.appendChild(el);
  labels.set(c.id, { el, lp: el.querySelector(".lp"), lc: el.querySelector(".lc"), key: "" });
}
const repEl = document.createElement("div"); repEl.className = "rep3"; repEl.hidden = true;
repEl.innerHTML = `<span class="rep-dot"></span><span class="rep-lbl">Repetición</span><div class="rep-track"><input class="rep-bar" type="range" min="0" max="1000" value="0" aria-label="Progreso de repetición"><i class="rep-mark" aria-hidden="true"></i></div><button type="button" class="rep-btn rep-prev" title="Incidente anterior" hidden>◀</button><button type="button" class="rep-btn rep-next" title="Incidente siguiente" hidden>▶</button><button type="button" class="rep-btn rep-play" title="Pausar">⏸</button><button type="button" class="rep-btn rep-cam" title="Cambiar ángulo">Seguir</button><button type="button" class="rep-btn rep-spd" title="Cambiar velocidad">0,5×</button><button type="button" class="rep-btn rep-rst" title="Volver al principio">↺</button><button type="button" class="rep-btn rep-cls" title="Salir de la repetición">✕</button>`;
const repUi = {
  lbl: repEl.querySelector(".rep-lbl"),
  bar: repEl.querySelector(".rep-bar"),
  mark: repEl.querySelector(".rep-mark"),
  prev: repEl.querySelector(".rep-prev"),
  next: repEl.querySelector(".rep-next"),
  play: repEl.querySelector(".rep-play"),
  cam: repEl.querySelector(".rep-cam"),
  spd: repEl.querySelector(".rep-spd"),
};
repEl.addEventListener("pointerdown", (e) => e.stopPropagation());
repUi.prev.onclick = () => {
  if (!replay) return;
  const incs = listIncidents();
  const idx = incs.findIndex((e) => e.uid === replay.uid);
  const tgt = idx >= 0 ? incs[idx + 1] : incs[1];
  if (tgt) startReplay(tgt.uid);
};
repUi.next.onclick = () => {
  if (!replay) return;
  const incs = listIncidents();
  const idx = incs.findIndex((e) => e.uid === replay.uid);
  const tgt = idx > 0 ? incs[idx - 1] : null;
  if (tgt) startReplay(tgt.uid);
};
repUi.play.onclick = () => {
  if (!replay) return;
  replay.paused = !replay.paused;
  updRepUi();
};
repEl.querySelector(".rep-cam").onclick = () => {
  if (!replay) return;
  replay.camMode = REPLAY_CAMS[(REPLAY_CAMS.indexOf(replay.camMode) + 1) % REPLAY_CAMS.length];
  replay.followPos = null; camSnap = true; updRepUi();
};
repEl.querySelector(".rep-spd").onclick = () => {
  if (!replay) return;
  replay.speed = REPLAY_SPEEDS[(REPLAY_SPEEDS.indexOf(replay.speed) + 1) % REPLAY_SPEEDS.length];
  updRepUi();
};
repEl.querySelector(".rep-rst").onclick = () => {
  if (!replay) return;
  replay.t = replay.t0; replay.followPos = null; camSnap = true; resetReplayFx(); updRepUi();
};
repEl.querySelector(".rep-cls").onclick = () => stopReplay();
repUi.bar.oninput = () => {
  if (!replay) return;
  replay.t = replay.t0 + (Number(repUi.bar.value) / 1000) * (replay.t1 - replay.t0);
  replay.followPos = null; resetReplayFx();
};
opt.labels.appendChild(repEl);
const ghostEls = [0, 1].map(() => { const el = document.createElement("div"); el.className = "gh3"; el.hidden = true; opt.labels.appendChild(el); return el; });
function resize() {
  const w = _boxW = opt.box.clientWidth, h = _boxH = opt.box.clientHeight;
  if (w < 10 || h < 10) return;
  applyQuality();
  camera.aspect = w / h; camera.updateProjectionMatrix();
  fitOverview(); camSnap = true;
}
resize();
let fN = 0, fT = performance.now(), lowSecs = 0, warm = 0, fps = 0;
// ------------------------------------------------------------------ sonido (audio.ts): lo que se oye desde la cámara
const auCam = new THREE.Vector3(), auVel = new THREE.Vector3(), auDir = new THREE.Vector3(), auS = mkS();
let auT = 0;
function audioView(now) {
  const cp = camera.position, dtr = (now - auT) / 1000;
  if (auT && dtr > 0 && dtr < 0.5) auVel.subVectors(cp, auCam).divideScalar(dtr); else auVel.set(0, 0, 0);
  auCam.copy(cp); auT = now;
  camera.getWorldDirection(auDir);
  const hr = Math.hypot(auDir.x, auDir.z) || 1, rx = -auDir.z / hr, rz = auDir.x / hr; // derecha de la cámara
  const sp = replay ? replay.speed : opt.paused() ? 0 : opt.speed();
  const tgt = (camMode === "abordo" || camMode === "piloto") && !replay ? camTarget() : null;
  // en la vista general la cámara está muy alta: se oye desde el coche seguido (como en el 2D), no desde el cielo
  const fc = camMode === "circuito" && !replay ? followCar() : null, fp = fc && pose.get(fc.id);
  const lx = fp ? fp.px : cp.x, ly = fp ? fp.py + 4 : cp.y, lz = fp ? fp.pz : cp.z;
  if (fp) auVel.set(fp.fx * (fc.v || 0) * sp, 0, fp.fz * (fc.v || 0) * sp);
  const cars = [], stops = [];
  for (const p of pose.values()) {
    if (p.px === undefined || p.gar >= 0.999) continue;
    const dx = p.px - lx, dy = p.py - ly, dz = p.pz - lz, d = Math.max(fp === p ? 6 : 1, Math.hypot(dx, dy, dz)), v = p.vDib || 0;
    const vx = p.fx * v * sp - auVel.x, vy = p.fy * v * sp - auVel.y, vz = p.fz * v * sp - auVel.z;
    const pan = (dx * rx + dz * rz) / d;
    if (p.par?.T) stops.push({ id: p.c.id, u: avanceSonido(p.par.T, p.par.t), dist: d, pan });
    if (p.c.loc === "out") continue;
    cars.push({ id: p.c.id, dist: d, closing: -(vx * dx + vy * dy + vz * dz) / d, pan, v, onboard: !!tgt && tgt.id === p.c.id });
  }
  let crowd = 0;
  for (const [s0, sg, len] of standS) {
    sample(s0, auS);
    const off = curW + 14, d = Math.hypot(auS.x + auS.rx * sg * off - lx, auS.z + auS.rz * sg * off - lz);
    crowd += (len / 300) / (1 + (d / 120) ** 2);
  }
  let onboardFx;
  if (tgt) {
    const tp = pose.get(tgt.id);
    if (tp) {
      const sm = mod(tp.s, T.L);
      const tunnel = Math.max(0, ...tuneles(getTrackVisual(track.id)).map((tun) => sstep(tun.s0 - 6, tun.s0 + 12, sm) * (1 - sstep(tun.s1 - 12, tun.s1 + 6, sm))));
      const canyon = T.street ? clamp(0.45 + 0.35 * clamp(Math.abs(arrAt(track.curv, tp.s)) * 55, 0, 1), 0, 1) : 0;
      onboardFx = { ladoPiano: clamp((tp.apoyoDel + tp.apoyoTras) * 8, -0.8, 0.8), v: tp.vDib || 0, kerb: obOnKerb, offTrk: obOffTrk, tunnel, canyon };
    }
  }
  return { cars, stops, crowd: clamp(crowd, 0, 1), rain: clamp(rainHere / 2.5, 0, 1), onboard: !!tgt, onboardFx, thunders: thunders.splice(0) };
}
const onCtxLost = (e) => {
  e.preventDefault();
  ctxLost = true;
  gpu?.vacia();
  opt.onContextLost?.();
};
const onCtxRestored = () => {
  ctxLost = false;
  if (post) { post.rt.dispose(); post.composer.dispose(); post.ao?.dispose(); post.bloom.dispose(); post = null; }
  hdriCache.clear();
  envHdriU.uHdriA.value = envHdriU.uHdriB.value = _dummyTex;
  envHdriU.uHdriMix.value = 1; envHdriU.uHdriHas.value = 0;
  if (envRT) { envRT.dispose(); envRT = null; }
  envSig = ""; hdriPreset = ""; hdriEnv = null;
  world?.hd?.renueva();
  applyQuality();
  busyUntil = performance.now() + 500;
  opt.onContextRestored?.();
};
glc.addEventListener("webglcontextlost", onCtxLost);
glc.addEventListener("webglcontextrestored", onCtxRestored);

const canOrbit = () => camMode === "circuito" || camMode === "seguir";
function prepSegOrbit() {
  if (T.street && camMode === "seguir" && !orb.active) {
    yaw = Math.atan2(cur.look.z - cur.pos.z, cur.look.x - cur.pos.x);
  }
}

terminado = true;
return {
  /** Pasar la escena del paddock a la sesión real. Las poses apuntan a coches
   * concretos y las etiquetas tienen sus propios manejadores de repetición. */
  conectarSesion(actual) {
    if (!alive3d || ctxLost || renderer.getContext().isContextLost() || actual.sess.track !== track) return null;
    const coches = actual.sess.cars;
    if (coches.length !== sess.cars.length || sess.cars.some((c, i) => {
      const otro = coches[i];
      return c.id !== otro.id || c.player !== otro.player || c.team.id !== otro.team.id ||
        c.d.nombre !== otro.d.nombre || c.d.abrev !== otro.d.abrev;
    })) return null;
    actual.labels.replaceChildren(...opt.labels.childNodes);
    opt = { ...actual, canvas: glc, scale1a1: opt.scale1a1, env: opt.env };
    sess = actual.sess;
    paso = null; // el paso por boxes guardaba la sesión provisional: no veía ni el semáforo rojo ni al compañero
    pose.clear();
    camFocusCar = rivalEnPlano = null;
    remember();
    applyLayers(opt.layers);
    resize();
    return glc;
  },
  /** Antes de cada paso de la simulación: guarda dónde estaba cada coche, para interpolar y grabar a ≥10 Hz. */
  beforeStep() { reloj.sincroniza(sess); for (const c of sess.cars) if (c.loc === "track" && c.v > 0) vViva.set(c.id, c.v); remember(); recForce = true; recordFromSim(); },
  /** Velocidad (m/s) del coche que se ve: en boxes, y hasta alcanzar a la simulación al salir, no es la de `c.v`. */
  velocidad(c) { return pose.get(c.id)?.vDib ?? c.v; },
  draw(dt, now) {
    if (ctxLost) { fN = 0; fT = now; lowSecs = 0; fps = 0; return; }
    scanEvents();
    const shot = pickPhoto();
    if (shot) {
      // fotograma de la foto (sin avanzar nada), se copia y enseguida el normal
      photoNow = shot; curW = W_REAL; curVisualW = W_REAL; draw3d(0, now); grabPhoto(shot); photoNow = null; camSnap = true;
    }
    draw3d(Math.max(0, dt), now);
    if (detallePendiente) {
      detallePendiente = false;
      iniciarDetalle();
    }
    if (opt.paused()) { fN = 0; fT = now; lowSecs = 0; fps = 0; return; } // en pausa se dibuja poco a propósito: no cuenta
    // calidad automática: si no llega al mínimo tres segundos seguidos, baja un escalón (ver lowerQuality)
    const target = opt.targetFps ? opt.targetFps() : 60;
    const minFps = target <= 30 ? 22 : 40;
    fN++;
    if (now - fT >= 1000) {
      fps = (fN * 1000) / (now - fT);
      if (++warm > 3) { lowSecs = fps < minFps ? lowSecs + 1 : 0; if (lowSecs >= 3) { lowSecs = 0; lowerQuality(); } }
      fN = 0; fT = now;
    }
  },
  /** Tras una pausa larga del dibujo (pestaña oculta, mapa tapado): que no cuente como fotogramas lentos. */
  idle() { fN = 0; fT = performance.now(); lowSecs = 0; fps = 0; },
  /** Para el sonido: coches cerca de la cámara ({ id, dist, closing, pan, v, onboard }), paradas en curso, público y lluvia. */
  audioView,
  /** Para el medidor de rendimiento: fotogramas por segundo (media del último segundo; 0 en pausa), calidad, escala de
   *  resolución (sobre la de la calidad), llamadas de dibujo y triángulos del último fotograma, y si la calidad es fija. */
  stats: () => ({ fps, q, scale: q >= 2 ? prScale : 1, pr: renderer.getPixelRatio(), calls: lastInfo.calls, tris: lastInfo.tris, fixed: fixedQ !== undefined }),
  /** Desglose real de triángulos por pasada (principal, sombras, GTAO, post) y por grupo de escena. */
  desglose() {
    if (ctxLost) return null;
    const prevAuto = renderer.info.autoReset;
    const prevSh = renderer.shadowMap.enabled;
    const prevSun = sun.castShadow;
    const prevFar = sunFar.castShadow;
    const prevFarVis = sunFar.visible;
    const target = q >= 2 && post ? post.rt : null;
    const mide = (fn) => {
      renderer.info.reset();
      fn();
      return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
    };
    renderer.info.autoReset = false;
    let principal = { calls: 0, tris: 0 };
    let sombrasSol = { calls: 0, tris: 0 };
    let sombrasLejano = { calls: 0, tris: 0 };
    let gtao = { calls: 0, tris: 0 };
    let postOtros = { calls: 0, tris: 0 };
    try {
      renderer.shadowMap.enabled = false;
      principal = mide(() => { renderer.setRenderTarget(target); renderer.render(scene, camera); });
      if (prevSh && q > 0) {
        renderer.shadowMap.enabled = true;
        if (prevSun) {
          sun.castShadow = true; sunFar.castShadow = false; sunFar.visible = false;
          const r1 = mide(() => { renderer.setRenderTarget(target); renderer.render(scene, camera); });
          sombrasSol = { calls: Math.max(0, r1.calls - principal.calls), tris: Math.max(0, r1.tris - principal.tris) };
        }
        if (q >= 3 && prevFar && prevFarVis) {
          sun.castShadow = false; sunFar.castShadow = true; sunFar.visible = true;
          const r2 = mide(() => { renderer.setRenderTarget(target); renderer.render(scene, camera); });
          sombrasLejano = { calls: Math.max(0, r2.calls - principal.calls), tris: Math.max(0, r2.tris - principal.tris) };
        }
      }
      renderer.setRenderTarget(null);
      if (q >= 2 && post) {
        if (post.ao) post.ao.enabled = false;
        postOtros = mide(() => { post.composer.render(); });
        if (q >= 3 && post.ao) {
          post.ao.enabled = true;
          post.ao.updateGtaoMaterial({ radius: aoRadius });
          const rAo = mide(() => { post.composer.render(); });
          gtao = { calls: Math.max(0, rAo.calls - postOtros.calls), tris: Math.max(0, rAo.tris - postOtros.tris) };
        }
      }
    } finally {
      sun.castShadow = prevSun;
      sunFar.castShadow = prevFar;
      sunFar.visible = prevFarVis;
      renderer.shadowMap.enabled = prevSh;
      renderer.info.autoReset = prevAuto;
      render();
    }

    const triDe = (o) => {
      const g = o.geometry;
      if (!g) return 0;
      const base = g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0);
      const mult = o.isInstancedMesh ? o.count : (g.isInstancedBufferGeometry ? g.instanceCount : 1);
      return Math.round(base * Math.max(0, mult));
    };
    const esHijo = (o, raiz) => {
      for (let p = o; p; p = p.parent) if (p === raiz) return true;
      return false;
    };
    const grupos = {
      coches: 0,
      publicoProcedural: 0,
      arbolesProcedurales: 0,
      gradasProcedurales: 0,
      trackKit: 0,
      efectosYOtros: 0,
    };
    const cochesDetalle = {};
    const kitRoot = scene.getObjectByName("track_kit");
    const cocheSet = world ? new Set([world.cars, world.carsHi, world.wheels, world.wheelsHi, world.steer, world.torso, world.cuerpo, world.decals, world.blobs, world.scCar, world.scBar, mirrorL, mirrorR, dashMesh, seriMesh]) : new Set();
    const arbolSet = world ? new Set([world.trees, ...(world.treeMeshes || [])].filter(Boolean)) : new Set();
    const enKit = (o) => !!(kitRoot && esHijo(o, kitRoot));

    scene.traverseVisible((o) => {
      if (!o.isMesh && !o.isPoints && !o.isLine) return;
      const t = triDe(o);
      if (t <= 0) return;
      if (cocheSet.has(o)) {
        grupos.coches += t;
        const lbl = o === world?.cars ? "cars" : o === world?.carsHi ? "carsHi" : o === world?.wheels ? "wheels" : o === world?.wheelsHi ? "wheelsHi" : o === world?.steer ? "steer" : o === world?.torso ? "torso" : o === world?.decals ? "decals" : o === world?.blobs ? "blobs" : (o.name || "cocheOtro");
        cochesDetalle[lbl] = (cochesDetalle[lbl] || 0) + t;
      } else if (arbolSet.has(o) || o.name === "arboles") {
        grupos.arbolesProcedurales += t;
      } else if (enKit(o)) {
        grupos.trackKit += t;
      } else if (world?.props && esHijo(o, world.props)) {
        const mn = Array.isArray(o.material) ? o.material.map((m) => m?.name).join(",") : (o.material?.name || "");
        if (/public/i.test(mn) || /publico/i.test(o.name || "")) grupos.publicoProcedural += t;
        else grupos.gradasProcedurales += t;
      } else if (/grada|publico/i.test(o.name || "")) {
        grupos.gradasProcedurales += t;
      } else {
        grupos.efectosYOtros += t;
      }
    });

    return {
      q,
      cam: camMode,
      hud: { calls: lastInfo.calls, tris: lastInfo.tris },
      pasadas: { principal, sombrasSol, sombrasLejano, gtao, postOtros },
      grupos,
      cochesDetalle,
    };
  },
  /** Prueba de rendimiento (banco.html): texturas altas sí o no, y la memoria de GPU de texturas y geometría. */
  setTexAlta,
  /** banco.html: sectores: false dibuja como antes de recortar por sectores; sombra (lado del mapa), ao, dof, sin (nombres de mallas) y asfaltoHd aíslan su coste. */
  setPrueba(p = {}) {
    sinSectores = p.sectores === false; prueba = p; applyQuality();
    // quita piezas de la capa HD para saber cuánto cuesta cada una; llamar con la capa ya montada. No tiene vuelta atrás
    if (p.sin) scene.traverse((o) => { if (o.isMesh && p.sin.includes(o.name)) o.layers.mask = 0; });
    if (p.asfaltoHd === false) scene.traverse((o) => { if (o.material?.defines?.HD_PISTA) { delete o.material.defines.HD_PISTA; o.material.needsUpdate = true; } });
    if (!lastre && p.lastre) {
      // rejilla de bolas de 2.000 triángulos con luz, siempre a la vista, que añade carga conocida para buscar el límite
      const geo = new THREE.SphereGeometry(0.5, 40, 26), n = Math.round(p.lastre / (geo.index.count / 3)), lado = Math.ceil(Math.sqrt(n * 2)), m4 = new THREE.Matrix4();
      lastre = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x9aa4b0, roughness: 0.8 }), n);
      for (let i = 0; i < n; i++) lastre.setMatrixAt(i, m4.makeTranslation(((i % lado) / lado - 0.5) * lado * 1.1, 4 + Math.floor(i / lado) * 1.1, -lado * 1.1));
      lastre.frustumCulled = false; camera.add(lastre); scene.add(camera);
    }
  },
  /** Memoria de GPU reservada, por clases y con el pico (con opt.medirGpu). */
  memoria: () => gpu?.lee() ?? null,
  /** Se cumple cuando la capa HD ya está puesta, con lo que ha colocado, o con null si no la hay. */
  hdListo: async () => hdPend,
  /** Lo que hay que saber de la escena para comparar dos medidas. */
  escena: () => ({ cam: camMode, lluvia: rainHere > 0.05, calidad: q, pedida: fixedQ ?? "auto", ancho: renderer.domElement.width, alto: renderer.domElement.height, sombra: sun.castShadow ? sun.shadow.mapSize.x : 0 }),
  gpuMem: () => ({ detalle: detGpuBytes(), texturas: renderer.info.memory.textures, geometrias: renderer.info.memory.geometries }),
  /** Fija la calidad (0 a 3) o la deja automática (undefined): la automática empieza en la que recuerda el dispositivo. */
  setQuality(v) {
    fixedQ = v === undefined || v === null ? undefined : clamp(Math.round(v), 0, 3);
    q = startQuality(); prScale = 1; lowSecs = 0; warm = 0;
    if (q >= 2 && !canPost) q = 1;
    applyQuality(); busyUntil = performance.now() + 400;
  },
  /** La cámara está cambiando de sitio: hay que seguir dibujando aunque la sesión esté en pausa. */
  moving: () => camFrom !== null || camSnap || !!replay || performance.now() < busyUntil,
  /** Lista de percances recientes reproducibles (hasta 8 clips). */
  incidents: listIncidents,
  /** El último percance que se puede volver a ver o null. */
  lastIncident,
  /** Repetición a cámara lenta del percance (uid de incidente o id de coche); onEnd al acabar (o al pararla). */
  replay: (id, onEnd) => startReplay(id, onEnd),
  stopReplay,
  replaying: () => !!replay,
  /** ¿Ha llegado ya a la barrera el coche que se ha estrellado? (para que el golpe suene a su tiempo) */
  haGolpeado: (id) => { const p = pose.get(id); return p?.fxK !== "crash" || traGolpe(p) >= 0 || p.fxTau > 5; },
  /** Fotos de los momentos clave de esta carrera: [{ src (JPEG), text, lap }]. */
  photos: () => photos.slice(),
  resize() { resize(); busyUntil = performance.now() + 400; },
  cycleCam() { busyUntil = performance.now() + 1300; setCam(CAMS[(CAMS.indexOf(camMode) + 1) % CAMS.length]); return CAM_NAME[camMode]; },
  /** Todas las cámaras ({ id, name, more }: las de «Más cámaras» con more) y poner una concreta (devuelve su nombre). */
  camList: () => [...CAMS, ...MORE_CAMS].map((id) => ({ id, name: CAM_NAME[id], more: MORE_CAMS.includes(id) })),
  setCamera(m) { if (CAM_NAME[m]) { busyUntil = performance.now() + 1300; setCam(m); } return CAM_NAME[camMode]; },
  cam: () => camMode,
  canOrbit,
  /** Orbita manualmente las cámaras Circuito o Seguir sin soltar la cámara al terminar el gesto. */
  orbit(dAz, dEl) {
    if (!canOrbit()) return;
    prepSegOrbit();
    const el0 = camMode === "circuito" ? ov.el : T.street ? 0.42 : 0.4;
    const elMin = camMode === "circuito" ? 0.24 : 0.1;
    const elMax = camMode === "circuito" ? 1.43 : 1.38;
    orb.dAz += dAz;
    orb.dEl = clamp(orb.dEl + dEl, elMin - el0, elMax - el0);
    orb.active = true; camFrom = null; camT = 1;
    busyUntil = performance.now() + 500;
  },
  /** Acerca (< 1) o aleja (> 1) la cámara en Circuito o Seguir. */
  zoomBy(factor) {
    if (!canOrbit() || !(factor > 0)) return;
    prepSegOrbit();
    const [zMin, zMax] = camMode === "circuito" ? [0.25, 1.8] : [0.35, 2.6];
    orb.zoom = clamp(orb.zoom * factor, zMin, zMax);
    orb.active = true; camFrom = null; camT = 1;
    busyUntil = performance.now() + 500;
  },
  /** Vuelve suavemente al encuadre automático de la cámara actual. */
  resetOrbit() {
    if (!orb.active) return;
    clearOrbit();
    camFrom = { pos: cur.pos.clone(), look: cur.look.clone(), fov: cur.fov };
    camT = 0;
    busyUntil = performance.now() + 900;
  },
  orbitState: () => ({ ...orb }),
  tvState: () => ({ ...tvDir, auto: isAutoTv() }),
  resetAutoTv() { tvDir.since = -1e9; tvDir.carId = null; tvDir.prio = 0; busyUntil = performance.now() + 300; },
  setLayers(l) { applyLayers(l); busyUntil = performance.now() + 250; },
  layers: () => ({ ...layers }),
  /** Coche más cercano al punto tocado (px del recuadro), o null. */
  pick(x, y) {
    let best = null, bd = 24 * 24;
    for (const p of screenPts) { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = p.id; } }
    return best;
  },
  /** Ha cambiado el coche seguido: la cámara va hacia el nuevo con suavidad. */
  selChanged() {
    busyUntil = performance.now() + 1300;
    segOn = false;
    if (camMode === "tele" && isAutoTv() && opt.selId() !== null) {
      tvDir.carId = opt.selId();
      tvDir.shot = "tele";
      tvDir.reason = "manual";
      tvDir.prio = 2;
      tvDir.since = performance.now();
      tvDir.holdMs = 7000;
      teleIdx = -1;
      camSnap = true;
      return;
    }
    if (camMode !== "circuito") {
      camFrom = { pos: cur.pos.clone(), look: cur.look.clone(), fov: cur.fov };
      camT = 0; teleIdx = -1;
    }
  },
  /** Reconstruye la geometría visual del circuito actual leyendo `getTrackVisual(track.id)` sin perder el contexto WebGL. */
  rebuildVisuals() {
    T = buildTrackData(track, track.id, opt.env, pitCalibrado ?? PIT_OFF, tramos);
    W_REAL = T.W_REAL;
    tGrid = null;
    wetMap = null;
    completar(buildWorld());
    if (opt.scale1a1) { curW = W_REAL; curVisualW = W_REAL; }
    camSnap = true;
    busyUntil = performance.now() + 300;
  },
  getEditorPit() {
    return planoBoxes(trazaBoxes(world.realPit), T.cx, T.cy);
  },
  setEditorLayerVisibility(visMap) {
    editorLayers = { ...(visMap || {}) };
    applyEditorLayers();
    busyUntil = performance.now() + 200;
  },
  setEditorCamera(cfg) {
    if (!cfg) {
      editorCam = null;
      camSnap = true;
      busyUntil = performance.now() + 250;
      return;
    }
    if (cfg.mode === "encuadre") {
      const s0 = cfg.s0 ?? 0, s1 = cfg.s1 ?? s0;
      const span = s0 === s1 ? 24 : mod(s1 - s0, T.L);
      const sm = mod(s0 + span * 0.5, T.L);
      const q = sample(sm, mkS());
      const side = cfg.side ? cfg.side : 1;
      const lat = side * W_REAL * arrAt(T.wr, sm) * 0.8;
      const az = Math.atan2(-(q.rz * side), -(q.rx * side));
      editorCam = {
        mode: "libre",
        tx: q.x + q.rx * lat,
        ty: q.y + 0.5,
        tz: q.z + q.rz * lat,
        dist: clamp(Math.max(48, span * 0.72), 28, 320),
        az,
        el: 0.62,
        fov: 42,
      };
    } else {
      editorCam = { ...cfg };
    }
    camSnap = true;
    busyUntil = performance.now() + 250;
  },
  orbitEditor(dAz, dEl) {
    if (!editorCam) {
      const dx = cur.pos.x - cur.look.x, dy = cur.pos.y - cur.look.y, dz = cur.pos.z - cur.look.z;
      const dist = Math.max(10, Math.hypot(dx, dy, dz));
      editorCam = {
        mode: "libre",
        tx: cur.look.x, ty: cur.look.y, tz: cur.look.z,
        dist,
        az: Math.atan2(dz, dx),
        el: clamp(Math.asin(clamp(dy / dist, -0.99, 0.99)), 0.08, 1.48),
        fov: cur.fov || 40,
      };
    }
    if (editorCam.mode === "libre") {
      editorCam.az += dAz;
      editorCam.el = clamp((editorCam.el ?? 0.55) + dEl, 0.08, 1.48);
      camSnap = true;
      busyUntil = performance.now() + 200;
    } else if (editorCam.mode === "abordo") {
      editorCam.yaw = clamp((editorCam.yaw ?? 0) - (dAz * 180) / Math.PI, -85, 85);
      editorCam.pitch = clamp((editorCam.pitch ?? -3) + (dEl * 180) / Math.PI, -35, 35);
      camSnap = true;
      busyUntil = performance.now() + 200;
    }
  },
  zoomEditor(factor) {
    if (!(factor > 0)) return;
    if (!editorCam) this.orbitEditor(0, 0);
    if (editorCam?.mode === "libre") {
      editorCam.dist = clamp((editorCam.dist ?? 80) * factor, 12, Math.max(800, T.E * 1.8));
      camSnap = true;
      busyUntil = performance.now() + 200;
    } else if (editorCam?.mode === "cenital") {
      editorCam.span = clamp((editorCam.span ?? 130) * factor, 24, Math.max(900, T.E * 1.6));
      camSnap = true;
      busyUntil = performance.now() + 200;
    } else if (editorCam?.mode === "abordo") {
      editorCam.fov = clamp((editorCam.fov ?? 60) * factor, 25, 95);
      camSnap = true;
      busyUntil = performance.now() + 200;
    }
  },
  panEditor(dxPx, dyPx) {
    if (!editorCam || editorCam.mode !== "libre") return;
    const d = editorCam.dist ?? 80;
    const scale = d * 0.0016;
    const az = editorCam.az ?? 0;
    const rx = -Math.sin(az), rz = Math.cos(az);
    const fx = -Math.cos(az), fz = -Math.sin(az);
    editorCam.tx += (rx * dxPx - fx * dyPx) * scale;
    editorCam.tz += (rz * dxPx - fz * dyPx) * scale;
    camSnap = true;
    busyUntil = performance.now() + 200;
  },
  getEditorCameraState: () => (editorCam ? { ...editorCam } : null),
  setEditorEnv(cfg) {
    if (cfg && typeof cfg.hour === "number" && isFinite(cfg.hour)) editorEnv.hour = clamp(cfg.hour, 0, 24);
    else if (cfg && cfg.hour === null) editorEnv.hour = undefined;
    if (cfg && typeof cfg.clouds === "number" && isFinite(cfg.clouds)) {
      editorEnv.clouds = clamp(cfg.clouds, 0, 1);
      cloudReady = wxReady = false; cloudRow = wxRow = 0; lightInit = false;
    } else if (cfg && cfg.clouds === null) {
      editorEnv.clouds = undefined;
      cloudReady = wxReady = false; cloudRow = wxRow = 0; lightInit = false;
    }
    busyUntil = performance.now() + 300;
  },
  setEditorHighlight(sel) {
    if (editorHlMesh) {
      scene.remove(editorHlMesh);
      editorHlMesh.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
      editorHlMesh = null;
    }
    if (!sel) { busyUntil = performance.now() + 150; return; }
    const grp = new THREE.Group();
    const s0 = mod(sel.s0 ?? sel.pointS ?? 0, T.L);
    const s1 = sel.s1 !== undefined ? mod(sel.s1, T.L) : s0;
    const span = sel.s1 === undefined ? 0 : (s0 <= s1 ? s1 - s0 : T.L - s0 + s1);
    const side = sel.side ?? 0;
    const qTmp = mkS();
    if (span > 1) {
      const steps = Math.max(4, Math.min(240, Math.ceil(span / 4)));
      const sides = side === 0 ? [-1, 1] : [side];
      for (const sd of sides) {
        const pos = [], idx = [];
        for (let i = 0; i <= steps; i++) {
          const s = mod(s0 + (span * i) / steps, T.L);
          sample(s, qTmp);
          const hw = W_REAL * arrAt(T.wr, s);
          const offA = sd * (hw + 0.25), offB = sd * (hw + 2.4);
          const yA = qTmp.y + 0.16 + cotaPeralte(offA, hw, arrAt(T.bank, s));
          const yB = qTmp.y + 0.16 + cotaPeralte(offB, hw, arrAt(T.bank, s));
          pos.push(qTmp.x + qTmp.rx * offA, yA, qTmp.z + qTmp.rz * offA);
          pos.push(qTmp.x + qTmp.rx * offB, yB, qTmp.z + qTmp.rz * offB);
          if (i < steps) { const b = i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthTest: false, fog: false }));
        m.renderOrder = 25;
        grp.add(m);
      }
    }
    const markers = sel.pointS !== undefined ? [sel.pointS] : (span > 1 ? [s0, s1] : [s0]);
    for (let mi = 0; mi < markers.length; mi++) {
      const ms = mod(markers[mi], T.L);
      sample(ms, qTmp);
      const hw = W_REAL * arrAt(T.wr, ms);
      const lat = (side === 0 ? 0 : side * (hw + 1.1));
      const py = qTmp.y + 0.2 + cotaPeralte(lat, hw, arrAt(T.bank, ms));
      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.45, 4.5, 12).translate(0, 2.25, 0),
        new THREE.MeshBasicMaterial({ color: mi === 0 ? 0xfacc15 : 0xf43f5e, depthTest: false, fog: false }),
      );
      cyl.position.set(qTmp.x + qTmp.rx * lat, py, qTmp.z + qTmp.rz * lat);
      cyl.renderOrder = 26;
      grp.add(cyl);
    }
    scene.add(grp);
    editorHlMesh = grp;
    busyUntil = performance.now() + 200;
  },
  pickTrackS(clientX, clientY) {
    if (!world?.road) return null;
    const rect = glc.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    const rc = new THREE.Raycaster();
    rc.setFromCamera(ndc, camera);
    const hits = rc.intersectObject(world.road, false);
    let pt = hits.length ? hits[0].point : null;
    if (!pt) {
      const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -T.hmean);
      const out = new THREE.Vector3();
      if (!rc.ray.intersectPlane(pl, out)) return null;
      pt = out;
    }
    trackDist(pt.x, pt.z);
    const sBase = tdNear * T.ds;
    const qTmp = sample(sBase, mkS());
    const dx = pt.x - qTmp.x, dz = pt.z - qTmp.z;
    const s = mod(sBase + dx * qTmp.tx + dz * qTmp.tz, T.L);
    const qRef = sample(s, mkS());
    const lat = (pt.x - qRef.x) * qRef.rx + (pt.z - qRef.z) * qRef.rz;
    return { s, side: (lat >= 0 ? 1 : -1), dist: Math.abs(lat) };
  },
  getEditorTrackInfo: () => ({ cx: T.cx, cy: T.cy, L: T.L, ds: T.ds, W_REAL }),
  /**
   * Deja listo el primer fotograma sin bloquear: compila los shaders en segundo plano (KHR_parallel_shader_compile) y
   * hace un dibujo de prueba, que sube la geometría. El lienzo tiene que estar tapado hasta que acabe.
   */
  async warmUp() {
    if (!alive3d || ctxLost) return;
    // Luces, niebla y entorno como en un fotograma de verdad. Los shaders dependen de ellos y del búfer de destino:
    // con otros valores se compila una tanda que nadie usa y el primer fotograma se para a compilar la buena.
    const vivo = () => alive3d && !ctxLost;
    await respirar();
    if (!vivo()) return;
    preparando = true;
    try { draw3d(0, performance.now()); } finally { preparando = false; }
    await respirar();
    if (!vivo()) return;
    if (!(await esperaShaders(renderer, compilaEscena, vivo))) return;
    draw3d(0, performance.now());
    await esperaGpu(renderer, vivo);
  },
  dispose() {
    alive3d = false;
    if (editorHlMesh) {
      scene.remove(editorHlMesh);
      editorHlMesh.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
      editorHlMesh = null;
    }
    world?.hd?.dispose();
    world?.texturaContacto?.dispose();
    world?.glbMats?.dispose();
    world?.trackKit?.dispose();
    glc.removeEventListener("webglcontextlost", onCtxLost);
    glc.removeEventListener("webglcontextrestored", onCtxRestored);
    scene.traverse((o) => {
      if (o.geometry && !o.userData?.sharedGeo) o.geometry.dispose();
      if (o.material && !o.userData?.sharedMat) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
    });
    cloudTex.dispose(); wxTex.dispose(); ruidoNubes.dispose(); dashTex.dispose(); seriTex.dispose(); mirTex.dispose(); blobTex.dispose(); adsTex.dispose(); signTex.dispose(); LIV_TEX.dispose(); FAN_U.tex.value?.dispose(); if (sun.shadow.map) sun.shadow.map.dispose();
    for (const g of [CAR_GEO, WHEEL_GEO, CAR_LO, WHEEL_LO, CAR_MIN, STEER_GEO, TORSO_GEO, CUERPO_GEO, CREW_STAND, CREW_CROUCH, CREW_BODY_GEO, CREW_GUN_GEO, YATE_GEO, PIT_EXIT_GANTRY_GEO, PIT_EXIT_LIT_GEO, PIT_TROLLEY_GEO, PIT_BOARD_GEO, GARAGE_RIG_GEO, BOAT_GEO, CITY_GABLE, CITY_TOP, SC_GEO, SC_BAR, extCarLoGeo, extCarGeo, extWheelGeo]) g?.dispose();
    for (const r of envResDispose) r?.dispose();
    envResDispose.length = 0;
    for (const t of Object.values(DET)) t.dispose();
    for (const t of loadedTexs) t.dispose();
    hdriCache.clear();
    _dummyTex.dispose();
    if (sunFar.shadow.map) { sunFar.shadow.map.dispose(); sunFar.shadow.map = null; }
    envScene.children[0].material.dispose(); envCube.dispose(); if (envRT) envRT.dispose(); pmrem.dispose();
    if (post) { post.rt.dispose(); post.composer.dispose(); post.ao?.dispose(); post.bloom.dispose(); post.dof?.dispose?.(); post.grade?.dispose?.(); }
    renderer.dispose(); renderer.forceContextLoss();
    opt.labels.innerHTML = "";
  },
};
} finally {
  if (!terminado) {
    alive3d = false;
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
}
