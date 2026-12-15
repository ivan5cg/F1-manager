import { buildTrack, type Track } from "../../sim/track";
import { CIRCUITS } from "../data";
import { getTrackVisual } from "../trackVisuals";
import type { TrackVisualGeoref, TrackVisualProfile } from "../trackVisualsSchema";
import { fuentesFondoPara, GEOREF_BASE } from "./datosCircuitosEditor";
import {
  actualizarRangoElemento,
  aplicarCambioEnLote,
  borrarElementos,
  clonarPerfil,
  crearElementoPorDefecto,
  duplicarElementos,
  guardarListaCapa,
  invertirLado,
  leerRangoElemento,
  obtenerListaCapa,
  PilaHistorial,
  resumenCambios,
  type CapaEditor,
  type RefElemento,
} from "./estado";
import { renderAvisos, renderInspector, renderListaCapas, type CallbacksPanel } from "./panel";
import { analizarAvisos, type AvisoEditor } from "./validacionViva";
import { Vista2DEditor, type Herramienta2D, type TipoFondo2D } from "./vista2d";
import { Vista3DEditor, type ModoCamara3D } from "./vista3d";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const AUTOSAVE_PREFIX = "muro-editor-borrador:";
const FONDO_CFG_PREFIX = "muro-editor-fondo:";

const selCircuito = $<HTMLSelectElement>("selCircuito");
const badgeEstado = $("badgeEstado");
const btnDeshacer = $<HTMLButtonElement>("btnDeshacer");
const btnRehacer = $<HTMLButtonElement>("btnRehacer");
const btnAntesDespues = $<HTMLButtonElement>("btnAntesDespues");
const btnDescartar = $<HTMLButtonElement>("btnDescartar");
const btnGuardar = $<HTMLButtonElement>("btnGuardar");
const btnAyuda = $<HTMLButtonElement>("btnAyuda");

const btnToolSel = $<HTMLButtonElement>("toolSel");
const btnToolDraw = $<HTMLButtonElement>("toolDraw");
const btnToolRegla = $<HTMLButtonElement>("toolRegla");
const btnToolAlinear = $<HTMLButtonElement>("toolAlinear");
const btnIman = $<HTMLButtonElement>("btnIman");
const btnCurvas = $<HTMLButtonElement>("btnCurvas");
const btnEncuadrar2d = $<HTMLButtonElement>("btnEncuadrar2d");

const selFondo = $<HTMLSelectElement>("selFondo");
const chkFondo = $<HTMLInputElement>("chkFondo");
const rngFondoOp = $<HTMLInputElement>("rngFondoOp");
const rngFondoZoom = $<HTMLInputElement>("rngFondoZoom");
const chkFondoZoomAuto = $<HTMLInputElement>("chkFondoZoomAuto");
const inpFondoLocal = $<HTMLInputElement>("inpFondoLocal");
const btnResetAlineacion = $<HTMLButtonElement>("btnResetAlineacion");
const infoAlineacion = $("infoAlineacion");
const hud2d = $("hud2d");

const panelAlinear = $("panelAlinear");
const btnAlinearMover = $<HTMLButtonElement>("btnAlinearMover");
const btnAlinearPuntos = $<HTMLButtonElement>("btnAlinearPuntos");
const btnDeshacerPunto = $<HTMLButtonElement>("btnDeshacerPunto");
const chkAlinearEscalaFija = $<HTMLInputElement>("chkAlinearEscalaFija");
const inpGeoDx = $<HTMLInputElement>("inpGeoDx");
const inpGeoDy = $<HTMLInputElement>("inpGeoDy");
const inpGeoRot = $<HTMLInputElement>("inpGeoRot");
const inpGeoScale = $<HTMLInputElement>("inpGeoScale");
const btnResetAlineacion2 = $<HTMLButtonElement>("btnResetAlineacion2");
const btnAlinearListo = $<HTMLButtonElement>("btnAlinearListo");

const camBtns = {
  abordo: $<HTMLButtonElement>("camAbordo"),
  heli: $<HTMLButtonElement>("camHeli"),
  cenital: $<HTMLButtonElement>("camCenital"),
  boxes: $<HTMLButtonElement>("camBoxes"),
};
const rngHora = $<HTMLInputElement>("rngHora");
const lblHora = $("lblHora");
const rngNubes = $<HTMLInputElement>("rngNubes");
const lblNubes = $("lblNubes");

const panelAbordo = $("panelAbordo");
const inpObS = $<HTMLInputElement>("inpObS");
const rngObAlt = $<HTMLInputElement>("rngObAlt");
const rngObYaw = $<HTMLInputElement>("rngObYaw");
const rngObPitch = $<HTMLInputElement>("rngObPitch");
const rngObLat = $<HTMLInputElement>("rngObLat");
const rngObFov = $<HTMLInputElement>("rngObFov");
const inpFotoReal = $<HTMLInputElement>("inpFotoReal");
const selCompModo = $<HTMLSelectElement>("selCompModo");
const rngCompOp = $<HTMLInputElement>("rngCompOp");
const compSideBox = $("compSideBox");
const imgCompSide = $<HTMLImageElement>("imgCompSide");
const imgCompOver = $<HTMLImageElement>("imgCompOver");
const btnQuitarFoto = $<HTMLButtonElement>("btnQuitarFoto");

const tabBtns = {
  capas: $<HTMLButtonElement>("tabCapas"),
  avisos: $<HTMLButtonElement>("tabAvisos"),
  piezas: $<HTMLButtonElement>("tabPiezas"),
};
const tabViews = {
  capas: $("viewCapas"),
  avisos: $("viewAvisos"),
  piezas: $("viewPiezas"),
};
const listaCapasEl = $("listaCapas");
const inspectorEl = $("inspector");
const listaAvisosEl = $("listaAvisos");

const modalGuardar = $("modalGuardar");
const resumenGuardarEl = $("resumenGuardar");
const btnCancelarGuardar = $<HTMLButtonElement>("btnCancelarGuardar");
const btnConfirmarGuardar = $<HTMLButtonElement>("btnConfirmarGuardar");
const modalAyuda = $("modalAyuda");
const btnCerrarAyuda = $<HTMLButtonElement>("btnCerrarAyuda");

const params = new URLSearchParams(location.search);
let curId = CIRCUITS[params.get("circuito") || ""] ? (params.get("circuito") as string) : "monza";
let track: Track;
let perfilGuardado: TrackVisualProfile;
let perfilEditado: TrackVisualProfile;
let mostrandoAntes = false;
let capaActiva: CapaEditor = "grava";
let seleccion: RefElemento[] = [];
const historial = new PilaHistorial();
const capasVisibles: Record<CapaEditor, boolean> = {
  pianos: true, salchichas: true, grava: true, tirasGrava: true,
  pintura: true, escapatorias: true, barreras: true, margenMuro: true,
  vallas: true, gradas: true, boxes: true,
};

for (const [id, c] of Object.entries(CIRCUITS).sort((a, b) => a[1].nombre.localeCompare(b[1].nombre, "es"))) {
  selCircuito.add(new Option(`${c.nombre} (${id})`, id, false, id === curId));
}

function perfilVisible(): TrackVisualProfile {
  return mostrandoAntes ? perfilGuardado : perfilEditado;
}

function hayCambiosSinGuardar(): boolean {
  return JSON.stringify(perfilGuardado) !== JSON.stringify(perfilEditado);
}

function guardarBorradorLocal(): void {
  try {
    if (hayCambiosSinGuardar()) {
      localStorage.setItem(AUTOSAVE_PREFIX + curId, JSON.stringify(perfilEditado));
    } else {
      localStorage.removeItem(AUTOSAVE_PREFIX + curId);
    }
  } catch {
    // Sin almacenamiento disponible
  }
}

function guardarPrefFondo(): void {
  try {
    localStorage.setItem(
      FONDO_CFG_PREFIX + curId,
      JSON.stringify({
        tipo: selFondo.value,
        activo: chkFondo.checked,
        opacidad: Number(rngFondoOp.value),
        zoom: Number(rngFondoZoom.value),
        zoomAuto: chkFondoZoomAuto.checked,
      }),
    );
  } catch {
    // Ignorar
  }
}

const vista3d = new Vista3DEditor({
  canvas: $<HTMLCanvasElement>("c3d"),
  labels: $("lbl3d"),
  box: $("box3d"),
  onPickTrack: (s, side) => {
    inpObS.value = String(Math.round(s));
    const L = track.length;
    const hit = ["pianos", "grava", "tirasGrava", "pintura", "escapatorias", "barreras", "gradas"]
      .map((c) => c as CapaEditor)
      .flatMap((c) =>
        (capasVisibles[c] ? Array.from({ length: 100 }, (_, i) => i) : [])
          .map((i) => ({ ref: { capa: c, indice: i }, r: leerRangoElemento(perfilVisible(), { capa: c, indice: i }) }))
          .filter((x) => {
            if (!x.r) return false;
            if (x.r.side !== 0 && x.r.side !== side) return false;
            const a = ((x.r.s0 % L) + L) % L;
            const b = ((x.r.s1 % L) + L) % L;
            return x.r.esPuntual ? Math.abs(s - a) < 16 : a <= b ? s >= a - 4 && s <= b + 4 : s >= a - 4 || s <= b + 4;
          }),
      )[0];
    if (hit) {
      seleccion = [hit.ref];
      capaActiva = hit.ref.capa;
      sincronizarTodo(false, false);
    } else {
      vista3d.setHighlight({ s0: s, pointS: s, side });
      vista2d.encuadrarTramo(s - 50, s + 50);
    }
  },
  onEstadoCamara: (modo) => actualizarBotonesCamara(modo),
});

const vista2d = new Vista2DEditor({
  canvas: $<HTMLCanvasElement>("c2d"),
  onSeleccionar: (refs, s) => {
    seleccion = refs;
    if (refs.length === 1) capaActiva = refs[0].capa;
    if (s !== undefined) {
      inpObS.value = String(Math.round(s));
      if (vista3d.getCamara().modo === "abordo") vista3d.setCamara({ s });
    }
    sincronizarTodo(false, refs.length > 0);
  },
  onModificarRango: (() => {
    let dragRegistrado = false;
    return (ref, cambios, definitivo) => {
      if (mostrandoAntes) return;
      if (definitivo) {
        dragRegistrado = false;
        guardarBorradorLocal();
        vista3d.actualizarPerfil(curId, perfilEditado, true);
        actualizarUI();
        return;
      }
      if (Object.keys(cambios).length > 0) {
        if (!dragRegistrado) {
          historial.registrar(perfilEditado);
          dragRegistrado = true;
        }
        perfilEditado = actualizarRangoElemento(perfilEditado, ref, cambios);
        vista2d.setPerfil(perfilEditado);
        vista3d.actualizarPerfil(curId, perfilEditado, false);
        actualizarUI();
        actualizarHighlight3D();
      }
    };
  })(),
  onCrearElemento: (capa, s0, s1, side) => {
    if (mostrandoAntes) return;
    const nuevo = crearElementoPorDefecto(capa, s0, s1, side);
    if (!nuevo) return;
    const lista = [...obtenerListaCapa(perfilEditado, capa), nuevo];
    aplicarNuevoPerfil(guardarListaCapa(perfilEditado, capa, lista), true);
    seleccion = [{ capa, indice: lista.length - 1 }];
    sincronizarTodo(false, true);
    setHerramienta("seleccionar");
  },
  onActualizarGeoref: (() => {
    let geoDragRegistrado = false;
    return (geo: TrackVisualGeoref | undefined, definitivo = true) => {
      if (mostrandoAntes) return;
      const conGeo = (baseP: TrackVisualProfile): TrackVisualProfile => {
        const copia = clonarPerfil(baseP);
        if (geo) copia.georef = geo;
        else delete copia.georef;
        return copia;
      };
      if (!definitivo) {
        if (!geoDragRegistrado) {
          historial.registrar(perfilEditado);
          geoDragRegistrado = true;
        }
        perfilEditado = conGeo(perfilEditado);
        vista2d.setPerfil(perfilEditado);
        actualizarInfoAlineacion();
        return;
      }
      if (geoDragRegistrado) {
        geoDragRegistrado = false;
        perfilEditado = conGeo(perfilEditado);
        guardarBorradorLocal();
        vista2d.setPerfil(perfilEditado);
        actualizarUI();
      } else {
        aplicarNuevoPerfil(conGeo(perfilEditado), false);
        actualizarInfoAlineacion();
      }
    };
  })(),
  onCursorInfo: ({ s, side, anchoM, distBordeM, reglaM, imanTxt }) => {
    const ladoTxt = side > 0 ? "Der (+1)" : "Izq (-1)";
    const partes = [
      `s=${Math.round(s)} m`,
      ladoTxt,
      `ancho=${anchoM.toFixed(1)} m`,
      `borde+${distBordeM.toFixed(1)} m`,
    ];
    if (reglaM !== null) partes.push(`regla=${reglaM.toFixed(1)} m`);
    if (imanTxt) partes.push(`imán: ${imanTxt}`);
    hud2d.textContent = partes.join(" · ");
  },
});

function aplicarNuevoPerfil(nuevo: TrackVisualProfile, inmediato = false): void {
  if (mostrandoAntes) {
    mostrandoAntes = false;
    btnAntesDespues.classList.remove("on");
    btnAntesDespues.textContent = "Antes / Después: Editado";
  }
  historial.registrar(perfilEditado);
  perfilEditado = nuevo;
  guardarBorradorLocal();
  vista2d.setPerfil(perfilVisible());
  vista3d.actualizarPerfil(curId, perfilVisible(), inmediato);
  actualizarUI();
  actualizarHighlight3D();
}

function actualizarHighlight3D(): void {
  if (seleccion.length > 0) {
    const r = leerRangoElemento(perfilVisible(), seleccion[0]);
    if (r) {
      vista3d.setHighlight({ s0: r.s0, s1: r.esPuntual ? undefined : r.s1, side: r.side });
      return;
    }
  }
  vista3d.setHighlight(null);
}

function encuadrarSeleccionEnAmbas(): void {
  if (!seleccion.length) return;
  const r = leerRangoElemento(perfilVisible(), seleccion[0]);
  if (!r) return;
  vista2d.encuadrarTramo(r.s0, r.s1);
  vista3d.encuadrarTramo(r.s0, r.s1, r.side);
}

function actualizarUI(): void {
  const p = perfilVisible();
  const dirty = hayCambiosSinGuardar();
  const avisos = analizarAvisos(p, track);
  const errs = avisos.filter((a) => a.severidad === "error").length;

  badgeEstado.className = `badge ${mostrandoAntes ? "antes" : dirty ? "sucio" : "limpio"}`;
  badgeEstado.textContent = mostrandoAntes
    ? "Viendo: GUARDADO (Antes)"
    : dirty
      ? "Cambios sin guardar (autoguardado local)"
      : "Guardado";

  btnDeshacer.disabled = !historial.puedeDeshacer();
  btnRehacer.disabled = !historial.puedeRehacer();
  btnDescartar.disabled = !dirty;
  btnGuardar.disabled = !dirty || errs > 0;

  tabBtns.avisos.textContent = `Avisos (${avisos.length})`;
  tabBtns.avisos.classList.toggle("con-avisos", avisos.length > 0);

  renderListaCapas(listaCapasEl, p, capaActiva, capasVisibles, seleccion, callbacksPanel);
  renderInspector(inspectorEl, p, track, capaActiva, seleccion, callbacksPanel);
  renderAvisos(listaAvisosEl, avisos, (av) => {
    if (av.ref) {
      seleccion = [av.ref];
      capaActiva = av.ref.capa;
      sincronizarTodo(false, true);
    } else if (av.s !== undefined) {
      vista2d.encuadrarTramo(av.s - 30, av.s + 30);
      vista3d.encuadrarTramo(av.s - 30, av.s + 30, av.side ?? 0);
    }
  });
  actualizarInfoAlineacion();
}

function sincronizarTodo(encuadrar2d: boolean, encuadrarSel: boolean): void {
  vista2d.setSeleccion(seleccion);
  vista2d.setCapaActiva(capaActiva);
  if (encuadrar2d) vista2d.encuadrarTodo();
  if (encuadrarSel) encuadrarSeleccionEnAmbas();
  actualizarHighlight3D();
  actualizarUI();
}

const callbacksPanel: CallbacksPanel = {
  alCambiarPerfil: (nuevo, inmediato = true) => aplicarNuevoPerfil(nuevo, inmediato),
  alSeleccionar: (refs, encuadrar) => {
    seleccion = refs;
    if (refs.length === 1) capaActiva = refs[0].capa;
    sincronizarTodo(false, encuadrar);
  },
  alToggleCapa: (capa, visible) => {
    capasVisibles[capa] = visible;
    vista2d.setCapasVisibles(capasVisibles);
    vista3d.setCapasVisibles(capasVisibles);
    actualizarUI();
  },
  alCambiarCapaActiva: (capa) => {
    capaActiva = capa;
    seleccion = [];
    sincronizarTodo(false, false);
  },
  alDuplicar: (espejo) => {
    if (!seleccion.length || mostrandoAntes) return;
    const { perfil, nuevos } = duplicarElementos(perfilEditado, seleccion, espejo, espejo ? 0 : 25);
    aplicarNuevoPerfil(perfil, true);
    seleccion = nuevos;
    sincronizarTodo(false, true);
  },
  alInvertirLado: () => {
    if (seleccion.length !== 1 || mostrandoAntes) return;
    const r = leerRangoElemento(perfilEditado, seleccion[0]);
    if (!r) return;
    aplicarNuevoPerfil(actualizarRangoElemento(perfilEditado, seleccion[0], { side: invertirLado(r.side) }), true);
  },
  alBorrar: () => {
    if (!seleccion.length || mostrandoAntes) return;
    aplicarNuevoPerfil(borrarElementos(perfilEditado, seleccion), true);
    seleccion = [];
    sincronizarTodo(false, false);
  },
  alAplicarLote: (patch) => {
    if (!seleccion.length || mostrandoAntes) return;
    aplicarNuevoPerfil(aplicarCambioEnLote(perfilEditado, seleccion, patch), true);
  },
  alIrAAviso: (av) => {
    if (av.ref) {
      seleccion = [av.ref];
      capaActiva = av.ref.capa;
      sincronizarTodo(false, true);
    }
  },
};

function actualizarInfoAlineacion(): void {
  const g = vista2d.obtenerGeoref();
  const est = vista2d.estadoAlineacion();
  const baseTxt = `esc=${g.scale.toFixed(3)} · giro=${g.rot.toFixed(1)}° · dx=${g.dx.toFixed(1)}m · dy=${g.dy.toFixed(1)}m`;
  if (est.esperandoPista) {
    infoAlineacion.textContent = "Alineando: haz clic ahora en el punto equivalente sobre la pista.";
  } else if (est.pares > 0) {
    infoAlineacion.textContent = `Puntos: ${est.pares} · ${baseTxt}`;
  } else {
    infoAlineacion.textContent = `${baseTxt} · ${vista2d.getAtribucion() || "fondo listo"}`;
  }
  const activo = document.activeElement;
  if (activo !== inpGeoDx) inpGeoDx.value = String(Math.round(g.dx * 10) / 10);
  if (activo !== inpGeoDy) inpGeoDy.value = String(Math.round(g.dy * 10) / 10);
  if (activo !== inpGeoRot) inpGeoRot.value = String(Math.round(g.rot * 100) / 100);
  if (activo !== inpGeoScale) inpGeoScale.value = String(Math.round(g.scale * 10000) / 10000);
  btnDeshacerPunto.disabled = !est.esperandoPista && est.pares === 0;
}

let herramientaActual: Herramienta2D = "seleccionar";
function setHerramienta(h: Herramienta2D): void {
  herramientaActual = h;
  vista2d.setHerramienta(h);
  btnToolSel.classList.toggle("on", h === "seleccionar");
  btnToolDraw.classList.toggle("on", h === "dibujar");
  btnToolRegla.classList.toggle("on", h === "regla");
  const enAlineacion = h === "moverFondo" || h === "alinear";
  btnToolAlinear.classList.toggle("on", enAlineacion);
  panelAlinear.hidden = !enAlineacion;
  btnAlinearMover.classList.toggle("on", h === "moverFondo");
  btnAlinearPuntos.classList.toggle("on", h === "alinear");
  btnDeshacerPunto.hidden = h !== "alinear";
  actualizarInfoAlineacion();
}

function actualizarBotonesCamara(modo: ModoCamara3D): void {
  camBtns.abordo.classList.toggle("on", modo === "abordo");
  camBtns.heli.classList.toggle("on", modo === "heli");
  camBtns.cenital.classList.toggle("on", modo === "cenital");
  camBtns.boxes.classList.toggle("on", modo === "boxes");
  panelAbordo.hidden = modo !== "abordo";
}

function poblarSelectFondo(id: string): void {
  const prev = selFondo.value;
  selFondo.innerHTML = "";
  const fuentes = fuentesFondoPara(id);
  selFondo.add(new Option("Sin fondo", "ninguno"));
  for (const f of fuentes) selFondo.add(new Option(f.nombre, f.id));
  selFondo.add(new Option("Imagen local…", "imagen"));

  try {
    const saved = localStorage.getItem(FONDO_CFG_PREFIX + id);
    if (saved) {
      const cfg = JSON.parse(saved) as { tipo?: TipoFondo2D; activo?: boolean; opacidad?: number; zoom?: number; zoomAuto?: boolean };
      if (cfg.tipo && Array.from(selFondo.options).some((o) => o.value === cfg.tipo)) selFondo.value = cfg.tipo;
      if (typeof cfg.activo === "boolean") chkFondo.checked = cfg.activo;
      if (typeof cfg.opacidad === "number") rngFondoOp.value = String(cfg.opacidad);
      if (typeof cfg.zoom === "number") rngFondoZoom.value = String(cfg.zoom);
      chkFondoZoomAuto.checked = typeof cfg.zoomAuto === "boolean" ? cfg.zoomAuto : true;
    } else if (Array.from(selFondo.options).some((o) => o.value === prev)) {
      selFondo.value = prev;
      chkFondoZoomAuto.checked = true;
    } else {
      selFondo.value = fuentes.some((f) => f.id === "ortofoto") ? "ortofoto" : "osm";
      chkFondoZoomAuto.checked = true;
    }
  } catch {
    selFondo.value = fuentes.some((f) => f.id === "ortofoto") ? "ortofoto" : "osm";
    chkFondoZoomAuto.checked = true;
  }
  rngFondoZoom.disabled = chkFondoZoomAuto.checked;
  const esImagen = selFondo.value === "imagen";
  chkAlinearEscalaFija.checked = !esImagen;
  vista2d.setFijarEscalaFondo(!esImagen);
  vista2d.setFondo({
    tipo: selFondo.value as TipoFondo2D,
    activo: chkFondo.checked,
    opacidad: Number(rngFondoOp.value),
    zoom: Number(rngFondoZoom.value),
    zoomAuto: chkFondoZoomAuto.checked,
  });
}

async function cargarCircuito(id: string): Promise<void> {
  curId = id;
  selCircuito.value = id;
  const u = new URL(location.href);
  u.searchParams.set("circuito", id);
  history.replaceState(null, "", u.toString());

  track = buildTrack(CIRCUITS[id]);

  // Leer desde disco vía endpoint de desarrollo (o fallback al bundle)
  let base: TrackVisualProfile;
  try {
    const resp = await fetch(`/__editor/visuales/${encodeURIComponent(id)}`);
    base = resp.ok ? ((await resp.json()) as TrackVisualProfile) : clonarPerfil(getTrackVisual(id));
  } catch {
    base = clonarPerfil(getTrackVisual(id));
  }
  perfilGuardado = clonarPerfil(base);
  perfilEditado = clonarPerfil(base);

  try {
    const rawDraft = localStorage.getItem(AUTOSAVE_PREFIX + id);
    if (rawDraft) {
      const draft = JSON.parse(rawDraft) as TrackVisualProfile;
      if (JSON.stringify(draft) !== JSON.stringify(perfilGuardado)) {
        perfilEditado = draft;
      }
    }
  } catch {
    // Ignorar borrador inválido
  }

  historial.limpiar();
  seleccion = [];
  mostrandoAntes = false;
  btnAntesDespues.classList.remove("on");
  btnAntesDespues.textContent = "Antes / Después: Editado";

  poblarSelectFondo(id);
  vista2d.setCircuito(id, track, perfilVisible(), true);
  const gradasOsm = await vista3d.cargarCircuito(id, perfilVisible());
  if (curId === id) vista2d.setOsmGradas(gradasOsm);
  inpObS.max = String(Math.round(track.length));
  inpObS.value = String(Math.round(track.curvas[0]?.frena ?? 0));
  actualizarUI();
}

// Eventos de cabecera y barra de herramientas
selCircuito.onchange = () => {
  const next = selCircuito.value;
  if (next === curId) return;
  if (hayCambiosSinGuardar() && !confirm(`Tienes cambios sin guardar en ${curId} (autoguardados localmente). ¿Cambiar a ${next}?`)) {
    selCircuito.value = curId;
    return;
  }
  void cargarCircuito(next);
};

btnDeshacer.onclick = () => {
  const prev = historial.deshacer(perfilEditado);
  if (!prev) return;
  perfilEditado = prev;
  guardarBorradorLocal();
  vista2d.setPerfil(perfilVisible());
  vista3d.actualizarPerfil(curId, perfilVisible(), true);
  actualizarUI();
  actualizarHighlight3D();
};

btnRehacer.onclick = () => {
  const next = historial.rehacer(perfilEditado);
  if (!next) return;
  perfilEditado = next;
  guardarBorradorLocal();
  vista2d.setPerfil(perfilVisible());
  vista3d.actualizarPerfil(curId, perfilVisible(), true);
  actualizarUI();
  actualizarHighlight3D();
};

function toggleAntesDespues(): void {
  mostrandoAntes = !mostrandoAntes;
  btnAntesDespues.classList.toggle("on", mostrandoAntes);
  btnAntesDespues.textContent = mostrandoAntes ? "Antes / Después: Guardado" : "Antes / Después: Editado";
  vista2d.setPerfil(perfilVisible());
  vista3d.actualizarPerfil(curId, perfilVisible(), true);
  actualizarUI();
  actualizarHighlight3D();
}
btnAntesDespues.onclick = toggleAntesDespues;

btnDescartar.onclick = () => {
  if (!hayCambiosSinGuardar()) return;
  if (!confirm("¿Descartar todos los cambios locales y volver al último perfil guardado?")) return;
  historial.limpiar();
  perfilEditado = clonarPerfil(perfilGuardado);
  mostrandoAntes = false;
  btnAntesDespues.classList.remove("on");
  btnAntesDespues.textContent = "Antes / Después: Editado";
  guardarBorradorLocal();
  vista2d.setPerfil(perfilVisible());
  vista3d.actualizarPerfil(curId, perfilVisible(), true);
  actualizarUI();
  actualizarHighlight3D();
};

btnGuardar.onclick = () => {
  const diffs = resumenCambios(perfilGuardado, perfilEditado);
  resumenGuardarEl.innerHTML = "";
  if (!diffs.length) {
    resumenGuardarEl.innerHTML = `<div class="vacio">No hay cambios respecto al fichero guardado.</div>`;
  } else {
    for (const d of diffs) {
      const li = document.createElement("div");
      li.className = "diff-item";
      li.innerHTML = `<b>${d.seccion}</b><span>${d.detalle}</span>`;
      resumenGuardarEl.append(li);
    }
  }
  modalGuardar.hidden = false;
};

btnCancelarGuardar.onclick = () => { modalGuardar.hidden = true; };
btnConfirmarGuardar.onclick = async () => {
  const aGuardar = clonarPerfil(perfilEditado);
  if (aGuardar.georef && !Number.isFinite(aGuardar.georef.lat)) {
    const b = GEOREF_BASE[curId] ?? { lat: 45.62, lon: 9.28 };
    aGuardar.georef.lat = b.lat;
    aGuardar.georef.lon = b.lon;
  }
  try {
    const resp = await fetch(`/__editor/visuales/${encodeURIComponent(curId)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(aGuardar),
    });
    const data = (await resp.json()) as { ok: boolean; errores?: string[]; ruta?: string };
    if (!resp.ok || !data.ok) {
      alert(`Error al validar/guardar:\n${(data.errores ?? ["Error desconocido"]).join("\n")}`);
      return;
    }
    perfilGuardado = clonarPerfil(aGuardar);
    perfilEditado = clonarPerfil(aGuardar);
    localStorage.removeItem(AUTOSAVE_PREFIX + curId);
    modalGuardar.hidden = true;
    actualizarUI();
  } catch (e) {
    alert(`No se pudo guardar en el servidor de desarrollo: ${(e as Error).message}`);
  }
};

btnAyuda.onclick = () => { modalAyuda.hidden = false; };
btnCerrarAyuda.onclick = () => { modalAyuda.hidden = true; };

// Herramientas 2D y fondo
btnToolSel.onclick = () => setHerramienta("seleccionar");
btnToolDraw.onclick = () => setHerramienta("dibujar");
btnToolRegla.onclick = () => setHerramienta("regla");
btnToolAlinear.onclick = () => {
  if (herramientaActual === "moverFondo" || herramientaActual === "alinear") {
    setHerramienta("seleccionar");
  } else {
    setHerramienta("moverFondo");
  }
};
btnAlinearMover.onclick = () => setHerramienta("moverFondo");
btnAlinearPuntos.onclick = () => setHerramienta("alinear");
btnDeshacerPunto.onclick = () => {
  vista2d.deshacerPuntoAlineacion();
  actualizarInfoAlineacion();
};
chkAlinearEscalaFija.onchange = () => {
  vista2d.setFijarEscalaFondo(chkAlinearEscalaFija.checked);
  actualizarInfoAlineacion();
};
btnAlinearListo.onclick = () => setHerramienta("seleccionar");

const aplicarGeoInput = () => {
  if (mostrandoAntes) return;
  const g = vista2d.obtenerGeoref();
  const dx = Number(inpGeoDx.value);
  const dy = Number(inpGeoDy.value);
  const rot = Number(inpGeoRot.value);
  const scale = Number(inpGeoScale.value);
  const next: TrackVisualGeoref = {
    lat: g.lat,
    lon: g.lon,
    dx: Number.isFinite(dx) ? dx : g.dx,
    dy: Number.isFinite(dy) ? dy : g.dy,
    rot: Number.isFinite(rot) ? rot : g.rot,
    scale: Number.isFinite(scale) && scale > 0.01 ? scale : g.scale,
  };
  aplicarNuevoPerfil({ ...clonarPerfil(perfilEditado), georef: next }, false);
  actualizarInfoAlineacion();
};
inpGeoDx.onchange = aplicarGeoInput;
inpGeoDy.onchange = aplicarGeoInput;
inpGeoRot.onchange = aplicarGeoInput;
inpGeoScale.onchange = aplicarGeoInput;

let imanOn = true;
btnIman.onclick = () => {
  imanOn = !imanOn;
  btnIman.classList.toggle("on", imanOn);
  vista2d.setIman(imanOn);
};

let curvasOn = true;
btnCurvas.onclick = () => {
  curvasOn = !curvasOn;
  btnCurvas.classList.toggle("on", curvasOn);
  vista2d.setMostrarCurvas(curvasOn);
};

btnEncuadrar2d.onclick = () => vista2d.encuadrarTodo();

selFondo.onchange = () => {
  const tipo = selFondo.value as TipoFondo2D;
  vista2d.setFondo({ tipo });
  if (tipo !== "imagen" && tipo !== "ninguno") {
    chkAlinearEscalaFija.checked = true;
    vista2d.setFijarEscalaFondo(true);
  }
  guardarPrefFondo();
  actualizarInfoAlineacion();
};
chkFondo.onchange = () => {
  vista2d.setFondo({ activo: chkFondo.checked });
  guardarPrefFondo();
};
rngFondoOp.oninput = () => {
  vista2d.setFondo({ opacidad: Number(rngFondoOp.value) });
  guardarPrefFondo();
};
rngFondoZoom.oninput = () => {
  chkFondoZoomAuto.checked = false;
  rngFondoZoom.disabled = false;
  vista2d.setFondo({ zoom: Number(rngFondoZoom.value), zoomAuto: false });
  guardarPrefFondo();
};
chkFondoZoomAuto.onchange = () => {
  rngFondoZoom.disabled = chkFondoZoomAuto.checked;
  vista2d.setFondo({ zoomAuto: chkFondoZoomAuto.checked });
  guardarPrefFondo();
};
inpFondoLocal.onchange = () => {
  const f = inpFondoLocal.files?.[0];
  if (!f) return;
  const img = new Image();
  img.onload = () => {
    selFondo.value = "imagen";
    chkFondo.checked = true;
    chkAlinearEscalaFija.checked = false;
    vista2d.setFijarEscalaFondo(false);
    vista2d.setImagenLocal(img);
    guardarPrefFondo();
    actualizarInfoAlineacion();
  };
  img.src = URL.createObjectURL(f);
};
const resetAlineacion = () => {
  vista2d.limpiarAlineacion();
  actualizarInfoAlineacion();
};
btnResetAlineacion.onclick = resetAlineacion;
btnResetAlineacion2.onclick = resetAlineacion;

// Cámaras y entorno 3D
camBtns.abordo.onclick = () => vista3d.setCamara({ modo: "abordo", s: Number(inpObS.value) || 0 });
camBtns.heli.onclick = () => vista3d.setCamara({ modo: "heli", s: Number(inpObS.value) || 0 });
camBtns.cenital.onclick = () => vista3d.setCamara({ modo: "cenital" });
camBtns.boxes.onclick = () => vista3d.setCamara({ modo: "boxes" });

const syncEntorno = () => {
  const h = Number(rngHora.value);
  const c = Number(rngNubes.value);
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  lblHora.textContent = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  lblNubes.textContent = `${Math.round(c * 100)}%`;
  vista3d.setEntorno(h, c);
};
rngHora.oninput = syncEntorno;
rngNubes.oninput = syncEntorno;

const syncAbordo = () => {
  vista3d.setCamara({
    modo: "abordo",
    s: Number(inpObS.value) || 0,
    altura: Number(rngObAlt.value),
    yaw: Number(rngObYaw.value),
    pitch: Number(rngObPitch.value),
    lateral: Number(rngObLat.value),
    fov: Number(rngObFov.value),
  });
};
inpObS.oninput = syncAbordo;
rngObAlt.oninput = syncAbordo;
rngObYaw.oninput = syncAbordo;
rngObPitch.oninput = syncAbordo;
rngObLat.oninput = syncAbordo;
rngObFov.oninput = syncAbordo;

// Comparador con foto real a bordo
function actualizarComparador(): void {
  const tieneFoto = !!imgCompOver.getAttribute("src");
  const modo = selCompModo.value;
  compSideBox.hidden = !(tieneFoto && modo === "lado");
  imgCompOver.hidden = !(tieneFoto && modo === "superpuesta");
  imgCompOver.style.opacity = rngCompOp.value;
  vista3d.resize();
}
inpFotoReal.onchange = () => {
  const f = inpFotoReal.files?.[0];
  if (!f) return;
  const url = URL.createObjectURL(f);
  imgCompSide.src = url;
  imgCompOver.src = url;
  actualizarComparador();
};
selCompModo.onchange = actualizarComparador;
rngCompOp.oninput = actualizarComparador;
btnQuitarFoto.onclick = () => {
  imgCompSide.removeAttribute("src");
  imgCompOver.removeAttribute("src");
  inpFotoReal.value = "";
  actualizarComparador();
};

// Pestañas laterales
function activarTab(t: keyof typeof tabBtns): void {
  for (const k of Object.keys(tabBtns) as (keyof typeof tabBtns)[]) {
    tabBtns[k].classList.toggle("on", k === t);
    tabViews[k].hidden = k !== t;
  }
}
tabBtns.capas.onclick = () => activarTab("capas");
tabBtns.avisos.onclick = () => activarTab("avisos");
tabBtns.piezas.onclick = () => activarTab("piezas");

// Atajos de teclado
window.addEventListener("keydown", (e) => {
  const tag = (document.activeElement as HTMLElement | null)?.tagName;
  if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    if (e.shiftKey) btnRehacer.click(); else btnDeshacer.click();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
    e.preventDefault();
    btnRehacer.click();
    return;
  }
  if (e.key === "?" || (e.shiftKey && e.key === "'")) {
    modalAyuda.hidden = !modalAyuda.hidden;
    return;
  }
  if (e.key === "Escape") {
    modalAyuda.hidden = true;
    modalGuardar.hidden = true;
    setHerramienta("seleccionar");
    return;
  }
  const k = e.key.toLowerCase();
  if (k === "f") callbacksPanel.alInvertirLado();
  else if (k === "d") callbacksPanel.alDuplicar(false);
  else if (k === "m") callbacksPanel.alDuplicar(true);
  else if (e.key === "Delete" || e.key === "Backspace") callbacksPanel.alBorrar();
  else if (k === "r") setHerramienta("regla");
  else if (k === "s") btnIman.click();
  else if (k === "b") toggleAntesDespues();
});

const ro = new ResizeObserver(() => {
  vista2d.resize();
  vista3d.resize();
});
ro.observe($("workspace"));

void cargarCircuito(curId);
