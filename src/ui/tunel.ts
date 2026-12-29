// Las mejoras del año y la que se estrena en el fin de semana (se mide en libres y se decide si se monta antes de la
// primera clasificación). El modelo está en src/sim/development.ts.
import {
  AeroPkg, aeroPeriodLen, aeroPeriodOf, aeroPkgRound, aeroExpect, measurePkg, aeroPosterior, atrMidRound,
} from "../sim/development";
import type { SeasonState } from "../sim/season";
import type { WeekendInfo } from "../sim/weekendInfo";
import { CIRCUITS, calendarOf, devBonuses, devContext, myAtr, useSeason } from "./data";
import { esc } from "./common";
import { AERO_S, fmtDevS, segundosMejora } from "./devPanel";
import { FOCOS } from "../sim/economia";

const fmtS = (x: number) => fmtDevS(x * AERO_S);
const gpName = (s: SeasonState, r: number) => {
  const cal = calendarOf(s);
  return r < cal.length ? CIRCUITS[cal[r]].gp.replace("Gran Premio de ", "GP de ").replace(/ \(.*\)$/, "") : "después de la última carrera";
};
const seedOf = (s: SeasonState) => (s.equipo ? (s.trueSeed ?? s.seed) : s.seed);

/** El paquete que se estrena en el fin de semana en curso (si lo hay). */
export function weekendPkg(s: SeasonState): AeroPkg | undefined {
  const st = s.weekend;
  if (!st || !s.dev?.aero) return undefined;
  return s.dev.aero.pkgs.find((p) => p.ready === st.round - 1);
}

/** Índice de la primera clasificación del fin de semana (desde ahí, parque cerrado). */
const firstQuali = (wk: WeekendInfo) => wk.sessions().findIndex((k) => k === "Q" || k === "SQ");

/**
 * Tras los libres: mide el paquete con las vueltas que se le han dedicado y, si nadie ha decidido, el equipo lo monta
 * cuando lo medido es positivo. Devuelve true si ha cambiado algo (la parrilla ya está al día).
 */
export function settlePkg(s: SeasonState, wk: WeekendInfo): boolean {
  const p = weekendPkg(s);
  if (!p || p.medido !== undefined || wk.st.next < firstQuali(wk)) return false;
  p.programa ??= wk.st.pkgTest ?? "equilibrado";
  p.laps = wk.st.pkgLaps?.test ?? 0;
  p.otherLaps = wk.st.pkgLaps?.other ?? 0;
  measurePkg(p, seedOf(s), wk.st.sprint);
  const post = aeroPosterior(p);
  p.montar = post.mean > 0 && post.probPos >= 0.55;
  useSeason(s);
  return true;
}

/** Panel del fin de semana: el programa de libres para el paquete y, después, si se monta. */
export function pkgWeekendHtml(s: SeasonState, wk: WeekendInfo, pending: boolean): string {
  const p = weekendPkg(s);
  if (!p) return "";
  const q = firstQuali(wk), st = wk.st;
  const head = `<div class="small" style="margin-bottom:6px">${p.foco ? `Se estrena la mejora en la que habéis trabajado (${FOCOS[p.foco].icono} ${FOCOS[p.foco].nombre.toLowerCase()})` : "Llega el paquete aerodinámico"}. Tus ingenieros esperan <b>${fmtDevS(segundosMejora(p))}/vuelta</b>, pero lo que da de verdad solo se sabe probándolo.</div>`;
  let body: string;
  if (p.medido === undefined) {
    body = `<div class="small dim">En los libres se mide lo que da de verdad${st.pkgLaps ? ` (${st.pkgLaps.test} vueltas de prueba hasta ahora)` : ""}. Si no convence, podrás dejarla fuera antes de la clasificación.</div>`;
  } else {
    const can = st.next <= q && !wk.setupLocked() && !pending;
    const lo = p.medido - 1.6 * p.sigma!, hi = p.medido + 1.6 * p.sigma!;
    const post = aeroPosterior(p);
    const note = post.mean <= 0 || post.probPos < 0.55
      ? ` <span class="redt">Parece que va peor que la pieza vieja (prob. positivo ${Math.round(post.probPos * 100)} %): se recomienda descartar.</span>`
      : p.medido < 0
        ? ` <span class="yellow">Dato dudoso por el ruido de los libres, pero lo más probable es que siga dando ganancia (${Math.round(post.probPos * 100)} %).</span>`
        : "";
    body = `<div class="small" style="margin-bottom:6px">Medido en libres (${p.laps} vueltas de prueba de piezas): <b>${fmtS(p.medido)}/vuelta</b>, entre ${fmtS(hi)} y ${fmtS(lo)}.${note}</div>
      <div class="seg" style="margin-bottom:6px"><button data-pkgmount="1" class="${p.montar !== false ? "on" : ""}"${can ? "" : " disabled"}>Montarlo</button><button data-pkgmount="0" class="${p.montar === false ? "on" : ""}"${can ? "" : " disabled"}>Dejar la pieza vieja</button></div>
      <div class="small dim">${can ? "Se decide antes de la clasificación: desde ahí, parque cerrado. Si lo dejas, el paquete se descarta y las horas de túnel se pierden." : p.montar === false ? "Descartado: corres con la pieza vieja." : "Montado: va en el coche el resto del año."}</div>`;
  }
  return `<div class="panel"><div class="hd"><span class="t">Mejora nueva</span></div><div class="bd">${head}${body}</div></div>`;
}

export function wirePkgWeekend(s: SeasonState, wk: WeekendInfo, redraw: () => void) {
  const p = weekendPkg(s);
  if (!p) return;
  document.querySelectorAll<HTMLButtonElement>("[data-pkgmount]").forEach((b) => (b.onclick = () => {
    p.montar = b.dataset.pkgmount === "1";
    useSeason(s);
    redraw();
  }));
}

/** Colores de las cuatro bandas del túnel (lenta, media, rápida, recta). */
export const BAND_COLORS = ["#ff8a3d", "#ffd84a", "#3ac3ff", "#c07cff"];

/** Los datos del túnel de esta ronda: cuota ATR, periodo y el paquete que viene. */
export function tunnelFacts(s: SeasonState) {
  const cal = calendarOf(s).length, L = aeroPeriodLen(cal);
  const per = aeroPeriodOf(Math.min(s.round, cal - 1), cal);
  const atr = myAtr(s, per * L);
  const nextR = aeroPkgRound(per, cal);
  const { catchUpK } = devBonuses(s);
  const exp = aeroExpect(cal, atr, devContext(s).pubK, catchUpK);
  const midR = atrMidRound(cal);
  return { cal, L, per, atr, nextR, exp, midR, fmtExp: fmtS(exp), nextGp: nextR === null ? null : gpName(s, nextR), reviewGp: midR !== null && s.round < midR ? gpName(s, midR - 1) : null };
}

/** Lo que se explica del desarrollo (va plegado en «¿Cómo funciona?»). */
export function tunnelHelp(s: SeasonState): string {
  const f = tunnelFacts(s);
  return `<p>Cada ${f.L} carreras llega una mejora. Tú decides en qué se trabaja; el resto lo lleva el equipo.</p>
    <p>El tamaño depende del dinero que entra en esas carreras: se cobra por los puestos y por superar lo que se espera de tu coche, y se paga lo que rompes. Los rivales tienen las mismas reglas.</p>
    <p>La cuota ATR (las horas de túnel de viento) frena a los de arriba: va del 70 % del primero al 120 % del último${f.reviewGp ? `, y se revisa tras el ${esc(f.reviewGp)}` : ""}.</p>
    <p>Una de cada ocho mejoras sale mal: se mide en los libres del gran premio en que se estrena y, si no funciona, no se monta. En las últimas carreras se trabaja ya en el coche del año siguiente.</p>`;
}

/** Las mejoras del año: en qué se trabajó, lo que se esperaba y lo que han dado. */
export function mejorasHtml(s: SeasonState): string {
  const a = s.dev?.aero;
  if (!a?.pkgs.length) return "";
  return `<div class="tun-hd" style="margin-top:10px"><b>Mejoras del año</b></div><div class="dv-parts">${a.pkgs.slice().sort((x, y) => y.period - x.period).map((p) => {
    // con carreras corridas con ella, los datos de carrera dicen lo que da de verdad
    const raced = p.montar !== false && p.ready < s.round;
    const bad = raced && p.real < p.expect * 0.7, good = raced && p.real > p.expect * 1.15;
    const [val, cls, note] = p.medido === undefined ? [segundosMejora(p), "dim", "se prueba en los libres"]
      : p.montar === false ? [p.medido * AERO_S, "dim", "no funcionaba: descartada"]
      : raced ? [segundosMejora(p, p.real), bad ? "redt" : good ? "green" : "", bad ? "ha salido mala" : good ? "mejor de lo esperado" : "en carrera"]
      : [segundosMejora(p, p.medido), "", "medida en libres"];
    const extra = [(p.fiab ?? 0) >= 0.05 ? `−${Math.round(p.fiab! * 100)} % averías` : "", p.futuro ? `${fmtS(p.futuro)} para el año que viene` : ""].filter(Boolean).join(" · ");
    return `<div class="dv-part"><span class="dv-i">${p.foco ? FOCOS[p.foco].icono : "🌀"}</span><span class="grow"><b>${esc(gpName(s, p.ready))}</b><br><small class="dim">${note}${extra ? ` · ${extra}` : ""}</small></span><b class="${cls}">${fmtDevS(val)}</b></div>`;
  }).join("")}</div>`;
}
