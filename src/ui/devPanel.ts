// Panel y cableado compartido de pedidos de piezas de desarrollo (usado por fabrica.ts y salas/oficina.ts).
import {
  DEV_AREAS,
  DEV_SIZES,
  MAX_CONCURRENT_PARTS,
  devExpect,
  devLeft,
  isWorks,
  motorCapFor,
  orderPart,
  atrMult,
  type DevArea,
  type DevSize,
  type DevState,
} from "../sim/development";
import type { SeasonState } from "../sim/season";
import type { TeamDef } from "../sim/session";
import { devBonuses, devContext, myAtr } from "./data";
import { confirmSheet } from "./common";

export const AERO_S = 0.98;
export const POWER_S = 0.22;
export const fmtDevS = (x: number) => `${x >= 0 ? "−" : "+"}${Math.abs(x).toFixed(2).replace(".", ",")} s`;

export function devGainText(area: DevArea, x: number): string {
  if (area === "aero") return `${fmtDevS(x * AERO_S)}/vuelta`;
  if (area === "motor") return `${fmtDevS(x * POWER_S)}/vuelta`;
  return `−${Math.round(x * 100)} % averías`;
}

export function activePartsCount(d: DevState, round: number): number {
  return d.parts.filter((p) => p.ready > round).length;
}

export function motorOrdered(d: DevState): number {
  return d.parts.filter((p) => p.area === "motor").reduce((x, p) => x + p.real, 0);
}

const ICON: Record<DevArea, string> = { aero: "🌀", motor: "⚡", fiab: "🔧" };

export function devOrderHtml(
  s: SeasonState,
  d: DevState,
  team: TeamDef,
  areas: DevArea[],
  calLen: number,
  gpNombre: (r: number) => string,
): string {
  const ctx = devContext(s);
  const left = devLeft(d);
  const { topPotencia, motorK } = devBonuses(s);
  const aeroK = atrMult(myAtr(s, s.round));
  const cap = motorCapFor(team, topPotencia);
  const inFlight = activePartsCount(d, s.round);
  const slotsFull = inFlight >= MAX_CONCURRENT_PARTS;
  const motDone = motorOrdered(d);
  const motorCapped = motDone >= cap - 1e-9;

  return `<div class="devorder">
    <div class="small dim" style="margin-bottom:4px">En fábrica: <b>${inFlight}/${MAX_CONCURRENT_PARTS}</b> piezas simultáneas${slotsFull ? " · <span class=\"yellow\">cupo lleno</span>" : ""}${areas.includes("motor") && motorCapped ? " · <span class=\"yellow\">motor al tope de temporada</span>" : ""}</div>
    ${areas.map((a) => {
      const capMsg = a === "motor"
        ? `tope ${devGainText("motor", cap)}${isWorks(team) ? "" : " · cliente"}${motorK > 1.01 ? ` · <span class="green">ADUO ×${motorK.toFixed(2).replace(".", ",")}</span>` : ""}`
        : DEV_AREAS[a].what;
      return `<div class="devrow">
        <div class="dv-h"><span class="dv-i">${ICON[a]}</span><b>${DEV_AREAS[a].name}</b><span class="dim small">${capMsg}</span></div>
        <div class="seg">${([1, 2, 3] as DevSize[]).map((z) => {
          const sz = DEV_SIZES[z];
          const ready = s.round + sz.delay;
          const ok = !slotsFull && !(a === "motor" && motorCapped) && left >= sz.cost && ready < calLen;
          const bonus = z === 3 ? " · +12%" : "";
          return `<button type="button" data-dev="${a}" data-size="${z}"${ok ? "" : " disabled"} title="${sz.name}: ${sz.cost} M, llega para el ${gpNombre(ready)}${bonus}">${sz.name}<br><span class="small">${sz.cost} M · ${devGainText(a, devExpect(a, z, ctx.pubK, aeroK, motorK))}${bonus}</span></button>`;
        }).join("")}</div>
      </div>`;
    }).join("")}
  </div>`;
}

export function wireDevOrder(root: HTMLElement, s: SeasonState, team: TeamDef, onOrdered: () => void) {
  const d = s.dev;
  if (!d) return;
  const ctx = devContext(s);
  const { topPotencia, motorK } = devBonuses(s);
  const aeroK = atrMult(myAtr(s, s.round));
  const cap = motorCapFor(team, topPotencia);
  root.querySelectorAll<HTMLButtonElement>("[data-dev]").forEach((b) => {
    b.onclick = async () => {
      const a = b.dataset.dev as DevArea;
      const z = Number(b.dataset.size) as DevSize;
      const sz = DEV_SIZES[z];
      const msg = `¿Pedir una pieza ${sz.name.toLowerCase()} de ${DEV_AREAS[a].name.toLowerCase()} por ${sz.cost} M? Llega en ${sz.delay} rondas${z === 3 ? " (+12 % de eficiencia por escala)" : ""}.`;
      if (!(await confirmSheet(msg, "Encargar pieza"))) return;
      if (orderPart(d, a, z, s.round, s.seed, ctx.pubK, ctx.realK, aeroK, motorK, cap)) onOrdered();
    };
  });
}
