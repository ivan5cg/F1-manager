// Túnel de viento y CFD (pantalla de temporada) y el paquete aerodinámico del fin de semana (programa de libres y
// decisión de montarlo antes de la primera clasificación). El modelo está en src/sim/development.ts.
import {
  AERO_BANDS, TEST_PROGRAMS, TestProgram, AeroPkg, aeroPeriodLen, aeroPeriodOf, aeroPkgRound, aeroExpect, splitAt, measurePkg, aeroPosterior, atrMult, atrMidRound, carLevel, catchUpMult,
} from "../sim/development";
import type { SeasonState } from "../sim/season";
import type { WeekendInfo } from "../sim/weekendInfo";
import { BASE_TEAMS, CIRCUITS, calendarOf, devBonuses, devContext, myAtr, myTeamId, useSeason } from "./data";
import { esc } from "./common";
import { saveSeason } from "./store";

/** Agarre en un circuito medio → s por vuelta (vuelta de 1:30; ver rendimiento.ts). */
const GRIP_S = 0.98;
const fmtS = (x: number) => `${x >= 0 ? "−" : "+"}${Math.abs(x * GRIP_S).toFixed(2).replace(".", ",")} s`;
const pct = (x: number) => `${Math.round(x * 100)} %`;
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
  const split = AERO_BANDS.map((b, i) => (p.split[i] >= 0.05 ? `${b.short} ${pct(p.split[i])}` : "")).filter(Boolean).join(" · ");
  const head = `<div class="small" style="margin-bottom:6px">Llega el paquete aerodinámico del periodo ${p.period + 1} (${split}). Tus ingenieros esperan <b>${fmtS(p.expect)}/vuelta</b> en un circuito medio, pero lo que da de verdad solo se sabe probándolo.</div>`;
  let body: string;
  if (p.medido === undefined) {
    const prog = st.pkgTest ?? "equilibrado";
    const can = st.next === 0 && !pending;
    body = `<div class="seg" style="margin-bottom:6px">${(Object.keys(TEST_PROGRAMS) as TestProgram[]).map((k) => `<button data-pkgprog="${k}" class="${prog === k ? "on" : ""}"${can ? "" : " disabled"}>${TEST_PROGRAMS[k].name}</button>`).join("")}</div>
      <div class="small dim">${TEST_PROGRAMS[prog].what} ${can ? "Se elige antes de los libres 1; al simularlos, el equipo lo cumple." : `Programa: ${TEST_PROGRAMS[prog].name.toLowerCase()}. ${st.pkgLaps ? `Llevan ${st.pkgLaps.test} vueltas de prueba de piezas.` : ""} Antes de la clasificación decides si se monta.`}</div>`;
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
  return `<div class="panel"><div class="hd"><span class="t">Paquete aerodinámico nuevo</span></div><div class="bd">${head}${body}</div></div>`;
}

export function wirePkgWeekend(s: SeasonState, wk: WeekendInfo, redraw: () => void) {
  const p = weekendPkg(s);
  if (!p) return;
  document.querySelectorAll<HTMLButtonElement>("[data-pkgprog]").forEach((b) => (b.onclick = () => {
    wk.st.pkgTest = b.dataset.pkgprog as TestProgram;
    p.programa = wk.st.pkgTest;
    redraw();
  }));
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

/** Lo que se explica del túnel (va plegado en «¿Cómo funciona?»). */
export function tunnelHelp(s: SeasonState): string {
  const f = tunnelFacts(s);
  return `<p>La aerodinámica no se compra: tu cuota ATR (las horas de túnel de viento y CFD) va del 70 % del primero del año anterior al 120 % del último${f.reviewGp ? `, y se revisa tras el ${esc(f.reviewGp)}` : ""}. Con el 80 % las piezas rinden ×${atrMult(80).toFixed(2).replace(".", ",")}; con la tuya, ×${atrMult(f.atr).toFixed(2).replace(".", ",")}.</p>
    <p>Cada periodo de ${f.L} rondas repartes las horas entre los cuatro tipos de curva, y al acabar sale un paquete. Concentrar da más donde concentras (y menos en el resto).</p>
    <p>Uno de cada ocho paquetes sale mal: en los libres del gran premio en que llega se mide y decides si se monta. En el último periodo las horas van al coche del año siguiente; todos hacen lo mismo, así que cuenta la diferencia.</p>`;
}

/** Pantalla de temporada: reparto de horas del periodo (barra y mandos) y los paquetes del año. */
export function tunnelHtml(s: SeasonState, done: boolean): string {
  const a = s.dev?.aero;
  if (!a) return "";
  const f = tunnelFacts(s);
  const split = splitAt(a, f.per);
  const can = !done && f.nextR !== null;
  const mix = `<div class="tun-mix">${AERO_BANDS.map((b, i) => split[i] >= 0.005 ? `<i style="flex:${split[i]};background:${BAND_COLORS[i]}"><span>${split[i] >= 0.12 ? `${b.short} ` : ""}${pct(split[i])}</span></i>` : "").join("")}</div>`;
  const rows = AERO_BANDS.map((b, i) => `<div class="tun-row"><i class="sw" style="background:${BAND_COLORS[i]}"></i><div class="tun-n"><b>${b.name}</b><span>${b.what.replace(/^[^:]*: /, "")}</span></div><b class="tun-p">${pct(split[i])}</b>
    <div class="seg"><button data-tun="${i}" data-d="-1"${can && split[i] > 0.001 ? "" : " disabled"} aria-label="Menos horas a ${b.name}">−</button><button data-tun="${i}" data-d="1"${can && split[i] < 0.999 ? "" : " disabled"} aria-label="Más horas a ${b.name}">+</button></div></div>`).join("");
  const pkgs = a.pkgs.slice().sort((x, y) => y.period - x.period).map((p) => {
    // con carreras corridas con él, los datos de carrera dicen lo que da de verdad
    const raced = p.montar !== false && p.ready < s.round;
    const bad = raced && p.real < p.expect * 0.7, good = raced && p.real > p.expect * 1.15;
    const [icon, val, cls, note] = p.medido === undefined ? ["🧪", fmtS(p.expect), "dim", `se prueba en el ${gpName(s, p.ready)}`]
      : p.montar === false ? ["✖", fmtS(p.medido), "dim", "descartado"]
      : raced ? [bad ? "⚠️" : "✓", fmtS(p.real), bad ? "redt" : good ? "green" : "", bad ? "ha salido malo" : good ? "mejor de lo esperado" : "en carrera"]
      : ["✓", fmtS(p.medido), "", "medido en libres"];
    const bar = `<span class="pk-mix">${AERO_BANDS.map((_, i) => p.split[i] >= 0.005 ? `<i style="flex:${p.split[i]};background:${BAND_COLORS[i]}"></i>` : "").join("")}</span>`;
    return `<div class="pk"><span class="pk-n">P${p.period + 1}</span>${bar}<span class="pk-r"><b class="${cls}">${icon} ${val}</b><small>${note} · esperado ${fmtS(p.expect)} · ATR ${p.atr} %</small></span></div>`;
  }).join("");
  const head = f.nextR === null
    ? `<div class="tun-hd"><b>Túnel de viento</b><span>último periodo: para el coche del año que viene (${f.fmtExp}/vuelta)</span></div>`
    : `<div class="tun-hd"><b>Reparto de horas</b><span>periodo ${f.per + 1} · rondas ${f.per * f.L + 1}–${Math.min(f.cal, (f.per + 1) * f.L)}</span></div>`;
  return `<div class="devtun">
    ${head}
    ${f.nextR === null ? "" : mix + rows}
    ${pkgs ? `<div class="tun-hd" style="margin-top:10px"><b>Paquetes del año</b></div><div class="pks">${pkgs}</div>` : ""}
  </div>`;
}

export function wireTunnel(s: SeasonState, redraw: () => void) {
  const a = s.dev?.aero;
  if (!a) return;
  const cal = calendarOf(s).length;
  const per = aeroPeriodOf(Math.min(s.round, cal - 1), cal);
  document.querySelectorAll<HTMLButtonElement>("[data-tun]").forEach((b) => (b.onclick = () => {
    const i = Number(b.dataset.tun), d = Number(b.dataset.d) * 0.1;
    const w = [...splitAt(a, per)];
    const take = Math.max(-w[i], Math.min(d, 1 - w[i]));
    if (!take) return;
    w[i] += take;
    // lo que se quita o se pone sale de los demás en proporción a lo que tienen
    const others = w.map((x, k) => (k === i ? 0 : x));
    const sum = others.reduce((x, y) => x + y, 0);
    for (let k = 0; k < 4; k++) if (k !== i) w[k] = sum > 1e-9 ? Math.max(0, w[k] - (take * others[k]) / sum) : (1 - w[i]) / 3;
    const tot = w.reduce((x, y) => x + y, 0);
    a.reparto[per] = w.map((x) => Math.round((x / tot) * 1000) / 1000);
    saveSeason(s);
    redraw();
  }));
}
