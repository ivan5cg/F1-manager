// Editor de una estrategia: las tandas como barra y, debajo, una fila por tanda con su compuesto y la vuelta en la que
// acaba. Lo usan la reunión de estrategia y la parrilla. Cada cambio válido se calcula al momento.
import { esc, haptic, HAPTIC } from "./common";
import { loadPrefs } from "./store";
import { COMPOUNDS, DRY, type Compound } from "../sim/tyres";
import type { Stint } from "../sim/strategy";
import type { OpcionReunion } from "../sim/reunion";
import { ORDENES, type Ordenes } from "../sim/sessionMeta";

const n0 = (x: number) => Math.round(Math.abs(x)).toString();
const RIESGO: Record<OpcionReunion["riesgo"], string> = { bajo: "green", medio: "yellow", alto: "redt" };

/** Una estrategia como barra de tandas a escala. */
export function barraPlan(stints: { c: Compound; endLap: number }[], vueltas: number): string {
  let from = 0;
  const segs = stints.map((x) => {
    const n = Math.max(0, x.endLap - from);
    from = x.endLap;
    return `<i style="flex:${n};--tc:${COMPOUNDS[x.c].color}"><b>${x.c}</b><span>${n} v</span></i>`;
  }).join("");
  const marcas = stints.slice(0, -1).map((x) => `<span style="left:${(x.endLap / vueltas) * 100}%">v${x.endLap}</span>`).join("");
  return `<div class="pr-bar">${segs}</div><div class="pr-ax">${marcas}</div>`;
}

/** Lo que calcula el estratega de un plan, en una línea. */
export function resumenPlan(o: OpcionReunion): string {
  const t = o.delta < 0.5 ? `<b class="green">la más rápida</b>` : `<b>+${n0(o.delta)} s</b>`;
  const sale = o.salidas.length ? ` · al parar sales ${o.salidas.map((x) => `P${x}`).join(" y ")}` : "";
  const tr = o.trafico >= 3 ? ` · ${o.trafico} v en tráfico` : "";
  return `${t} · acabas ~P${o.pos}${sale}${tr} · riesgo <b class="${RIESGO[o.riesgo]}">${o.riesgo}</b>`;
}

/** Botones de las órdenes condicionales. */
export const ordenesHtml = (o: Ordenes | undefined): string =>
  (Object.keys(ORDENES) as (keyof Ordenes)[]).map((k) => `<button type="button" class="ord${o?.[k] ? " on" : ""}" data-orden="${k}" aria-pressed="${!!o?.[k]}"><b>${ORDENES[k].nombre}</b><small>${ORDENES[k].detalle}</small></button>`).join("");

export interface OpcionesEditor {
  vueltas: number;
  stints: Stint[];
  /** ¿Queda algún juego de ese compuesto? */
  juegos: (c: Compound) => boolean;
  invalido: (s: Stint[]) => string | null;
  estima: (s: Stint[]) => OpcionReunion;
  /** Un cambio que vale (los que no, se enseñan con el motivo y no se aplican). */
  alCambiar: (s: Stint[]) => void;
  /** Plegado al empezar (la parrilla); sin él, siempre abierto. */
  plegado?: boolean;
  alPlegar?: (plegado: boolean) => void;
}

export function crearEditor(caja: HTMLElement, o: OpcionesEditor) {
  let st: Stint[] = o.stints.map((s) => ({ c: s.c, endLap: s.endLap }));
  const pinta = () => {
    const mal = o.invalido(st);
    const filas = st.map((s, i) => {
      const ultima = i === st.length - 1, desde = i ? st[i - 1].endLap : 0;
      const gomas = DRY.map((c) => `<button type="button" data-ed="c" data-i="${i}" data-c="${c}" class="${s.c === c ? "on" : ""}" style="--tc:${COMPOUNDS[c].color}" aria-label="${COMPOUNDS[c].name}" aria-pressed="${s.c === c}"${o.juegos(c) || s.c === c ? "" : " disabled"}>${c}</button>`).join("");
      const fin = ultima ? `<span class="ed-meta">hasta la meta</span>`
        : `<button type="button" data-ed="v" data-i="${i}" data-d="-1" aria-label="Parar una vuelta antes"${s.endLap - 1 > desde ? "" : " disabled"}>−</button><span class="ed-v">v${s.endLap}</span><button type="button" data-ed="v" data-i="${i}" data-d="1" aria-label="Parar una vuelta después"${s.endLap + 1 < st[i + 1].endLap ? "" : " disabled"}>+</button>`;
      return `<div class="ed-f"><div class="ed-g">${gomas}</div><div class="ed-p">${fin}</div>${st.length > 1 ? `<button type="button" class="ed-x" data-ed="x" data-i="${i}" aria-label="Quitar esta tanda">✕</button>` : ""}</div>`;
    }).join("");
    const cuerpo = `${barraPlan(st, o.vueltas)}
      <div class="ed-r">${mal ? `<span class="redt">${esc(mal)}</span>` : resumenPlan(o.estima(st))}</div>
      ${filas}${st.length < 4 ? `<button type="button" class="ed-mas" data-ed="mas">+ Añadir una parada</button>` : ""}`;
    caja.innerHTML = o.plegado === undefined ? `<div class="ed">${cuerpo}</div>` : `<details class="fold ed"${o.plegado ? "" : " open"}><summary>Editar la estrategia</summary>${cuerpo}</details>`;
    const det = caja.querySelector("details");
    if (det) det.ontoggle = () => { o.plegado = !det.open; o.alPlegar?.(!det.open); };
    caja.querySelectorAll<HTMLButtonElement>("[data-ed]").forEach((b) => (b.onclick = () => {
      const i = Number(b.dataset.i);
      haptic(HAPTIC.tap, loadPrefs().haptica !== false);
      if (b.dataset.ed === "c") st[i].c = b.dataset.c as Compound;
      if (b.dataset.ed === "v") st[i].endLap += Number(b.dataset.d);
      if (b.dataset.ed === "x") {
        // las vueltas de la tanda que se quita se las queda la de al lado
        if (i === st.length - 1) st[i - 1].endLap = o.vueltas;
        st.splice(i, 1);
      }
      if (b.dataset.ed === "mas") {
        // la tanda más larga se parte por la mitad
        const largo = (k: number) => st[k].endLap - (k ? st[k - 1].endLap : 0);
        const k = st.reduce((a, _, x) => (largo(x) > largo(a) ? x : a), 0), mitad = st[k].endLap - Math.floor(largo(k) / 2);
        if (largo(k) >= 2) st.splice(k, 0, { c: st[k].c, endLap: mitad });
      }
      pinta();
      if (!o.invalido(st)) o.alCambiar(st.map((s) => ({ ...s })));
    }));
  };
  pinta();
}
