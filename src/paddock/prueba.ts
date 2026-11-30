// Pantalla de prueba técnica del Bloque 1 del paddock 3D (carga perezosa de escena.ts / Three.js).
// Permite probar cámara estilo Los Sims, navegación A* tocando el suelo y prueba de carga
// con 1 / 12 / 25 / 40 personajes animados en calidades q0 / q1 / q2.
import { esc, setBack } from "../ui/common";
import type { SalaId } from "../ui/salas/comun";
import type { Encuentro, ResultadoEncuentro } from "../sim/encuentros";
import type { WeatherState } from "../sim/weather";
import { resolverDialogo, textoResultadoDialogo } from "./dialogos";
import type { CalidadPaddock, ControlEscena, EquipoPaddock, MetricasPaddock } from "./escena";
import type { AnimacionPersonaje } from "./personajes";
import type { PuertaMundo } from "./mundo";
import type { AvisoSala3D } from "./interaccion";
import type { MomentoFinDeSemana } from "./agenda";

export interface OpcionesPruebaPaddock {
  equipos: EquipoPaddock[];
  equipoJugador: string;
  jefeJugador?: string;
  equipoPropio?: { jefe?: string } | null;
  jefesPorEquipo?: Record<string, string>;
  modoAPieInicial?: boolean;
  muestraJefesInicial?: boolean;
  interiorInicial?: import("./interiores").InteriorId;
  ordenConstructores?: string[];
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
  /** Aplica la respuesta elegida (o -1 si se ignora) y devuelve el resultado. */
  onResolverEncuentro?: (enc: Encuentro, opcionIdx: number) => ResultadoEncuentro;
  /** Asomarse al garaje de un equipo rival y devolver el mensaje con la pista (o biombos). */
  onAsomarseGaraje?: (equipoId: string, equipoNombre: string) => string;
}

/** Abre la vista 3D del paddock (carga Three.js bajo demanda) y devuelve una función para cerrarla. */
export async function abrirPruebaPaddock(opts: OpcionesPruebaPaddock): Promise<() => void> {
  const root = document.getElementById("app")!;
  const conBarra = !!(opts.barraHtml && opts.wireBarra);
  const modoJuego = !!opts.onAbrirSala;
  const mostrarBench = opts.mostrarBench ?? !modoJuego;

  root.innerHTML = `
  <div class="pdk-screen${conBarra ? " with-qbar" : ""}" id="pdk-root">
    <div class="pdk-stage" id="pdk-stage">
      <div class="pdk-fallback" id="pdk-load">
        <div class="small dim">Cargando paddock 3D…</div>
      </div>
    </div>
    <div class="pdk-pins" id="pdk-pins"></div>
    <div class="pdk-top">
      <button id="pdk-back">← 2D</button>
      <div class="pdk-title" id="pdk-title">${esc(opts.titulo ?? "Paddock 3D · Prueba técnica")}</div>
      <button id="pdk-enc-btn" hidden title="Atender el siguiente encuentro pendiente"></button>
      <button id="pdk-apie" title="Alternar modo a pie opcional (cámara detrás del avatar y joystick)">🚶</button>
      <button id="pdk-snd" title="Activar o silenciar el ambiente y la megafonía del circuito">🔊</button>
      <button id="pdk-roles" title="Muestra de los 9 roles y animaciones">Roles</button>
      <button id="pdk-center" title="Centrar en tu avatar">◎</button>
      <button id="pdk-toggle"${mostrarBench ? ' class="on"' : ""} title="Mostrar u ocultar métricas">FPS</button>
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
    <div class="pdk-hint"><span id="pdk-hint-txt">Toca un sitio o el suelo para andar · Toca una burbuja para hablar</span></div>
    ${conBarra ? `<div id="pdk-qbar"></div>` : ""}
  </div>`;

  let ctrl: ControlEscena | null = null;
  let cerrado = false;
  const cerrar = () => {
    if (cerrado) return;
    cerrado = true;
    ctrl?.dispose();
    ctrl = null;
    opts.onVolver();
  };

  const tituloBase = opts.titulo ?? "Paddock 3D · Prueba técnica";
  const backBtn = document.getElementById("pdk-back") as HTMLButtonElement;
  const titleEl = document.getElementById("pdk-title")!;
  const hintTxtEl = document.getElementById("pdk-hint-txt")!;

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
  }

  const mod = await import("./escena");
  if (cerrado) return cerrar;

  const stage = document.getElementById("pdk-stage");
  if (!stage) return cerrar;
  document.getElementById("pdk-load")?.remove();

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
    toastTimer = window.setTimeout(() => { toastEl.hidden = true; }, 2600);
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

  const actualizarBotonEncuentros = () => {
    const pend = encuentros.filter((e) => e.resuelto === undefined);
    if (!pend.length) {
      encBtn.hidden = true;
      return;
    }
    const urg = pend.some((e) => e.obligatorio);
    encBtn.hidden = false;
    encBtn.className = urg ? "red" : "";
    encBtn.textContent = `${pend[0].icono} ${pend.length}`;
  };

  const abrirDialogoEncuentro = (enc: Encuentro) => {
    if (enc.resuelto !== undefined) return;
    const dlg = resolverDialogo(enc, dialogosUsados);
    dlgWrap.hidden = false;
    dlgWrap.innerHTML = `
      <div class="pdk-dlg">
        <div class="pdk-dlg-hd">
          <div>
            <div class="pdk-dlg-title">${esc(dlg.titulo)}</div>
            <div class="pdk-dlg-sub">${esc(dlg.subtitulo)}${enc.obligatorio ? " · Obligatoria" : ""}</div>
          </div>
          <button type="button" id="pdk-dlg-x" aria-label="Cerrar">✕</button>
        </div>
        <div class="pdk-dlg-line">«${esc(dlg.linea)}»</div>
        <div class="pdk-dlg-opts">
          ${dlg.opciones.map((o, i) => `
            <button type="button" class="pdk-dlg-opt" data-opt="${i}">
              <span>${esc(o.texto)}</span>
              ${o.pista ? `<small>${esc(o.pista)}</small>` : ""}
            </button>`).join("")}
          <button type="button" class="pdk-dlg-opt ign" data-opt="-1">${esc(dlg.textoIgnorar)}</button>
        </div>
      </div>`;

    const cerrarDlg = () => {
      dlgWrap.hidden = true;
      dlgWrap.innerHTML = "";
    };
    dlgWrap.querySelector<HTMLButtonElement>("#pdk-dlg-x")!.onclick = cerrarDlg;
    dlgWrap.onclick = (ev) => { if (ev.target === dlgWrap) cerrarDlg(); };
    dlgWrap.querySelectorAll<HTMLButtonElement>("[data-opt]").forEach((b) => {
      b.onclick = () => {
        const idx = Number(b.dataset.opt);
        cerrarDlg();
        if (opts.onResolverEncuentro) {
          const res = opts.onResolverEncuentro(enc, idx);
          mostrarAviso(textoResultadoDialogo(enc, res));
        } else {
          enc.resuelto = idx;
          mostrarAviso(idx < 0 ? `Ignoras a ${enc.quien}.` : `Respuesta anotada con ${enc.quien}.`);
        }
        ctrl?.fijarEncuentros(encuentros);
        ctrl?.refrescarAvisos();
        actualizarBotonEncuentros();
      };
    });
  };

  actualizarBotonEncuentros();
  encBtn.onclick = () => {
    const next = encuentros.find((e) => e.resuelto === undefined);
    if (next) abrirDialogoEncuentro(next);
  };
  if (opts.avisoInicial) mostrarAviso(opts.avisoInicial);

  const calidadInicial: CalidadPaddock = opts.calidadInicial ?? 2;
  const apieBtn = document.getElementById("pdk-apie") as HTMLButtonElement;
  const actualizarHint = (enInterior: boolean, aPie: boolean) => {
    if (aPie) {
      hintTxtEl.textContent = enInterior
        ? "Modo a pie · Joystick o WASD para caminar · Arrastra para girar · Botón inferior para usar"
        : "Modo a pie · Joystick o WASD para caminar · Arrastra para girar la cámara";
    } else {
      hintTxtEl.textContent = enInterior
        ? "Toca un objeto para abrir su menú · Doble toque para ir al instante · Puerta para salir"
        : "Toca un sitio o el suelo para andar · Toca una burbuja para hablar";
    }
  };

  ctrl = mod.crearEscenaPaddock({
    contenedor: stage,
    capaRotulos: pinsEl,
    equipos: opts.equipos,
    equipoJugador: opts.equipoJugador,
    jefeJugador: opts.jefeJugador,
    equipoPropio: opts.equipoPropio,
    jefesPorEquipo: opts.jefesPorEquipo,
    modoAPieInicial: opts.modoAPieInicial,
    ordenConstructores: opts.ordenConstructores,
    calidadInicial,
    cantidadInicial: opts.cantidadInicial ?? (calidadInicial === 0 ? 12 : calidadInicial === 1 ? 25 : 40),
    circuitoId: opts.circuitoId,
    circuitoNombre: opts.circuitoNombre,
    hora: opts.hora ?? "dia",
    horaMin: opts.horaMin,
    momento: opts.momento ?? "jueves",
    sesionSiguiente: opts.sesionSiguiente,
    lluvia: !!opts.lluvia,
    lluviaIntensidad: opts.lluviaIntensidad,
    nubosidad: opts.nubosidad,
    vientoKmh: opts.vientoKmh,
    aguaPista: opts.aguaPista,
    weather: opts.weather,
    equipoGanador: opts.equipoGanador,
    semilla: opts.semilla,
    onMetricas: pintarMetricas,
    obtenerAvisos: opts.obtenerAvisos,
    encuentros,
    onAviso: mostrarAviso,
    onAnuncioMegafonia: mostrarAnuncioPa,
    onAbrirEncuentro: abrirDialogoEncuentro,
    onAsomarseGaraje: opts.onAsomarseGaraje
      ? (eqId, eqNombre) => {
          const msg = opts.onAsomarseGaraje!(eqId, eqNombre);
          mostrarAviso(msg);
        }
      : undefined,
    onAbrirUso: (sala, seccion, etiqueta) => {
      if (opts.onAbrirSala) {
        opts.onAbrirSala(sala, seccion, () => {
          ctrl?.alCerrarSala();
          ctrl?.refrescarAvisos();
        });
      } else {
        mostrarAviso(`${etiqueta} (entra desde un fin de semana para abrir el menú)`);
        ctrl?.alCerrarSala();
      }
    },
    onCambioModoAPie: (activo) => {
      apieBtn.classList.toggle("on", activo);
      actualizarHint(!!ctrl?.interiorActual(), activo);
    },
    onCambioEscena: (interiorId, tituloInt) => {
      const aPie = ctrl?.estaEnModoAPie() ?? false;
      if (interiorId && tituloInt) {
        titleEl.textContent = tituloInt;
        backBtn.textContent = "← Paddock";
        actualizarHint(true, aPie);
        rolesBtn.hidden = true;
      } else {
        titleEl.textContent = tituloBase;
        backBtn.textContent = "← 2D";
        actualizarHint(false, aPie);
        rolesBtn.hidden = false;
      }
    },
    onAbrirPuerta: (puerta: PuertaMundo) => {
      if (!puerta.sala) return;
      if (opts.onAbrirSala) {
        opts.onAbrirSala(puerta.sala, puerta.seccion, () => {
          ctrl?.alCerrarSala();
          ctrl?.refrescarAvisos();
        });
      } else {
        mostrarAviso(`Puerta: ${puerta.etiqueta} (entra desde un fin de semana para abrir la sala)`);
        ctrl?.alCerrarSala();
      }
    },
  });

  document.getElementById("pdk-center")!.onclick = () => ctrl?.centrarAvatar();

  apieBtn.classList.toggle("on", !!opts.modoAPieInicial);
  if (opts.modoAPieInicial) actualizarHint(false, true);
  apieBtn.onclick = () => {
    if (!ctrl) return;
    ctrl.fijarModoAPie(!ctrl.estaEnModoAPie());
  };

  if (opts.muestraJefesInicial) {
    ctrl.fijarModoMuestraJefes(true);
    titleEl.textContent = "Jefes de equipo · Fichas visuales";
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
