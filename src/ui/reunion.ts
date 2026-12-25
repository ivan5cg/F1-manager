// Reunión de estrategia antes de la carrera (PLAN-PADDOCK-GP.md, fase 1): el guion, el panel de diálogo y las
// decisiones. La escena es 3D (src/paddock/reunion3d.ts, en la sala de reuniones del hospitality) si el fin de semana
// va en 3D y hay WebGL2; si no, la misma reunión con el reparto en fichas (2D). La lógica está en src/sim/reunion.ts.
//
// Es una parada obligatoria: se abre sola antes de la carrera, se empiece o se simule (main.ts, nav.session y
// nav.simulate). «Que decida el equipo» la salta: el estratega elige en la parrilla, como antes, sin compromiso ni plan B.
import { CIRCUITS, TEAMS, getTrack } from "./data";
import { esc, setBack, confirmSheet } from "./common";
import { saveSeason, loadPrefs } from "./store";
import { syncMood } from "./vestuario";
import type { SeasonState } from "../sim/season";
import { Weekend } from "../sim/weekend";
import { COMPOUNDS } from "../sim/tyres";
import { clamp } from "../sim/rng";
import {
  DISPARADORES,
  REGLAS,
  decidirReunion,
  describirPlan,
  lineasApertura,
  lineasCierre,
  lineasPiloto,
  moralDeReunion,
  prepararReunion,
  reunionAutomatica,
  sugerirPlanB,
  type DatosReunion,
  type DisparadorPlanB,
  type EleccionPiloto,
  type LineaReunion,
  type OpcionReunion,
  type PilotoReunion,
  type Quien,
  type ReglaEquipo,
} from "../sim/reunion";
import type { ReunionEscena3D } from "../paddock/reunion3d";
import { hilosAbiertos } from "../sim/cronica";
import { jefeDelJugador } from "../paddock/jefes";

/** ¿Toca la reunión? Antes de la carrera de un fin de semana (no en la pretemporada), si aún no se ha hecho. */
export function necesitaReunion(s: SeasonState | null | undefined): boolean {
  const st = s?.weekend;
  if (!s || !st || st.preseason || st.reunion) return false;
  return new Weekend(st, getTrack(st.circuitId), TEAMS, s.playerTeam).nextKind() === "RACE";
}

const apellido = (n: string) => n.split(" ").slice(1).join(" ") || n;
const idDe = (q: Quien) => (q.rol === "piloto" ? `p${q.carId}` : q.rol === "ingeniero" ? `i${q.carId}` : q.rol);

function hayWebGL2(): boolean {
  try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; }
}

/** Una estrategia como barra de tandas a escala (los mismos colores que la parrilla). */
function barra(o: OpcionReunion, vueltas: number): string {
  let from = 0;
  const segs = o.stints.map((x) => {
    const n = x.endLap - from;
    from = x.endLap;
    return `<i style="flex:${n};--tc:${COMPOUNDS[x.c].color}"><b>${x.c}</b><span>${n} v</span></i>`;
  }).join("");
  const marcas = o.stints.slice(0, -1).map((x) => `<span style="left:${(x.endLap / vueltas) * 100}%">v${x.endLap}</span>`).join("");
  return `<div class="pr-bar">${segs}</div><div class="pr-ax">${marcas}</div>`;
}

const RIESGO: Record<OpcionReunion["riesgo"], string> = { bajo: "verde", medio: "ambar", alto: "rojo" };

/**
 * Abre la reunión. `onHecho` sigue a la parrilla (o a simular); `onVolver`, al fin de semana sin decidir nada.
 * `simulada`: la carrera se va a simular (el botón final lo dice).
 */
export function abrirReunion(s: SeasonState, onHecho: () => void, onVolver: () => void, opts: { simulada?: boolean; prueba?: boolean; modo?: "2d" } = {}) {
  // (en la prueba, ?reunion=prueba, no se guarda nada)
  const guardar = () => { if (!opts.prueba) saveSeason(s); };
  const st = s.weekend!;
  const track = getTrack(st.circuitId);
  const datos = prepararReunion(st, track, TEAMS, s.playerTeam, { hilos: s.gp ? [] : hilosAbiertos(s), def: CIRCUITS[st.circuitId] });
  if (!datos || !datos.pilotos.length) { onHecho(); return; }
  const d: DatosReunion = datos;
  const team = TEAMS.find((t) => t.id === s.playerTeam)!;
  const def = CIRCUITS[st.circuitId];
  const gp = String(def?.gp ?? "el gran premio").replace("Gran Premio de ", "GP de ");
  const jefe = jefeDelJugador(s);

  // ---------------------------------------------------------------- reparto
  interface Actor { nombre: string; corto: string; papel: string; tag: string; icono: string }
  const actores = new Map<string, Actor>();
  actores.set("estratega", { nombre: "Estratega jefe", corto: "Estratega", papel: "Estrategia", tag: "tecnico", icono: "🧠" });
  actores.set("jefe", { nombre: jefe.nombre, corto: "Tú", papel: "Tú · jefe de equipo", tag: "vip", icono: "👔" });
  for (const p of d.pilotos) {
    actores.set(`p${p.carId}`, { nombre: p.nombre, corto: apellido(p.nombre), papel: `Piloto · sale ${p.salida}.º`, tag: "piloto", icono: "🏎️" });
    actores.set(`i${p.carId}`, { nombre: `Ingeniero de ${apellido(p.nombre)}`, corto: `Ing. ${apellido(p.nombre)}`, papel: "Ingeniero de pista", tag: "tecnico", icono: "🎧" });
  }

  const root = document.getElementById("app")!;
  root.innerHTML = `
  <div class="pdk-screen reu-screen">
    <div class="pdk-stage reu-stage" id="reu-stage"><div class="pdk-fade on" id="reu-fade"></div></div>
    <div class="reu-cast" id="reu-cast" hidden></div>
    <div class="pdk-top">
      <button id="reu-back" title="Volver al fin de semana sin decidir">← Volver</button>
      <div class="pdk-title"><span class="pdk-title-main">Reunión de estrategia</span><span class="pdk-title-sub">${esc(gp)}</span></div>
      <button id="reu-skip" title="El estratega elige en la parrilla, como siempre">Que decida el equipo</button>
    </div>
    <div class="pdk-dlg-wrap" id="reu-dlg" hidden></div>
  </div>`;
  const stage = root.querySelector<HTMLElement>("#reu-stage")!;
  const fade = root.querySelector<HTMLElement>("#reu-fade")!;
  const cast = root.querySelector<HTMLElement>("#reu-cast")!;
  const dlg = root.querySelector<HTMLElement>("#reu-dlg")!;

  let vivo = true;
  let escena: ReunionEscena3D | null = null;
  const cerrar = () => {
    vivo = false;
    escena?.dispose();
    escena = null;
    setBack(null);
  };
  const volver = () => { if (!vivo) return; cerrar(); onVolver(); };
  root.querySelector<HTMLButtonElement>("#reu-back")!.onclick = volver;
  setBack(volver);
  root.querySelector<HTMLButtonElement>("#reu-skip")!.onclick = async () => {
    if (!vivo || !(await confirmSheet("¿Saltar la reunión? El estratega elegirá la estrategia en la parrilla y no habrá plan B.", "Saltar"))) return;
    st.reunion = reunionAutomatica();
    guardar();
    cerrar();
    onHecho();
  };

  // ---------------------------------------------------------------- 2D: el reparto en fichas
  const fichas = () => {
    cast.hidden = false;
    cast.innerHTML = [...actores.entries()].map(([id, a]) => `<div class="reu-ficha" data-actor="${id}"><span class="ico">${a.icono}</span><b>${esc(a.corto)}</b></div>`).join("");
  };
  const resaltar = (id: string | null, texto?: string) => {
    cast.querySelectorAll<HTMLElement>("[data-actor]").forEach((el) => el.classList.toggle("on", el.dataset.actor === id));
    escena?.enfocar(id);
    escena?.hablar(id, texto);
  };

  // ---------------------------------------------------------------- panel: una frase o una elección
  const cabecera = (id: string | null, titulo?: string, sub?: string) => {
    const a = id ? actores.get(id) : undefined;
    return `<div class="pdk-dlg-hd"><div>
      ${a ? `<span class="pdk-dlg-tag ${a.tag}">${esc(a.papel)}</span>` : ""}
      <div class="pdk-dlg-title">${esc(titulo ?? a?.nombre ?? "")}</div>
      ${sub ? `<div class="pdk-dlg-sub">${esc(sub)}</div>` : ""}
    </div></div>`;
  };
  const decir = (l: LineaReunion) => new Promise<void>((ok) => {
    if (!vivo) return;
    const id = idDe(l.quien);
    resaltar(id, l.texto);
    dlg.hidden = false;
    dlg.innerHTML = `<div class="pdk-dlg pdk-dlg-enc reu-dlg">${cabecera(id)}<div class="pdk-dlg-line">«${esc(l.texto)}»</div><button type="button" class="reu-seguir" id="reu-seguir">Seguir ›</button></div>`;
    const seguir = () => { dlg.onclick = null; ok(); };
    dlg.querySelector<HTMLButtonElement>("#reu-seguir")!.onclick = (ev) => { ev.stopPropagation(); seguir(); };
    dlg.onclick = (ev) => { if (ev.target === dlg) seguir(); };
  });
  const decirTodo = async (ls: LineaReunion[]) => { for (const l of ls) { if (!vivo) return; await decir(l); } };

  interface Opcion<T> { valor: T; html: string }
  const elegir = <T>(id: string | null, titulo: string, sub: string, ops: Opcion<T>[]) => new Promise<T>((ok) => {
    if (!vivo) return;
    resaltar(id, titulo);
    if (!id) escena?.enfocar(null);
    dlg.hidden = false;
    dlg.onclick = null;
    dlg.innerHTML = `<div class="pdk-dlg pdk-dlg-enc reu-dlg">${cabecera(id, titulo, sub)}<div class="pdk-dlg-opts">${ops.map((o, i) => `<button type="button" class="pdk-dlg-opt" data-op="${i}">${o.html}</button>`).join("")}</div></div>`;
    dlg.querySelectorAll<HTMLButtonElement>("[data-op]").forEach((b) => (b.onclick = () => ok(ops[Number(b.dataset.op)].valor)));
  });

  const quienes = (p: PilotoReunion, i: number) => {
    const out: string[] = [];
    if (i === p.recomendada) out.push(`<small class="pdk-pill azul">Estratega</small>`);
    if (i === p.prefPiloto) out.push(`<small class="pdk-pill verde">${esc(apellido(p.nombre))}</small>`);
    if (i === p.prefIngeniero) out.push(`<small class="pdk-pill">Su ingeniero</small>`);
    return out.join("");
  };
  const opcionHtml = (p: PilotoReunion, o: OpcionReunion, i: number) => `
    <span class="opt-txt"><b>${esc(o.nombre)}</b> · ${o.delta < 0.05 ? "la más rápida" : `+${o.delta.toFixed(1).replace(".", ",")} s`}</span>
    ${barra(o, d.vueltas)}
    <span class="reu-pills"><small class="pdk-pill ${RIESGO[o.riesgo]}">Riesgo ${o.riesgo} · +${o.ifWorse.toFixed(1).replace(".", ",")} s si gastan más</small>${quienes(p, i)}</span>`;

  // ---------------------------------------------------------------- la reunión
  const reunion = async () => {
    await decirTodo(lineasApertura(d, gp));
    const elecciones: EleccionPiloto[] = [];
    for (const p of d.pilotos) {
      await decirTodo(lineasPiloto(p));
      if (!vivo) return;
      if (!p.opciones.length) { continue; }
      const planA = await elegir(null, `Plan A de ${apellido(p.nombre)}`, `Sale ${p.salida}.º · ${d.vueltas} vueltas`, p.opciones.map((o, i) => ({ valor: i, html: opcionHtml(p, o, i) })));
      if (!vivo) return;
      const sug = sugerirPlanB(p, planA);
      const otras = p.opciones.map((o, i) => ({ o, i })).filter((x) => x.i !== planA);
      const planB = otras.length
        ? await elegir<number | null>("estratega", `Plan B de ${apellido(p.nombre)}`, "Por si la carrera no sale como pensamos", [
          ...otras.map(({ o, i }) => ({ valor: i as number | null, html: `${opcionHtml(p, o, i)}${i === sug.planB ? `<small class="pdk-pill azul">El que propone el estratega</small>` : ""}` })),
          { valor: null, html: `<span class="opt-txt"><b>Sin plan B</b></span><small>Se sigue con el plan A pase lo que pase (el muro avisará igualmente)</small>` },
        ])
        : null;
      if (!vivo) return;
      let disparador: DisparadorPlanB = sug.disparador;
      if (planB !== null) {
        const orden: DisparadorPlanB[] = [sug.disparador, ...(Object.keys(DISPARADORES) as DisparadorPlanB[]).filter((x) => x !== sug.disparador)];
        disparador = await elegir("estratega", "¿Cuándo pasamos al plan B?", `${apellido(p.nombre)}: ${describirPlan(p.opciones[planB])}`, orden.map((k, i) => ({
          valor: k,
          html: `<span class="opt-txt"><b>${esc(DISPARADORES[k].nombre)}</b></span><small>${esc(DISPARADORES[k].detalle)}${i === 0 ? " · lo que propone el estratega" : ""}</small>`,
        })));
      }
      elecciones.push({ carId: p.carId, planA, planB, disparador });
    }
    if (!vivo) return;
    let regla: ReglaEquipo = "libres";
    let prioridad: number | undefined;
    if (d.pilotos.length > 1) {
      const [a, b] = d.pilotos;
      if (d.tension) await decir({ quien: { rol: "estratega" }, texto: d.tension });
      regla = await elegir<ReglaEquipo>("estratega", "Entre vuestros pilotos", "La regla de equipo para la carrera", (Object.keys(REGLAS) as ReglaEquipo[]).map((k) => ({
        valor: k,
        html: `<span class="opt-txt"><b>${esc(REGLAS[k].nombre)}</b></span><small>${esc(REGLAS[k].detalle)}${k === "congeladas" ? ` · le gusta a quien va delante (${esc(apellido(a.salida < b.salida ? a.nombre : b.nombre))})` : ""}</small>`,
      })));
      if (!vivo) return;
      prioridad = await elegir<number | undefined>("estratega", "¿Quién tiene prioridad?", "Si los dos quieren lo mismo (parar a la vez, el mejor juego)", [
        { valor: undefined, html: `<span class="opt-txt"><b>Ninguno</b></span><small>Se decide en carrera, según vayan</small>` },
        ...d.pilotos.map((p) => ({ valor: p.carId as number | undefined, html: `<span class="opt-txt"><b>${esc(p.nombre)}</b></span><small>Sale ${p.salida}.º · al otro no le hará gracia</small>` })),
      ]);
    }
    if (!vivo) return;
    const r = decidirReunion(d, elecciones, regla, prioridad);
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
    await decirTodo(lineasCierre(d, r));
    if (!vivo) return;
    // resumen y a la parrilla
    resaltar(null);
    const compLabel = (k: number) => (k >= 0.4 ? ["alto", "verde"] : k >= -0.1 ? ["normal", "azul"] : ["bajo", "rojo"]);
    dlg.hidden = false;
    dlg.onclick = null;
    dlg.innerHTML = `<div class="pdk-dlg reu-dlg">
      ${cabecera(null, "Plan para la carrera", `${gp} · ${d.vueltas} vueltas`)}
      <div class="pdk-dlg-opts">${r.pilotos.map((rp) => {
        const p = d.pilotos.find((x) => x.carId === rp.carId)!;
        const [cl, cc] = compLabel(rp.compromiso);
        return `<div class="reu-res"><b>${esc(p.nombre)}</b> <small class="pdk-pill ${cc}">Compromiso ${cl}</small>
          <div class="small">A: ${esc(describirPlan({ stints: rp.planA, stops: rp.planA.length - 1 }))}</div>
          ${rp.planB ? `<div class="small dim">B (${esc(DISPARADORES[rp.planB.disparador].nombre.toLowerCase())}): ${esc(describirPlan(rp.planB))}</div>` : `<div class="small dim">Sin plan B</div>`}
        </div>`;
      }).join("")}
      ${r.pilotos.length > 1 ? `<div class="small dim">${esc(REGLAS[r.regla].nombre)}${r.prioridad !== undefined ? ` · prioridad para ${esc(d.pilotos.find((p) => p.carId === r.prioridad)!.nombre)}` : ""}</div>` : ""}
      </div>
      <button type="button" class="red reu-seguir" id="reu-fin">${opts.simulada ? "Simular la carrera ▶" : "A la parrilla ▶"}</button>
    </div>`;
    dlg.querySelector<HTMLButtonElement>("#reu-fin")!.onclick = () => { if (!vivo) return; cerrar(); onHecho(); };
  };

  // ---------------------------------------------------------------- 3D si se puede; si no, 2D
  const empezar = () => { fade.classList.remove("on"); void reunion(); };
  if (opts.modo !== "2d" && (loadPrefs().paddock ?? "3d") === "3d" && hayWebGL2()) {
    const q = loadPrefs().calidad3d;
    const calidad = q === 0 || q === 1 || q === 2 ? q : 1;
    void import("../paddock/reunion3d")
      .then((m) => m.montarReunion3D({
        contenedor: stage,
        equipo: { id: team.id, nombre: team.nombre, color: team.color, color2: team.librea?.color2, librea: team.librea },
        fichaJefe: jefe.ficha,
        pilotos: d.pilotos.map((p) => ({ id: `p${p.carId}`, nombre: p.nombre, ingeniero: `i${p.carId}` })),
        calidad,
        semilla: st.seed,
        gp: String(CIRCUITS[st.circuitId]?.gp ?? "").replace("Gran Premio de ", "GP de ") || undefined,
        trazado: CIRCUITS[st.circuitId]?.puntos,
      }))
      .then((e) => {
        if (!vivo) { e?.dispose(); return; }
        escena = e;
        if (!e) fichas();
        empezar();
      })
      .catch(() => { if (!vivo) return; fichas(); empezar(); });
  } else {
    stage.classList.add("reu-2d");
    fichas();
    empezar();
  }
}
