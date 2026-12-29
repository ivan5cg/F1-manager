// El vestuario en pantalla: la moral de tus pilotos y las rivalidades (8.2 y 8.3). Las cuentas están en
// src/sim/morale.ts. (Las preguntas de la antigua prensa de antes de la carrera pasaron a la zona mixta, fase 5 de
// PLAN-PADDOCK-GP.md: src/sim/despuesCarrera.ts.)
import type { SeasonState } from "../sim/season";
import { MoraleChange, Rivalry, moralOf, moralLabel, moodForWeekend } from "../sim/morale";
import { promesasPendientes } from "../sim/decisiones";
import type { PromesaPaddock } from "../sim/encuentros";
import { patrocinioPorCarrera } from "../sim/patrocinio";
import { caracterOf, type Caracter } from "../sim/caracter";
import { DRIVERS, calendarOf } from "./data";
import { esc } from "./common";
import { syncMemo } from "./ritual";

const sur = (n: string) => n.split(" ").slice(1).join(" ") || n;
const myDrivers = (s: SeasonState) => DRIVERS.filter((d) => d.team.id === s.playerTeam);

/** Lleva la moral y las rivalidades de la temporada al fin de semana (para las sesiones). */
export function syncMood(s: SeasonState) {
  if (!s.weekend || s.gp) return;
  const m = moodForWeekend(s, DRIVERS.map((d) => ({ id: d.id, nombre: d.d.nombre, mine: d.team.id === s.playerTeam })));
  s.weekend.moral = m.moral;
  s.weekend.rivals = m.rivals;
  syncMemo(s); // y lo que recuerda Lobato
}

const CARACTER_TXT: Record<Caracter, string> = { calmado: "tranquilo", quejica: "quejica", volcanico: "volcánico", cerebral: "cerebral", socarron: "socarrón", novato: "novato", autocritico: "autocrítico" };
const DICHO = { si: "seguirá", no: "se va", espera: "" } as const;
const bar = (m: number) => `<span class="moralbar"><i style="width:${Math.round(m)}%"></i></span>`;
const moralRow = (nombre: string, m: number, extra = "") => {
  const l = moralLabel(m);
  return `<div class="row" style="gap:8px;margin:3px 0"><b style="min-width:110px">${esc(nombre)}</b>${bar(m)}<span class="${l.cls}">${l.icon} ${l.text}</span><span class="grow small dim" style="text-align:right">${extra}</span></div>`;
};

/** Tras la carrera: cómo ha cambiado la moral de tus pilotos y las rivalidades que nacen. */
export function vestuarioHtml(ch: MoraleChange[], born: Rivalry[], s: SeasonState, patrocinio = 0): string {
  if (!ch.length && !born.length && !patrocinio) return "";
  const arrow = (c: MoraleChange) => { const d = Math.round(c.after - c.before); return d > 0 ? `<span class="green">▲${d}</span>` : d < 0 ? `<span class="redt">▼${-d}</span>` : "="; };
  const mineNames = new Set(myDrivers(s).map((d) => d.d.nombre));
  return `<div class="panel"><div class="hd"><span class="t">🧠 El vestuario</span></div><div class="bd small">
    ${ch.map((c) => moralRow(c.nombre, c.after, `${arrow(c)}${c.why.length ? ` · ${esc(c.why.join(", "))}` : ""}`)).join("")}
    ${born.map((r) => `<div style="margin-top:4px">⚔️ <b>Nace una rivalidad:</b> ${esc(r.a)} y ${esc(r.b)}${mineNames.has(r.a) || mineNames.has(r.b) ? " (uno es tuyo: defenderán con todo)" : ""}.</div>`).join("")}
    ${patrocinio ? `<div style="margin-top:4px">💼 <b>Patrocinadores:</b> <span class="${patrocinio > 0 ? "green" : "redt"}">${millones(patrocinio)}</span> para desarrollo por la imagen del equipo (${Math.round(s.paddock?.repPrensa ?? 50)}/100).</div>` : ""}
    ${ch.some((c) => c.after < 45) ? `<div class="dim" style="margin-top:4px">Un piloto con la moral baja va más lento, falla más y puede no obedecer.</div>` : ""}
  </div></div>`;
}

const millones = (x: number) => `${x > 0 ? "+" : "−"}${Math.abs(x).toFixed(2).replace(".", ",")} M`;

const QUE_PROMESA: Record<PromesaPaddock["tipo"], string> = { podio: "un podio", puntos: "puntos", prioridad: "prioridad", mejora: "mejoras en el coche" };
/** Lo que has prometido y sigue en pie: qué, a quién y qué hace falta para cumplirlo. */
export function promesasHtml(s: SeasonState): string {
  const ps = promesasPendientes(s);
  if (!ps.length) return "";
  return `<div style="margin-top:6px"><b>Tu palabra</b>${ps.map((p) => `<div>🤝 ${p.piloto ? `A ${esc(sur(p.piloto))}: ` : "Del equipo: "}<b>${QUE_PROMESA[p.tipo]}</b>${p.tipo === "prioridad" ? " (que acabe delante de su compañero o que ordenes que le dejen pasar)" : ""}${p.doble ? ' <span class="yellow">· ratificada, fallar cuesta más</span>' : ""}</div>`).join("")}</div>`;
}

/** En la pantalla de temporada: la moral de tus pilotos y las rivalidades más vivas. */
export function moodPanel(s: SeasonState): string {
  if (s.gp) return "";
  const mine = myDrivers(s);
  const riv = (s.rivals ?? []).slice(0, 4);
  const pat = patrocinioPorCarrera(s.paddock?.repPrensa ?? 50, calendarOf(s).length);
  return `<div class="panel"><div class="hd"><span class="t">🧠 Vestuario</span></div><div class="bd small">
    ${mine.map((d) => moralRow(d.d.nombre, moralOf(s, d.d.nombre), [CARACTER_TXT[caracterOf(d.d.nombre)], DICHO[s.paddock?.renovaciones?.[d.d.nombre] ?? "espera"]].filter(Boolean).join(" · "))).join("")}
    ${s.paddock ? `<div style="margin-top:6px"><b>Imagen del equipo</b> ${Math.round(s.paddock.repPrensa)}/100${s.dev ? ` · patrocinadores ${pat ? `<span class="${pat > 0 ? "green" : "redt"}">${millones(pat)}</span> por carrera` : "sin cambios"}` : ""}</div>` : ""}
    ${promesasHtml(s)}
    ${riv.length ? `<div style="margin-top:6px"><b>Rivalidades</b>: ${riv.map((r) => `${esc(sur(r.a))} – ${esc(sur(r.b))} ${"🔥".repeat(r.k >= 0.7 ? 3 : r.k >= 0.4 ? 2 : 1)}`).join(" · ")}</div>` : ""}
    <div class="dim" style="margin-top:4px">La moral sube con buenos resultados y órdenes a favor, y baja con órdenes en contra y malas carreras. Un piloto hundido va más lento, falla más, discute las órdenes y puede irse. Lo que le sienta bien depende de su carácter.</div>
  </div></div>`;
}
