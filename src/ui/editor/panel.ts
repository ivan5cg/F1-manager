import type { Track } from "../../sim/track";
import type {
  BarrierType,
  BiomeId,
  BoxesStyle,
  GradasStyle,
  KerbStyle,
  RunoffMode,
  TrackBarrierZone,
  TrackBridge,
  TrackGrandstandSpec,
  TrackKerbZone,
  TrackPaintZone,
  TrackSausageKerb,
  TrackVisualProfile,
  TrackWallMargin,
} from "../trackVisualsSchema";
import {
  CAPAS_EDITOR,
  CAPAS_MAP,
  clonarPerfil,
  describirElemento,
  guardarListaCapa,
  normalizarGrava,
  normalizarTiraGrava,
  obtenerListaCapa,
  type CapaEditor,
  type RefElemento,
} from "./estado";
import type { AvisoEditor } from "./validacionViva";

export interface CallbacksPanel {
  alCambiarPerfil: (nuevo: TrackVisualProfile, inmediato?: boolean) => void;
  alSeleccionar: (refs: RefElemento[], encuadrar: boolean) => void;
  alToggleCapa: (capa: CapaEditor, visible: boolean) => void;
  alCambiarCapaActiva: (capa: CapaEditor) => void;
  alDuplicar: (espejo: boolean) => void;
  alInvertirLado: () => void;
  alBorrar: () => void;
  alAplicarLote: (patch: Record<string, unknown>) => void;
  alIrAAviso: (aviso: AvisoEditor) => void;
  alConvertirGradasOsm?: () => void;
}

const hexStr = (n: number | undefined, def = 0xffffff) =>
  "#" + ((n ?? def) & 0xffffff).toString(16).padStart(6, "0");

const parseHex = (s: string, def = 0xffffff): number => {
  const v = parseInt(s.replace(/^#/, ""), 16);
  return Number.isFinite(v) ? v & 0xffffff : def;
};

export function renderListaCapas(
  cont: HTMLElement,
  perfil: TrackVisualProfile,
  capaActiva: CapaEditor,
  capasVisibles: Record<CapaEditor, boolean>,
  seleccion: RefElemento[],
  cb: CallbacksPanel,
  osmGradasCount = 0,
): void {
  const prevLista = cont.querySelector<HTMLElement>(".elem-lista");
  const prevScrollTop = prevLista?.dataset.capa === capaActiva ? prevLista.scrollTop : null;
  cont.innerHTML = "";

  for (const info of CAPAS_EDITOR) {
    const lista = obtenerListaCapa(perfil, info.id);
    const bloque = document.createElement("div");
    bloque.className = `capa-bloque${capaActiva === info.id ? " activa" : ""}`;

    const cab = document.createElement("div");
    cab.className = "capa-cab";

    const chk = document.createElement("input");
    chk.type = "checkbox";
    chk.checked = capasVisibles[info.id] !== false;
    chk.title = `Mostrar u ocultar ${info.nombre} en 2D y 3D`;
    chk.onchange = () => cb.alToggleCapa(info.id, chk.checked);

    const btnTit = document.createElement("button");
    btnTit.type = "button";
    btnTit.className = "capa-tit";
    btnTit.title = info.ayuda;
    btnTit.innerHTML = `<span class="dot" style="background:${info.color}"></span><span>${info.nombre}</span><span class="cnt">${info.esLista ? lista.length : "cfg"}</span>`;
    btnTit.onclick = () => cb.alCambiarCapaActiva(info.id);

    cab.append(chk, btnTit);
    bloque.append(cab);

    if (capaActiva === info.id && info.esLista) {
      const ul = document.createElement("div");
      ul.className = "elem-lista";
      ul.dataset.capa = info.id;
      let primerSelEl: HTMLButtonElement | null = null;
      if (!lista.length) {
        const vacio = document.createElement("div");
        vacio.className = "vacio";
        vacio.textContent = "Sin tramos explícitos. Usa «Dibujar tramo» en 2D para añadir uno.";
        ul.append(vacio);
      } else {
        for (let idx = 0; idx < lista.length; idx++) {
          const ref: RefElemento = { capa: info.id, indice: idx };
          const sel = seleccion.some((r) => r.capa === info.id && r.indice === idx);
          const item = document.createElement("button");
          item.type = "button";
          item.className = `elem-item${sel ? " sel" : ""}`;
          item.title = "Clic: seleccionar y encuadrar en 2D y 3D · Mayús+Clic: selección múltiple";
          item.textContent = `#${idx + 1} · ${describirElemento(perfil, ref)}`;
          if (sel && !primerSelEl) primerSelEl = item;
          item.onclick = (ev) => {
            if (ev.shiftKey) {
              const ya = seleccion.some((r) => r.capa === info.id && r.indice === idx);
              const nueva = ya
                ? seleccion.filter((r) => !(r.capa === info.id && r.indice === idx))
                : [...seleccion, ref];
              cb.alSeleccionar(nueva, false);
            } else {
              cb.alSeleccionar([ref], true);
            }
          };
          ul.append(item);
        }
      }
      bloque.append(ul);
      if (info.id === "gradas") {
        const osmBar = document.createElement("div");
        osmBar.className = "vacio";
        osmBar.style.borderTop = "1px solid var(--borde)";
        osmBar.style.display = "flex";
        osmBar.style.flexDirection = "column";
        osmBar.style.gap = "6px";
        const chkIgn = document.createElement("input");
        chkIgn.type = "checkbox";
        chkIgn.checked = !!perfil.ignoreOsmGradas;
        chkIgn.onchange = () => cb.alCambiarPerfil({ ...clonarPerfil(perfil), ignoreOsmGradas: chkIgn.checked });
        osmBar.append(
          crearFilaInput(
            "Ignorar gradas de OSM",
            "Oculta las gradas automáticas de OpenStreetMap (ignoreOsmGradas)",
            chkIgn,
          ),
        );
        if (osmGradasCount > 0 && !perfil.ignoreOsmGradas && cb.alConvertirGradasOsm) {
          const infoOsm = document.createElement("div");
          infoOsm.textContent = `${osmGradasCount} gradas automáticas de OSM visibles (solo lectura).`;
          const btnConv = document.createElement("button");
          btnConv.type = "button";
          btnConv.id = "btnConvertirGradasOsm";
          btnConv.textContent = "Convertir gradas de OSM en editables";
          btnConv.title = "Copia las gradas de OSM como gradas del perfil y activa ignoreOsmGradas (deshacible con Ctrl+Z)";
          btnConv.onclick = () => cb.alConvertirGradasOsm?.();
          osmBar.append(infoOsm, btnConv);
        }
        bloque.append(osmBar);
      }
      cont.append(bloque);
      if (prevScrollTop !== null) ul.scrollTop = prevScrollTop;
      if (primerSelEl) {
        const top = primerSelEl.offsetTop;
        const bot = top + primerSelEl.offsetHeight;
        if (top < ul.scrollTop) ul.scrollTop = Math.max(0, top - 4);
        else if (bot > ul.scrollTop + ul.clientHeight) ul.scrollTop = Math.max(0, bot - ul.clientHeight + 4);
      }
      continue;
    }

    cont.append(bloque);
  }
}

function crearFilaInput(label: string, title: string, input: HTMLElement): HTMLElement {
  const row = document.createElement("label");
  row.className = "campo";
  row.title = title;
  const span = document.createElement("span");
  span.textContent = label;
  row.append(span, input);
  return row;
}

function inputNum(val: number, step: number, title: string, onChange: (v: number) => void, min?: number, max?: number): HTMLInputElement {
  const el = document.createElement("input");
  el.type = "number";
  el.step = String(step);
  if (min !== undefined) el.min = String(min);
  if (max !== undefined) el.max = String(max);
  el.value = String(val);
  el.title = title;
  el.onchange = () => {
    const n = Number(el.value);
    if (Number.isFinite(n)) onChange(n);
  };
  return el;
}

function selectOpts(val: string, opts: [string, string][], title: string, onChange: (v: string) => void): HTMLSelectElement {
  const el = document.createElement("select");
  el.title = title;
  for (const [v, txt] of opts) el.add(new Option(txt, v, false, v === val));
  el.onchange = () => onChange(el.value);
  return el;
}

function selectorLado(val: -1 | 0 | 1, solo2: boolean, onChange: (s: -1 | 0 | 1) => void): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "seg";
  const ops: [-1 | 0 | 1, string][] = solo2
    ? [[-1, "Izq (-1)"], [1, "Der (+1)"]]
    : [[-1, "Izq (-1)"], [0, "Ambos (0)"], [1, "Der (+1)"]];
  for (const [v, txt] of ops) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = val === v ? "on" : "";
    b.textContent = txt;
    b.title = `Cambiar lado a ${txt}`;
    b.onclick = () => onChange(v);
    wrap.append(b);
  }
  return wrap;
}

export function renderInspector(
  cont: HTMLElement,
  perfil: TrackVisualProfile,
  track: Track,
  capaActiva: CapaEditor,
  seleccion: RefElemento[],
  cb: CallbacksPanel,
  osmGradasCount = 0,
): void {
  cont.innerHTML = "";

  // Selección múltiple (edición en lote)
  if (seleccion.length > 1) {
    const mismaCapa = seleccion.every((r) => r.capa === seleccion[0].capa);
    const box = document.createElement("div");
    box.className = "insp-grupo";
    box.innerHTML = `<div class="insp-tit">Edición en lote (${seleccion.length} elementos)</div>`;

    const acciones = document.createElement("div");
    acciones.className = "btn-fila";
    const bEsp = document.createElement("button");
    bEsp.type = "button";
    bEsp.textContent = "Espejo al otro lado (M)";
    bEsp.title = "Copia todos los tramos seleccionados al lado contrario";
    bEsp.onclick = () => cb.alDuplicar(true);
    const bDel = document.createElement("button");
    bDel.type = "button";
    bDel.className = "peligro";
    bDel.textContent = "Borrar selección";
    bDel.onclick = () => cb.alBorrar();
    acciones.append(bEsp, bDel);
    box.append(acciones);

    if (mismaCapa) {
      const capa = seleccion[0].capa;
      box.append(
        crearFilaInput(
          "Lado para todos",
          "Aplica el mismo lado a toda la selección",
          selectorLado(0, capa === "salchichas" || capa === "gradas", (s) => cb.alAplicarLote({ side: s })),
        ),
      );
      if (capa === "pianos") {
        box.append(
          crearFilaInput(
            "Estilo para todos",
            "Cambia el estilo de todos los pianos seleccionados",
            selectOpts("sawtooth", [["flat", "Plano (flat)"], ["sawtooth", "Sierra (sawtooth)"], ["high", "Alto (high)"], ["none", "Sin piano"]], "Estilo", (v) => cb.alAplicarLote({ style: v })),
          ),
          crearFilaInput(
            "Ancho (m)",
            "Aplica ancho en metros a todos los pianos seleccionados",
            inputNum(1.35, 0.05, "Ancho en metros", (v) => cb.alAplicarLote({ width: v }), 0.4, 3.5),
          ),
        );
      } else if (capa === "barreras") {
        box.append(
          crearFilaInput(
            "Tipo para todos",
            "Cambia el tipo de barrera en toda la selección",
            selectOpts("tecpro", [["concrete", "Hormigón"], ["armco", "Guardarraíl Armco"], ["tecpro", "Tecpro"], ["tyres", "Neumáticos"]], "Tipo de barrera", (v) => cb.alAplicarLote({ type: v })),
          ),
        );
      }
    }
    cont.append(box);
    return;
  }

  // Elemento único seleccionado
  if (seleccion.length === 1) {
    const ref = seleccion[0];
    const lista = obtenerListaCapa(perfil, ref.capa);
    const el = lista[ref.indice];
    if (el !== undefined) {
      const box = document.createElement("div");
      box.className = "insp-grupo";
      box.innerHTML = `<div class="insp-tit">${CAPAS_MAP[ref.capa].nombre} #${ref.indice + 1}</div>`;

      const acciones = document.createElement("div");
      acciones.className = "btn-fila";
      const mkAct = (txt: string, title: string, fn: () => void, cls = "") => {
        const b = document.createElement("button");
        b.type = "button";
        if (cls) b.className = cls;
        b.textContent = txt;
        b.title = title;
        b.onclick = fn;
        return b;
      };
      acciones.append(
        mkAct("Cambiar lado (F)", "Invierte entre izquierda y derecha", cb.alInvertirLado),
        mkAct("Duplicar (D)", "Duplica el tramo desplazado +25 m", () => cb.alDuplicar(false)),
        mkAct("Espejo (M)", "Copia este elemento en el lado opuesto de la pista", () => cb.alDuplicar(true)),
        mkAct("Borrar (Supr)", "Elimina este elemento", cb.alBorrar, "peligro"),
      );
      box.append(acciones);

      const actualizar = (nuevoEl: unknown, inmediato = true) => {
        const nextLista = [...lista];
        nextLista[ref.indice] = nuevoEl;
        cb.alCambiarPerfil(guardarListaCapa(perfil, ref.capa, nextLista), inmediato);
      };

      if (ref.capa === "pianos") {
        const k = el as TrackKerbZone;
        box.append(
          crearFilaInput("Inicio s0 (m)", "Estación de inicio en metros", inputNum(k.s0, 1, "Inicio s0", (v) => actualizar({ ...k, s0: v }))),
          crearFilaInput("Fin s1 (m)", "Estación final en metros", inputNum(k.s1, 1, "Fin s1", (v) => actualizar({ ...k, s1: v }))),
          crearFilaInput("Lado", "Lado de la pista", selectorLado(k.side, false, (s) => actualizar({ ...k, side: s }))),
          crearFilaInput(
            "Estilo",
            "Perfil 3D del piano",
            selectOpts(k.style ?? "sawtooth", [["flat", "Plano (flat)"], ["sawtooth", "Sierra (sawtooth)"], ["high", "Alto (high)"], ["none", "Sin piano"]], "Estilo", (v) => actualizar({ ...k, style: v as KerbStyle })),
          ),
          crearFilaInput("Ancho (m)", "Anchura transversal del piano en metros", inputNum(k.width ?? perfil.kerbWidth ?? 1.35, 0.05, "Ancho (m)", (v) => actualizar({ ...k, width: Math.max(0.4, v) }), 0.4, 3.5)),
          crearFilaInput("Bloque color (m)", "Longitud de cada bloque del piano en metros", inputNum(k.blockLen ?? 2.1, 0.1, "Bloque (m)", (v) => actualizar({ ...k, blockLen: Math.max(0.5, v) }), 0.5, 8)),
          crearFilaInput(
            "Astroturf (m / sí-no)",
            "0 = desactivado, >0 = anchura en metros tras el piano",
            inputNum(typeof k.astroturf === "number" ? k.astroturf : k.astroturf ? 1.4 : 0, 0.1, "Astroturf (m)", (v) => actualizar({ ...k, astroturf: v <= 0 ? false : v }), 0, 6),
          ),
        );
      } else if (ref.capa === "salchichas") {
        const s = el as TrackSausageKerb;
        box.append(
          crearFilaInput("Posición s (m)", "Posición longitudinal en metros", inputNum(s.s, 0.5, "s (m)", (v) => actualizar({ ...s, s: v }))),
          crearFilaInput("Lado", "Lado respecto al eje", selectorLado(s.side, true, (sd) => actualizar({ ...s, side: sd === -1 ? -1 : 1 }))),
          crearFilaInput("Desplazamiento (m)", "Distancia desde el borde del asfalto hacia fuera", inputNum(s.offset ?? 0.9, 0.05, "Offset (m)", (v) => actualizar({ ...s, offset: v }), 0.1, 6)),
          crearFilaInput("Largo (m)", "Longitud longitudinal", inputNum(s.length ?? 3.6, 0.1, "Largo (m)", (v) => actualizar({ ...s, length: Math.max(0.5, v) }), 0.5, 12)),
          crearFilaInput("Ancho (m)", "Anchura transversal", inputNum(s.width ?? 0.48, 0.02, "Ancho (m)", (v) => actualizar({ ...s, width: Math.max(0.15, v) }), 0.15, 2)),
          crearFilaInput(
            "Bolardo FIA",
            "Añade un bolardo flexible naranja junto a la salchicha",
            (() => {
              const chk = document.createElement("input");
              chk.type = "checkbox";
              chk.checked = !!s.bollard;
              chk.onchange = () => actualizar({ ...s, bollard: chk.checked });
              return chk;
            })(),
          ),
        );
      } else if (ref.capa === "grava") {
        const g = normalizarGrava(el as readonly [number, number] | TrackKerbZone);
        box.append(
          crearFilaInput("Inicio s0 (m)", "Inicio de la grava en metros", inputNum(g.s0, 1, "s0 (m)", (v) => actualizar({ ...g, s0: v }))),
          crearFilaInput("Fin s1 (m)", "Fin de la grava en metros", inputNum(g.s1, 1, "s1 (m)", (v) => actualizar({ ...g, s1: v }))),
          crearFilaInput("Lado", "Lado afectado", selectorLado((g.side ?? 0) as -1 | 0 | 1, false, (sd) => actualizar({ ...g, side: sd }))),
          crearFilaInput("Inicio desde borde (m)", "Metros de asfalto pintado antes de que empiece la grava", inputNum(g.startOffset ?? 0, 0.5, "startOffset (m)", (v) => actualizar({ ...g, startOffset: Math.max(0, v) }), 0, 50)),
        );
      } else if (ref.capa === "tirasGrava") {
        const g = normalizarTiraGrava(el as readonly [number, number]);
        box.append(
          crearFilaInput("Inicio s0 (m)", "Inicio de la tira en metros", inputNum(g.s0, 1, "s0 (m)", (v) => actualizar({ ...g, s0: v }))),
          crearFilaInput("Fin s1 (m)", "Fin de la tira en metros", inputNum(g.s1, 1, "s1 (m)", (v) => actualizar({ ...g, s1: v }))),
          crearFilaInput("Lado", "Lado afectado", selectorLado((g.side ?? 0) as -1 | 0 | 1, false, (sd) => actualizar({ ...g, side: sd }))),
          crearFilaInput("Ancho (m)", "Anchura de la tira de grava FIA en metros", inputNum(g.width ?? 2.8, 0.2, "Ancho (m)", (v) => actualizar({ ...g, width: Math.max(0.5, v) }), 0.5, 15)),
        );
      } else if (ref.capa === "pintura") {
        const pz = el as TrackPaintZone;
        const colIn = document.createElement("input");
        colIn.type = "color";
        colIn.value = hexStr(pz.color);
        colIn.onchange = () => actualizar({ ...pz, color: parseHex(colIn.value) });
        const accIn = document.createElement("input");
        accIn.type = "color";
        accIn.value = hexStr(pz.accent ?? pz.color);
        accIn.onchange = () => actualizar({ ...pz, accent: parseHex(accIn.value) });
        box.append(
          crearFilaInput("Inicio s0 (m)", "Inicio en metros", inputNum(pz.s0, 1, "s0 (m)", (v) => actualizar({ ...pz, s0: v }))),
          crearFilaInput("Fin s1 (m)", "Fin en metros", inputNum(pz.s1, 1, "s1 (m)", (v) => actualizar({ ...pz, s1: v }))),
          crearFilaInput("Lado", "Lado afectado", selectorLado(pz.side, false, (sd) => actualizar({ ...pz, side: sd }))),
          crearFilaInput("Color principal", "Color de pintura", colIn),
          crearFilaInput("Color acento", "Color secundario", accIn),
          crearFilaInput(
            "Dibujo",
            "Patrón de pintura",
            selectOpts(String(pz.pattern ?? 0), [["0", "0 · Uniforme"], ["1", "1 · Bandas paralelas"], ["2", "2 · Franjas diagonales"]], "Patrón", (v) => actualizar({ ...pz, pattern: Number(v) as 0 | 1 | 2 })),
          ),
        );
      } else if (ref.capa === "escapatorias") {
        const rz = [...(el as readonly [number, number, -1 | 0 | 1, number])] as [number, number, -1 | 0 | 1, number];
        box.append(
          crearFilaInput("Inicio s0 (m)", "Inicio en metros", inputNum(rz[0], 1, "s0 (m)", (v) => { rz[0] = v; actualizar(rz); })),
          crearFilaInput("Fin s1 (m)", "Fin en metros", inputNum(rz[1], 1, "s1 (m)", (v) => { rz[1] = v; actualizar(rz); })),
          crearFilaInput("Lado", "Lado afectado", selectorLado(rz[2], false, (sd) => { rz[2] = sd; actualizar(rz); })),
          crearFilaInput("Ancho (m)", "Anchura de escapatoria en metros", inputNum(rz[3], 0.5, "Ancho (m)", (v) => { rz[3] = Math.max(0, v); actualizar(rz); }, 0, 80)),
        );
      } else if (ref.capa === "barreras") {
        const bz = el as TrackBarrierZone;
        box.append(
          crearFilaInput("Inicio s0 (m)", "Inicio en metros", inputNum(bz.s0, 1, "s0 (m)", (v) => actualizar({ ...bz, s0: v }))),
          crearFilaInput("Fin s1 (m)", "Fin en metros", inputNum(bz.s1, 1, "s1 (m)", (v) => actualizar({ ...bz, s1: v }))),
          crearFilaInput("Lado", "Lado afectado", selectorLado(bz.side, false, (sd) => actualizar({ ...bz, side: sd }))),
          crearFilaInput(
            "Tipo de barrera",
            "Material/modelo de barrera 3D",
            selectOpts(bz.type, [["concrete", "Hormigón"], ["armco", "Guardarraíl Armco"], ["tecpro", "Tecpro"], ["tyres", "Neumáticos"]], "Tipo", (v) => actualizar({ ...bz, type: v as BarrierType })),
          ),
        );
      } else if (ref.capa === "margenMuro") {
        const wm = el as TrackWallMargin;
        box.append(
          crearFilaInput("Inicio s0 (m)", "Inicio en metros", inputNum(wm.s0, 1, "s0 (m)", (v) => actualizar({ ...wm, s0: v }))),
          crearFilaInput("Fin s1 (m)", "Fin en metros", inputNum(wm.s1, 1, "s1 (m)", (v) => actualizar({ ...wm, s1: v }))),
          crearFilaInput("Lado", "Lado afectado", selectorLado(wm.side, false, (sd) => actualizar({ ...wm, side: sd }))),
          crearFilaInput("Margen (m)", "Positivo aleja el muro; negativo lo acerca", inputNum(wm.margin, 0.5, "Margen (m)", (v) => actualizar({ ...wm, margin: v }), -15, 60)),
        );
      } else if (ref.capa === "vallas") {
        const br = el as TrackBridge;
        box.append(
          crearFilaInput("Posición s (m)", "Posición del pórtico sobre la pista", inputNum(br.s, 1, "s (m)", (v) => actualizar({ ...br, s: v }))),
          crearFilaInput("Marca (0..15)", "Índice de marca publicitaria en el atlas", inputNum(br.brand ?? 0, 1, "brand (0..15)", (v) => actualizar({ ...br, brand: Math.max(0, Math.min(15, Math.round(v))) }), 0, 15)),
        );
      } else if (ref.capa === "gradas") {
        const gs = el as TrackGrandstandSpec;
        const offWrap = document.createElement("div");
        offWrap.style.display = "inline-flex";
        offWrap.style.alignItems = "center";
        offWrap.style.gap = "4px";
        const inpOff = document.createElement("input");
        inpOff.type = "number";
        inpOff.step = "0.5";
        inpOff.min = "0";
        inpOff.max = "150";
        inpOff.placeholder = "Auto";
        inpOff.style.width = gs.offset !== undefined ? "84px" : "132px";
        inpOff.value = gs.offset !== undefined ? String(gs.offset) : "";
        inpOff.title = "Distancia desde el borde exterior del asfalto al frente de la grada (vacío = automática)";
        inpOff.onchange = () => {
          const txt = inpOff.value.trim();
          if (txt === "") {
            const next = { ...gs };
            delete next.offset;
            actualizar(next);
          } else {
            const v = Number(txt);
            if (Number.isFinite(v)) actualizar({ ...gs, offset: Math.max(0, Math.min(150, Math.round(v * 10) / 10)) });
          }
        };
        offWrap.append(inpOff);
        if (gs.offset !== undefined) {
          const btnAuto = document.createElement("button");
          btnAuto.type = "button";
          btnAuto.textContent = "Auto";
          btnAuto.title = "Volver a la distancia automática calculada por el motor";
          btnAuto.style.padding = "3px 6px";
          btnAuto.style.fontSize = "11px";
          btnAuto.onclick = () => {
            const next = { ...gs };
            delete next.offset;
            actualizar(next);
          };
          offWrap.append(btnAuto);
        }
        box.append(
          crearFilaInput("Inicio s0 (m)", "Inicio en metros (admite negativo si cruza meta)", inputNum(gs.s0, 1, "s0 (m)", (v) => actualizar({ ...gs, s0: v }))),
          crearFilaInput("Fin s1 (m)", "Fin en metros", inputNum(gs.s1, 1, "s1 (m)", (v) => actualizar({ ...gs, s1: v }))),
          crearFilaInput("Lado", "Lado respecto al eje", selectorLado(gs.side, true, (sd) => actualizar({ ...gs, side: sd === -1 ? -1 : 1 }))),
          crearFilaInput("Distancia al borde (m)", "Distancia desde el borde exterior del asfalto (vacío = automática)", offWrap),
          crearFilaInput("Profundidad (m)", "Fondo de la grada en metros", inputNum(gs.depth ?? (gs.main ? 22 : 16), 0.5, "Profundidad (m)", (v) => actualizar({ ...gs, depth: Math.max(4, v) }), 4, 60)),
          crearFilaInput("Altura (m)", "Altura de la grada en metros", inputNum(gs.height ?? (gs.main ? 15 : 12), 0.5, "Altura (m)", (v) => actualizar({ ...gs, height: Math.max(3, v) }), 3, 40)),
          crearFilaInput("Color asientos (0..5)", "Índice de paleta", inputNum(gs.colorIdx ?? 0, 1, "colorIdx", (v) => actualizar({ ...gs, colorIdx: Math.max(0, Math.min(5, Math.round(v))) }), 0, 5)),
          crearFilaInput(
            "Grada principal",
            "Marca esta tribuna como principal",
            (() => {
              const chk = document.createElement("input");
              chk.type = "checkbox";
              chk.checked = !!gs.main;
              chk.onchange = () => actualizar({ ...gs, main: chk.checked });
              return chk;
            })(),
          ),
        );
      }

      cont.append(box);
      return;
    }
  }

  // Sin elemento concreto seleccionado -> ajustes globales / capa Boxes
  const box = document.createElement("div");
  box.className = "insp-grupo";
  if (capaActiva === "boxes") {
    box.innerHTML = `<div class="insp-tit">Pit-lane y edificio de boxes</div>`;
    const fila = perfil.pitBoxVisual ? "pitBoxVisual" : "pitBoxRange";
    const pbr = perfil[fila] ?? [track.pit.entry + 40, track.pit.exit - 40];
    const limites = perfil.pitLimites ?? [32, 32];
    for (const i of [0, 1] as const) {
      const texto = i ? "Fin del límite tras los garajes (m)" : "Inicio del límite antes de los garajes (m)";
      box.append(crearFilaInput(texto, texto, inputNum(limites[i], 1, texto, v => {
        const pitLimites: [number, number] = [...limites];
        pitLimites[i] = Math.max(1, v);
        cb.alCambiarPerfil({ ...clonarPerfil(perfil), pitLimites });
      }, 1, 300)));
    }
    const interior = perfil.pitInterior;
    if (interior) ["Inicio del giro (m de pista)", "Tangente inicial (m)", "Tangente final (m)"].forEach((texto, i) => {
      box.append(crearFilaInput(texto, texto, inputNum(interior[i], 1, texto, v => {
        const pitInterior: [number, number, number] = [...interior];
        pitInterior[i] = Math.max(1, v);
        cb.alCambiarPerfil({ ...clonarPerfil(perfil), pitInterior });
      }, 1, 600)));
    });
    box.append(
      crearFilaInput("Avance entrada (pitEntryLead, m)", "Metros extra de carril visual antes de boxes.entrada", inputNum(perfil.pitEntryLead ?? 0, 2, "pitEntryLead (m)", (v) => cb.alCambiarPerfil({ ...clonarPerfil(perfil), pitEntryLead: Math.max(0, v) }), 0, 300)),
      crearFilaInput("Ajuste de salida (m)", "Respecto a la salida simulada. Negativo para adelantarla.", inputNum(perfil.pitExitExtend ?? 0, 2, "pitExitExtend (m)", (v) => cb.alCambiarPerfil({ ...clonarPerfil(perfil), pitExitExtend: v }), -track.pit.exit, 300)),
      crearFilaInput("Rampa apertura (pitRampIn, m)", "Longitud de la rampa de entrada al pit-lane", inputNum(perfil.pitRampIn ?? 72, 2, "pitRampIn (m)", (v) => cb.alCambiarPerfil({ ...clonarPerfil(perfil), pitRampIn: Math.max(10, v) }), 10, 250)),
      crearFilaInput("Rampa cierre (pitRampOut, m)", "Longitud de la rampa de salida del pit-lane", inputNum(perfil.pitRampOut ?? 80, 2, "pitRampOut (m)", (v) => cb.alCambiarPerfil({ ...clonarPerfil(perfil), pitRampOut: Math.max(10, v) }), 10, 250)),
      crearFilaInput("Inicio edificio boxes (m)", "Estación sStart del edificio de boxes", inputNum(pbr[0], 2, "pitBoxRange[0]", (v) => cb.alCambiarPerfil({ ...clonarPerfil(perfil), [fila]: [v, pbr[1]] }))),
      crearFilaInput("Fin edificio boxes (m)", "Estación sEnd del edificio de boxes", inputNum(pbr[1], 2, "pitBoxRange[1]", (v) => cb.alCambiarPerfil({ ...clonarPerfil(perfil), [fila]: [pbr[0], v] }))),
      crearFilaInput(
        "Estilo boxes",
        "Aspecto arquitectónico del edificio de boxes",
        selectOpts(perfil.boxes ?? "clasica", [["clasica", "Clásica"], ["moderna", "Moderna"]], "Estilo", (v) => cb.alCambiarPerfil({ ...clonarPerfil(perfil), boxes: v as BoxesStyle })),
      ),
      crearFilaInput(
        "Polilínea real OSM (useOsmPit)",
        "Usa el trazado real de boxes de OSM si está disponible",
        (() => {
          const chk = document.createElement("input");
          chk.type = "checkbox";
          chk.checked = !!perfil.useOsmPit;
          chk.onchange = () => cb.alCambiarPerfil({ ...clonarPerfil(perfil), useOsmPit: chk.checked });
          return chk;
        })(),
      ),
    );
    const nota = document.createElement("div");
    nota.className = "nota-fase";
    nota.textContent = `Simulación actual (solo lectura en Fase 1): entrada=${Math.round(track.pit.entry)} m, salida=${Math.round(track.pit.exit)} m, ancho medio=${(track.wReal * 2).toFixed(1)} m. Editar ancho o boxes.entrada/salida llegará en la Fase 2 (con aviso y recalibración).`;
    box.append(nota);
  } else {
    box.innerHTML = `<div class="insp-tit">Ajustes generales del circuito</div>`;
    const cAsf = document.createElement("input");
    cAsf.type = "color";
    cAsf.value = hexStr(perfil.asphaltColor, 0x5a606a);
    cAsf.onchange = () => cb.alCambiarPerfil({ ...clonarPerfil(perfil), asphaltColor: parseHex(cAsf.value) });

    const cRun = document.createElement("input");
    cRun.type = "color";
    cRun.value = hexStr(perfil.runoff.color);
    cRun.onchange = () => {
      const n = clonarPerfil(perfil);
      n.runoff.color = parseHex(cRun.value);
      cb.alCambiarPerfil(n);
    };

    box.append(
      crearFilaInput(
        "Bioma",
        "Entorno vegetal, suelo y tono del terreno",
        selectOpts(perfil.biome, [
          ["bosque", "Bosque"], ["alpino", "Alpino"], ["tropical", "Tropical"],
          ["seco", "Seco"], ["mediterraneo", "Mediterráneo"], ["dunas", "Dunas"], ["desierto", "Desierto"],
        ], "Bioma", (v) => cb.alCambiarPerfil({ ...clonarPerfil(perfil), biome: v as BiomeId })),
      ),
      crearFilaInput(
        "Escapatoria base",
        "Grava rastrillada o asfalto pintado por defecto",
        selectOpts(perfil.runoff.mode, [["grava", "Grava"], ["asfalto", "Asfalto pintado"]], "Escapatoria", (v) => {
          const n = clonarPerfil(perfil);
          n.runoff.mode = v as RunoffMode;
          cb.alCambiarPerfil(n);
        }),
      ),
      crearFilaInput("Color escapatoria base", "Tono principal de escapatoria", cRun),
      crearFilaInput("Color de asfalto", "Tono base del asfalto de pista", cAsf),
      crearFilaInput("Ancho base piano (m)", "Anchura por defecto de pianos", inputNum(perfil.kerbWidth ?? (track.street ? 0.9 : 1.35), 0.05, "kerbWidth (m)", (v) => cb.alCambiarPerfil({ ...clonarPerfil(perfil), kerbWidth: Math.max(0.4, v) }), 0.4, 3)),
      crearFilaInput("Margen arcén base (×½ ancho)", "shoulderBase (en medias anchuras)", inputNum(perfil.shoulderBase ?? (track.street ? 1.32 : 1.55), 0.05, "shoulderBase", (v) => cb.alCambiarPerfil({ ...clonarPerfil(perfil), shoulderBase: Math.max(1.05, v) }), 1.05, 3)),
      crearFilaInput(
        "Estilo gradas",
        "Estilo arquitectónico de las gradas",
        selectOpts(perfil.gradas ?? (track.street ? "temporal" : "clasica"), [["clasica", "Clásica"], ["moderna", "Moderna"], ["temporal", "Temporal"]], "Estilo gradas", (v) => cb.alCambiarPerfil({ ...clonarPerfil(perfil), gradas: v as GradasStyle })),
      ),
      crearFilaInput(
        "Ignorar gradas OSM",
        "Oculta las gradas automáticas de OSM en el circuito",
        (() => {
          const chk = document.createElement("input");
          chk.type = "checkbox";
          chk.checked = !!perfil.ignoreOsmGradas;
          chk.onchange = () => cb.alCambiarPerfil({ ...clonarPerfil(perfil), ignoreOsmGradas: chk.checked });
          return chk;
        })(),
      ),
    );
    if (osmGradasCount > 0 && !perfil.ignoreOsmGradas && cb.alConvertirGradasOsm) {
      const btnConv = document.createElement("button");
      btnConv.type = "button";
      btnConv.textContent = "Convertir gradas de OSM en editables";
      btnConv.title = "Copia las gradas de OSM como gradas del perfil y activa ignoreOsmGradas";
      btnConv.onclick = () => cb.alConvertirGradasOsm?.();
      box.append(btnConv);
    }
  }
  cont.append(box);
}

export function renderAvisos(cont: HTMLElement, avisos: AvisoEditor[], alIr: (a: AvisoEditor) => void): void {
  cont.innerHTML = "";
  if (!avisos.length) {
    cont.innerHTML = `<div class="ok-badge">Sin avisos ni errores en el perfil actual.</div>`;
    return;
  }
  for (const av of avisos) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `aviso-item ${av.severidad}`;
    b.title = "Pulsa para encuadrar el problema en las vistas 2D y 3D";
    b.textContent = `${av.severidad === "error" ? "⛔" : "⚠"} ${av.mensaje}`;
    b.onclick = () => alIr(av);
    cont.append(b);
  }
}
