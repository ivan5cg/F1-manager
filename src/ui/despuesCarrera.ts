// Después de la carrera (PLAN-PADDOCK-GP.md, fase 5): la zona mixta y el debrief, uno detrás de otro, antes de volver
// a la temporada. La lógica está en src/sim/despuesCarrera.ts; las escenas, en src/paddock/zonaMixta3d.ts (zona mixta)
// y src/paddock/reunion3d.ts (el debrief, en la sala de reuniones del hospitality con el reparto de la reunión). Sin
// WebGL2 o con las salas 2D, el mismo guion con el reparto en fichas.
//
// Paradas obligatorias: se abren solas al pasar de los resultados a la temporada (main.ts, nav.season). La zona mixta
// se hace siempre; el debrief, solo si la carrera se corrió (no si se simuló) y hubo reunión. Se pueden dejar: lo que
// queda se pierde con su efecto de ignorarlo.
import { CIRCUITS, TEAMS } from "./data";
import { esc, setBack } from "./common";
import { saveSeason, loadPrefs } from "./store";
import { teamStandings, type SeasonState } from "../sim/season";
import { animoPiloto } from "../paddock/reacciones";
import type { TonoPartida } from "../paddock/partida";
import { aplicarEncuentro, asegurarEstadoPaddock, type Encuentro, type ResultadoEncuentro } from "../sim/encuentros";
import { debrief, zonaMixta, type TrasCarrera } from "../sim/despuesCarrera";
import { clasePistaDialogo, replicaDe, resolverDialogo } from "../paddock/dialogos";
import { jefeDelJugador } from "../paddock/jefes";

const apellido = (n: string) => n.split(" ").slice(1).join(" ") || n;

function hayWebGL2(): boolean {
  try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; }
}
const en3d = (modo?: "2d") => modo !== "2d" && (loadPrefs().paddock ?? "3d") === "3d" && hayWebGL2();
const calidad = (): 0 | 1 | 2 => { const q = loadPrefs().calidad3d; return q === 0 || q === 1 || q === 2 ? q : 1; };

interface Actor { nombre: string; corto: string; papel: string; tag: string; icono: string }
interface Escena { enfocar(id: string | null): void; hablar(id: string | null, texto?: string): void; dispose(): void }

/** Un escenario con su panel: decir una línea, preguntar con opciones y cerrar. Lo comparten la zona mixta y el debrief. */
function escenario(titulo: string, actores: Map<string, Actor>, onSalir: () => void) {
  const limpio = titulo.replace(/^[^\p{L}\p{N}]+/u, "").trim();
  const [titMain, titSub] = limpio.split(/\s*·\s*/);
  const root = document.getElementById("app")!;
  root.innerHTML = `
  <div class="pdk-screen reu-screen">
    <div class="pdk-stage reu-stage" id="dc-stage"><div class="pdk-fade on" id="dc-fade"></div></div>
    <div class="reu-cast" id="dc-cast" hidden></div>
    <div class="pdk-top">
      <button id="dc-skip" title="Irte sin contestar lo que queda">← Salir</button>
      <div class="pdk-title"><span class="pdk-title-main">${esc(titMain || limpio)}</span>${titSub ? `<span class="pdk-title-sub">${esc(titSub)}</span>` : ""}</div>
    </div>
    <div class="pdk-dlg-wrap" id="dc-dlg" hidden></div>
  </div>`;
  const stage = root.querySelector<HTMLElement>("#dc-stage")!;
  const cast = root.querySelector<HTMLElement>("#dc-cast")!;
  const dlg = root.querySelector<HTMLElement>("#dc-dlg")!;
  const st = {
    vivo: true,
    escena: null as Escena | null,
    stage,
    cerrar() { st.vivo = false; st.escena?.dispose(); st.escena = null; setBack(null); },
    empezar() { root.querySelector<HTMLElement>("#dc-fade")!.classList.remove("on"); },
    fichas() {
      stage.classList.add("reu-2d");
      cast.hidden = false;
      cast.innerHTML = [...actores.entries()].map(([id, a]) => `<div class="reu-ficha" data-actor="${id}"><span class="ico">${a.icono}</span><b>${esc(a.corto)}</b></div>`).join("");
    },
    resaltar(id: string | null, texto?: string) {
      cast.querySelectorAll<HTMLElement>("[data-actor]").forEach((el) => el.classList.toggle("on", el.dataset.actor === id));
      st.escena?.enfocar(id);
      st.escena?.hablar(id, texto);
    },
    cabecera(id: string | null, titulo?: string, sub?: string) {
      const a = id ? actores.get(id) : undefined;
      return `<div class="pdk-dlg-hd"><div>${a ? `<span class="pdk-dlg-tag ${a.tag}">${esc(a.papel)}</span>` : ""}<div class="pdk-dlg-title">${esc(titulo ?? a?.nombre ?? "")}</div>${sub ? `<div class="pdk-dlg-sub">${esc(sub)}</div>` : ""}</div></div>`;
    },
    decir(quien: string, texto: string, nota?: string) {
      return new Promise<void>((ok) => {
        if (!st.vivo) return;
        st.resaltar(quien, texto);
        dlg.hidden = false;
        dlg.innerHTML = `<div class="pdk-dlg pdk-dlg-enc reu-dlg">${st.cabecera(quien)}<div class="pdk-dlg-line">«${esc(texto.replace(/^«|»$/g, ""))}»</div>${nota ? `<div class="small dim">${esc(nota)}</div>` : ""}<button type="button" class="reu-seguir" id="dc-seguir">Seguir ›</button></div>`;
        const seguir = () => { dlg.onclick = null; ok(); };
        dlg.querySelector<HTMLButtonElement>("#dc-seguir")!.onclick = (ev) => { ev.stopPropagation(); seguir(); };
        dlg.onclick = (ev) => { if (ev.target === dlg) seguir(); };
      });
    },
    /** Una pregunta con sus respuestas: devuelve la elegida. `linea`, si no es la del diálogo resuelto. */
    preguntar(quien: string, enc: Encuentro, usados: Set<string>, sub?: string, linea?: string) {
      return new Promise<{ i: number; texto: string }>((ok) => {
        if (!st.vivo) return;
        const d = resolverDialogo(enc, usados);
        st.resaltar(quien, linea ?? d.linea);
        dlg.hidden = false;
        dlg.onclick = null;
        dlg.innerHTML = `<div class="pdk-dlg pdk-dlg-enc reu-dlg">${st.cabecera(quien, undefined, sub)}
          <div class="pdk-dlg-line">«${esc(linea ?? d.linea)}»</div>
          <div class="pdk-dlg-opts">${d.opciones.map((o, i) => `<button type="button" class="pdk-dlg-opt" data-op="${i}"><span class="opt-txt">${esc(o.texto)}</span>${o.pista ? `<small class="pdk-pill ${clasePistaDialogo(o.pista)}">${esc(o.pista)}</small>` : ""}</button>`).join("")}</div></div>`;
        dlg.querySelectorAll<HTMLButtonElement>("[data-op]").forEach((b) => (b.onclick = () => { const i = Number(b.dataset.op); ok({ i, texto: d.opciones[i].texto }); }));
      });
    },
    resumen(titulo: string, sub: string, cuerpo: string, boton: string) {
      return new Promise<void>((ok) => {
        if (!st.vivo) return;
        st.resaltar(null);
        dlg.hidden = false;
        dlg.onclick = null;
        dlg.innerHTML = `<div class="pdk-dlg reu-dlg">${st.cabecera(null, titulo, sub)}<div class="pdk-dlg-opts">${cuerpo}</div><button type="button" class="red reu-seguir" id="dc-fin">${esc(boton)}</button></div>`;
        dlg.querySelector<HTMLButtonElement>("#dc-fin")!.onclick = () => ok();
      });
    },
  };
  const salir = () => { if (st.vivo) onSalir(); };
  root.querySelector<HTMLButtonElement>("#dc-skip")!.onclick = salir;
  setBack(salir);
  return st;
}

/** Abre lo que quede de después de la carrera (zona mixta y debrief) y al acabar llama a `onFin`. */
export function abrirTrasCarrera(s: SeasonState, onFin: () => void, opts: { modo?: "2d"; prueba?: boolean } = {}) {
  const tc = s.trasCarrera;
  if (!tc) { onFin(); return; }
  const guardar = () => { if (!opts.prueba) saveSeason(s); };
  const terminar = () => { s.trasCarrera = undefined; guardar(); onFin(); };
  if (!tc.zonaHecha) abrirZonaMixta(s, tc, guardar, () => (tc.simulada || tc.sinReunion ? terminar() : abrirDebrief(s, tc, guardar, terminar, opts.modo)), opts.modo);
  else if (!tc.simulada && !tc.sinReunion && !tc.debriefHecho) abrirDebrief(s, tc, guardar, terminar, opts.modo);
  else terminar();
}

// ------------------------------------------------------------------------------------------------ zona mixta
function abrirZonaMixta(s: SeasonState, tc: TrasCarrera, guardar: () => void, siguiente: () => void, modo?: "2d") {
  const pdk = asegurarEstadoPaddock(s);
  const zona = zonaMixta(s, tc, s.seed + tc.ronda * 7, TEAMS);
  if (!zona.encuentros.length) { tc.zonaHecha = true; guardar(); siguiente(); return; }
  const team = TEAMS.find((t) => t.id === s.playerTeam)!;
  const jefe = jefeDelJugador(s);
  const gp = String(CIRCUITS[tc.circuitId]?.gp ?? "el gran premio").replace("Gran Premio de ", "GP de ");
  const usados = new Set<string>(pdk.dialogosUsados);
  const actores = new Map<string, Actor>();
  actores.set("tu", { nombre: jefe.nombre, corto: "Tú", papel: `Tú · jefe de ${team.nombre}`, tag: "vip", icono: "👔" });
  for (const [i, m] of zona.medios.entries()) {
    const e = zona.encuentros[i];
    actores.set(`per:${e.quien}`, { nombre: e.quien, corto: apellido(e.quien), papel: m.nombre, tag: "prensa", icono: m.id === "tele" ? "📺" : m.id === "escrita" ? "📰" : "💻" });
  }
  const resultados: ResultadoEncuentro[] = [];
  const cerrarZona = () => {
    for (const e of zona.encuentros) if (e.resuelto === undefined) resultados.push(aplicarEncuentro(s, e, -1, s.seed));
    tc.zonaHecha = true;
    pdk.dialogosUsados = [...usados];
    guardar();
  };
  const esc3d = escenario(`🎤 Zona mixta · ${gp}`, actores, () => {
    const quedan = zona.encuentros.filter((e) => e.resuelto === undefined).length;
    if (quedan && !confirm(`¿Irte de la zona mixta? Quedan ${quedan} ${quedan === 1 ? "pregunta" : "preguntas"} y la prensa lo va a apuntar.`)) return;
    cerrarZona();
    esc3d.cerrar();
    siguiente();
  });

  const correr = async () => {
    for (const [k, e] of zona.encuentros.entries()) {
      if (!esc3d.vivo) return;
      if (e.resuelto !== undefined) continue;
      const quien = `per:${e.quien}`;
      const { i, texto } = await esc3d.preguntar(quien, e, usados, zona.medios[k]?.nombre);
      const res = aplicarEncuentro(s, e, i, s.seed);
      resultados.push(res);
      pdk.dialogosUsados = [...usados];
      guardar();
      await esc3d.decir("tu", texto);
      const r = replicaDe(e, i);
      if (r) await esc3d.decir(quien, r, res.resumen);
    }
    if (!esc3d.vivo) return;
    cerrarZona();
    const titulares = [...new Set(resultados.map((r) => r.efectoAplicado.titular).filter((t): t is string => !!t))];
    await esc3d.resumen("Zona mixta", `${gp} · prensa ${Math.round(pdk.repPrensa)}/100`,
      `${titulares.length ? `<div class="reu-res"><b>Mañana en las portadas</b>${titulares.map((t) => `<div class="small">📰 ${esc(t)}</div>`).join("")}</div>` : ""}${resultados.map((r) => `<div class="small dim">${esc(r.resumen)}</div>`).join("")}`,
      tc.simulada || tc.sinReunion ? "Seguir ▶" : "Al debrief ▶");
    if (!esc3d.vivo) return;
    esc3d.cerrar();
    siguiente();
  };

  const empezar = () => { esc3d.empezar(); void correr(); };
  if (en3d(modo)) {
    void import("../paddock/zonaMixta3d")
      .then((m) => m.montarZonaMixta3D({
        contenedor: esc3d.stage,
        equipo: { id: team.id, nombre: team.nombre, color: team.color, color2: team.librea?.color2, librea: team.librea },
        fichaJefe: jefe.ficha,
        periodistas: zona.encuentros.map((e) => e.quien),
        calidad: calidad(),
        semilla: s.seed + tc.ronda,
        gp,
        trazado: CIRCUITS[tc.circuitId]?.puntos,
        vecinos: TEAMS.filter((t) => t.id !== team.id).map((t) => ({ id: t.id, nombre: t.nombre, color: t.color, color2: t.librea?.color2 })),
      }))
      .then((e) => { if (!esc3d.vivo) { e?.dispose(); return; } esc3d.escena = e; if (!e) esc3d.fichas(); empezar(); })
      .catch(() => { if (!esc3d.vivo) return; esc3d.fichas(); empezar(); });
  } else { esc3d.fichas(); empezar(); }
}

// ------------------------------------------------------------------------------------------------ debrief
/** Con qué cara llega cada uno: el piloto, por su carrera; su ingeniero, igual; el estratega, por el mejor de los dos. */
function animosDebrief(s: SeasonState, tc: TrasCarrera): Record<string, TonoPartida> {
  const equipo = teamStandings(s, TEAMS).findIndex((x) => x.team.id === s.playerTeam) + 1;
  const puesto = (p: TrasCarrera["pilotos"][number]) => (p.status === "fin" ? p.pos : null);
  const out: Record<string, TonoPartida> = {};
  for (const p of tc.pilotos) out[`p${p.carId}`] = out[`i${p.carId}`] = animoPiloto({ pos: puesto(p) }, equipo);
  const puestos = tc.pilotos.map(puesto).filter((x): x is number => x !== null);
  out.estratega = animoPiloto({ pos: puestos.length ? Math.min(...puestos) : null }, equipo);
  return out;
}

function abrirDebrief(s: SeasonState, tc: TrasCarrera, guardar: () => void, siguiente: () => void, modo?: "2d") {
  const pdk = asegurarEstadoPaddock(s);
  const d = debrief(s, tc, s.seed + tc.ronda * 11);
  const team = TEAMS.find((t) => t.id === s.playerTeam)!;
  const jefe = jefeDelJugador(s);
  const gp = String(CIRCUITS[tc.circuitId]?.gp ?? "el gran premio").replace("Gran Premio de ", "GP de ");
  const usados = new Set<string>(pdk.dialogosUsados);
  const actores = new Map<string, Actor>();
  actores.set("estratega", { nombre: "Estratega jefe", corto: "Estratega", papel: "Estrategia", tag: "tecnico", icono: "🧠" });
  actores.set("jefe", { nombre: jefe.nombre, corto: "Tú", papel: "Tú · jefe de equipo", tag: "vip", icono: "👔" });
  for (const p of tc.pilotos) {
    actores.set(`p${p.carId}`, { nombre: p.nombre, corto: apellido(p.nombre), papel: p.status === "fin" ? `Piloto · acabó ${p.pos}.º` : "Piloto · abandonó", tag: "piloto", icono: "🏎️" });
    actores.set(`i${p.carId}`, { nombre: `Ingeniero de ${apellido(p.nombre)}`, corto: `Ing. ${apellido(p.nombre)}`, papel: "Ingeniero de pista", tag: "tecnico", icono: "🎧" });
  }
  const resultados: ResultadoEncuentro[] = [];
  const cerrarDebrief = () => {
    for (const p of d.pilotos) if (p.encuentro.resuelto === undefined) resultados.push(aplicarEncuentro(s, p.encuentro, -1, s.seed));
    tc.debriefHecho = true;
    pdk.dialogosUsados = [...usados];
    guardar();
  };
  const esc3d = escenario(`📋 Debrief · ${gp}`, actores, () => {
    if (d.pilotos.some((p) => p.encuentro.resuelto === undefined) && !confirm("¿Dejar el debrief? Tus pilotos se quedan sin respuesta.")) return;
    cerrarDebrief();
    esc3d.cerrar();
    siguiente();
  });
  const correr = async () => {
    for (const l of d.apertura) { if (!esc3d.vivo) return; await esc3d.decir(l.quien, l.texto); }
    for (const p of d.pilotos) {
      if (!esc3d.vivo) return;
      if (p.encuentro.resuelto !== undefined) continue;
      const [suya, ing] = p.lineas;
      await esc3d.decir(ing.quien, ing.texto);
      const { i, texto } = await esc3d.preguntar(suya.quien, p.encuentro, usados, "¿Qué le dices?", suya.texto);
      const res = aplicarEncuentro(s, p.encuentro, i, s.seed);
      resultados.push(res);
      pdk.dialogosUsados = [...usados];
      guardar();
      await esc3d.decir("jefe", texto);
      const r = replicaDe(p.encuentro, i);
      if (r) await esc3d.decir(suya.quien, r, res.resumen);
    }
    for (const l of d.cierre) { if (!esc3d.vivo) return; await esc3d.decir(l.quien, l.texto); }
    if (!esc3d.vivo) return;
    cerrarDebrief();
    await esc3d.resumen("Debrief", gp, resultados.map((r) => `<div class="small">${esc(r.resumen)}</div>`).join(""), "Seguir ▶");
    if (!esc3d.vivo) return;
    esc3d.cerrar();
    siguiente();
  };
  const empezar = () => { esc3d.empezar(); void correr(); };
  if (en3d(modo)) {
    void import("../paddock/reunion3d")
      .then((m) => m.montarReunion3D({
        contenedor: esc3d.stage,
        equipo: { id: team.id, nombre: team.nombre, color: team.color, color2: team.librea?.color2, librea: team.librea },
        fichaJefe: jefe.ficha,
        pilotos: tc.pilotos.map((p) => ({ id: `p${p.carId}`, nombre: p.nombre, ingeniero: `i${p.carId}` })),
        animos: animosDebrief(s, tc),
        gp: String(CIRCUITS[tc.circuitId]?.gp ?? "").replace("Gran Premio de ", "GP de ") || undefined,
        trazado: CIRCUITS[tc.circuitId]?.puntos,
        calidad: calidad(),
        semilla: s.seed + tc.ronda,
      }))
      .then((e) => { if (!esc3d.vivo) { e?.dispose(); return; } esc3d.escena = e; if (!e) esc3d.fichas(); empezar(); })
      .catch(() => { if (!esc3d.vivo) return; esc3d.fichas(); empezar(); });
  } else { esc3d.fichas(); empezar(); }
}
