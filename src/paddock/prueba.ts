// Pantalla de prueba técnica del Bloque 1 del paddock 3D (carga perezosa de escena.ts / Three.js).
// Permite probar cámara estilo Los Sims, navegación A* tocando el suelo y prueba de carga
// con 1 / 12 / 25 / 40 personajes animados en calidades q0 / q1 / q2.
import { esc, setBack } from "../ui/common";
import { loadPrefs } from "../ui/store";
import type { SalaId } from "../ui/salas/comun";
import type { Encuentro, ResultadoEncuentro } from "../sim/encuentros";
import type { WeatherState } from "../sim/weather";
import { clasePistaDialogo, resolverDialogo, textoResultadoDialogo } from "./dialogos";
import type { CalidadPaddock, ControlEscena, EquipoPaddock, MetricasPaddock, OpcionesEscena } from "./escena";
import { acabaFase, cargaPrevia, type FaseCarga } from "../ui/tiemposCarga";
import type { AnimacionPersonaje } from "./personajes";
import type { PuertaMundo } from "./mundo";
import type { AvisoSala3D } from "./interaccion";
import type { MomentoFinDeSemana } from "./agenda";
import type { VistaPaddock } from "./modoApie";
import {
  abordajeActivo,
  abordarYa,
  ahoraNo,
  crearDirector,
  faseDe,
  marcarAtendido,
  pasoDirector,
  pendientes as abordajesPendientes,
} from "./abordajes";

/** Lo que se sabe del paddock antes de abrirlo: con los mismos datos sale el mismo. */
export type DatosPaddock = Pick<OpcionesPruebaPaddock, "equipos" | "equipoJugador" | "jefeJugador" | "equipoPropio" | "ordenConstructores" | "partida" | "circuitoId" | "circuitoNombre"
  | "hora" | "horaMin" | "momento" | "sesionSiguiente" | "lluvia" | "weather" | "aguaPista" | "calidadInicial" | "semilla" | "encuentros" | "vistaInicial" | "sensibilidad">;

export interface OpcionesPruebaPaddock {
  /** Este mismo paddock, montado de antemano (src/ui/paddockPrevio.ts). */
  previo?: PaddockPrevio | null;
  equipos: EquipoPaddock[];
  equipoJugador: string;
  jefeJugador?: string;
  equipoPropio?: { jefe?: string } | null;
  jefesPorEquipo?: Record<string, string>;
  modoAPieInicial?: boolean;
  /** J2: vista inicial (primera persona, tercera o desde arriba). */
  vistaInicial?: VistaPaddock;
  /** J2: sensibilidad al arrastrar para mirar. */
  sensibilidad?: number;
  /** J2: el jugador ha cambiado de vista con el botón (para guardarla). */
  onCambioVista?: (vista: VistaPaddock) => void;
  muestraJefesInicial?: boolean;
  interiorInicial?: import("./interiores").InteriorId;
  ordenConstructores?: string[];
  /** P2: resumen de la partida (mundial, última carrera, moral, tono). */
  partida?: import("./partida").ContextoPartida;
  titulo?: string;
  circuitoId?: string;
  circuitoNombre?: string;
  hora?: "dia" | "tarde" | "noche";
  horaMin?: number;
  momento?: MomentoFinDeSemana;
  sesionSiguiente?: string;
  lluvia?: boolean;
  lluviaIntensidad?: number;
  nubosidad?: number;
  vientoKmh?: number;
  aguaPista?: number;
  weather?: WeatherState | null;
  calidadInicial?: CalidadPaddock;
  /** Cuánta gente hay (por defecto, el máximo de la calidad): el test de Barcelona va con poca. */
  cantidadInicial?: number;
  mostrarBench?: boolean;
  equipoGanador?: string;
  semilla?: number;
  onVolver: () => void;
  onPaddockListo?: () => void;
  /** Barra rápida opcional en la parte inferior (cuando se abre desde un fin de semana). */
  barraHtml?: () => string;
  wireBarra?: (host: HTMLElement, onRefresh?: () => void) => void;
  /** Avisos en vivo para los rótulos flotantes de las 7 salas. */
  obtenerAvisos?: () => Partial<Record<SalaId, AvisoSala3D>>;
  /** Abre la sala correspondiente al llegar a una puerta (devuelve el elemento de la hoja para detectar su cierre). */
  onAbrirSala?: (sala: SalaId, seccion?: string, onClose?: () => void) => void;
  /** Encuentros activos del momento del fin de semana (Bloque 5). */
  encuentros?: Encuentro[];
  /** Conjunto de claves de diálogo ya usadas en el fin de semana (evita repeticiones). */
  dialogosUsados?: Set<string>;
  /** Aviso inicial al entrar al paddock (p. ej. falta a la rueda de prensa del jueves). */
  avisoInicial?: string;
  /**
   * Al entrar en un interior: si devuelve una función, el paddock se cierra (sin `onVolver`) y se llama. Así la reunión
   * de estrategia (PLAN-PADDOCK-GP.md, fase 1) empieza al entrar en el hospitality antes de la carrera.
   */
  alEntrarInterior?: (id: import("./interiores").InteriorId) => (() => void) | null;
  /** Aplica la respuesta elegida (o -1 si se ignora) y devuelve el resultado. */
  onResolverEncuentro?: (enc: Encuentro, opcionIdx: number) => ResultadoEncuentro;
  /** J5: charla con tu gente (ingeniero, mecánicos o uno de tus pilotos). Devuelve el mensaje. */
  onCharla?: (tipo: "ingeniero" | "mecanicos" | "piloto", indicePiloto: number) => string;
  /** J5: escuchar un corrillo de un equipo rival. Devuelve el mensaje. */
  onEspiarCorrillo?: (equipoId: string, equipoNombre: string) => string;
  /** J6: pilotos rivales a los que puedes citar en el rincón discreto, y si ya tuviste la reunión de esta ronda. */
  datosReunion?: () => {
    usada: boolean;
    candidatos: { nombre: string; equipoId: string; equipoNombre: string; ritmo: number; interes?: number; tanteado?: boolean }[];
  };
  /** J6: citar a un piloto rival. Devuelve el mensaje. */
  onCitar?: (nombre: string, equipoId: string) => string;
  /** J5: hacer una foto al coche de un rival desde la puerta de su garaje. Devuelve el mensaje. */
  onFotografiarCoche?: (equipoId: string, equipoNombre: string) => string;
  /** Asomarse al garaje de un equipo rival y devolver el mensaje con la pista (o biombos). */
  onAsomarseGaraje?: (equipoId: string, equipoNombre: string) => string;
}

/** Etiqueta de categoría y acento visual para la tarjeta de encuentro según el interlocutor. */
function categoriaEncuentro(enc: Encuentro): { texto: string; tono: string } {
  if (enc.tipo === "prensa_jueves" || enc.rolNpc === "periodista") {
    return { texto: "Sala de prensa · Encuentro", tono: "prensa" };
  }
  if (enc.rolNpc === "piloto") return { texto: "Piloto · Encuentro", tono: "piloto" };
  if (enc.rolNpc === "jefe") return { texto: "Jefe rival · Encuentro", tono: "rival" };
  if (enc.rolNpc === "fia") return { texto: "Dirección · FIA", tono: "fia" };
  if (enc.rolNpc === "vip") return { texto: "Invitado VIP · Encuentro", tono: "vip" };
  return { texto: "Ingeniería · Encuentro", tono: "tecnico" };
}


/** Abre la vista 3D del paddock (carga Three.js bajo demanda) y devuelve una función para cerrarla. */
const CLAVE_BENCH = "pdk_bench";

/** ?bench=1 activa el banco de pruebas y lo deja recordado; ?bench=0 lo quita. */
function leerBenchActivado(): boolean {
  try {
    const p = new URLSearchParams(location.search).get("bench");
    if (p === "1") localStorage.setItem(CLAVE_BENCH, "1");
    else if (p === "0") localStorage.removeItem(CLAVE_BENCH);
    return localStorage.getItem(CLAVE_BENCH) === "1";
  } catch {
    return false;
  }
}

/** La pantalla del paddock con todo su HUD, todavía sin escena. */
function crearPantalla(conBarra: boolean, modoJuego: boolean, bench?: boolean): HTMLElement {
  // El banco de pruebas (FPS, draws, calidad, carga) sale plegado: se abre con el botón FPS o con ?bench=1.
  // En partida, el botón FPS aparece con «Mostrar rendimiento del 3D» en Ajustes (o con ?bench=1,
  // que se recuerda en este dispositivo hasta abrir el juego con ?bench=0).
  const benchActivado = leerBenchActivado() || !!loadPrefs().rendimiento3d;
  const mostrarBench = bench ?? benchActivado;

  const t = document.createElement("template");
  t.innerHTML = `<div class="pdk-screen${conBarra ? " with-qbar" : ""}" id="pdk-root">
    <div class="pdk-stage" id="pdk-stage">
      <div class="pdk-fallback" id="pdk-load">
        <div class="small dim">Cargando paddock 3D…</div>
      </div>
    </div>
    <div class="pdk-pins" id="pdk-pins"></div>
    <div class="pdk-top">
      <button id="pdk-back">← 2D</button>
      <div class="pdk-title" id="pdk-title"></div>
      <button id="pdk-enc-btn" hidden title="Gente que quiere hablar contigo: toca para atender a la siguiente"></button>
      <button id="pdk-apie" title="Cambiar de vista: primera persona, tercera persona o desde arriba">👁</button>
      <button id="pdk-snd" title="Activar o silenciar el ambiente y la megafonía del circuito">🔊</button>
      <button id="pdk-center" title="Centrar en tu avatar">◎</button>
      <button id="pdk-toggle"${mostrarBench ? ' class="on"' : ""}${modoJuego && !benchActivado ? " hidden" : ""} title="Mostrar u ocultar métricas">FPS</button>
    </div>
    <div class="pdk-pa" id="pdk-pa" hidden></div>
    <div class="pdk-bench" id="pdk-bench"${mostrarBench ? "" : " hidden"}>
      <div class="pdk-stats" id="pdk-stats">
        <div class="pdk-stat"><span>FPS</span><b id="st-fps">—</b></div>
        <div class="pdk-stat"><span>Mín</span><b id="st-min">—</b></div>
        <div class="pdk-stat"><span>Draws</span><b id="st-calls">—</b></div>
        <div class="pdk-stat"><span>Tris</span><b id="st-tris">—</b></div>
        <div class="pdk-stat"><span>Gente</span><b id="st-ppl">—</b></div>
        <div class="pdk-stat"><span>Mem</span><b id="st-mem">—</b></div>
      </div>
      <div class="pdk-ctrlrow">
        <span class="lbl">Calidad</span>
        <div class="seg">
          <button data-pq="0">q0</button>
          <button data-pq="1">q1</button>
          <button data-pq="2" class="on">q2</button>
          <button data-pq="3">q3</button>
        </div>
      </div>
      <div class="pdk-ctrlrow">
        <span class="lbl">Carga</span>
        <div class="seg">
          <button data-pn="1">1</button>
          <button data-pn="12">12</button>
          <button data-pn="25">25</button>
          <button data-pn="40" class="on">40</button>
        </div>
      </div>
      <div class="pdk-ctrlrow" id="pdk-roles-row"${modoJuego ? " hidden" : ""}>
        <span class="lbl">Muestra</span>
        <div class="seg">
          <button id="pdk-roles" title="Muestra de los 9 roles y animaciones">Roles</button>
        </div>
      </div>
      <div class="pdk-ctrlrow" id="pdk-anims-row" hidden>
        <span class="lbl">Anim</span>
        <div class="seg">
          <button data-panim="parado" class="on">Parado</button>
          <button data-panim="andar">Andar</button>
          <button data-panim="hablar">Hablar</button>
          <button data-panim="sentado">Sentado</button>
          <button data-panim="mecanico">Mecán.</button>
          <button data-panim="celebrar">Celebr.</button>
        </div>
      </div>
    </div>
    <div class="pdk-toast" id="pdk-toast" hidden></div>
    <div class="pdk-dlg-wrap" id="pdk-dlg-wrap" hidden></div>
    <div class="pdk-hint"><span id="pdk-hint-txt">Toca un sitio para ir (si está lejos, apareces allí) · Toca el suelo para andar</span></div>
    ${conBarra ? `<div class="pdk-qbar-wrap plegada" id="pdk-qbar-wrap">
      <button type="button" class="pdk-qbar-tab" id="pdk-qbar-tab" aria-expanded="false" aria-controls="pdk-qbar">
        <span class="qi" aria-hidden="true">☰</span><span class="ql">Menús</span>
      </button>
      <div id="pdk-qbar"></div>
    </div>` : ""}
  </div>`;
  return t.content.firstElementChild as HTMLElement;
}

type EventosEscena = Pick<OpcionesEscena, "onListo" | "alAcabarFase" | "onMetricas" | "obtenerAvisos" | "onAviso" | "onAnuncioMegafonia" | "onAbrirEncuentro"
  | "onAsomarseGaraje" | "onCharla" | "onReunion" | "onEspiarCorrillo" | "onAbrirUso" | "onCambioModoAPie" | "onCambioVista" | "onCambioEscena" | "onAbrirPuerta">;

/** De las opciones, lo que decide cómo es la escena. */
function datosDeEscena(o: DatosPaddock & Pick<OpcionesPruebaPaddock, "jefesPorEquipo" | "modoAPieInicial" | "cantidadInicial" | "lluviaIntensidad" | "nubosidad" | "vientoKmh" | "equipoGanador">) {
  const calidadInicial: CalidadPaddock = o.calidadInicial ?? 2;
  return {
    equipos: o.equipos,
    equipoJugador: o.equipoJugador,
    jefeJugador: o.jefeJugador,
    equipoPropio: o.equipoPropio,
    jefesPorEquipo: o.jefesPorEquipo,
    modoAPieInicial: o.modoAPieInicial,
    vistaInicial: o.vistaInicial,
    sensibilidad: o.sensibilidad,
    ordenConstructores: o.ordenConstructores,
    partida: o.partida,
    calidadInicial,
    cantidadInicial: o.cantidadInicial ?? (calidadInicial === 0 ? 12 : calidadInicial === 1 ? 25 : 40),
    circuitoId: o.circuitoId,
    circuitoNombre: o.circuitoNombre,
    hora: o.hora ?? "dia",
    horaMin: o.horaMin,
    momento: o.momento ?? "jueves",
    sesionSiguiente: o.sesionSiguiente,
    lluvia: !!o.lluvia,
    lluviaIntensidad: o.lluviaIntensidad,
    nubosidad: o.nubosidad,
    vientoKmh: o.vientoKmh,
    aguaPista: o.aguaPista,
    weather: o.weather,
    equipoGanador: o.equipoGanador,
    semilla: o.semilla,
    encuentros: o.encuentros ?? [],
  } satisfies Partial<OpcionesEscena>;
}

/** Un paddock montado, o montándose, fuera de la vista. Lo gobierna src/ui/paddockPrevio.ts. */
export interface PaddockPrevio {
  pantalla: HTMLElement;
  /** Lo que la escena avisa: vacío hasta que se abre. */
  eventos: Partial<EventosEscena>;
  /** Fases de la carga ya hechas. */
  hechas: FaseCarga[];
  /** Acaba de golpe lo que falte del montaje y da el control de la escena. */
  terminar(): ControlEscena;
  soltar(): void;
}

/** Monta el paddock poco a poco sin enseñarlo. null si se cancela antes de empezar. */
export async function prepararPaddock(datos: DatosPaddock, vivo: () => boolean): Promise<PaddockPrevio | null> {
  // con la gente ya cargada, cada persona se crea una sola vez
  const [mod, v2] = await Promise.all([import("./escena"), import("./personajesV2")]);
  await v2.cargarRecursosV2();
  if (!vivo()) return null;
  const pantalla = crearPantalla(true, true);
  // Detrás de todo y sin poder tocarse, pero con su tamaño de verdad: la escena se mide y se dibuja ya como se va a ver.
  const detras = document.createElement("div");
  detras.style.cssText = "position:fixed;inset:0;z-index:-1;visibility:hidden;pointer-events:none;contain:strict";
  detras.inert = true;
  detras.setAttribute("aria-hidden", "true");
  detras.append(pantalla);
  document.body.append(detras);

  const eventos: PaddockPrevio["eventos"] = {}, hechas: FaseCarga[] = [];
  let ctrl: ControlEscena | null = null, soltado = false, soltarLienzo = () => {};
  const pasos = mod.montarEscenaPaddock({
    ...datosDeEscena(datos),
    contenedor: pantalla.querySelector<HTMLElement>("#pdk-stage")!,
    capaRotulos: pantalla.querySelector<HTMLElement>("#pdk-pins")!,
    enEspera: true,
    alCrearLienzo: (f) => { soltarLienzo = f; },
    alAcabarFase: (f, q) => { if (eventos.alAcabarFase) eventos.alAcabarFase(f, q); else hechas.push(f); },
    onListo: () => eventos.onListo?.(),
    onMetricas: (m) => eventos.onMetricas?.(m),
    obtenerAvisos: () => eventos.obtenerAvisos?.() ?? {},
    onAviso: (t) => eventos.onAviso?.(t),
    onAnuncioMegafonia: (t) => eventos.onAnuncioMegafonia?.(t),
    onAbrirEncuentro: (e) => eventos.onAbrirEncuentro?.(e),
    onAsomarseGaraje: (id, n) => eventos.onAsomarseGaraje?.(id, n),
    onCharla: (t, i) => eventos.onCharla?.(t, i),
    onReunion: () => eventos.onReunion?.(),
    onEspiarCorrillo: (id, n) => eventos.onEspiarCorrillo?.(id, n),
    onAbrirUso: (sala, sec, et) => eventos.onAbrirUso?.(sala, sec, et),
    onCambioModoAPie: (a) => eventos.onCambioModoAPie?.(a),
    onCambioVista: (v) => eventos.onCambioVista?.(v),
    onCambioEscena: (id, t) => eventos.onCambioEscena?.(id, t),
    onAbrirPuerta: (p) => eventos.onAbrirPuerta?.(p),
  });
  const paso = () => { const r = pasos.next(); if (r.done) ctrl = r.value; };
  const soltar = () => {
    if (soltado) return;
    soltado = true;
    try { ctrl?.dispose(); } catch (e) { console.error("Paddock: error al soltar el montaje previo", e); }
    pasos.return(undefined as never);
    soltarLienzo();
    pantalla.remove();
    detras.remove();
  };
  const seguir = () => {
    if (soltado || ctrl) return;
    try {
      const fin = performance.now() + 5;
      do paso(); while (!ctrl && performance.now() < fin);
    } catch (e) {
      console.warn("Paddock: falla el montaje previo", e);
      soltar();
      return;
    }
    if (typeof requestIdleCallback === "function") requestIdleCallback(seguir, { timeout: 200 });
    else setTimeout(seguir, 16);
  };
  seguir();
  if (soltado) return null;
  return {
    pantalla, eventos, hechas, soltar,
    terminar() {
      detras.remove();
      while (!ctrl) paso();
      return ctrl;
    },
  };
}

export async function abrirPruebaPaddock(opts: OpcionesPruebaPaddock): Promise<() => void> {
  const root = document.getElementById("app")!;
  const conBarra = !!(opts.barraHtml && opts.wireBarra);
  const modoJuego = !!opts.onAbrirSala;
  const { previo } = opts;
  root.replaceChildren(previo?.pantalla ?? crearPantalla(conBarra, modoJuego, opts.mostrarBench));

  let ctrl: ControlEscena | null = null;
  let cerrado = false;
  /** Libera la escena (y para los temporizadores); false si ya estaba cerrada. */
  const liberar = () => {
    if (cerrado) return false;
    cerrado = true;
    // Si la limpieza falla, hay que salir igual: si no, la pantalla se queda bloqueada.
    try {
      if (ctrl) ctrl.dispose();
      else opts.previo?.soltar();
    } catch (e) {
      console.error("Paddock: error al liberar la escena", e);
    }
    ctrl = null;
    return true;
  };
  const cerrar = () => { if (liberar()) opts.onVolver(); };

  const tituloBase = opts.titulo ?? "Paddock 3D · Prueba técnica";
  const subtituloBase = opts.sesionSiguiente ? `Paddock 3D · Próx: ${opts.sesionSiguiente}` : "Paddock 3D";
  const backBtn = document.getElementById("pdk-back") as HTMLButtonElement;
  const titleEl = document.getElementById("pdk-title")!;
  const hintTxtEl = document.getElementById("pdk-hint-txt")!;
  const pintarTitulo = (principal: string, sub?: string) => {
    titleEl.innerHTML = `<span class="pdk-title-main">${esc(principal)}</span>${sub ? `<span class="pdk-title-sub">${esc(sub)}</span>` : ""}`;
  };
  pintarTitulo(tituloBase, subtituloBase);

  const accionVolver = () => {
    if (ctrl?.interiorActual()) {
      void ctrl.salirAlPaddock();
      return;
    }
    cerrar();
  };
  setBack(accionVolver);
  backBtn.onclick = accionVolver;

  const benchEl = document.getElementById("pdk-bench")!;
  const togBtn = document.getElementById("pdk-toggle")!;
  togBtn.onclick = () => {
    benchEl.hidden = !benchEl.hidden;
    togBtn.classList.toggle("on", !benchEl.hidden);
  };

  if (conBarra) {
    const qhost = document.getElementById("pdk-qbar")!;
    qhost.innerHTML = opts.barraHtml!();
    opts.wireBarra!(qhost);
    // J3 · Barra rápida plegada: solo «Lanzar sesión» y la pestaña «Menús». Al elegir un menú se vuelve a plegar.
    const wrap = document.getElementById("pdk-qbar-wrap")!;
    const tab = document.getElementById("pdk-qbar-tab") as HTMLButtonElement;
    const fijarPlegada = (plegada: boolean) => {
      wrap.classList.toggle("plegada", plegada);
      tab.setAttribute("aria-expanded", String(!plegada));
      tab.querySelector(".qi")!.textContent = plegada ? "☰" : "▾";
      tab.querySelector(".ql")!.textContent = plegada ? "Menús" : "Plegar";
    };
    tab.onclick = () => fijarPlegada(!wrap.classList.contains("plegada"));
    qhost.addEventListener("click", (ev) => {
      const b = (ev.target as HTMLElement).closest("[data-qsala],[data-qmore]");
      if (b) fijarPlegada(true);
    }, true);
  }

  let mod: typeof import("./escena");
  try {
    mod = await import("./escena");
    try { sessionStorage.removeItem("pdk_chunk_reload"); } catch { /* noop */ }
  } catch {
    try {
      if (sessionStorage.getItem("pdk_chunk_reload") !== "1") {
        sessionStorage.setItem("pdk_chunk_reload", "1");
        location.reload();
        return cerrar;
      }
      sessionStorage.removeItem("pdk_chunk_reload");
    } catch { /* sin sessionStorage */ }
    const stageErr = document.getElementById("pdk-stage");
    if (stageErr) {
      stageErr.innerHTML = `<div class="pdk-fallback">
        <b>No se pudo cargar el paddock 3D</b>
        <div class="small dim">Puede haber una versión nueva publicada o faltarte conexión. Recarga para actualizar o entra en las salas 2D.</div>
        <div class="row" style="gap:8px;justify-content:center;flex-wrap:wrap">
          <button id="pdk-retry-reload">Recargar</button>
          <button class="red" id="pdk-fb2d">Volver a las salas 2D</button>
        </div>
      </div>`;
      document.getElementById("pdk-retry-reload")!.onclick = () => location.reload();
      document.getElementById("pdk-fb2d")!.onclick = cerrar;
    }
    return cerrar;
  }
  if (cerrado) return cerrar;

  const stage = document.getElementById("pdk-stage");
  if (!stage) return cerrar;

  const quitarCarga = () => {
    if (cerrado || !stage.isConnected) return;
    stage.querySelector("#pdk-load")?.remove();
    opts.onPaddockListo?.();
  };
  if (!mod.soportaWebGL2()) {
    stage.innerHTML = `<div class="pdk-fallback">
      <b>WebGL2 no disponible</b>
      <div class="small dim">Este dispositivo no admite el paddock 3D. Puedes jugar con todas las funciones desde las salas en 2D.</div>
      <button class="red" id="pdk-fb2d">Volver a las salas 2D</button>
    </div>`;
    document.getElementById("pdk-fb2d")!.onclick = cerrar;
    return cerrar;
  }

  const fmtK = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(".", ",")}k` : String(n));
  const elFps = document.getElementById("st-fps")!;
  const elMin = document.getElementById("st-min")!;
  const elCalls = document.getElementById("st-calls")!;
  const elTris = document.getElementById("st-tris")!;
  const elPpl = document.getElementById("st-ppl")!;
  const elMem = document.getElementById("st-mem")!;

  const pintarMetricas = (m: MetricasPaddock) => {
    elFps.textContent = `${m.fpsMedio}`;
    elFps.className = m.fpsMedio >= 55 ? "green" : m.fpsMedio >= 28 ? "yellow" : "redt";
    elMin.textContent = `${m.fpsMin}`;
    elCalls.textContent = String(m.llamadas);
    elTris.textContent = fmtK(m.triangulos);
    elPpl.textContent = `${m.personajesVisibles}/${m.personajesActivos}`;
    elMem.textContent = m.memoriaMb !== null ? `${m.memoriaMb} MB` : `${m.piezasCargadas}/${m.piezasTotal} p.`;
  };

  const toastEl = document.getElementById("pdk-toast")!;
  let toastTimer: number | null = null;
  const mostrarAviso = (texto: string) => {
    toastEl.textContent = texto;
    toastEl.hidden = false;
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toastEl.hidden = true; }, Math.min(7000, 2600 + texto.length * 30));
  };

  const paEl = document.getElementById("pdk-pa")!;
  let paTimer: number | null = null;
  const mostrarAnuncioPa = (texto: string) => {
    paEl.innerHTML = `<span class="pa-ico" aria-hidden="true">📢</span><span class="pa-txt">«${esc(texto)}»</span>`;
    paEl.hidden = false;
    if (paTimer !== null) window.clearTimeout(paTimer);
    paTimer = window.setTimeout(() => { paEl.hidden = true; }, 6500);
  };

  const pinsEl = document.getElementById("pdk-pins")!;
  const dlgWrap = document.getElementById("pdk-dlg-wrap")!;
  const encBtn = document.getElementById("pdk-enc-btn") as HTMLButtonElement;
  const encuentros = opts.encuentros ?? [];
  const dialogosUsados = opts.dialogosUsados ?? new Set<string>();

  // J1 · Los encuentros vienen a buscarte (abordajes.ts). Los obligatorios (rueda de prensa del jueves)
  // no van por el director: te llevan a la sala de prensa al entrar.
  const aBuscar = encuentros
    .filter((e) => !e.obligatorio && e.resuelto === undefined)
    .sort((a, b) => a.prioridad - b.prioridad);
  const director = crearDirector(aBuscar.map((e) => e.id), opts.semilla ?? 2026);
  const encPorId = new Map(encuentros.map((e) => [e.id, e] as const));
  let dlgAbiertoId: string | null = null;
  let salaAbierta = false;

  const LLAMADAS: Record<string, string> = {
    periodista: "¡Jefe! ¿Dos preguntas rápidas?",
    ingeniero: "Jefe, ¿tiene un minuto? Es importante.",
    piloto: "¡Eh, jefe! ¿Hablamos un momento?",
    jefe: "¿Tienes un momento? Quería comentarte algo.",
    fia: "Disculpe, ¿puede atenderme un momento?",
    vip: "¡Por fin le encuentro! ¿Tiene un minuto para sus invitados?",
  };

  const actualizarBotonEncuentros = () => {
    const pend = abordajesPendientes(director);
    if (!pend) {
      encBtn.hidden = true;
      return;
    }
    encBtn.hidden = false;
    encBtn.className = "";
    encBtn.textContent = `👋 ${pend}`;
    encBtn.title = pend === 1 ? "Una persona quiere hablar contigo" : `${pend} personas quieren hablar contigo`;
  };

  /** Resuelve el encuentro (respuesta elegida o -1 si se ignora) y devuelve el NPC a su rutina. */
  const resolverEncuentro = (enc: Encuentro, idx: number, prefijo = "") => {
    if (faseDe(director, enc.id) !== undefined) marcarAtendido(director, enc.id);
    ctrl?.soltarEncuentro(enc.id);
    if (opts.onResolverEncuentro) {
      const res = opts.onResolverEncuentro(enc, idx);
      mostrarAviso(prefijo + textoResultadoDialogo(enc, res));
    } else {
      enc.resuelto = idx;
      mostrarAviso(prefijo + (idx < 0 ? `Ignoras a ${enc.quien}.` : `Respuesta anotada con ${enc.quien}.`));
    }
    ctrl?.fijarEncuentros(encuentros);
    ctrl?.refrescarAvisos();
    actualizarBotonEncuentros();
  };

  const abrirDialogoEncuentro = (enc: Encuentro) => {
    if (enc.resuelto !== undefined || dlgAbiertoId) return;
    const enDirector = faseDe(director, enc.id) !== undefined;
    if (enDirector) abordarYa(director, enc.id);
    dlgAbiertoId = enc.id;
    ctrl?.enfocarEncuentro(enc.id);
    const dlg = resolverDialogo(enc, dialogosUsados);
    ctrl?.decirEncuentro(enc.id, dlg.linea);
    const cat = categoriaEncuentro(enc);
    dlgWrap.hidden = false;
    dlgWrap.innerHTML = `
      <div class="pdk-dlg pdk-dlg-enc">
        <div class="pdk-dlg-hd">
          <div>
            <div class="pdk-dlg-tag ${cat.tono}">${esc(cat.texto)}${enc.obligatorio ? " · Obligatoria" : ""}</div>
            <div class="pdk-dlg-title">${esc(dlg.titulo)}</div>
            <div class="pdk-dlg-sub">${esc(dlg.subtitulo)}</div>
          </div>
          ${enc.obligatorio ? "" : `<button type="button" id="pdk-dlg-x" class="pdk-dlg-luego">Ahora no</button>`}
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
    // M7: el encuadre del encuentro sube por encima del panel (en móvil ocupa casi la mitad de abajo).
    const medirHueco = () => {
      const panel = dlgWrap.querySelector<HTMLElement>(".pdk-dlg");
      if (!panel || dlgWrap.hidden) return;
      const caja = dlgWrap.getBoundingClientRect();
      const p = panel.getBoundingClientRect();
      // Panel a la derecha (horizontal) o abajo (vertical).
      if (p.left > caja.left + caja.width * 0.3) ctrl?.fijarHuecoPanel("derecha", caja.right - p.left + 12);
      else ctrl?.fijarHuecoPanel("abajo", caja.bottom - p.top + 12);
    };
    medirHueco();

    const cerrarDlg = () => {
      ctrl?.enfocarEncuentro(null);
      dlgWrap.hidden = true;
      dlgWrap.innerHTML = "";
      dlgAbiertoId = null;
    };
    /** «Ahora no»: insiste un rato siguiéndote o, si ya le diste largas, se va. */
    const aplazar = () => {
      cerrarDlg();
      if (!enDirector) {
        ctrl?.aplazarEncuentro(enc.id);
        return;
      }
      if (ahoraNo(director, enc.id)) {
        resolverEncuentro(enc, -1, `${enc.quien} se ha ido. `);
      } else {
        ctrl?.aplazarEncuentro(enc.id);
        mostrarAviso(`${enc.quien} insiste: «Jefe, solo será un minuto…»`);
      }
      actualizarBotonEncuentros();
    };
    const xBtn = dlgWrap.querySelector<HTMLButtonElement>("#pdk-dlg-x");
    if (xBtn) xBtn.onclick = aplazar;
    dlgWrap.onclick = (ev) => { if (ev.target === dlgWrap && !enc.obligatorio) aplazar(); };
    dlgWrap.querySelectorAll<HTMLButtonElement>("[data-opt]").forEach((b) => {
      b.onclick = () => {
        const idx = Number(b.dataset.opt);
        cerrarDlg();
        resolverEncuentro(enc, idx);
      };
    });
  };

  actualizarBotonEncuentros();
  encBtn.onclick = () => {
    const id = abordajeActivo(director) ?? aBuscar.find((e) => e.resuelto === undefined)?.id;
    const enc = id ? encPorId.get(id) : undefined;
    if (!enc) return;
    const abrir = () => {
      ctrl?.abordarConEncuentro(enc.id);
      abrirDialogoEncuentro(enc);
    };
    // J3 · Viaje rápido hasta esa persona; si no está en el paddock exterior, se abre directamente.
    if (!ctrl?.viajarAEncuentro(enc.id, abrir)) abrir();
  };

  /** J5: al asomarte a un garaje rival, lo que ves y la opción de hacer una foto (con riesgo de que te pillen). */
  const abrirEspionajeGaraje = (eqId: string, eqNombre: string, mensaje: string) => {
    if (dlgAbiertoId) {
      mostrarAviso(mensaje);
      return;
    }
    dlgAbiertoId = `espionaje:${eqId}`;
    dlgWrap.hidden = false;
    dlgWrap.innerHTML = `
      <div class="pdk-dlg">
        <div class="pdk-dlg-hd">
          <div>
            <div class="pdk-dlg-title">👀 Garaje de ${esc(eqNombre)}</div>
            <div class="pdk-dlg-sub">Te asomas desde la puerta</div>
          </div>
        </div>
        <div class="pdk-dlg-line">${esc(mensaje)}</div>
        <div class="pdk-dlg-opts">
          <button type="button" class="pdk-dlg-opt" data-esp="foto"><span>📷 Hacer una foto al coche</span><small>Pista más fiable · te pueden pillar</small></button>
          <button type="button" class="pdk-dlg-opt ign" data-esp="no">Disimular y seguir</button>
        </div>
      </div>`;
    const cerrarEsp = () => {
      dlgWrap.hidden = true;
      dlgWrap.innerHTML = "";
      dlgAbiertoId = null;
    };
    dlgWrap.onclick = (ev) => { if (ev.target === dlgWrap) cerrarEsp(); };
    dlgWrap.querySelector<HTMLButtonElement>('[data-esp="no"]')!.onclick = cerrarEsp;
    dlgWrap.querySelector<HTMLButtonElement>('[data-esp="foto"]')!.onclick = () => {
      cerrarEsp();
      mostrarAviso(opts.onFotografiarCoche!(eqId, eqNombre));
    };
  };

  /** J6: el rincón discreto: eliges a qué piloto rival citas para tantear su fichaje (una vez por ronda). */
  const abrirReunion = () => {
    if (dlgAbiertoId) return;
    const datos = opts.datosReunion?.();
    if (!datos || !opts.onCitar) {
      mostrarAviso("Rincón discreto: entra desde un fin de semana para citar a alguien.");
      return;
    }
    if (datos.usada) {
      mostrarAviso("Ya has tenido una reunión discreta este fin de semana: otra llamaría demasiado la atención.");
      return;
    }
    dlgAbiertoId = "reunion";
    const lista = [...datos.candidatos].sort((a, b) => (b.tanteado ? 1 : 0) - (a.tanteado ? 1 : 0) || b.ritmo - a.ritmo);
    dlgWrap.hidden = false;
    dlgWrap.innerHTML = `
      <div class="pdk-dlg pdk-dlg-lista">
        <div class="pdk-dlg-hd">
          <div>
            <div class="pdk-dlg-title">🤫 Rincón discreto</div>
            <div class="pdk-dlg-sub">Una reunión por fin de semana · se puede filtrar a la prensa</div>
          </div>
          <button type="button" id="pdk-dlg-x" class="pdk-dlg-luego">Ahora no</button>
        </div>
        <div class="pdk-dlg-line">¿A quién citas para tantear su fichaje? Cuanto más interés tenga en venir, más barata saldrá su cláusula en el mercado de invierno.</div>
        <div class="pdk-dlg-opts">
          ${lista.map((c) => `
            <button type="button" class="pdk-dlg-opt" data-cita="${esc(c.nombre)}" data-eq="${esc(c.equipoId)}">
              <span>${c.tanteado ? "🤝 " : ""}${esc(c.nombre)} · ${esc(c.equipoNombre)}</span>
              <small>Ritmo ${c.ritmo}${c.interes !== undefined ? ` · interés ${c.interes}` : ""}</small>
            </button>`).join("")}
        </div>
      </div>`;
    const cerrarR = () => {
      dlgWrap.hidden = true;
      dlgWrap.innerHTML = "";
      dlgAbiertoId = null;
    };
    dlgWrap.querySelector<HTMLButtonElement>("#pdk-dlg-x")!.onclick = cerrarR;
    dlgWrap.onclick = (ev) => { if (ev.target === dlgWrap) cerrarR(); };
    dlgWrap.querySelectorAll<HTMLButtonElement>("[data-cita]").forEach((b) => {
      b.onclick = () => {
        cerrarR();
        mostrarAviso(opts.onCitar!(b.dataset.cita!, b.dataset.eq!));
      };
    });
  };

  /** Abre una sala (menú) y pausa los abordajes mientras está abierta. */
  const abrirSalaJuego = (sala: SalaId, seccion: string | undefined) => {
    salaAbierta = true;
    opts.onAbrirSala!(sala, seccion, () => {
      salaAbierta = false;
      ctrl?.alCerrarSala();
      ctrl?.refrescarAvisos();
    });
  };

  // Paso del director cada 250 ms: quién sale a buscarte, quién te llama, quién te para y quién se va.
  const PASO_MS = 250;
  const tickAbordajes = window.setInterval(() => {
    if (cerrado || !ctrl) {
      if (cerrado) window.clearInterval(tickAbordajes);
      return;
    }
    const pausado = !!dlgAbiertoId || salaAbierta || document.hidden || !!ctrl.interiorActual();
    const eventos = pasoDirector(director, PASO_MS / 1000, {
      pausado,
      distancia: (id) => ctrl?.distanciaEncuentro(id) ?? null,
    });
    for (const ev of eventos) {
      const enc = encPorId.get(ev.id);
      if (!enc) continue;
      if (ev.tipo === "sale") {
        if (!ctrl.perseguirConEncuentro(enc.id)) {
          // Sin NPC que lo represente (poca gente en calidad baja): te para directamente.
          abrirDialogoEncuentro(enc);
        }
      } else if (ev.tipo === "llama") {
        mostrarAviso(`${enc.icono} ${enc.quien}: «${LLAMADAS[enc.rolNpc] ?? "¡Jefe! ¿Tiene un momento?"}»`);
      } else if (ev.tipo === "aborda") {
        ctrl.abordarConEncuentro(enc.id);
        abrirDialogoEncuentro(enc);
      } else if (ev.tipo === "perdido") {
        resolverEncuentro(enc, -1, `${enc.quien} se ha ido. `);
      }
    }
    if (eventos.length) actualizarBotonEncuentros();
  }, PASO_MS);
  if (opts.avisoInicial) mostrarAviso(opts.avisoInicial);

  const calidadInicial: CalidadPaddock = opts.calidadInicial ?? 2;
  const apieBtn = document.getElementById("pdk-apie") as HTMLButtonElement;
  /** El botón muestra la vista actual; al tocarlo pasa a la siguiente. */
  function pintarBtnVista(vista: VistaPaddock) {
    apieBtn.textContent = ICONO_VISTA[vista];
    apieBtn.title = `${NOMBRE_VISTA[vista]} · Toca para cambiar de vista`;
    apieBtn.classList.toggle("on", vista !== "arriba");
  }
  const ICONO_VISTA: Record<VistaPaddock, string> = { primera: "👁", tercera: "🚶", arriba: "🗺" };
  const NOMBRE_VISTA: Record<VistaPaddock, string> = { primera: "Primera persona", tercera: "Tercera persona", arriba: "Vista desde arriba" };
  const SIGUIENTE_VISTA: Record<VistaPaddock, VistaPaddock> = { primera: "tercera", tercera: "arriba", arriba: "primera" };
  const actualizarHint = (enInterior: boolean, aPie: boolean) => {
    if (aPie && ctrl?.vistaActual() === "primera") {
      hintTxtEl.textContent = "Joystick para andar (al borde, corres) · Arrastra para mirar · Mira algo y pulsa el botón";
    } else if (aPie) {
      hintTxtEl.textContent = enInterior
        ? "Modo a pie · Joystick o WASD para caminar · Arrastra para girar · Botón inferior para usar"
        : "Modo a pie · Joystick o WASD para caminar · Arrastra para girar la cámara";
    } else {
      hintTxtEl.textContent = enInterior
        ? "Toca un objeto para abrir su menú · Doble toque para ir al instante · Puerta para salir"
        : "Toca un sitio para ir (si está lejos, apareces allí) · Toca el suelo para andar";
    }
  };

  const eventos: EventosEscena = {
    onListo: quitarCarga,
    alAcabarFase: acabaFase,
    onMetricas: pintarMetricas,
    obtenerAvisos: opts.obtenerAvisos,
    onAviso: mostrarAviso,
    onAnuncioMegafonia: mostrarAnuncioPa,
    onAbrirEncuentro: abrirDialogoEncuentro,
    onAsomarseGaraje: opts.onAsomarseGaraje
      ? (eqId, eqNombre) => {
          const msg = opts.onAsomarseGaraje!(eqId, eqNombre);
          if (opts.onFotografiarCoche) abrirEspionajeGaraje(eqId, eqNombre, msg);
          else mostrarAviso(msg);
        }
      : undefined,
    onCharla: (tipo, idx) => {
      mostrarAviso(opts.onCharla ? opts.onCharla(tipo, idx) : "Charla de prueba (entra desde un fin de semana para que cuente).");
    },
    onReunion: () => abrirReunion(),
    onEspiarCorrillo: (eqId, eqNombre) => {
      mostrarAviso(opts.onEspiarCorrillo ? opts.onEspiarCorrillo(eqId, eqNombre) : `Escuchas a los de ${eqNombre} (entra desde un fin de semana para que cuente).`);
    },
    onAbrirUso: (sala, seccion, etiqueta) => {
      if (opts.onAbrirSala) {
        abrirSalaJuego(sala, seccion);
      } else {
        mostrarAviso(`${etiqueta} (entra desde un fin de semana para abrir el menú)`);
        ctrl?.alCerrarSala();
      }
    },
    onCambioModoAPie: (activo) => {
      actualizarHint(!!ctrl?.interiorActual(), activo);
    },
    onCambioVista: (vista) => {
      pintarBtnVista(vista);
      actualizarHint(!!ctrl?.interiorActual(), vista !== "arriba");
    },
    onCambioEscena: (interiorId, tituloInt) => {
      const sigue = interiorId ? opts.alEntrarInterior?.(interiorId) : null;
      if (sigue) { if (liberar()) sigue(); return; }
      const aPie = ctrl?.estaEnModoAPie() ?? false;
      if (interiorId && tituloInt) {
        pintarTitulo(tituloInt, tituloBase);
        backBtn.textContent = "← Paddock";
        actualizarHint(true, aPie);
        rolesRow.hidden = true;
      } else {
        pintarTitulo(tituloBase, subtituloBase);
        backBtn.textContent = "← 2D";
        actualizarHint(false, aPie);
        rolesRow.hidden = modoJuego;
      }
    },
    onAbrirPuerta: (puerta: PuertaMundo) => {
      if (!puerta.sala) return;
      if (opts.onAbrirSala) {
        abrirSalaJuego(puerta.sala, puerta.seccion);
      } else {
        mostrarAviso(`Puerta: ${puerta.etiqueta} (entra desde un fin de semana para abrir la sala)`);
        ctrl?.alCerrarSala();
      }
    },
  };
  if (previo) {
    cargaPrevia();
    // la última fase se cierra ya con el paddock a la vista
    for (const f of previo.hechas) if (f !== "Primera imagen") acabaFase(f, calidadInicial);
    Object.assign(previo.eventos, eventos);
    try { ctrl = previo.terminar(); } catch (e) { previo.soltar(); throw e; }
    ctrl.fijarEncuentros(encuentros); // los de la partida, no los de la copia
    ctrl.refrescarAvisos();
    ctrl.mostrar();
    if (previo.hechas.includes("Primera imagen")) acabaFase("Primera imagen", calidadInicial);
  } else ctrl = mod.crearEscenaPaddock({ contenedor: stage, capaRotulos: pinsEl, ...datosDeEscena(opts), encuentros, ...eventos });

  document.getElementById("pdk-center")!.onclick = () => ctrl?.centrarAvatar();
  // Solo en la prueba técnica: el control de la escena a mano, para depurar desde la consola o con Playwright.
  if (!modoJuego) (window as unknown as { __pdk?: ControlEscena }).__pdk = ctrl;

  pintarBtnVista(ctrl.vistaActual());
  actualizarHint(false, ctrl.vistaActual() !== "arriba");
  apieBtn.onclick = () => {
    if (!ctrl) return;
    const sig = SIGUIENTE_VISTA[ctrl.vistaActual()];
    ctrl.fijarVista(sig);
    mostrarAviso(NOMBRE_VISTA[sig]);
    opts.onCambioVista?.(sig);
  };

  if (opts.muestraJefesInicial) {
    ctrl.fijarModoMuestraJefes(true);
    pintarTitulo("Jefes de equipo", "Fichas visuales");
    hintTxtEl.textContent = "Complexión, pelo, gafas y ropa estilizados · Cada jefe con su ficha visual";
  } else if (opts.interiorInicial) {
    void ctrl.entrarInterior(opts.interiorInicial);
  }

  const sndBtn = document.getElementById("pdk-snd") as HTMLButtonElement;
  const pintarBtnSonido = () => {
    const off = ctrl?.estaSilenciado() ?? false;
    sndBtn.textContent = off ? "🔇" : "🔊";
    sndBtn.classList.toggle("on", !off);
  };
  pintarBtnSonido();
  sndBtn.onclick = () => {
    if (!ctrl) return;
    ctrl.fijarSilencioSonido(!ctrl.estaSilenciado());
    pintarBtnSonido();
    if (!ctrl.estaSilenciado()) ctrl.anunciarMegafonia();
  };

  const rolesBtn = document.getElementById("pdk-roles")!;
  const rolesRow = document.getElementById("pdk-roles-row")!;
  const animsRow = document.getElementById("pdk-anims-row")!;
  let enRoles = false;
  rolesBtn.onclick = () => {
    enRoles = !enRoles;
    rolesBtn.classList.toggle("on", enRoles);
    animsRow.hidden = !enRoles;
    ctrl?.fijarModoMuestra(enRoles);
  };

  const animBtns = document.querySelectorAll<HTMLButtonElement>("[data-panim]");
  animBtns.forEach((b) => (b.onclick = () => {
    const anim = b.dataset.panim as AnimacionPersonaje;
    ctrl?.fijarAnimacionMuestra(anim);
    animBtns.forEach((x) => x.classList.toggle("on", x === b));
  }));

  const qBtns = document.querySelectorAll<HTMLButtonElement>("[data-pq]");
  qBtns.forEach((b) => {
    b.classList.toggle("on", Number(b.dataset.pq) === calidadInicial);
    b.onclick = () => {
      const q = Number(b.dataset.pq) as CalidadPaddock;
      ctrl?.fijarCalidad(q, false);
      qBtns.forEach((x) => x.classList.toggle("on", x === b));
    };
  });

  const nBtns = document.querySelectorAll<HTMLButtonElement>("[data-pn]");
  nBtns.forEach((b) => (b.onclick = () => {
    const n = Number(b.dataset.pn);
    ctrl?.fijarCantidad(n);
    nBtns.forEach((x) => x.classList.toggle("on", x === b));
  }));

  return cerrar;
}
