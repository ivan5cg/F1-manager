// El desarrollo del coche en pantalla: la única decisión (en qué se trabaja en cada periodo de túnel) y las cuentas del
// equipo, que salen de la pista. Lo usan la oficina, la fábrica y la pantalla de después de la carrera. El modelo está
// en src/sim/economia.ts y src/sim/development.ts.
import { aeroExpect, aeroPeriodLen, aeroPeriodOf, aeroPkgRound, conDinero, type AeroPkg, type DevArea } from "../sim/development";
import { FOCOS, focoEn, type Apunte, type Foco } from "../sim/economia";
import type { SeasonState } from "../sim/season";
import { CIRCUITS, calendarOf, cuentasDe, devBonuses, devContext, myAtr, myTeamId, tuDinero } from "./data";
import { esc } from "./common";
import { saveSeason } from "./store";

/** Segundos por vuelta (de 1:30, en ritmo de carrera) por punto de agarre y de potencia. Medido con la simulación. */
export const AERO_S = 0.6;
export const POWER_S = 0.22;
export const fmtDevS = (x: number) => `${x >= 0 ? "−" : "+"}${Math.abs(x).toFixed(2).replace(".", ",")} s`;
export const fmtM = (x: number, signo = false) => `${x < 0 ? "−" : signo && x > 0 ? "+" : ""}${Math.abs(x).toFixed(1).replace(".", ",")} M`;

export function devGainText(area: DevArea, x: number): string {
  if (area === "aero") return `${fmtDevS(x * AERO_S)}/vuelta`;
  if (area === "motor") return `${fmtDevS(x * POWER_S)}/vuelta`;
  return `−${Math.round(x * 100)} % averías`;
}
/** Lo que gana el coche con una mejora entera (carga y motor), en segundos por vuelta. */
export const segundosMejora = (p: Pick<AeroPkg, "expect" | "motor">, aero = p.expect) => aero * AERO_S + (p.motor ?? 0) * POWER_S;

const gpDe = (s: SeasonState, r: number) => {
  const cal = calendarOf(s);
  return r < cal.length ? CIRCUITS[cal[r]].gp.replace("Gran Premio de ", "GP de ").replace(/ \(.*\)$/, "") : "el año que viene";
};

/** El periodo en curso: cuándo llega la mejora, el dinero que lleva y lo que daría cada opción si acabara ahora. */
export function mejoraEnCurso(s: SeasonState) {
  const cal = calendarOf(s).length, L = aeroPeriodLen(cal);
  const periodo = aeroPeriodOf(Math.min(s.round, cal - 1), cal);
  const llega = aeroPkgRound(periodo, cal);
  const { rinde } = tuDinero(s, periodo);
  const { catchUpK, motorK } = devBonuses(s);
  const expect = aeroExpect(cal, myAtr(s, periodo * L), devContext(s).pubK, catchUpK);
  const base: AeroPkg = { period: periodo, ready: llega ?? cal, split: [0.25, 0.25, 0.25, 0.25], atr: 0, expect, real: expect };
  const de = (f: Foco) => conDinero(base, cal, f, rinde, motorK);
  return { cal, L, periodo, llega, gp: llega === null ? null : gpDe(s, llega), rinde, foco: focoEn(s.dev?.eco, periodo), de };
}

/** La decisión: en qué se trabaja hasta la próxima mejora. Se puede cambiar mientras no llegue. */
export function focoHtml(s: SeasonState, cerrado: boolean): string {
  if (!s.dev?.eco) return "";
  const m = mejoraEnCurso(s);
  if (m.llega === null) return `<div class="small dim" style="margin:4px 0 8px">Últimas carreras: la fábrica ya trabaja en el coche del año que viene. El dinero que entre ahora cuenta para el invierno.</div>`;
  return `<div class="tun-hd"><b>¿En qué trabajamos?</b><span>la mejora llega al ${esc(m.gp!)}</span></div>
  <div class="foco">${(Object.keys(FOCOS) as Foco[]).map((f) => {
    const p = m.de(f);
    return `<button type="button" data-foco="${f}" class="${m.foco === f ? "on" : ""}"${cerrado ? " disabled" : ""}>
      <b>${FOCOS[f].icono} ${FOCOS[f].nombre}</b><span>${FOCOS[f].que}</span>
      <small>${fmtDevS(segundosMejora(p))}/vuelta${p.futuro ? " ahora" : ""}${(p.fiab ?? 0) >= 0.05 ? ` · −${Math.round(p.fiab! * 100)} % averías` : ""}${p.futuro ? ` · ${fmtDevS(segundosMejora(p) + p.futuro * AERO_S)} el año que viene` : ""}</small></button>`;
  }).join("")}</div>`;
}
export function wireFoco(root: ParentNode, s: SeasonState, redraw: () => void): void {
  root.querySelectorAll<HTMLButtonElement>("[data-foco]").forEach((b) => (b.onclick = () => {
    if (!s.dev?.eco) return;
    s.dev.eco.foco[mejoraEnCurso(s).periodo] = b.dataset.foco as Foco;
    saveSeason(s);
    redraw();
  }));
}

/** Tus cuentas de la temporada, carrera a carrera. */
export const misCuentas = (s: SeasonState): Apunte[] => (s.dev?.eco ? cuentasDe(s).get(myTeamId(s)) ?? [] : []);

/** Cómo va el dinero para la próxima mejora, en palabras. */
export function ritmoDinero(rinde: number): { txt: string; cls: string } {
  const p = Math.round((rinde - 1) * 100);
  if (Math.abs(p) < 5) return { txt: "lo normal", cls: "" };
  return p > 0 ? { txt: `mejora un ${p} % mayor`, cls: "green" } : { txt: `mejora un ${-p} % menor`, cls: "redt" };
}

/** Las cuentas: lo que ha entrado y salido en las últimas carreras y lo que supone para la próxima mejora. */
export function cuentasHtml(s: SeasonState, max = 5): string {
  const xs = misCuentas(s);
  if (!s.dev?.eco) return "";
  const saldo = s.dev.eco.saldo;
  const fila = (a: Apunte) => {
    const dif = a.total - a.esperado;
    return `<div class="dv-part"><span class="grow"><b>${esc(gpDe(s, a.ronda))}</b><br><small class="dim">resultados ${fmtM(a.fijo + a.premio + a.prima)}${a.danos ? ` · <span class="redt">reparaciones −${fmtM(a.danos)}</span>` : ""}${Math.abs(a.imagen) >= 0.05 ? ` · imagen ${fmtM(a.imagen, true)}` : ""}</small></span><b>${fmtM(a.total)}<br><small class="${dif >= 0 ? "green" : "redt"}">${fmtM(dif, true)}</small></b></div>`;
  };
  return `<div class="tun-hd" style="margin-top:10px"><b>Las cuentas</b><span>frente a lo que se espera de tu coche</span></div>
    ${xs.length ? `<div class="dv-parts">${xs.slice(-max).reverse().map(fila).join("")}</div>` : `<div class="small dim">Se cobra después de cada carrera: por los puestos, por superar lo que se espera de tu coche y por la imagen del equipo. Los coches rotos se pagan.</div>`}
    ${Math.abs(saldo) >= 0.5 ? `<div class="small ${saldo < 0 ? "yellow" : "green"}">${saldo < 0 ? `Quedan ${fmtM(-saldo)} de fichajes por pagar: se descuentan poco a poco de las mejoras.` : `Hay ${fmtM(saldo)} de más, que se reparten entre las próximas mejoras.`}</div>` : ""}`;
}

/** Tras la carrera: lo que ha entrado, lo que ha costado y cómo queda la próxima mejora. */
export function cajaCarreraHtml(s: SeasonState): string {
  const a = misCuentas(s).at(-1);
  if (!a || a.ronda !== s.round - 1) return "";
  const m = mejoraEnCurso(s), dif = a.total - a.esperado, r = ritmoDinero(m.rinde);
  const linea = (txt: string, x: number, cls = "") => (Math.abs(x) >= 0.05 ? `<div class="row"><span class="grow">${txt}</span><b class="${cls}">${fmtM(x, true)}</b></div>` : "");
  return `<div class="panel"><div class="hd"><span class="t">💶 La caja</span><span class="small ${dif >= 0 ? "green" : "redt"}">${fmtM(dif, true)} sobre lo esperado</span></div><div class="bd small">
    ${linea("Fijo y premio por los puestos", a.fijo + a.premio)}
    ${linea(a.prima > 0 ? "Prima por superar lo que se espera del coche" : "Recorte por quedar por debajo de lo esperado", a.prima, a.prima > 0 ? "green" : "redt")}
    ${linea("Imagen del equipo", a.imagen, a.imagen > 0 ? "green" : "redt")}
    ${linea("Reparar los coches", -a.danos, "redt")}
    <div class="row" style="border-top:1px solid rgba(255,255,255,.1);margin-top:4px;padding-top:4px"><span class="grow"><b>Total</b></span><b>${fmtM(a.total)}</b></div>
    ${m.gp && s.round > m.periodo * m.L ? `<div class="dim" style="margin-top:4px">Próxima mejora (${esc(m.gp)}): <span class="${r.cls}">${r.txt}</span>.</div>` : ""}
  </div></div>`;
}
