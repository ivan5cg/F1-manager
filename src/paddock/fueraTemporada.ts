// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Escenas de fuera de temporada (bloque 8 de PLAN-PADDOCK-3D.md): un visor ligero para las escenas de Blender
// (escenas/gala, mercado y presentacion) con la misma cámara de estilo Los Sims, el avatar del jefe que va donde
// tocas y la gente colocada en los SITIO_*. No monta el recinto del paddock: solo la sala.
//
// 8a: el motor y la gala. La gala tiene las mesas por equipo (por la clasificación de constructores) y una ceremonia
// con los premios del año: el presentador habla, el premiado sube al escenario desde la mesa de su equipo y su mesa
// lo celebra. Al salir por la puerta (o con «Continuar») se pasa al mercado de fichajes (8b).
import * as THREE from "three";
import { entornoDeSala, sueltaEntornoDeSala } from "./luzSala3d";
import { esc } from "../ui/common";
import { reducedMotion } from "../ui/visual";
import type { Punto2D } from "./navegacion";
import { montarInterior3D, configInterior, type InteriorMontado, type PuntoInteractivoInterior, type SitioMundo } from "./interiores";
import { jefeDeEquipo } from "./jefes";
import { opcionesDeJefe, type AnimacionPersonaje, type OpcionesPersonaje, type RolPersonaje } from "./personajes";
import { opcionesDePiloto, pilotosDeEquipo } from "./pilotos";
import {
  centroMesaGala,
  encuentrosGala,
  mesasGala,
  ordenSillasGala,
  pasosGala,
  puntoJuntoSillaGala,
  sillaGala,
  SILLAS_POR_MESA,
  type EncuentroGala,
  type EquipoGala,
  type PasoGala,
  type PremioGala,
} from "./gala";
import { clasePistaDialogo, resolverDialogo, textoResultadoDialogo } from "./dialogos";
import type { Encuentro, ResultadoEncuentro } from "../sim/encuentros";
import { factorClausulaTanteo, repartoMercado, SITIOS_MESA, type CandidatoMercado } from "./mercado";
import { LIV_STYLES, LIV_NAMES } from "../ui/livery";
import type { Librea } from "../sim/session";
import { SECOND } from "../ui/car3d";

export type CalidadEscena = 0 | 1 | 2;

export interface OpcionesGala3D {
  anio: number;
  /** Los equipos en el orden del mundial de constructores (el campeón primero). */
  equipos: EquipoGala[];
  equipoJugador: string;
  jefeJugador?: string;
  equipoPropio?: { jefe?: string } | null;
  /** Los premios de galaOf() con el equipo del premiado (si se sabe). */
  premios: PremioGala[];
  constructores?: { equipo: EquipoGala; puntos: number };
  calidad?: CalidadEscena;
  semilla?: number;
  /** Datos de la temporada para decidir los encuentros sueltos en las mesas. */
  moralDe?: (nombre: string) => number;
  rivalidadDe?: (a: string, b: string) => number;
  repRivalDe?: (equipoId: string) => number;
  resueltos?: Record<string, number>;
  /** Aplica la respuesta elegida (o -1 al ignorar) sobre la temporada. */
  onResolverEncuentro?: (enc: Encuentro, opcionIdx: number) => ResultadoEncuentro;
  /** Salir de la gala hacia el mercado de fichajes (la puerta del salón o el botón «Continuar»). */
  onContinuar: () => void;
  /** Volver a la pantalla de la temporada sin seguir. */
  onVolver: () => void;
}

/** El tablón del salón: quién está en el mercado, su equipo y si ya habéis hablado. */
function tablonMercado(anio: number, candidatos: readonly CandidatoMercado[], colorDe: (c: CandidatoMercado) => string) {
  const cv = document.createElement("canvas");
  cv.width = 1000; cv.height = 600;
  const g = cv.getContext("2d")!, FUENTE = '"Titillium Web", system-ui, sans-serif';
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const malla = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.8), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  malla.position.set(1.5, 1.7, -5.72);
  let vivo = true;
  const pinta = () => {
    g.fillStyle = "#0a1020"; g.fillRect(0, 0, 1000, 600);
    g.fillStyle = "#c79a3e"; g.fillRect(0, 0, 1000, 10);
    g.textBaseline = "middle"; g.textAlign = "left"; g.fillStyle = "#f4f6fa";
    g.font = `900 62px ${FUENTE}`; g.fillText(`MERCADO ${anio}`, 40, 66);
    g.textAlign = "right"; g.fillStyle = "#c79a3e"; g.font = `700 32px ${FUENTE}`; g.fillText(`${candidatos.length} pilotos`, 960, 70);
    candidatos.slice(0, 6).forEach((c, i) => {
      const y = 124 + i * 77;
      g.fillStyle = i % 2 ? "#111a2e" : "#16213a"; g.fillRect(30, y, 940, 68);
      g.fillStyle = colorDe(c); g.fillRect(30, y, 14, 68);
      g.textAlign = "left"; g.fillStyle = "#ffffff"; g.font = `800 38px ${FUENTE}`; g.fillText(c.nombre, 66, y + 36, 580);
      const estado = c.tanteo?.estado === "tanteado" ? "Tanteado" : c.tanteo ? "En conversación" : "Disponible";
      g.textAlign = "right"; g.fillStyle = c.tanteo ? "#e7bd62" : "#9fb0c6"; g.font = `700 30px ${FUENTE}`; g.fillText(estado, 950, y + 36);
    });
    if (!candidatos.length) { g.textAlign = "center"; g.fillStyle = "#9fb0c6"; g.font = `700 40px ${FUENTE}`; g.fillText("Sin pilotos disponibles", 500, 330); }
    tex.needsUpdate = true;
  };
  pinta();
  void document.fonts?.load(`900 40px ${FUENTE}`).then(() => { if (vivo) pinta(); }).catch(() => {});
  return { malla, dispose() { vivo = false; malla.geometry.dispose(); malla.material.dispose(); tex.dispose(); } };
}

/** La pantalla del escenario: el cartel de la gala o el premio que se está dando, con los colores del equipo. */
function pantallaGala(anio: number) {
  const cv = document.createElement("canvas");
  cv.width = 1280; cv.height = 512;
  const g = cv.getContext("2d")!, FUENTE = '"Titillium Web", system-ui, sans-serif';
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const malla = new THREE.Mesh(new THREE.PlaneGeometry(10, 4), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  malla.position.set(0, 3.5, -9.61);
  const texto = (t: string, y: number, px: number, color: string, peso = 900) => {
    g.font = `${peso} ${px}px ${FUENTE}`;
    const w = g.measureText(t).width;
    if (w > 1120) g.font = `${peso} ${Math.floor((px * 1120) / w)}px ${FUENTE}`;
    g.fillStyle = color; g.fillText(t, 640, y);
  };
  let ultimo: [PasoGala | null, EquipoGala | undefined] = [null, undefined], vivo = true;
  const pinta = (paso: PasoGala | null, equipo?: EquipoGala) => {
    ultimo = [paso, equipo];
    const f = g.createLinearGradient(0, 0, 0, 512);
    f.addColorStop(0, "#1a2038"); f.addColorStop(1, "#080a13");
    g.fillStyle = f; g.fillRect(0, 0, 1280, 512);
    const franja = (x: number, w: number, color: string) => { g.fillStyle = color; g.beginPath(); g.moveTo(x, 512); g.lineTo(x + w, 512); g.lineTo(x + w + 150, 0); g.lineTo(x + 150, 0); g.fill(); };
    const c1 = paso && equipo ? equipo.color : "#c79a3e", c2 = paso && equipo ? equipo.color2 ?? "#ffffff" : "#6d5220";
    franja(-150, 120, c1); franja(-10, 18, c2); franja(1180, 120, c1); franja(1132, 18, c2);
    g.textAlign = "center"; g.textBaseline = "middle";
    if (paso) {
      texto(paso.icono, 88, 92, "#ffffff"); texto(paso.titulo.toUpperCase(), 188, 50, "#e7bd62"); texto(paso.quien.toUpperCase(), 300, 118, "#ffffff"); texto(paso.detalle, 400, 42, "#cfd6e4", 600);
      if (equipo && equipo.nombre !== paso.quien) texto(equipo.nombre, 456, 34, "#9fb0c6", 700);
    } else { texto("🏆", 120, 120, "#ffffff"); texto(`GALA ${anio}`, 280, 170, "#e7bd62"); texto("FIN DE TEMPORADA", 400, 52, "#f3ead6", 700); }
    tex.needsUpdate = true;
  };
  pinta(null);
  void document.fonts?.load(`900 40px ${FUENTE}`).then(() => { if (vivo) pinta(...ultimo); }).catch(() => {});
  return { malla, pinta, dispose() { vivo = false; malla.geometry.dispose(); malla.material.dispose(); tex.dispose(); } };
}

/** Abre la gala 3D a pantalla completa. Devuelve una función que la cierra y libera todo. */
export async function abrirGala3D(opts: OpcionesGala3D): Promise<() => void> {
  const root = document.getElementById("app")!;
  root.innerHTML = `
  <div class="pdk-screen" id="ft-root">
    <div class="pdk-stage" id="ft-stage"><div class="pdk-fade on" id="ft-fade"></div></div>
    <div class="pdk-pins-int" id="ft-pins"></div>
    <div class="pdk-top">
      <button id="ft-back" title="Volver a la temporada">← Temporada</button>
      <div class="pdk-title"><span class="pdk-title-main">Gala de fin de temporada</span><span class="pdk-title-sub">Temporada ${opts.anio}</span></div>
      <button id="ft-enc" hidden title="Charlas pendientes en las mesas"></button>
      <button class="red" id="ft-next" title="Ir al mercado de fichajes">Continuar ▶</button>
    </div>
    <div class="ft-card" id="ft-card"></div>
    <div class="pdk-dlg-wrap" id="ft-dlg-wrap" hidden></div>
    <div class="pdk-toast" id="ft-toast" hidden></div>
  </div>`;
  const stage = root.querySelector<HTMLElement>("#ft-stage")!;
  const pins = root.querySelector<HTMLElement>("#ft-pins")!;
  const card = root.querySelector<HTMLElement>("#ft-card")!;
  const dlgWrap = root.querySelector<HTMLElement>("#ft-dlg-wrap")!;
  const encBtn = root.querySelector<HTMLButtonElement>("#ft-enc")!;
  const toast = root.querySelector<HTMLElement>("#ft-toast")!;
  const fade = root.querySelector<HTMLElement>("#ft-fade")!;

  let vivo = true;
  let cerrar = () => {}, pantallaMontada: ReturnType<typeof pantallaGala> | undefined;
  const salir = (fn: () => void) => { if (!vivo) return; cerrar(); fn(); };
  root.querySelector<HTMLButtonElement>("#ft-back")!.onclick = () => salir(opts.onVolver);
  root.querySelector<HTMLButtonElement>("#ft-next")!.onclick = () => salir(opts.onContinuar);

  let toastT: number | null = null;
  const aviso = (t: string) => {
    toast.textContent = t;
    toast.hidden = false;
    if (toastT !== null) window.clearTimeout(toastT);
    toastT = window.setTimeout(() => { toast.hidden = true; }, 2600);
  };

  const escena = crearVisorEscena({
    contenedor: stage,
    capaPins: pins,
    calidad: opts.calidad ?? 2,
    onAviso: aviso,
  });
  cerrar = () => {
    vivo = false;
    escena.dispose();
    pantallaMontada?.dispose();
    if (toastT !== null) window.clearTimeout(toastT);
  };

  const mio = opts.equipos.find((e) => e.id === opts.equipoJugador) ?? opts.equipos[0];
  const jefe = jefeDeEquipo(mio.id, { equipoPropio: opts.equipoPropio, jefeOverride: opts.jefeJugador });
  const semilla = opts.semilla ?? 2026;
  const montado = await escena.montar("gala", mio, jefe.ficha, semilla, {
    gp: `Gala ${opts.anio}`, vecinos: opts.equipos, equipoCoches: opts.constructores?.equipo ?? opts.equipos[0],
  });
  if (!vivo) return cerrar;
  if (!montado) {
    // sin la pieza (o sin WebGL): la gala sigue en 2D, se pasa directamente al fin de temporada
    salir(opts.onContinuar);
    return () => {};
  }
  fade.classList.remove("on");

  const pantalla = pantallaMontada = pantallaGala(opts.anio);
  montado.scene.add(pantalla.malla);

  // ---------------------------------------------------------------- gente: mesas por equipo, encuentros y presentador
  const mesas = mesasGala(opts.equipos, opts.equipoJugador);
  const encuentros = encuentrosGala({
    mesas,
    equipoJugador: opts.equipoJugador,
    semilla,
    moralDe: opts.moralDe,
    rivalidadDe: opts.rivalidadDe,
    repRivalDe: opts.repRivalDe,
    resueltos: opts.resueltos,
  });

  const sitio = new Map(montado.sitios.map((s) => [s.nombre, s] as [string, SitioMundo]));
  const limite = configInterior("gala").maxNpcsPorCalidad[opts.calidad ?? 2] ?? 30;
  type Puesto = { s: SitioMundo; rol: RolPersonaje; anim: AnimacionPersonaje; color: string; color2?: string; mesa?: number; silla?: number; opciones?: Partial<OpcionesPersonaje> };
  const puestos: Puesto[] = [];
  const presentador = sitio.get("SITIO_presentador_1");
  if (presentador) puestos.push({ s: presentador, rol: "fia", anim: "hablar", color: "#1b2a4a", color2: "#e8eaee" });

  // Priorizar las sillas de los interlocutores de encuentros para que siempre estén presentes incluso en q0
  const ordenSillas = ordenSillasGala();
  const sillasPrioritarias = encuentros.map((eg) => sillaGala(eg.mesa, eg.silla));
  const sillasOrdenFinal = [
    ...sillasPrioritarias,
    ...ordenSillas.filter((n) => !sillasPrioritarias.includes(n)),
  ];

  for (const nombre of sillasOrdenFinal) {
    if (puestos.length >= limite) break;
    const n = Number(nombre.split("_").pop()) - 1;
    const mesa = Math.floor(n / SILLAS_POR_MESA), silla = n % SILLAS_POR_MESA;
    const eq = mesas[mesa];
    const s = sitio.get(nombre);
    if (!eq || !s) continue;
    const rol: RolPersonaje = silla === 0 || silla === 1 ? "piloto" : silla === 3 ? "jefe" : "vip";
    // en cada mesa, sus dos pilotos (sillas 0 y 1) y su jefe (silla 3), con su cara y los colores de su equipo
    let opciones: Partial<OpcionesPersonaje> | undefined;
    if (rol === "piloto") {
      const nombre = pilotosDeEquipo(eq.id)[silla];
      if (nombre) opciones = opcionesDePiloto(nombre, eq.color, eq.color2 ?? "#f4f4f4", { equipoId: eq.id });
    } else if (rol === "jefe") {
      opciones = opcionesDeJefe(jefeDeEquipo(eq.id).ficha, eq.color, eq.color2 ?? "#f4f4f4", { equipoId: eq.id });
    }
    puestos.push({ s, rol, anim: silla % 2 ? "sentado" : "sentado_hablar", color: eq.color, color2: eq.color2, mesa, silla, opciones });
  }
  const colocar = () => montado.personajes.colocarEnSitios(puestos.map((p, i) => ({
    x: p.s.x, y: p.s.y, z: p.s.z, yaw: p.s.yaw, rol: p.rol, animacion: p.anim, color: p.color, color2: p.color2 ?? "#f4f4f4", opciones: p.opciones,
    genero: i % 3 === 1 ? "mujer" : "hombre",
  })));
  colocar();
  const indicePuesto = (mesa: number, silla: number) => puestos.findIndex((p) => p.mesa === mesa && p.silla === silla);
  const mesaDe = (equipoId?: string) => (equipoId ? mesas.findIndex((m) => m?.id === equipoId) : -1);

  // ---------------------------------------------------------------- encuentros sueltos en las mesas
  const pasos = pasosGala(opts.premios, opts.equipoJugador, opts.constructores);
  const premiado = montado.anclaMundo("SITIO_premiado_1");
  let actual = -1;
  let enEscena: number[] = []; // índices de puestos que se han levantado (el premiado y su mesa)
  const enCeremonia = () => actual >= 0 && actual < pasos.length;

  const dialogosUsados = new Set<string>();
  const ultimoToqueEnc = new Map<string, number>();
  const acercados = new Map<string, number>(); // encuentro.id -> índice de puesto levantado para saludar
  let encuentroObjetivo: EncuentroGala | null = null;
  let encuentroAbierto: EncuentroGala | null = null;

  const pendientes = () => encuentros.filter((eg) => eg.encuentro.resuelto === undefined);

  const sentarAcercado = (encId: string) => {
    const idx = acercados.get(encId);
    if (idx === undefined) return;
    acercados.delete(encId);
    const p = puestos[idx];
    if (p) montado.personajes.devolverNpc(idx, { x: p.s.x, y: p.s.y, z: p.s.z, yaw: p.s.yaw, animacion: p.anim });
  };

  const sentarTodosAcercados = () => {
    for (const id of [...acercados.keys()]) sentarAcercado(id);
  };

  const abrirDialogo = (eg: EncuentroGala) => {
    if (enCeremonia() || eg.encuentro.resuelto !== undefined || encuentroAbierto) return;
    encuentroObjetivo = null;
    encuentroAbierto = eg;
    const enc = eg.encuentro;
    const idx = indicePuesto(eg.mesa, eg.silla);
    if (idx >= 0) {
      const p = puestos[idx];
      escena.enfocar({ x: p.s.x, z: p.s.z }, 12, 0.56);
      montado.personajes.animarNpc(idx, "hablar");
    }

    const dlg = resolverDialogo(enc, dialogosUsados);
    dlgWrap.hidden = false;
    dlgWrap.innerHTML = `
      <div class="pdk-dlg">
        <div class="pdk-dlg-hd">
          <div>
            <div class="pdk-dlg-title">${esc(dlg.titulo)}</div>
            <div class="pdk-dlg-sub">${esc(dlg.subtitulo)}</div>
          </div>
          <button type="button" id="pdk-dlg-x" aria-label="Cerrar">✕</button>
        </div>
        <div class="pdk-dlg-line">«${esc(dlg.linea)}»</div>
        <div class="pdk-dlg-opts">
          ${dlg.opciones.map((o, i) => `
            <button type="button" class="pdk-dlg-opt" data-opt="${i}">
              <span class="opt-txt">${esc(o.texto)}</span>
              ${o.pista ? `<small class="pdk-pill ${clasePistaDialogo(o.pista)}">${esc(o.pista)}</small>` : ""}
            </button>`).join("")}
          <button type="button" class="pdk-dlg-opt ign" data-opt="-1">${esc(dlg.textoIgnorar)}</button>
        </div>
      </div>`;

    const cerrarDlg = () => {
      dlgWrap.hidden = true;
      dlgWrap.innerHTML = "";
      encuentroAbierto = null;
    };
    dlgWrap.querySelector<HTMLButtonElement>("#pdk-dlg-x")!.onclick = cerrarDlg;
    dlgWrap.onclick = (ev) => { if (ev.target === dlgWrap) cerrarDlg(); };
    dlgWrap.querySelectorAll<HTMLButtonElement>("[data-opt]").forEach((b) => {
      b.onclick = () => {
        const optIdx = Number(b.dataset.opt);
        cerrarDlg();
        if (opts.onResolverEncuentro) {
          const res = opts.onResolverEncuentro(enc, optIdx);
          aviso(textoResultadoDialogo(enc, res));
        } else {
          enc.resuelto = optIdx;
          aviso(optIdx < 0 ? `Dejas pasar la charla con ${enc.quien}.` : `${enc.quien} toma nota de tu respuesta.`);
        }
        sentarAcercado(enc.id);
        if (idx >= 0) {
          const p = puestos[idx];
          montado.personajes.devolverNpc(idx, { x: p.s.x, y: p.s.y, z: p.s.z, yaw: p.s.yaw, animacion: p.anim });
        }
        refrescarEncuentrosUI();
        if (actual < 0) tarjetaInicio();
        else if (actual >= pasos.length) tarjetaFinal();
      };
    });
  };

  const acercarseAEncuentro = (eg: EncuentroGala, forzarAbrir = false) => {
    if (enCeremonia()) {
      aviso("La ceremonia está en marcha · Habla con las mesas al terminar");
      return;
    }
    if (eg.encuentro.resuelto !== undefined) return;
    const idx = indicePuesto(eg.mesa, eg.silla);
    const p = idx >= 0 ? puestos[idx] : undefined;
    if (!p) { abrirDialogo(eg); return; }
    const destino = puntoJuntoSillaGala(eg.mesa, p.s);
    const av = montado.personajes.avatar.pos;
    if (forzarAbrir || Math.hypot(av.x - destino.x, av.z - destino.z) <= 2.4) {
      abrirDialogo(eg);
      return;
    }
    encuentroObjetivo = eg;
    escena.irA(destino);
  };

  const refrescarEncuentrosUI = () => {
    const pend = pendientes();
    if (enCeremonia() || !pend.length) {
      escena.fijarPersonas([]);
      encBtn.hidden = true;
      return;
    }
    encBtn.hidden = false;
    encBtn.textContent = `${pend[0].encuentro.icono} ${pend.length}`;
    const rotulos: PersonaEscena[] = [];
    for (const eg of pend) {
      const idx = indicePuesto(eg.mesa, eg.silla);
      const p = idx >= 0 ? puestos[idx] : undefined;
      const eq = mesas[eg.mesa];
      if (!p || !eq) continue;
      const ap = eg.encuentro.quien.split(" ").slice(1).join(" ") || eg.encuentro.quien;
      rotulos.push({
        id: eg.encuentro.id,
        etiqueta: ap,
        icono: eg.encuentro.icono,
        color: eq.color,
        x: p.s.x,
        y: p.s.y,
        z: p.s.z,
        destacado: true,
        alTocar: () => {
          const ahora = performance.now();
          const prev = ultimoToqueEnc.get(eg.encuentro.id) ?? 0;
          ultimoToqueEnc.set(eg.encuentro.id, ahora);
          acercarseAEncuentro(eg, ahora - prev < 420);
        },
      });
    }
    escena.fijarPersonas(rotulos);
  };

  encBtn.onclick = () => {
    const sig = pendientes()[0];
    if (sig) acercarseAEncuentro(sig, true);
  };

  // Tocar una mesa o a una persona con encuentro en el suelo 3D
  escena.alTocarSuelo((punto) => {
    if (encuentroAbierto) return true;
    const pend = pendientes();
    for (const eg of pend) {
      const cm = centroMesaGala(eg.mesa);
      const idx = indicePuesto(eg.mesa, eg.silla);
      const p = idx >= 0 ? puestos[idx] : undefined;
      const cercaMesa = Math.hypot(punto.x - cm.x, punto.z - cm.z) <= 2.15;
      const cercaPersona = p ? Math.hypot(punto.x - p.s.x, punto.z - p.s.z) <= 1.4 : false;
      if (cercaMesa || cercaPersona) {
        acercarseAEncuentro(eg);
        return true;
      }
    }
    encuentroObjetivo = null;
    return false;
  });

  // Llegada del avatar a la mesa objetivo o acercamiento espontáneo de un asistente cercano
  escena.alActualizar((av) => {
    if (enCeremonia() || encuentroAbierto) return;
    if (encuentroObjetivo) {
      const idx = indicePuesto(encuentroObjetivo.mesa, encuentroObjetivo.silla);
      const p = idx >= 0 ? puestos[idx] : undefined;
      if (!p) { abrirDialogo(encuentroObjetivo); return; }
      const dest = puntoJuntoSillaGala(encuentroObjetivo.mesa, p.s);
      const dist = Math.hypot(av.x - dest.x, av.z - dest.z);
      if (dist <= 1.35 || (!montado.personajes.avatar.camino.length && dist <= 2.9)) {
        abrirDialogo(encuentroObjetivo);
        return;
      }
    }
    // Si paseas junto a una mesa con encuentro pendiente, el asistente se levanta un paso a saludarte
    for (const eg of pendientes()) {
      if (acercados.has(eg.encuentro.id)) continue;
      const idx = indicePuesto(eg.mesa, eg.silla);
      const p = idx >= 0 ? puestos[idx] : undefined;
      if (!p) continue;
      const dist = Math.hypot(av.x - p.s.x, av.z - p.s.z);
      if (dist <= 3.8) {
        acercados.set(eg.encuentro.id, idx);
        const borde = puntoJuntoSillaGala(eg.mesa, p.s, 1.85);
        const yaw = Math.atan2(av.x - borde.x, av.z - borde.z);
        montado.personajes.llevarNpc(idx, borde, { x: borde.x, y: 0, z: borde.z, yaw, animacion: "hablar" });
        aviso(`${eg.encuentro.icono} ${eg.encuentro.quien} quiere hablar contigo en su mesa`);
        break;
      }
    }
  });

  // ---------------------------------------------------------------- ceremonia
  const restaurar = () => {
    for (const i of enEscena) {
      const p = puestos[i];
      montado.personajes.devolverNpc(i, { x: p.s.x, y: p.s.y, z: p.s.z, yaw: p.s.yaw, animacion: p.anim });
    }
    enEscena = [];
  };

  const mostrarPaso = (i: number) => {
    restaurar();
    sentarTodosAcercados();
    encuentroObjetivo = null;
    if (encuentroAbierto) {
      dlgWrap.hidden = true;
      dlgWrap.innerHTML = "";
      encuentroAbierto = null;
    }
    actual = i;
    refrescarEncuentrosUI();
    const paso: PasoGala | undefined = pasos[i];
    if (!paso) { tarjetaFinal(); return; }
    const mesa = mesaDe(paso.equipoId);
    // sube el protagonista de la mesa del equipo: el piloto premiado, o el jefe (silla 3) si es el de constructores
    const silla = paso.titulo === "Campeón de constructores" ? 3 : puestos.find((p) => p.mesa === mesa && p.opciones?.nombre === paso.quien)?.silla ?? 0;
    const idx = mesa >= 0 ? indicePuesto(mesa, silla) : -1;
    pantalla.pinta(paso, mesa >= 0 ? mesas[mesa] : undefined);
    if (idx >= 0 && premiado) {
      const p = puestos[idx];
      const pie: Punto2D = { x: p.s.x < 0 ? -4.5 : 4.5, z: -4.2 };
      // desde una mesa lejana ya sale de la alfombra: si no, el escenario se queda vacío casi diez segundos
      if (Math.hypot(p.s.x - pie.x, p.s.z - pie.z) > 7) montado.personajes.devolverNpc(idx, { x: p.s.x < 0 ? -2.5 : 2.5, y: 0, z: 2.2, yaw: Math.PI, animacion: "parado" });
      montado.personajes.llevarNpc(idx, pie, { x: premiado.x, y: premiado.y, z: premiado.z, yaw: premiado.yaw, animacion: "celebrar" });
      enEscena.push(idx);
      // su mesa se levanta a aplaudir
      for (let k = 0; k < SILLAS_POR_MESA; k++) {
        if (k === silla) continue;
        const j = indicePuesto(mesa, k);
        if (j >= 0) { montado.personajes.devolverNpc(j, { x: puestos[j].s.x, y: puestos[j].s.y, z: puestos[j].s.z, yaw: puestos[j].s.yaw, animacion: "celebrar" }); enEscena.push(j); }
      }
    }
    escena.enfocar({ x: 0, z: -5.4 }, 15.5, 0.44);
    const final = i === pasos.length - 1;
    card.innerHTML = `<div class="ft-award${paso.esTuyo ? " mine" : ""}">
      <div class="ft-k">${esc(paso.frase)}</div>
      <div class="ft-t"><span class="ft-i">${paso.icono}</span> ${esc(paso.titulo)}</div>
      <div class="ft-w">${esc(paso.quien)}${paso.esTuyo ? ` <span class="ft-tuyo">tu equipo</span>` : ""}</div>
      <div class="ft-d">${esc(paso.detalle)}</div>
      <div class="ft-b"><span class="ft-n">${i + 1} de ${pasos.length}</span><button id="ft-skip">Saltar</button><button class="red" id="ft-go">${final ? "Terminar la gala" : "Siguiente premio ▶"}</button></div>
    </div>`;
    card.querySelector<HTMLButtonElement>("#ft-go")!.onclick = () => mostrarPaso(i + 1);
    card.querySelector<HTMLButtonElement>("#ft-skip")!.onclick = () => mostrarPaso(pasos.length);
  };

  const notaEncuentros = () => {
    const n = pendientes().length;
    if (!n) return "";
    return n === 1
      ? " Queda 1 charla pendiente en las mesas: toca la burbuja o la mesa."
      : ` Hay ${n} charlas pendientes en las mesas: toca una burbuja o acércate a su mesa.`;
  };

  const tarjetaFinal = () => {
    actual = pasos.length;
    pantalla.pinta(null);
    refrescarEncuentrosUI();
    escena.enfocar({ x: 0, z: 2 }, 30, 0.9);
    card.innerHTML = `<div class="ft-award">
      <div class="ft-k">Se acabó la gala</div>
      <div class="ft-t">Toca la puerta del salón o «Continuar» para ir al mercado de fichajes</div>
      <div class="ft-d">Renovaciones, mercado de fichajes y desarrollo de invierno para ${opts.anio + 1}.${notaEncuentros()}</div>
      <div class="ft-b"><button id="ft-again">Ver otra vez</button><button class="red" id="ft-cont">Continuar ▶</button></div>
    </div>`;
    card.querySelector<HTMLButtonElement>("#ft-again")!.onclick = () => mostrarPaso(0);
    card.querySelector<HTMLButtonElement>("#ft-cont")!.onclick = () => salir(opts.onContinuar);
  };

  const tarjetaInicio = () => {
    refrescarEncuentrosUI();
    card.innerHTML = `<div class="ft-award">
      <div class="ft-k">Temporada ${opts.anio}</div>
      <div class="ft-t">🎬 Bienvenido a la gala</div>
      <div class="ft-d">Cada equipo tiene su mesa, por orden del mundial de constructores. Pasea entre las mesas o empieza la ceremonia: ${pasos.length} ${pasos.length === 1 ? "premio" : "premios"}.${notaEncuentros()}</div>
      <div class="ft-b"><button id="ft-cont0">Ir al mercado</button><button class="red" id="ft-start">Empezar la ceremonia</button></div>
    </div>`;
    card.querySelector<HTMLButtonElement>("#ft-start")!.onclick = () => mostrarPaso(0);
    card.querySelector<HTMLButtonElement>("#ft-cont0")!.onclick = () => salir(opts.onContinuar);
  };
  tarjetaInicio();

  escena.alActivar((p) => {
    if (p.tipo === "puerta" && p.destino === "salida") salir(opts.onContinuar);
    else if (p.tipo === "uso") {
      if (actual < 0 || actual >= pasos.length) mostrarPaso(0);
      else aviso("La ceremonia ya está en marcha");
    }
  });
  return cerrar;
}

// =====================================================================================================
// Mercado de fichajes (8b)
// =====================================================================================================

export interface PilotoPropioMercado {
  abrev: string;
  nombre: string;
  edad: number;
  ritmo: number;
  contratoHasta: number;
  acaba: boolean;
  seRetira: boolean;
  noRenueva: boolean;
  moral: number;
}

export interface OpcionesMercado3D {
  /** El año que acaba (el mercado es para el siguiente). */
  anio: number;
  equipos: EquipoGala[];
  equipoJugador: string;
  jefeJugador?: string;
  equipoPropio?: { jefe?: string } | null;
  mios: PilotoPropioMercado[];
  /** Candidatos ya ordenados (los tanteados primero): mercadoDeInvierno() de nextSeason.ts. */
  candidatos: CandidatoMercado[];
  calidad?: CalidadEscena;
  semilla?: number;
  /** Ir a la mesa: renovar, cambiar pilotos, personal e invierno (el fin de temporada de siempre). */
  onNegociar: () => void;
  onVolver: () => void;
}

const estadoContrato = (m: PilotoPropioMercado) =>
  m.seRetira ? "se retira" : m.noRenueva ? "no quiere renovar" : m.acaba ? "acaba contrato" : `contrato hasta ${m.contratoHasta}`;

/** Abre el salón del mercado de fichajes en 3D. Devuelve una función que lo cierra. */
export async function abrirMercado3D(opts: OpcionesMercado3D): Promise<() => void> {
  const root = document.getElementById("app")!;
  const sig = opts.anio + 1;
  root.innerHTML = `
  <div class="pdk-screen" id="ft-root">
    <div class="pdk-stage" id="ft-stage"><div class="pdk-fade on" id="ft-fade"></div></div>
    <div class="pdk-pins-int" id="ft-pins"></div>
    <div class="pdk-top">
      <button id="ft-back" title="Volver a la temporada">← Temporada</button>
      <div class="pdk-title"><span class="pdk-title-main">Mercado de fichajes</span><span class="pdk-title-sub">Temporada ${sig}</span></div>
      <button class="red" id="ft-next" title="Ir a la mesa de negociación">Negociar ▶</button>
    </div>
    <div class="ft-card" id="ft-card"></div>
    <div class="pdk-toast" id="ft-toast" hidden></div>
  </div>`;
  const stage = root.querySelector<HTMLElement>("#ft-stage")!;
  const pins = root.querySelector<HTMLElement>("#ft-pins")!;
  const card = root.querySelector<HTMLElement>("#ft-card")!;
  const toast = root.querySelector<HTMLElement>("#ft-toast")!;
  const fade = root.querySelector<HTMLElement>("#ft-fade")!;
  let vivo = true;
  let cerrar = () => {}, tablon: ReturnType<typeof tablonMercado> | undefined;
  const salir = (fn: () => void) => { if (!vivo) return; cerrar(); fn(); };
  root.querySelector<HTMLButtonElement>("#ft-back")!.onclick = () => salir(opts.onVolver);
  root.querySelector<HTMLButtonElement>("#ft-next")!.onclick = () => salir(opts.onNegociar);
  let toastT: number | null = null;
  const aviso = (t: string) => {
    toast.textContent = t;
    toast.hidden = false;
    if (toastT !== null) window.clearTimeout(toastT);
    toastT = window.setTimeout(() => { toast.hidden = true; }, 2600);
  };

  const escena = crearVisorEscena({ contenedor: stage, capaPins: pins, calidad: opts.calidad ?? 2, onAviso: aviso });
  cerrar = () => {
    vivo = false;
    escena.dispose();
    tablon?.dispose();
    if (toastT !== null) window.clearTimeout(toastT);
  };
  const mio = opts.equipos.find((e) => e.id === opts.equipoJugador) ?? opts.equipos[0];
  const jefe = jefeDeEquipo(mio.id, { equipoPropio: opts.equipoPropio, jefeOverride: opts.jefeJugador });
  const montado = await escena.montar("mercado", mio, jefe.ficha, opts.semilla ?? 2026);
  if (!vivo) return cerrar;
  if (!montado) {
    salir(opts.onNegociar);
    return () => {};
  }
  fade.classList.remove("on");
  const colorDe = (c: CandidatoMercado) => opts.equipos.find((e) => e.id === c.equipoId)?.color ?? (c.serie ? "#c9a227" : "#6b7686");
  tablon = tablonMercado(sig, opts.candidatos, colorDe);
  montado.scene.add(tablon.malla);

  // ---------------------------------------------------------------- gente
  const sitio = new Map(montado.sitios.map((x) => [x.nombre, x] as [string, SitioMundo]));
  type Puesto = { s: SitioMundo; rol: RolPersonaje; anim: AnimacionPersonaje; color: string; color2?: string; opciones?: Partial<OpcionesPersonaje> };
  const puestos: Puesto[] = [];
  const rotulos: PersonaEscena[] = [];
  opts.mios.slice(0, 2).forEach((m, i) => {
    const s = sitio.get(SITIOS_MESA.pilotos[i]);
    if (!s) return;
    puestos.push({ s, rol: "piloto", anim: i ? "sentado" : "sentado_hablar", color: mio.color, color2: mio.color2, opciones: opcionesDePiloto(m.nombre, mio.color, mio.color2 ?? "#f4f4f4", { equipoId: mio.id, deCalle: true }) });
    rotulos.push({ id: `mio_${m.abrev}`, etiqueta: m.nombre, icono: m.noRenueva ? "⚠️" : "🏎️", color: mio.color, x: s.x, y: 0, z: s.z, destacado: m.noRenueva, alTocar: () => tarjetaMio(m) });
  });
  for (const nombre of SITIOS_MESA.agentes) {
    const s = sitio.get(nombre);
    if (s) puestos.push({ s, rol: "vip", anim: "sentado_hablar", color: "#2b2f3a", color2: "#d9dce2" });
  }
  const camarero = sitio.get("SITIO_camarero_1");
  if (camarero) puestos.push({ s: camarero, rol: "vip", anim: "parado", color: "#e8eaee", color2: "#2b2f3a" });
  const limite = configInterior("mercado").maxNpcsPorCalidad[opts.calidad ?? 2] ?? 12;
  for (const { sitio: nombre, c } of repartoMercado(opts.candidatos)) {
    const s = sitio.get(nombre);
    if (!s || puestos.length >= limite) continue;
    const dePie = nombre.startsWith("SITIO_de_pie");
    puestos.push({ s, rol: "piloto", anim: dePie ? (puestos.length % 2 ? "hablar" : "parado") : "sentado", color: colorDe(c), color2: "#f4f4f4", opciones: opcionesDePiloto(c.nombre, colorDe(c), "#f4f4f4", { equipoId: c.equipoId, deCalle: true }) });
    rotulos.push({
      id: `cand_${c.abrev}`, etiqueta: c.nombre, icono: c.tanteo?.estado === "tanteado" ? "🤝" : c.tanteo ? "💬" : "👤",
      color: colorDe(c), x: s.x, y: 0, z: s.z, destacado: !!c.tanteo, alTocar: () => tarjetaCandidato(c),
    });
  }
  // dos representantes haciendo tiempo en las butacas
  if ((opts.calidad ?? 2) > 0) for (const [i, nombre] of ["SITIO_agente_1", "SITIO_agente_2"].entries()) {
    const s = sitio.get(nombre);
    if (s) puestos.push({ s, rol: "vip", anim: i ? "sentado" : "sentado_hablar", color: i ? "#5a3b2e" : "#26364f", color2: "#d9dce2" });
  }
  // Garantizar al menos 3 agentes/directivos en el salón del mercado aunque la lista de candidatos venga vacía
  if (puestos.length < 3) {
    const ocupados = new Set(puestos.map((p) => p.s.nombre));
    const respaldo: { nombre: string; rol: RolPersonaje; anim: AnimacionPersonaje; color: string }[] = [
      { nombre: "SITIO_sentado_1", rol: "vip", anim: "sentado_hablar", color: "#2b3240" },
      { nombre: "SITIO_sentado_5", rol: "jefe", anim: "sentado", color: "#1e3a5f" },
      { nombre: "SITIO_de_pie_2", rol: "vip", anim: "parado", color: "#3b2f2f" },
    ];
    for (const r of respaldo) {
      if (puestos.length >= 4) break;
      if (ocupados.has(r.nombre)) continue;
      const s = sitio.get(r.nombre);
      if (s) {
        puestos.push({ s, rol: r.rol, anim: r.anim, color: r.color, color2: "#e2e6ee" });
        ocupados.add(r.nombre);
      }
    }
  }
  montado.personajes.colocarEnSitios(puestos.map((p, i) => ({
    x: p.s.x, y: p.s.y, z: p.s.z, yaw: p.s.yaw, rol: p.rol, animacion: p.anim, color: p.color, color2: p.color2 ?? "#f4f4f4", opciones: p.opciones,
    genero: i % 4 === 3 ? "mujer" : "hombre",
  })));
  escena.fijarPersonas(rotulos.map((r, i) => ({ ...r, alto: i % 2 ? 0.55 : 0 })));

  // ---------------------------------------------------------------- tarjetas
  const botones = (extra = "") => `<div class="ft-b">${extra}<button class="red" data-neg>Negociar en la mesa ▶</button></div>`;
  const cableado = () => {
    card.querySelector<HTMLButtonElement>("[data-neg]")!.onclick = () => salir(opts.onNegociar);
    const v = card.querySelector<HTMLButtonElement>("[data-volver]");
    if (v) v.onclick = () => tarjetaInicio();
  };
  const tanteados = opts.candidatos.filter((c) => c.tanteo?.estado === "tanteado");
  const tarjetaInicio = () => {
    card.innerHTML = `<div class="ft-award">
      <div class="ft-k">Temporada ${sig}</div>
      <div class="ft-t">🤝 Salón del mercado de fichajes</div>
      <div class="ft-d">${opts.mios.map((m) => `<b>${esc(m.nombre)}</b>: ${esc(estadoContrato(m))}`).join(" · ")}</div>
      <div class="ft-d">${tanteados.length ? `Han venido los que tanteaste: ${tanteados.slice(0, 3).map((c) => esc(c.nombre)).join(", ")}. ` : ""}Toca a cualquiera para ver qué pide, o ve a la mesa a cerrar los contratos.</div>
      ${botones()}
    </div>`;
    cableado();
  };
  const tarjetaMio = (m: PilotoPropioMercado) => {
    card.innerHTML = `<div class="ft-award${m.noRenueva ? " mine" : ""}">
      <div class="ft-k">Tu piloto</div>
      <div class="ft-w">${esc(m.nombre)}</div>
      <div class="ft-d">${m.edad} años en ${sig} · ritmo ${m.ritmo} · moral ${m.moral}</div>
      <div class="ft-d">${esc(estadoContrato(m))}${m.noRenueva && !m.seRetira ? ": está harto del equipo, habrá que buscarle sustituto" : ""}</div>
      ${botones(`<button data-volver>Volver</button>`)}
    </div>`;
    cableado();
  };
  const tarjetaCandidato = (c: CandidatoMercado) => {
    card.innerHTML = `<div class="ft-award${c.tanteo ? " mine" : ""}">
      <div class="ft-k">${c.tanteo?.estado === "tanteado" ? "🤝 Lo tanteaste durante el año" : c.tanteo ? "💬 Sonó para tu equipo" : "Candidato"}</div>
      <div class="ft-w">${esc(c.nombre)}</div>
      <div class="ft-d">${c.edad} años en ${sig} · ritmo ${c.ritmo} · ${c.equipo ? esc(c.equipo) : c.serie ? esc(c.serie) : "libre"}</div>
      <div class="ft-d">Pide ${c.pide} M al año${c.clausula ? ` · cláusula ${c.clausula} M${factorClausulaTanteo(c.tanteo) < 1 ? " (rebajada: quiere venir)" : ""}` : c.equipo ? " · acaba contrato" : ""}${c.tanteo ? ` · interés ${c.tanteo.interes}` : ""}</div>
      ${botones(`<button data-volver>Volver</button>`)}
    </div>`;
    cableado();
  };
  tarjetaInicio();

  escena.alActivar((p) => {
    if (p.tipo === "puerta" && p.destino === "salida") salir(opts.onNegociar);
    else if (p.tipo === "uso") salir(opts.onNegociar);
  });
  return cerrar;
}

// =====================================================================================================
// Presentación del coche (8c)
// =====================================================================================================

/** Segundos colores que se pueden elegir al retocar la librea (los mismos del creador de equipo). */
export const COLORES_2_LIBREA = ["#16181c", "#F5F5F5", "#FFD60A", "#FF6B00", "#E10600", "#E91E63", "#8E24AA", "#1E88E5", "#00ACC1", "#43A047", "#8D6E63"];

export interface OpcionesPresentacion3D {
  /** El año que empieza. */
  anio: number;
  equipo: EquipoGala;
  equipoId: string;
  jefeJugador?: string;
  equipoPropio?: { jefe?: string } | null;
  /** Tus dos pilotos de la temporada nueva (nombre y abreviatura). */
  pilotos: { nombre: string; abrev: string }[];
  /** La librea actual (null: la del equipo, sin retocar). */
  librea: Librea | null;
  /** Segundo color que lleva ahora el coche (por defecto, el de la librea o el del equipo). */
  color2?: string;
  calidad?: CalidadEscena;
  semilla?: number;
  /** Guardar la librea retocada (la usan el paddock, los circuitos y las repeticiones). */
  onLibrea: (l: Librea) => void;
  /** Seguir: al test de Barcelona o a la temporada. */
  onSeguir: () => void;
}

/** El muro de pantallas de la presentación: el equipo, el año y los dos pilotos, con los colores de la librea. */
function muroPresentacion(equipo: EquipoGala, anio: number, pilotos: { nombre: string }[]) {
  const cv = document.createElement("canvas");
  cv.width = 2048; cv.height = 398;
  const g = cv.getContext("2d")!, FUENTE = '"Titillium Web", system-ui, sans-serif';
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const malla = new THREE.Mesh(new THREE.PlaneGeometry(22.6, 4.39), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  malla.position.set(0, 3.6, -8.55);
  let vivo = true, segundo = equipo.color2 ?? "#f4f4f4";
  const texto = (t: string, x: number, y: number, px: number, ancho: number, color: string, alinea: CanvasTextAlign = "center") => {
    g.font = `italic 900 ${px}px ${FUENTE}`;
    const w = g.measureText(t).width;
    if (w > ancho) g.font = `italic 900 ${Math.floor((px * ancho) / w)}px ${FUENTE}`;
    g.textAlign = alinea; g.fillStyle = color; g.fillText(t, x, y);
  };
  const pinta = (color2 = segundo) => {
    segundo = color2;
    const f = g.createLinearGradient(0, 0, 0, 398);
    f.addColorStop(0, "#171b26"); f.addColorStop(1, "#07090e");
    g.fillStyle = f; g.fillRect(0, 0, 2048, 398);
    const franja = (x: number, w: number, color: string, alfa = 1) => { g.globalAlpha = alfa; g.fillStyle = color; g.beginPath(); g.moveTo(x, 398); g.lineTo(x + w, 398); g.lineTo(x + w + 170, 0); g.lineTo(x + 170, 0); g.fill(); g.globalAlpha = 1; };
    for (let k = 0; k < 12; k++) franja(-160 + k * 190, 60, equipo.color, 0.07);
    franja(500, 58, equipo.color); franja(572, 14, segundo); franja(1292, 58, equipo.color); franja(1264, 14, segundo);
    g.textBaseline = "middle";
    texto(equipo.nombre.toUpperCase(), 1010, 160, 190, 560, "#ffffff"); texto(String(anio), 1000, 306, 120, 500, equipo.color);
    pilotos.slice(0, 2).forEach((p, i) => {
      const [nombre, ...ap] = p.nombre.toUpperCase().split(" "), x = i ? 1770 : 290;
      texto(nombre, x, 138, 56, 420, "#b9c3d4"); texto(ap.join(" ") || nombre, x, 218, 104, 440, "#ffffff"); g.fillStyle = i ? segundo : equipo.color; g.fillRect(x - 110, 286, 220, 8);
    });
    tex.needsUpdate = true;
  };
  pinta();
  void document.fonts?.load(`900 40px ${FUENTE}`).then(() => { if (vivo) pinta(); }).catch(() => {});
  return { malla, pinta, dispose() { vivo = false; malla.geometry.dispose(); malla.material.dispose(); tex.dispose(); } };
}

/** La lona que tapa el coche nuevo (en coordenadas del coche: el morro hacia +z) y cómo se levanta. */
function lonaDelCoche(color: string) {
  const g = new THREE.PlaneGeometry(2.9, 6.3, 28, 56).rotateX(-Math.PI / 2), p = g.attributes.position;
  // silueta del coche bajo la tela: alto según el largo, del alerón trasero (-z) al morro (+z)
  const largo = [[-3.15, 0.05], [-2.95, 0.55], [-2.7, 1.02], [-2.2, 1.0], [-1.6, 0.96], [-0.7, 1.2], [-0.1, 1.2], [0.6, 1.0], [1.3, 0.86], [2.2, 0.84], [2.7, 0.5], [3.05, 0.2], [3.15, 0.05]];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = Math.max(-3.15, Math.min(3.15, p.getZ(i))), k = Math.max(1, largo.findIndex(([q]) => q >= z)), [a, ha] = largo[k - 1], [b, hb] = largo[k];
    const h = ha + (hb - ha) * ((z - a) / (b - a)), u = Math.abs(x) / 1.45, lado = u > 0.76 ? 0.92 * (1 - ((u - 0.76) / 0.24) ** 1.6) : 1 - 0.14 * u * u;
    p.setY(i, 0.05 + h * lado + 0.018 * Math.sin(z * 9 + x * 3) * (1 - lado * 0.4) + 0.012 * Math.sin(x * 17));
  }
  g.computeVertexNormals();
  const malla = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide, transparent: true }));
  malla.castShadow = true;
  return {
    malla,
    /** `k` de 0 (tapado) a 1 (fuera). */
    levanta(k: number) {
      const s = k * k * (3 - 2 * k);
      malla.position.y = 4.6 * s; malla.scale.set(1 - 0.5 * s, 1 + 1.3 * s, 1 - 0.55 * s); malla.material.opacity = 1 - Math.max(0, (k - 0.55) / 0.45); malla.visible = k < 1;
    },
    dispose() { malla.geometry.dispose(); malla.material.dispose(); },
  };
}

/** Abre el escenario de la presentación del coche nuevo. Devuelve una función que lo cierra. */
export async function abrirPresentacion3D(opts: OpcionesPresentacion3D): Promise<() => void> {
  const root = document.getElementById("app")!;
  root.innerHTML = `
  <div class="pdk-screen" id="ft-root">
    <div class="pdk-stage" id="ft-stage"><div class="pdk-fade on" id="ft-fade"></div></div>
    <div class="pdk-pins-int" id="ft-pins"></div>
    <div class="pdk-top">
      <div class="pdk-title"><span class="pdk-title-main">Presentación ${esc(opts.equipo.nombre)}</span><span class="pdk-title-sub">Temporada ${opts.anio}</span></div>
      <button class="red" id="ft-next" title="Seguir">Seguir ▶</button>
    </div>
    <div class="ft-card" id="ft-card"></div>
    <div class="pdk-toast" id="ft-toast" hidden></div>
  </div>`;
  const stage = root.querySelector<HTMLElement>("#ft-stage")!;
  const pins = root.querySelector<HTMLElement>("#ft-pins")!;
  const card = root.querySelector<HTMLElement>("#ft-card")!;
  const fade = root.querySelector<HTMLElement>("#ft-fade")!;
  let vivo = true;
  let cerrar = () => {};
  const salir = (fn: () => void) => { if (!vivo) return; cerrar(); fn(); };
  root.querySelector<HTMLButtonElement>("#ft-next")!.onclick = () => salir(opts.onSeguir);

  const escena = crearVisorEscena({ contenedor: stage, capaPins: pins, calidad: opts.calidad ?? 2 });
  let raf = 0;
  let muro: ReturnType<typeof muroPresentacion> | undefined, lona: ReturnType<typeof lonaDelCoche> | undefined;
  cerrar = () => { vivo = false; cancelAnimationFrame(raf); escena.dispose(); muro?.dispose(); lona?.dispose(); };
  const jefe = jefeDeEquipo(opts.equipoId, { equipoPropio: opts.equipoPropio, jefeOverride: opts.jefeJugador });
  const color2 = opts.color2 ?? (opts.librea?.color2 || (SECOND as Record<string, string>)[opts.equipoId] || opts.equipo.color2 || "#16181c");
  const equipo = { ...opts.equipo, id: opts.equipoId, librea: opts.librea ?? undefined, color2 };
  const montado = await escena.montar("presentacion", equipo, jefe.ficha, opts.semilla ?? 2026);
  if (!vivo) return cerrar;
  if (!montado) { salir(opts.onSeguir); return () => {}; }
  fade.classList.remove("on");

  muro = muroPresentacion({ ...opts.equipo, color2 }, opts.anio, opts.pilotos);
  montado.scene.add(muro.malla);

  // el coche gira despacio sobre la plataforma (COCHE_1), tapado hasta que se levanta la lona
  const coche = montado.anclaMundo("COCHE_1");
  if (montado.grupoCoches && coche) {
    const pivote = new THREE.Group();
    pivote.position.set(coche.x, 0, coche.z);
    montado.scene.add(pivote);
    pivote.add(montado.grupoCoches);
    montado.grupoCoches.position.set(-coche.x, 0, -coche.z);
    if (!reducedMotion()) {
      lona = lonaDelCoche(opts.equipo.color);
      const soporte = new THREE.Group();
      soporte.position.y = coche.y; soporte.rotation.y = coche.yaw;
      soporte.add(lona.malla);
      pivote.add(soporte);
    }
    let t0 = performance.now(), espera = 0;
    const gira = () => {
      if (!vivo) return;
      raf = requestAnimationFrame(gira);
      const t = performance.now();
      const dt = Math.min(0.1, (t - t0) / 1000);
      if (!reducedMotion()) pivote.rotation.y += dt * 0.35;
      if (lona?.malla.visible) { espera += dt; lona.levanta(Math.min(1, Math.max(0, (espera - 1.4) / 1.8))); }
      t0 = t;
    };
    raf = requestAnimationFrame(gira);
  }

  // gente: tus pilotos junto a la plataforma y la prensa delante
  const sitio = new Map(montado.sitios.map((x) => [x.nombre, x] as [string, SitioMundo]));
  type Puesto = { s: SitioMundo; rol: RolPersonaje; anim: AnimacionPersonaje; color: string; color2?: string; opciones?: Partial<OpcionesPersonaje> };
  const puestos: Puesto[] = [];
  const rotulos: PersonaEscena[] = [];
  opts.pilotos.slice(0, 2).forEach((p, i) => {
    const s = sitio.get(`SITIO_piloto_${i + 1}`);
    if (!s) return;
    puestos.push({ s, rol: "piloto", anim: i ? "parado" : "hablar", color: opts.equipo.color, color2, opciones: opcionesDePiloto(p.nombre, opts.equipo.color, color2, { equipoId: opts.equipo.id }) });
    rotulos.push({ id: `pil_${p.abrev}`, etiqueta: p.nombre, icono: "🏎️", color: opts.equipo.color, x: s.x, y: 0, z: s.z, alto: i ? 0.4 : 0, alTocar: () => escena.enfocar({ x: s.x, z: s.z }, 9, 0.5) });
  });
  const limite = configInterior("presentacion").maxNpcsPorCalidad[opts.calidad ?? 2] ?? 12;
  for (let i = 1; i <= 14 && puestos.length < limite; i++) {
    // primero la fila de delante, del centro hacia fuera
    const orden = [4, 3, 5, 2, 6, 1, 7, 11, 10, 12, 9, 13, 8, 14];
    const s = sitio.get(`SITIO_periodista_${orden[i - 1]}`);
    if (s) puestos.push({ s, rol: i % 4 === 0 ? "fotografo" : "periodista", anim: i % 3 === 0 ? "sentado_hablar" : "sentado", color: "#3d4a5c", color2: "#d9dce2" });
  }
  // la gente del equipo aplaude detrás del coche
  if ((opts.calidad ?? 2) > 0) for (const [i, x] of [-3.9, -2.9, 2.9, 3.9].entries()) puestos.push({ s: { nombre: `equipo_${i}`, x, y: 0, z: -6.9, yaw: -x * 0.09 }, rol: i % 3 ? "mecanico" : "ingeniero", anim: "aplaudir", color: opts.equipo.color, color2 });
  montado.personajes.colocarEnSitios(puestos.map((p, i) => ({
    x: p.s.x, y: p.s.y, z: p.s.z, yaw: p.s.yaw, rol: p.rol, animacion: p.anim, color: p.color, color2: p.color2 ?? "#f4f4f4", opciones: p.opciones,
    genero: i % 3 === 2 ? "mujer" : "hombre",
  })));
  escena.fijarPersonas(rotulos);

  // ---------------------------------------------------------------- tarjetas: presentación y librea
  let actual: Librea = opts.librea ? { ...opts.librea, marcas: [...(opts.librea.marcas ?? [])] } : { estilo: "", color2, marcas: [] };
  let guardada = JSON.stringify(actual);
  const tarjetaInicio = () => {
    escena.enfocar({ x: 0, z: -2.4 }, 19, 0.5);
    card.innerHTML = `<div class="ft-award">
      <div class="ft-k">Temporada ${opts.anio}</div>
      <div class="ft-t">🎉 Así es el coche nuevo de ${esc(opts.equipo.nombre)}</div>
      <div class="ft-d">${opts.pilotos.map((p) => esc(p.nombre)).join(" y ")} lo presentan ante la prensa. Antes de salir a pista puedes retocar la librea.</div>
      <div class="ft-b"><button id="ft-liv">🎨 Retocar la librea</button><button class="red" id="ft-go">Seguir ▶</button></div>
    </div>`;
    card.querySelector<HTMLButtonElement>("#ft-liv")!.onclick = () => tarjetaLibrea();
    card.querySelector<HTMLButtonElement>("#ft-go")!.onclick = () => salir(opts.onSeguir);
  };
  const tarjetaLibrea = () => {
    if (coche) escena.enfocar({ x: coche.x, z: coche.z }, 10, 0.55);
    const estilos = ["", ...LIV_STYLES];
    card.innerHTML = `<div class="ft-award">
      <div class="ft-k">🎨 La librea de ${opts.anio}</div>
      <div class="ft-livs">${estilos.map((e) => `<button data-est="${e}" class="${actual.estilo === e ? "on" : ""}">${e ? esc(LIV_NAMES[e] ?? e) : "La del equipo"}</button>`).join("")}</div>
      <div class="ft-c2">${COLORES_2_LIBREA.map((c) => `<button class="swatch${actual.color2.toLowerCase() === c.toLowerCase() ? " on" : ""}" data-c2="${c}" style="background:${c}" aria-label="Segundo color ${c}"></button>`).join("")}</div>
      <div class="ft-b"><button id="ft-undo">Deshacer</button><button class="red" id="ft-save">Guardar la librea</button></div>
    </div>`;
    card.querySelectorAll<HTMLButtonElement>("[data-est]").forEach((b) => (b.onclick = () => { actual.estilo = b.dataset.est ?? ""; aplicar(); }));
    card.querySelectorAll<HTMLButtonElement>("[data-c2]").forEach((b) => (b.onclick = () => { actual.color2 = b.dataset.c2!; aplicar(); }));
    card.querySelector<HTMLButtonElement>("#ft-undo")!.onclick = () => { actual = JSON.parse(guardada); aplicar(); };
    card.querySelector<HTMLButtonElement>("#ft-save")!.onclick = () => {
      guardada = JSON.stringify(actual);
      opts.onLibrea({ ...actual, marcas: [...actual.marcas] });
      tarjetaInicio();
    };
  };
  const aplicar = () => {
    montado.cambiarLibrea({ ...actual }, actual.color2);
    muro?.pinta(actual.color2);
    tarjetaLibrea();
  };
  tarjetaInicio();

  escena.alActivar((p) => {
    if (p.tipo === "puerta" && p.destino === "salida") salir(opts.onSeguir);
    else if (p.tipo === "uso") tarjetaLibrea();
  });
  return cerrar;
}

// =====================================================================================================
// Visor genérico de escenas (lo usarán también el mercado y la presentación)
// =====================================================================================================

export interface PersonaEscena {
  id: string;
  etiqueta: string;
  icono: string;
  color: string;
  x: number;
  y: number;
  z: number;
  /** Rótulo resaltado (p. ej. un piloto que tanteaste durante el año). */
  destacado?: boolean;
  /** Altura extra del rótulo (m), para que no se pisen los de dos personas juntas. */
  alto?: number;
  alTocar: () => void;
}

export interface VisorEscena {
  montar(id: "gala" | "mercado" | "presentacion", equipo: EquipoGala, ficha: any, semilla: number, extra?: Partial<Pick<Parameters<typeof montarInterior3D>[0], "gp" | "vecinos" | "equipoCoches">>): Promise<InteriorMontado | null>;
  /** Lleva la cámara poco a poco a un punto (hasta que el jugador la mueva). */
  enfocar(objetivo: Punto2D, distancia: number, inclinacion: number): void;
  /** Ordena al avatar caminar hasta un punto del suelo (A*). */
  irA(destino: Punto2D): void;
  /** Rótulos tocables sobre la gente de la escena (el mercado: tus pilotos y los candidatos; la gala: encuentros). */
  fijarPersonas(lista: PersonaEscena[]): void;
  /** Qué hacer al llegar (o tocar dos veces) un USO_ o una PUERTA_ de la escena. */
  alActivar(fn: (p: PuntoInteractivoInterior) => void): void;
  /** Intercepta un toque en el suelo 3D (devolver true evita el caminar por defecto). */
  alTocarSuelo(fn: (punto: Punto2D, avatarPos: Punto2D) => boolean): void;
  /** Aviso en cada fotograma con la posición actual del avatar. */
  alActualizar(fn: (avatarPos: Punto2D) => void): void;
  dispose(): void;
}

export function crearVisorEscena(o: {
  contenedor: HTMLElement;
  capaPins: HTMLElement;
  calidad: CalidadEscena;
  onAviso?: (t: string) => void;
}): VisorEscena {
  const { contenedor, capaPins } = o;
  const calidad = o.calidad;
  let vivo = true;
  let montado: InteriorMontado | null = null;
  let alActivar: (p: PuntoInteractivoInterior) => void = () => {};
  let alTocarSuelo: ((punto: Punto2D, avatarPos: Punto2D) => boolean) | null = null;
  let alActualizar: ((avatarPos: Punto2D) => void) | null = null;

  const renderer = new THREE.WebGLRenderer({ antialias: calidad > 0, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = calidad > 0;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, calidad === 0 ? 1 : calidad === 1 ? 1.5 : 2));
  renderer.domElement.className = "pdk-canvas";
  renderer.domElement.style.touchAction = "none";
  contenedor.appendChild(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(44, 1, 0.35, 300);
  const cam = { objetivo: new THREE.Vector3(0, 0, 0), distancia: 30, azimut: 0, inclinacion: 0.9, min: 8, max: 46 };
  let enfoque: { objetivo: Punto2D; distancia: number; inclinacion: number } | null = null;
  const lim = { minX: -15, maxX: 15, minZ: -10, maxZ: 10 };
  const ponerCamara = () => {
    const h = cam.distancia * Math.sin(cam.inclinacion), r = cam.distancia * Math.cos(cam.inclinacion);
    camera.position.set(cam.objetivo.x + r * Math.sin(cam.azimut), h, cam.objetivo.z + r * Math.cos(cam.azimut));
    camera.lookAt(cam.objetivo.x, 1.0, cam.objetivo.z);
  };
  const factorVertical = () => (camera.aspect < 1 ? Math.min(2.25, 1.08 / Math.max(0.45, camera.aspect)) : 1);

  const redimensionar = () => {
    const w = contenedor.clientWidth || 1, h = contenedor.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(redimensionar);
  ro.observe(contenedor);
  redimensionar();

  // destino del avatar (aro) y camino
  const aro = new THREE.Mesh(
    new THREE.RingGeometry(0.35, 0.56, 28),
    new THREE.MeshBasicMaterial({ color: 0xffd84a, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
  );
  aro.rotation.x = -Math.PI / 2;
  aro.position.y = 0.05;
  aro.visible = false;

  // chips de los USO_ y PUERTA_
  const chips = new Map<string, HTMLButtonElement>();
  let objetivoPunto: PuntoInteractivoInterior | null = null;
  const ultimoToque = new Map<string, number>();
  const activar = (p: PuntoInteractivoInterior) => { objetivoPunto = null; aro.visible = false; alActivar(p); };
  const irA = (d: Punto2D) => {
    if (!montado) return;
    const c = montado.personajes.irA(d);
    aro.visible = c.length > 0;
    if (c.length) aro.position.set(c[c.length - 1].x, 0.05, c[c.length - 1].z);
  };
  const montarChips = () => {
    capaPins.innerHTML = "";
    chips.clear();
    for (const p of montado!.puntos) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = p.tipo === "puerta" ? "pdk-pin puerta-int" : "pdk-pin uso";
      b.style.setProperty("--pin-col", p.color);
      b.innerHTML = `<span class="ico">${p.icono}</span><span class="nm">${esc(p.etiqueta)}</span>`;
      b.onclick = (ev) => {
        ev.stopPropagation();
        const ahora = performance.now(), prev = ultimoToque.get(p.id) ?? 0;
        ultimoToque.set(p.id, ahora);
        const av = montado!.personajes.avatar.pos;
        if (ahora - prev < 420 || Math.hypot(av.x - p.umbral.x, av.z - p.umbral.z) <= 1.8) { activar(p); return; }
        objetivoPunto = p;
        irA(p.umbral);
      };
      capaPins.appendChild(b);
      chips.set(p.id, b);
    }
  };

  // rótulos sobre la gente
  let personas: PersonaEscena[] = [];
  const chipsPersonas = new Map<string, HTMLButtonElement>();
  const fijarPersonas = (lista: PersonaEscena[]) => {
    for (const b of chipsPersonas.values()) b.remove();
    chipsPersonas.clear();
    personas = lista;
    for (const p of lista) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `pdk-pin ft-persona${p.destacado ? " urg" : ""}`;
      b.style.setProperty("--pin-col", p.color);
      b.innerHTML = `<span class="ico">${p.icono}</span><span class="nm">${esc(p.etiqueta)}</span>`;
      b.onclick = (ev) => { ev.stopPropagation(); p.alTocar(); };
      capaPins.appendChild(b);
      chipsPersonas.set(p.id, b);
    }
  };

  // ---------------------------------------------------------------- entrada: arrastrar, pellizcar, rueda y tocar
  const dom = renderer.domElement;
  const punteros = new Map<number, { x: number; y: number }>();
  let toque: { id: number; x0: number; y0: number; t0: number; boton: number } | null = null;
  let pinza = 0;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plano = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  const limitar = () => {
    cam.objetivo.x = Math.max(lim.minX, Math.min(lim.maxX, cam.objetivo.x));
    cam.objetivo.z = Math.max(lim.minZ, Math.min(lim.maxZ, cam.objetivo.z));
  };
  const pan = (dx: number, dy: number) => {
    const k = (cam.distancia * 1.15) / Math.max(300, contenedor.clientHeight);
    const c = Math.cos(cam.azimut), s = Math.sin(cam.azimut);
    cam.objetivo.x -= (dx * c + dy * s) * k;
    cam.objetivo.z -= (-dx * s + dy * c) * k;
    limitar();
    enfoque = null;
  };
  const onDown = (e: PointerEvent) => {
    dom.setPointerCapture?.(e.pointerId);
    punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (punteros.size === 1) toque = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), boton: e.button };
    else { toque = null; const [a, b] = [...punteros.values()]; pinza = Math.hypot(b.x - a.x, b.y - a.y); }
  };
  const onMove = (e: PointerEvent) => {
    const prev = punteros.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    prev.x = e.clientX; prev.y = e.clientY;
    if (punteros.size === 1) {
      if (toque && Math.hypot(e.clientX - toque.x0, e.clientY - toque.y0) > 10) toque = null;
      if (toque) return;
      if (e.buttons === 2 || e.shiftKey) {
        cam.azimut -= dx * 0.007;
        cam.inclinacion = Math.max(0.45, Math.min(1.25, cam.inclinacion + dy * 0.005));
        enfoque = null;
      } else pan(dx, dy);
    } else if (punteros.size === 2) {
      const [a, b] = [...punteros.values()];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (pinza > 10 && d > 10) cam.distancia = Math.max(cam.min, Math.min(cam.max * factorVertical(), cam.distancia * (pinza / d)));
      pinza = d;
      enfoque = null;
    }
  };
  const onUp = (e: PointerEvent) => {
    punteros.delete(e.pointerId);
    if (toque && toque.id === e.pointerId && toque.boton === 0 && performance.now() - toque.t0 < 380 && montado) {
      const r = dom.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      if (raycaster.ray.intersectPlane(plano, hit)) {
        objetivoPunto = null;
        const punto = { x: hit.x, z: hit.z };
        if (!alTocarSuelo || !alTocarSuelo(punto, montado.personajes.avatar.pos)) {
          irA(punto);
        }
      }
    }
    if (punteros.size === 0) toque = null;
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    cam.distancia = Math.max(cam.min, Math.min(cam.max * factorVertical(), cam.distancia * (e.deltaY > 0 ? 1.1 : 0.91)));
    enfoque = null;
  };
  const noMenu = (e: Event) => e.preventDefault();
  dom.addEventListener("pointerdown", onDown);
  dom.addEventListener("pointermove", onMove);
  dom.addEventListener("pointerup", onUp);
  dom.addEventListener("pointercancel", onUp);
  dom.addEventListener("wheel", onWheel, { passive: false });
  dom.addEventListener("contextmenu", noMenu);

  // ---------------------------------------------------------------- bucle
  const frustum = new THREE.Frustum();
  const m4 = new THREE.Matrix4();
  const v3 = new THREE.Vector3();
  let ultimo = performance.now();
  let raf = 0;
  const bucle = () => {
    if (!vivo) return;
    raf = requestAnimationFrame(bucle);
    const ahora = performance.now();
    const dt = Math.min(0.1, (ahora - ultimo) / 1000);
    ultimo = ahora;
    if (!montado) return;
    if (enfoque) {
      const k = reducedMotion() ? 1 : 1 - Math.exp(-dt * 3);
      cam.objetivo.x += (enfoque.objetivo.x - cam.objetivo.x) * k;
      cam.objetivo.z += (enfoque.objetivo.z - cam.objetivo.z) * k;
      cam.distancia += (enfoque.distancia * factorVertical() - cam.distancia) * k;
      cam.inclinacion += (enfoque.inclinacion - cam.inclinacion) * k;
    }
    ponerCamara();
    camera.updateMatrixWorld();
    m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(m4);
    montado.actualizarMuroFrente(camera.position);
    montado.personajes.actualizar(dt, camera, frustum, false);
    // al llegar a un punto pedido, se activa
    if (objetivoPunto) {
      const av = montado.personajes.avatar.pos;
      if (Math.hypot(av.x - objetivoPunto.umbral.x, av.z - objetivoPunto.umbral.z) <= 0.9) activar(objetivoPunto);
    }
    alActualizar?.(montado.personajes.avatar.pos);
    if (aro.visible && !montado.personajes.avatar.camino.length) aro.visible = false;
    // chips proyectados sobre cada punto
    const w = contenedor.clientWidth, h = contenedor.clientHeight;
    for (const p of montado.puntos) {
      const b = chips.get(p.id);
      if (!b) continue;
      v3.set(p.pos.x, p.altura, p.pos.z).project(camera);
      const sx = (v3.x * 0.5 + 0.5) * w, sy = (-v3.y * 0.5 + 0.5) * h;
      if (v3.z < -1 || v3.z > 1 || sx < -60 || sx > w + 60 || sy < 52 || sy > h - 40) { b.style.display = "none"; continue; }
      b.style.display = "";
      b.style.transform = `translate3d(${Math.max(72, Math.min(w - 72, sx)).toFixed(1)}px, ${Math.max(80, sy).toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
    for (const p of personas) {
      const b = chipsPersonas.get(p.id);
      if (!b) continue;
      v3.set(p.x, p.y + 1.95 + (p.alto ?? 0), p.z).project(camera);
      const sx = (v3.x * 0.5 + 0.5) * w, sy = (-v3.y * 0.5 + 0.5) * h;
      if (v3.z < -1 || v3.z > 1 || sx < -60 || sx > w + 60 || sy < 52 || sy > h - 40) { b.style.display = "none"; continue; }
      b.style.display = "";
      b.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
    renderer.render(montado.scene, camera);
  };
  raf = requestAnimationFrame(bucle);

  return {
    async montar(id, equipo, ficha, semilla, extra) {
      const m = await montarInterior3D({
        ...extra,
        id,
        equipoJugador: equipo,
        fichaAvatar: ficha,
        calidad,
        envTex: null,
        semilla,
        estaVivo: () => vivo,
        sinPoblar: true,
      });
      if (!m || !vivo) return null;
      montado = m;
      if (import.meta.env?.DEV) (window as any).__visor3d = { renderer, scene: m.scene, camera };
      m.scene.add(aro);
      m.aplicarCalidad(calidad, calidad > 0 ? entornoDeSala(renderer) : null);
      const c = m.camaraInicial;
      cam.objetivo.set(c.objetivo.x, 0, c.objetivo.z);
      cam.distancia = c.distancia * factorVertical();
      cam.azimut = c.azimut;
      cam.inclinacion = c.inclinacion;
      cam.min = c.minDist;
      cam.max = c.maxDist;
      Object.assign(lim, { minX: m.limites.minX + 1, maxX: m.limites.maxX - 1, minZ: m.limites.minZ + 1, maxZ: m.limites.maxZ - 1 });
      m.situarEnEntrada("paddock");
      montarChips();
      ponerCamara();
      return m;
    },
    enfocar(objetivo, distancia, inclinacion) {
      enfoque = { objetivo, distancia, inclinacion };
    },
    irA,
    fijarPersonas,
    alActivar(fn) {
      alActivar = fn;
    },
    alTocarSuelo(fn) {
      alTocarSuelo = fn;
    },
    alActualizar(fn) {
      alActualizar = fn;
    },
    dispose() {
      vivo = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      dom.removeEventListener("pointerdown", onDown);
      dom.removeEventListener("pointermove", onMove);
      dom.removeEventListener("pointerup", onUp);
      dom.removeEventListener("pointercancel", onUp);
      dom.removeEventListener("wheel", onWheel);
      dom.removeEventListener("contextmenu", noMenu);
      aro.geometry.dispose();
      (aro.material as THREE.Material).dispose();
      montado?.dispose();
      sueltaEntornoDeSala(renderer);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

