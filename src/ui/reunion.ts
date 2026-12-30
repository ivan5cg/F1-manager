// Reunión de estrategia, una hora y media antes de la carrera: una sola pantalla con lo que hace falta para decidir.
//   Estrategia: por piloto, el plan (propuesto o montado en el editor), el plan B y las órdenes que se cumplen solas.
//   Ritmo: ritmo y caída de las tandas largas de los libres, tuyas y de los rivales, y lo que dura cada goma.
//   Tiempo: la previsión para la carrera por tramos y el radar.
// Sale ya con lo que recomienda el estratega: si te vale, es un toque. La lógica está en src/sim/reunion.ts.
//
// Se abre sola al ir a la carrera, también en el gran premio suelto (main.ts, nav.session). Al simularla sin correrla, no,
// ni con el modo rápido. «Saltar» deja que elija el equipo en la parrilla, sin compromiso, plan B ni órdenes.
import { CIRCUITS, DRIVERS, TEAMS, getTrack } from "./data";
import { esc, setBack, confirmSheet, sheet, tyreHtml, haptic, HAPTIC } from "./common";
import { saveSeason, loadPrefs } from "./store";
import { syncMood } from "./vestuario";
import { crearEditor, barraPlan, ordenesHtml, resumenPlan } from "./editorPlan";
import { hojaRadar, miniRadar } from "./hojaRadar";
import { fmtHour } from "./radar";
import { knowledgeTable, weekendLongRuns } from "./salas/garaje";
import type { SeasonState } from "../sim/season";
import { Weekend } from "../sim/weekend";
import { COMPOUNDS, type Compound } from "../sim/tyres";
import type { Stint } from "../sim/strategy";
import { clamp } from "../sim/rng";
import {
  ANTES,
  DISPARADORES,
  REGLAS,
  decidirReunion,
  moralDeReunion,
  montarReunion,
  opcionDe,
  reunionAutomatica,
  sugerirPlanB,
  type DisparadorPlanB,
  type EleccionPiloto,
  type OpcionReunion,
  type Ordenes,
  type PilotoReunion,
  type ReglaEquipo,
} from "../sim/reunion";
import { hilosAbiertos } from "../sim/cronica";
import "./carrera.css";

export { necesitaReunion } from "./temporadaMeta";

const apellido = (n: string) => n.split(" ").slice(1).join(" ") || n;
const sig = (s: { c: string; endLap: number }[]) => s.map((x) => `${x.c}${x.endLap}`).join("-");
const seq = (s: { c: string }[]) => s.map((x) => x.c).join("");
type Pestana = "plan" | "ritmo" | "tiempo";

/**
 * Abre la reunión. `onHecho` sigue a la parrilla (o a simular); `onVolver`, al fin de semana sin decidir nada.
 * `simulada`: la carrera se va a simular (el botón final lo dice).
 */
export function abrirReunion(s: SeasonState, onHecho: () => void, onVolver: () => void, opts: { simulada?: boolean; prueba?: boolean } = {}) {
  // (en la prueba, ?reunion=prueba, no se guarda nada)
  const guardar = () => { if (!opts.prueba) saveSeason(s); };
  const st = s.weekend!, track = getTrack(st.circuitId), def = CIRCUITS[st.circuitId];
  const mesa = montarReunion(st, track, TEAMS, s.playerTeam, { hilos: s.gp ? [] : hilosAbiertos(s), def });
  if (!mesa || !mesa.datos.pilotos.length) { onHecho(); return; }
  const d = mesa.datos;
  const team = TEAMS.find((t) => t.id === s.playerTeam)!;
  const wk = new Weekend(st, track, TEAMS, s.playerTeam);
  const gp = String(def?.gp ?? "el gran premio").replace("Gran Premio de ", "GP de ");
  const minutos = (d.vueltas * track.refLap * 1.06) / 60;
  const prev = wk.previsionReunion(team.meteo, ANTES, minutos);
  const toca = () => haptic(HAPTIC.tap, loadPrefs().haptica !== false);

  const eleccion = new Map<number, EleccionPiloto>(d.pilotos.map((p) => [p.carId, { carId: p.carId, planA: p.opciones[0]?.stints ?? [], planB: null, disparador: "desgaste" as DisparadorPlanB, ordenes: {} }]));
  let regla: ReglaEquipo = "libres", prioridad: number | undefined;
  let pestana: Pestana = "plan", cur = 0;

  const root = document.getElementById("app")!;
  let vivo = true;
  const cerrar = () => { vivo = false; setBack(null); };
  const volver = () => { if (!vivo) return; cerrar(); onVolver(); };
  setBack(volver);

  // ---------------------------------------------------------------- estrategia
  const mejorDe = (p: PilotoReunion) => {
    const totales = p.opciones.map((o) => mesa.estima(p.carId, o.stints).total);
    return Math.min(...totales);
  };
  const mejores = new Map(d.pilotos.map((p) => [p.carId, mejorDe(p)]));
  const calcula = (id: number, stints: Stint[]) => opcionDe(mesa.estima(id, stints), mejores.get(id)!);

  const tarjetas = (p: PilotoReunion, e: EleccionPiloto) => p.opciones.map((o: OpcionReunion, i) => `
    <button type="button" class="reu-op${sig(o.stints) === sig(e.planA) ? " on" : ""}" data-op="${i}">
      <span class="reu-oph"><b>${o.stops ? `${o.stops} ${o.stops === 1 ? "parada" : "paradas"}` : "Sin parar"}</b>${i === p.recomendada ? `<em>Estratega</em>` : ""}${i === p.prefPiloto ? `<em class="p">${esc(apellido(p.nombre))}</em>` : ""}</span>
      ${barraPlan(o.stints, d.vueltas)}
      <span class="reu-opr">${resumenPlan(o)}</span>
    </button>`).join("");

  const planB = (p: PilotoReunion, e: EleccionPiloto) => {
    const otras = p.opciones.filter((o) => seq(o.stints) !== seq(e.planA));
    if (!otras.length) return "";
    const sug = sugerirPlanB(p, e.planA);
    return `<h2>Plan B</h2>
      <div class="reu-seg">${[`<button type="button" data-b="" class="${e.planB ? "" : "on"}"><b>Sin plan B</b></button>`,
        ...otras.map((o) => `<button type="button" data-b="${p.opciones.indexOf(o)}" class="${e.planB && sig(e.planB) === sig(o.stints) ? "on" : ""}"><b>${o.stints.map((x) => tyreHtml(x.c)).join("")}</b><small>${o.stops} ${o.stops === 1 ? "parada" : "paradas"}${sug && sig(sug) === sig(o.stints) ? " · el que propone" : ""}</small></button>`)].join("")}</div>
      ${e.planB ? `<div class="reu-seg">${(Object.keys(DISPARADORES) as DisparadorPlanB[]).map((k) => `<button type="button" data-dis="${k}" class="${e.disparador === k ? "on" : ""}" title="${esc(DISPARADORES[k].detalle)}"><b>${esc(DISPARADORES[k].nombre)}</b></button>`).join("")}</div>
      <div class="small dim">${esc(DISPARADORES[e.disparador].detalle)} El estratega te lo propone por radio y tú dices.</div>` : ""}`;
  };

  const htmlPlan = () => {
    const p = d.pilotos[cur], e = eleccion.get(p.carId)!;
    const tabs = `<div class="pr-tabs${d.pilotos.length > 1 ? "" : " one"}">${d.pilotos.map((x, i) => { const y = eleccion.get(x.carId)!; return `<button type="button" data-pil="${i}" class="${i === cur ? "on" : ""}"><span class="pr-tp">P${x.salida}</span><b>${esc(x.abrev)}</b>${y.planA.map((z) => tyreHtml(z.c)).join("")}</button>`; }).join("")}</div>`;
    if (!p.opciones.length) return `${tabs}<div class="panel"><div class="bd small">${esc(p.motivoEstratega)}</div></div>`;
    const pide = p.opciones[p.prefPiloto], caso = seq(pide.stints) === seq(e.planA);
    return `${tabs}
      ${d.salidaMojada ? `<div class="small yellow reu-nota">Se sale en mojado: estos planes son para cuando se seque la pista.</div>` : ""}
      <div class="reu-dice"><b>Estratega</b> ${esc(p.motivoEstratega)}</div>
      ${p.prefPiloto !== p.recomendada || !caso ? `<div class="reu-dice"><b>${esc(apellido(p.nombre))}</b> ${esc(p.motivoPiloto)}${caso ? "" : ` <span class="yellow">Con otro plan sale menos comprometido.</span>`}</div>` : ""}
      <div class="reu-ops">${tarjetas(p, e)}</div>
      <h2>Tu plan para ${esc(apellido(p.nombre))}</h2>
      <div id="reu-ed"></div>
      ${planB(p, e)}
      <h2>Órdenes <span class="dim small">· se cumplen solas, y en carrera las cambias en el muro</span></h2>
      <div class="ord-l">${ordenesHtml(e.ordenes)}</div>
      ${d.pilotos.length > 1 ? `<h2>Entre tus pilotos</h2>
        ${d.tension ? `<div class="small yellow reu-nota">${esc(d.tension)}</div>` : ""}
        <div class="reu-seg">${(Object.keys(REGLAS) as ReglaEquipo[]).map((k) => `<button type="button" data-regla="${k}" class="${regla === k ? "on" : ""}"><b>${esc(REGLAS[k].nombre)}</b></button>`).join("")}</div>
        <div class="small dim reu-nota">${esc(REGLAS[regla].detalle)}</div>
        <div class="reu-seg"><button type="button" data-pri="" class="${prioridad === undefined ? "on" : ""}"><b>Sin prioridad</b></button>${d.pilotos.map((x) => `<button type="button" data-pri="${x.carId}" class="${prioridad === x.carId ? "on" : ""}"><b>Primero ${esc(x.abrev)}</b></button>`).join("")}</div>
        <div class="small dim reu-nota">Quién para antes si los dos quieren lo mismo.</div>` : ""}`;
  };

  // ---------------------------------------------------------------- ritmo y degradación
  const n2 = (x: number) => x.toFixed(2).replace(".", ",");
  const htmlRitmo = () => {
    const tandas = weekendLongRuns(st).filter((x) => !x.r.wet);
    const mios = new Set(d.pilotos.map((p) => p.carId));
    const tabla = (c: Compound) => {
      // de cada piloto, la tanda más larga con esas gomas
      const por = new Map<number, (typeof tandas)[number]>();
      for (const x of tandas) if (x.r.c === c && (por.get(x.r.id)?.r.n ?? 0) < x.r.n) por.set(x.r.id, x);
      const l = [...por.values()].sort((a, b) => a.r.avg - b.r.avg);
      if (!l.length) return "";
      const mejor = l[0].r.avg, media = l.reduce((a, x) => a + x.r.deg, 0) / l.length, tope = Math.max(0.05, ...l.map((x) => x.r.deg));
      return `<div class="panel reu-lr"><div class="hd"><span class="t">${tyreHtml(c)} ${COMPOUNDS[c].name}</span><span class="small dim">caída media ${n2(media)} s/v</span></div><div class="bd">
        <div class="reu-lrh"><span></span><span>Piloto</span><span>Vueltas</span><span>Ritmo</span><span>Pierde por vuelta</span></div>
        ${l.map((x, i) => { const dd = DRIVERS[x.r.id], deg = Math.max(0, x.r.deg); return `<div class="reu-lrf${mios.has(x.r.id) ? " me" : ""}"><span class="dim">${i + 1}</span><span><i class="teamdot" style="background:${dd.team.color}"></i>${esc(dd.d.abrev)}</span><span>${x.r.n}</span><span>${i ? `+${n2(x.r.avg - mejor)}` : "mejor"}</span><span class="reu-deg"><i style="width:${Math.min(100, (deg / tope) * 100).toFixed(0)}%" class="${x.r.deg > media * 1.25 ? "mal" : x.r.deg < media * 0.8 ? "bien" : ""}"></i><b>${n2(x.r.deg)}</b></span></div>`; }).join("")}
      </div></div>`;
    };
    const tablas = (["S", "M", "H"] as Compound[]).map(tabla).join("");
    const datos = d.pilotos.map((p) => (p.dato ? `<div class="reu-dice"><b>${esc(p.abrev)}</b> ${esc(p.dato)}</div>` : "")).join("");
    const mine = wk.entrants().filter((x) => x.player), clima = wk.outlook(team.meteo)[0];
    return `${d.circuito ? `<div class="reu-dice"><b>Estratega</b> ${esc(d.circuito)}</div>` : ""}${datos}
      ${tablas || `<div class="panel"><div class="bd small">Nadie ha hecho tandas largas en seco en los libres: el desgaste es el que dicen los datos de la fábrica (±${d.errorDesgaste} %).</div></div>`}
      ${tablas ? `<div class="small dim reu-nota">Tandas largas de los libres, la más larga de cada uno, corregidas a depósito vacío. En verde, los que cuidan las gomas; en rojo, los que más pierden.</div>` : ""}
      ${mine.length ? `<div class="panel"><div class="hd"><span class="t">Lo que creen tus ingenieros</span></div><div class="bd" style="padding:0">${knowledgeTable(st, track, team, mine[0].d, clima?.track ?? 30, clima?.air[1] ?? 20)}</div></div>` : ""}
      <div class="small dim reu-nota">Parar cuesta ${d.perdidaBoxes.toFixed(1).replace(".", ",")} s, pit-lane incluido.</div>`;
  };

  // ---------------------------------------------------------------- tiempo
  const lapAt = (m: number) => Math.min(d.vueltas, Math.max(1, Math.round((m / minutos) * d.vueltas) + 1));
  const htmlTiempo = () => {
    const w = prev.weather, peor = prev.tramos.reduce((a, x) => (x.prob > a.prob ? x : a)), pc = (x: number) => Math.round(x * 100);
    const frase = peor.prob < 0.12 ? "Carrera en seco, casi seguro." : peor.prob < 0.35 ? `Poca lluvia a la vista: como mucho un ${pc(peor.prob)} %, hacia la vuelta ${lapAt(peor.desde)}.` : `Puede llover: un ${pc(peor.prob)} % hacia la vuelta ${lapAt(peor.desde)}. Si llega, estos planes no valen.`;
    return `<div class="pr-wx"><button type="button" class="pr-mini" id="reu-radar" title="Abrir el radar meteorológico"><canvas></canvas><span>Radar ›</span></button>
        <div class="pr-wxd"><div class="pr-st"><b class="pr-pill ${prev.agua > 0.15 ? "wet1" : prev.agua > 0.03 ? "damp" : "dry"}">${prev.agua > 0.15 ? "Mojada" : prev.agua > 0.03 ? "Húmeda" : "Seca"}</b><span>son las ${fmtHour(prev.hora)}, salida a las ${fmtHour(prev.salida)}</span></div>
          <div class="pr-nums"><span><small>Asfalto</small>${w.trackT.toFixed(0)}°</span><span><small>Aire</small>${w.airT.toFixed(0)}°</span><span><small>Viento</small>${w.surfaceWind.toFixed(0)} km/h</span></div>
          <div class="pr-out">${frase}</div></div></div>
      <h2>Lluvia durante la carrera</h2>
      <div class="reu-fc">${prev.tramos.map((x) => `<div><b>${pc(x.prob)}%</b><i><i style="height:${Math.max(3, x.prob * 100).toFixed(0)}%"></i></i><span>v${lapAt(x.desde)}</span><small>${fmtHour(prev.salida + x.desde)}</small></div>`).join("")}</div>
      <div class="small dim reu-nota">A hora y media, el radar solo adelanta una parte: los chubascos que caerán aún no han nacido. En la parrilla tendrás una previsión más fina y podrás cambiar el plan.</div>
      <button type="button" id="reu-radar2" style="width:100%">Abrir el radar</button>`;
  };
  const cache = new Map<string, Uint8Array>();
  const radar = () => hojaRadar({ w: prev.weather, track, meteo: team.meteo, semilla: () => st.seed + 7, cache, abrir: (html, wire) => { const { el, close } = sheet(html); wire(el); el.querySelectorAll<HTMLElement>("[data-close]").forEach((b) => (b.onclick = () => close())); } });

  // ---------------------------------------------------------------- terminar
  const terminar = () => {
    if (!vivo) return;
    const r = decidirReunion(d, [...eleccion.values()], regla, prioridad);
    st.reunion = r;
    // la moral de la temporada (en el GP suelto no hay)
    if (!s.gp) {
      const dm = moralDeReunion(d, r);
      if (Object.keys(dm).length) {
        s.moral ??= {};
        for (const [n, m] of Object.entries(dm)) s.moral[n] = clamp((s.moral[n] ?? 60) + m, 0, 100);
        syncMood(s);
      }
    }
    guardar();
    cerrar();
    onHecho();
  };

  const pinta = (arriba = false) => {
    const y = arriba ? 0 : root.querySelector("#reu-body")?.scrollTop ?? 0;
    const pes = (k: Pestana, t: string) => `<button type="button" role="tab" data-pes="${k}" aria-selected="${pestana === k}" class="${pestana === k ? "on" : ""}">${t}</button>`;
    root.innerHTML = `<div class="reu">
      <div class="reu-top"><button type="button" id="reu-back" title="Volver al fin de semana sin decidir">← Volver</button><div class="grow"><b>Reunión de estrategia</b><small>${esc(gp)} · ${d.vueltas} v · salida en 1 h 30</small></div><button type="button" id="reu-skip" title="Que decida el equipo en la parrilla">Saltar</button></div>
      <div class="reu-tabs" role="tablist">${pes("plan", "Estrategia")}${pes("ritmo", "Ritmo")}${pes("tiempo", `Tiempo · ${Math.round(Math.max(...prev.tramos.map((x) => x.prob)) * 100)} %`)}</div>
      <div class="reu-body" id="reu-body">${pestana === "plan" ? htmlPlan() : pestana === "ritmo" ? htmlRitmo() : htmlTiempo()}</div>
      <div class="reu-foot"><button type="button" class="red big-cta" id="reu-fin">${opts.simulada ? "Simular la carrera" : "A la parrilla"}</button></div>
    </div>`;
    const body = root.querySelector<HTMLElement>("#reu-body")!;
    body.scrollTop = y;
    const on = (q: string, f: (b: HTMLButtonElement) => void) => root.querySelectorAll<HTMLButtonElement>(q).forEach((b) => (b.onclick = () => { if (vivo) { toca(); f(b); } }));
    on("#reu-back", volver);
    on("#reu-skip", () => { void confirmSheet("¿Saltar la reunión? El equipo elegirá la estrategia en la parrilla, sin plan B ni órdenes.", "Saltar").then((si) => {
      if (!si || !vivo) return;
      st.reunion = reunionAutomatica();
      guardar(); cerrar(); onHecho();
    }); });
    on("#reu-fin", terminar);
    on("[data-pes]", (b) => { pestana = b.dataset.pes as Pestana; pinta(true); });
    if (pestana === "tiempo") { miniRadar(root.querySelector<HTMLCanvasElement>("#reu-radar canvas")!, prev.weather, track); on("#reu-radar, #reu-radar2", radar); return; }
    if (pestana !== "plan") return;
    const p = d.pilotos[cur], e = eleccion.get(p.carId)!;
    // el plan B tiene que ser otro que el A
    const ponA = (x: Stint[]) => { e.planA = x; if (e.planB && seq(e.planB) === seq(x)) e.planB = null; };
    on("[data-pil]", (b) => { cur = Number(b.dataset.pil); pinta(true); });
    on("[data-op]", (b) => { ponA(p.opciones[Number(b.dataset.op)].stints); pinta(); });
    on("[data-b]", (b) => { e.planB = b.dataset.b ? p.opciones[Number(b.dataset.b)].stints : null; pinta(); });
    on("[data-dis]", (b) => { e.disparador = b.dataset.dis as DisparadorPlanB; pinta(); });
    on("[data-orden]", (b) => { const k = b.dataset.orden as keyof Ordenes; e.ordenes = { ...e.ordenes, [k]: !e.ordenes?.[k] }; pinta(); });
    on("[data-regla]", (b) => { regla = b.dataset.regla as ReglaEquipo; pinta(); });
    on("[data-pri]", (b) => { prioridad = b.dataset.pri ? Number(b.dataset.pri) : undefined; pinta(); });
    const caja = root.querySelector<HTMLElement>("#reu-ed");
    if (caja) crearEditor(caja, {
      vueltas: d.vueltas,
      stints: e.planA,
      juegos: (c) => mesa.quedan(p.carId, c) > 0,
      invalido: (x) => mesa.invalido(p.carId, x),
      estima: (x) => calcula(p.carId, x),
      alCambiar: (x) => { ponA(mesa.estima(p.carId, x).stints); pinta(); },
    });
  };
  pinta(true);
}
