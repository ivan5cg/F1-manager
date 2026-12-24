// Rueda de prensa del jueves en panel (PLAN-PADDOCK-GP.md, fase 4): el guion, el panel de diálogo y tus respuestas.
// La escena es 3D (src/paddock/ruedaPrensa3d.ts, en la sala de prensa de la FIA) si el fin de semana va en 3D y hay
// WebGL2; si no, la misma rueda con el reparto en fichas (2D). La lógica está en src/sim/ruedaPrensa.ts y los textos
// de los rivales y la moderadora en src/paddock/dialogosRueda.ts.
//
// Es una parada obligatoria: se abre sola el jueves al entrar en el fin de semana (hubs.ts, weekendScreen). Se puede
// salir sin contestar: las preguntas que quedan se pierden (con su efecto en la prensa) y ya no vuelve en esa ronda.
import { CIRCUITS, TEAMS } from "./data";
import { esc, setBack } from "./common";
import { saveSeason, loadPrefs } from "./store";
import { syncMood } from "./vestuario";
import type { SeasonState } from "../sim/season";
import { aplicarEncuentro, asegurarEstadoPaddock, cerrarRuedaPrensa, type Encuentro, type ResultadoEncuentro } from "../sim/encuentros";
import { ruedaDePrensa, type RuedaPrensa } from "../sim/ruedaPrensa";
import { clasePistaDialogo, nombreCircuito, replicaDe, resolverDialogo } from "../paddock/dialogos";
import { lineaModeradora, lineasRival, type ContextoRueda, type LineaRueda } from "../paddock/dialogosRueda";
import { jefeDelJugador, jefesDeParrilla } from "../paddock/jefes";
import type { RuedaEscena3D } from "../paddock/ruedaPrensa3d";

const apellido = (n: string) => n.split(" ").slice(1).join(" ") || n;

function hayWebGL2(): boolean {
  try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; }
}

/** La rueda de este jueves (la misma que da `encuentrosDe` para el momento «jueves»). */
export function ruedaDeHoy(s: SeasonState): RuedaPrensa {
  const st = s.weekend!;
  const jefes = Object.fromEntries([...jefesDeParrilla(TEAMS, { equipoPropio: s.equipo }).entries()].map(([id, j]) => [id, j.nombre]));
  return ruedaDePrensa(s, st.seed, TEAMS, st, { def: CIRCUITS[st.circuitId], jefes });
}

/** Abre la rueda de prensa. `onHecho` sigue al fin de semana (el paddock, ya en «antes de los libres»). */
export function abrirRuedaPrensa(s: SeasonState, onHecho: () => void, opts: { prueba?: boolean; modo?: "2d" } = {}) {
  const guardar = () => { if (!opts.prueba) saveSeason(s); };
  const st = s.weekend!;
  const pdk = asegurarEstadoPaddock(s);
  const rueda = ruedaDeHoy(s);
  if (!rueda.ponentes.length || !rueda.encuentros.length) { pdk.ruedaCerrada = true; guardar(); onHecho(); return; }
  const def = CIRCUITS[st.circuitId];
  const team = TEAMS.find((t) => t.id === s.playerTeam)!;
  const jefe = jefeDelJugador(s);
  const ctx: ContextoRueda = {
    mio: team.nombre,
    tu: jefe.nombre,
    gp: String(def?.gp ?? "gran premio"),
    circuito: nombreCircuito(st.circuitId) ?? String(def?.nombre ?? "este circuito"),
  };
  const usados = new Set<string>(pdk.dialogosUsados);
  const resultados: { enc: Encuentro; res: ResultadoEncuentro }[] = [];

  // ---------------------------------------------------------------- reparto
  interface Actor { nombre: string; corto: string; papel: string; tag: string; icono: string }
  const actores = new Map<string, Actor>();
  const jefesRivales = jefesDeParrilla(TEAMS, { equipoPropio: s.equipo });
  for (const p of rueda.ponentes.slice(0, 1)) actores.set(`r:${p.equipoId}`, { nombre: p.jefe, corto: apellido(p.jefe), papel: `Jefe de ${p.equipo}`, tag: "rival", icono: "💼" });
  actores.set("tu", { nombre: jefe.nombre, corto: "Tú", papel: `Tú · jefe de ${team.nombre}`, tag: "vip", icono: "👔" });
  for (const p of rueda.ponentes.slice(1)) actores.set(`r:${p.equipoId}`, { nombre: p.jefe, corto: apellido(p.jefe), papel: `Jefe de ${p.equipo}`, tag: "rival", icono: "💼" });
  actores.set("mod", { nombre: "Moderadora de la FIA", corto: "FIA", papel: "Moderadora", tag: "fia", icono: "🎙️" });
  const periodistas = [...new Set([...rueda.encuentros.map((e) => e.quien), ...rueda.pasos.flatMap((p) => (p.tipo === "rival" ? [p.periodista] : []))])];
  for (const n of periodistas) actores.set(`per:${n}`, { nombre: n, corto: apellido(n), papel: "Prensa", tag: "prensa", icono: "📰" });

  const root = document.getElementById("app")!;
  root.innerHTML = `
  <div class="pdk-screen reu-screen">
    <div class="pdk-stage reu-stage" id="rp-stage"><div class="pdk-fade on" id="rp-fade"></div></div>
    <div class="reu-cast" id="rp-cast" hidden></div>
    <div class="pdk-top">
      <button id="rp-skip" title="Salir sin contestar: la prensa lo apuntará">← Salir</button>
      <div class="pdk-title"><span class="pdk-title-main">Rueda de prensa</span><span class="pdk-title-sub">${esc(ctx.gp.replace("Gran Premio de ", "GP de "))}</span></div>
    </div>
    <div class="pdk-dlg-wrap" id="rp-dlg" hidden></div>
  </div>`;
  const stage = root.querySelector<HTMLElement>("#rp-stage")!;
  const fade = root.querySelector<HTMLElement>("#rp-fade")!;
  const cast = root.querySelector<HTMLElement>("#rp-cast")!;
  const dlg = root.querySelector<HTMLElement>("#rp-dlg")!;

  let vivo = true;
  let escena: RuedaEscena3D | null = null;
  const cerrar = () => {
    vivo = false;
    escena?.dispose();
    escena = null;
    setBack(null);
  };
  const terminar = () => {
    cerrarRuedaPrensa(s, rueda.encuentros, st.seed);
    pdk.dialogosUsados = [...usados];
    syncMood(s);
    guardar();
  };
  const salir = () => {
    if (!vivo) return;
    const quedan = rueda.encuentros.filter((e) => e.resuelto === undefined).length;
    if (quedan && !confirm(`¿Salir de la rueda de prensa? Quedan ${quedan} ${quedan === 1 ? "pregunta" : "preguntas"} para ti y la prensa lo va a apuntar.`)) return;
    terminar();
    cerrar();
    onHecho();
  };
  root.querySelector<HTMLButtonElement>("#rp-skip")!.onclick = salir;
  setBack(salir);

  // ---------------------------------------------------------------- 2D: el reparto en fichas
  const fichas = () => {
    cast.hidden = false;
    cast.innerHTML = [...actores.entries()].filter(([id]) => !id.startsWith("per:")).map(([id, a]) => `<div class="reu-ficha" data-actor="${id}"><span class="ico">${a.icono}</span><b>${esc(a.corto)}</b></div>`).join("")
      + `<div class="reu-ficha" data-actor="per"><span class="ico">📰</span><b>Prensa</b></div>`;
  };
  const resaltar = (id: string | null, texto?: string) => {
    cast.querySelectorAll<HTMLElement>("[data-actor]").forEach((el) => el.classList.toggle("on", el.dataset.actor === id || (el.dataset.actor === "per" && !!id?.startsWith("per:"))));
    escena?.enfocar(id);
    escena?.hablar(id, texto);
  };

  // ---------------------------------------------------------------- panel
  const cabecera = (id: string | null, titulo?: string, sub?: string) => {
    const a = id ? actores.get(id) : undefined;
    return `<div class="pdk-dlg-hd"><div>
      ${a ? `<span class="pdk-dlg-tag ${a.tag}">${esc(a.papel)}</span>` : ""}
      <div class="pdk-dlg-title">${esc(titulo ?? a?.nombre ?? "")}</div>
      ${sub ? `<div class="pdk-dlg-sub">${esc(sub)}</div>` : ""}
    </div></div>`;
  };
  const decir = (l: LineaRueda, nota?: string) => new Promise<void>((ok) => {
    if (!vivo) return;
    resaltar(l.quien, l.texto);
    dlg.hidden = false;
    dlg.innerHTML = `<div class="pdk-dlg pdk-dlg-enc reu-dlg">${cabecera(l.quien)}<div class="pdk-dlg-line">«${esc(l.texto.replace(/^«|»$/g, ""))}»</div>${nota ? `<div class="small dim">${esc(nota)}</div>` : ""}<button type="button" class="reu-seguir" id="rp-seguir">Seguir ›</button></div>`;
    const seguir = () => { dlg.onclick = null; ok(); };
    dlg.querySelector<HTMLButtonElement>("#rp-seguir")!.onclick = (ev) => { ev.stopPropagation(); seguir(); };
    dlg.onclick = (ev) => { if (ev.target === dlg) seguir(); };
  });

  /** Una pregunta para ti: el periodista pregunta, eliges, contestas y él replica. */
  const preguntaTuya = (enc: Encuentro) => new Promise<void>((ok) => {
    if (!vivo || enc.resuelto !== undefined) { ok(); return; }
    const d = resolverDialogo(enc, usados);
    const quien = `per:${enc.quien}`;
    resaltar(quien, d.linea);
    dlg.hidden = false;
    dlg.onclick = null;
    dlg.innerHTML = `<div class="pdk-dlg pdk-dlg-enc reu-dlg">${cabecera(quien)}
      <div class="pdk-dlg-line">«${esc(d.linea)}»</div>
      <div class="pdk-dlg-opts">${d.opciones.map((o, i) => `
        <button type="button" class="pdk-dlg-opt" data-op="${i}"><span class="opt-txt">${esc(o.texto)}</span>${o.pista ? `<small class="pdk-pill ${clasePistaDialogo(o.pista)}">${esc(o.pista)}</small>` : ""}</button>`).join("")}
      </div></div>`;
    dlg.querySelectorAll<HTMLButtonElement>("[data-op]").forEach((b) => (b.onclick = async () => {
      const i = Number(b.dataset.op);
      const res = aplicarEncuentro(s, enc, i, st.seed);
      resultados.push({ enc, res });
      pdk.dialogosUsados = [...usados];
      syncMood(s);
      guardar();
      await decir({ quien: "tu", texto: d.opciones[i].texto });
      const r = replicaDe(enc, i);
      if (r) await decir({ quien, texto: r }, res.resumen);
      ok();
    }));
  });

  // ---------------------------------------------------------------- la rueda
  const correr = async () => {
    let v = st.seed;
    for (const paso of rueda.pasos) {
      if (!vivo) return;
      if (paso.tipo === "moderador") await decir(lineaModeradora(rueda, paso.momento, ctx, v++));
      else if (paso.tipo === "rival") {
        const p = rueda.ponentes.find((x) => x.equipoId === paso.equipoId);
        if (p) for (const l of lineasRival(paso, p, ctx)) { if (!vivo) return; await decir(l); }
      } else {
        const enc = rueda.encuentros.find((e) => e.id === paso.encuentroId);
        if (enc) await preguntaTuya(enc);
      }
    }
    if (!vivo) return;
    terminar();
    resaltar(null);
    const titulares = resultados.map((r) => r.res.efectoAplicado.titular).filter((t): t is string => !!t);
    dlg.hidden = false;
    dlg.onclick = null;
    dlg.innerHTML = `<div class="pdk-dlg reu-dlg">
      ${cabecera(null, "Rueda de prensa terminada", `${ctx.gp} · prensa ${Math.round(pdk.repPrensa)}/100`)}
      <div class="pdk-dlg-opts">
        ${titulares.length ? `<div class="reu-res"><b>Mañana en las portadas</b>${titulares.map((t) => `<div class="small">📰 ${esc(t)}</div>`).join("")}</div>` : ""}
        ${resultados.map((r) => `<div class="small dim">${esc(r.res.resumen)}</div>`).join("")}
      </div>
      <button type="button" class="red reu-seguir" id="rp-fin">Al paddock ▶</button>
    </div>`;
    dlg.querySelector<HTMLButtonElement>("#rp-fin")!.onclick = () => { if (!vivo) return; cerrar(); onHecho(); };
  };

  // ---------------------------------------------------------------- 3D si se puede; si no, 2D
  const empezar = () => { fade.classList.remove("on"); void correr(); };
  if (opts.modo !== "2d" && (loadPrefs().paddock ?? "3d") === "3d" && hayWebGL2()) {
    const q = loadPrefs().calidad3d;
    const calidad = q === 0 || q === 1 || q === 2 ? q : 1;
    void import("../paddock/ruedaPrensa3d")
      .then((m) => m.montarRuedaPrensa3D({
        contenedor: stage,
        equipo: { id: team.id, nombre: team.nombre, color: team.color, color2: team.librea?.color2, librea: team.librea },
        fichaJefe: jefe.ficha,
        rivales: rueda.ponentes.map((p) => {
          const t = TEAMS.find((x) => x.id === p.equipoId)!;
          return { id: p.equipoId, ficha: jefesRivales.get(p.equipoId)!.ficha, color: t.color, color2: t.librea?.color2 };
        }),
        periodistas,
        calidad,
        semilla: st.seed,
        gp: ctx.gp.replace("Gran Premio de ", "GP de "),
        trazado: def?.puntos,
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
