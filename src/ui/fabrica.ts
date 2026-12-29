// La fábrica entre carreras (PLAN-PADDOCK-GP.md, fase 6): nave 3D con vistas fijas por zona
// (túnel y CFD, banco de motor, taller y dirección técnica). En modo 2D o sin WebGL2, abre la oficina de hoy.
import { CIRCUITS, TEAMS, calendarOf, devBonuses, ensureAeroPkgs, useSeason } from "./data";
import { esc, setBack, hayWebGL2 } from "./common";
import { loadPrefs, saveSeason } from "./store";
import type { SeasonState } from "../sim/season";
import { cuentasHtml, focoHtml, mejoraEnCurso, wireFoco } from "./devPanel";
import { informeFabrica, type ZonaFabrica } from "../sim/fabrica";
import type { FabricaEscena3D } from "../paddock/fabrica3d";
import { jefeDelJugador } from "../paddock/jefes";
import { mejorasHtml } from "./tunel";
import { devPlanoHtml } from "./planos";
import { abrirSala } from "./salas/barra";
import type { Nav } from "./salas/comun";

export function abrirFabrica(
  nav: Nav,
  s: SeasonState,
  onVolver: () => void,
  opts: { prueba?: boolean; modo?: "2d" } = {},
) {
  if (s.gp) { onVolver(); return; }
  const usar3d = opts.modo !== "2d" && (loadPrefs().paddock ?? "3d") === "3d" && hayWebGL2();
  if (!usar3d) {
    abrirSala("oficina", nav, s, { onChange: () => { if (!opts.prueba) saveSeason(s); } });
    return;
  }

  const guardar = () => { if (!opts.prueba) saveSeason(s); };
  if (ensureAeroPkgs(s)) { guardar(); useSeason(s); }

  const teams = s.grid?.length ? s.grid : TEAMS;
  const team = teams.find((t) => t.id === s.playerTeam) ?? teams[0];
  const cal = calendarOf(s);
  const done = s.round >= cal.length;
  const fichaJefe = jefeDelJugador(s);
  const gpNombre = (r: number) => (r < cal.length ? CIRCUITS[cal[r]].gp.replace("Gran Premio de ", "GP de ").replace(/ \(.*\)$/, "") : "la próxima temporada");

  const root = document.getElementById("app")!;
  root.innerHTML = `
  <div class="pdk-screen reu-screen">
    <div class="pdk-stage reu-stage" id="fab-stage"><div class="pdk-fade on" id="fab-fade"></div></div>
    <div class="pdk-top">
      <button id="fab-back">← Temporada</button>
      <div class="pdk-title"><span class="pdk-title-main">Fábrica</span><span class="pdk-title-sub">${esc(team.nombre)}</span></div>
      <button id="fab-2d" title="Abrir el panel completo de la oficina">Vista 2D</button>
    </div>
    <div class="pdk-dlg-wrap" id="fab-panel"></div>
  </div>`;

  const stage = root.querySelector<HTMLElement>("#fab-stage")!;
  const fade = root.querySelector<HTMLElement>("#fab-fade")!;
  const panel = root.querySelector<HTMLElement>("#fab-panel")!;

  let vivo = true;
  let escena: FabricaEscena3D | null = null;
  let zona: ZonaFabrica | null = null;

  const cerrar = () => {
    vivo = false;
    escena?.dispose();
    escena = null;
    setBack(null);
  };
  const volver = () => { if (!vivo) return; cerrar(); onVolver(); };
  root.querySelector<HTMLButtonElement>("#fab-back")!.onclick = volver;
  root.querySelector<HTMLButtonElement>("#fab-2d")!.onclick = () => {
    if (!vivo) return;
    cerrar();
    abrirSala("oficina", nav, s, { onChange: guardar });
  };
  setBack(volver);

  const botonesZonas = () => {
    const items: { id: ZonaFabrica | null; label: string }[] = [
      { id: null, label: "🏭 Nave" },
      { id: "tunel", label: "🌀 Túnel y CFD" },
      { id: "motor", label: "⚡ Motor" },
      { id: "taller", label: "🔧 Taller" },
      { id: "director", label: "📐 Dirección" },
    ];
    return `<div class="fab-tabs">${items
      .map((it) => `<button type="button" class="${zona === it.id ? "on" : ""}" data-zona="${it.id ?? "general"}">${it.label}</button>`)
      .join("")}</div>`;
  };

  const renderPanel = () => {
    if (!vivo) return;
    const d = s.dev;
    const m = mejoraEnCurso(s);
    const inf = informeFabrica(s, team, cal, gpNombre, devBonuses(s).topPotencia, { rinde: m.rinde, llega: m.gp });

    let cuerpo = "";
    if (!zona) {
      cuerpo = `
        <div class="pdk-dlg-hd"><div>
          <span class="pdk-dlg-tag tecnico">Vista general</span>
          <div class="pdk-dlg-title">Fábrica de ${esc(team.nombre)}</div>
        </div></div>
        <div class="pdk-dlg-line">Toca una zona para enfocar la cámara y hablar con su responsable.${m.gp ? ` Próxima mejora: <b>${esc(m.gp)}</b>.` : ""}</div>
        <div class="pdk-dlg-opts">${(["tunel", "motor", "taller", "director"] as ZonaFabrica[]).map((z) => {
          const az = inf.zonas[z];
          return `<button type="button" class="pdk-dlg-opt" data-zona="${z}">
            <span class="opt-txt"><b>${az.icono} ${esc(az.titulo)}</b> · ${esc(az.responsable)}</span>
            ${az.alerta ? `<small class="pdk-pill rojo">${esc(az.alerta)}</small>` : ""}
          </button>`;
        }).join("")}</div>`;
    } else {
      const az = inf.zonas[zona];
      let controles = "";
      if (d && (zona === "director" || (zona === "tunel" && !done))) {
        controles = `<div style="max-height:40vh;overflow:auto;margin-top:6px">${done ? "" : focoHtml(s, false)}</div>${zona === "director" ? `<button type="button" id="fab-oficina-full">Abrir informe completo de oficina</button>` : ""}`;
      } else if (zona === "motor" && d) {
        controles = `<div style="max-height:34vh;overflow:auto;margin-top:6px">${mejorasHtml(s)}${devPlanoHtml(d, s.round, gpNombre)}</div>`;
      } else if (zona === "taller" && d) {
        controles = `<div style="max-height:34vh;overflow:auto;margin-top:6px">${cuentasHtml(s)}</div>`;
      }
      cuerpo = `
        <div class="pdk-dlg-hd"><div>
          <span class="pdk-dlg-tag tecnico">${esc(az.cargo)}</span>
          <div class="pdk-dlg-title">${az.icono} ${esc(az.responsable)}</div>
        </div></div>
        <div class="pdk-dlg-line">«${esc(az.mensaje)}»</div>
        ${controles}`;
    }

    panel.innerHTML = `<div class="pdk-dlg pdk-dlg-enc reu-dlg">${botonesZonas()}${cuerpo}</div>`;
    panel.querySelectorAll<HTMLButtonElement>("[data-zona]").forEach((b) => {
      b.onclick = () => {
        const v = b.dataset.zona!;
        zona = v === "general" ? null : (v as ZonaFabrica);
        escena?.enfocarZona(zona);
        renderPanel();
      };
    });
    wireFoco(panel, s, () => { guardar(); renderPanel(); });
    const full = panel.querySelector<HTMLButtonElement>("#fab-oficina-full");
    if (full) {
      full.onclick = () => { cerrar(); abrirSala("oficina", nav, s, { onChange: guardar }); };
    }
  };

  const q = loadPrefs().calidad3d;
  const cal3d: 0 | 1 | 2 = q === 0 || q === 1 || q === 2 ? q : 1;
  void import("../paddock/fabrica3d")
    .then((m) =>
      m.montarFabrica3D({
        contenedor: stage,
        equipo: { id: team.id, nombre: team.nombre, color: team.color, color2: team.librea?.color2, librea: team.librea },
        fichaJefe: fichaJefe.ficha,
        calidad: cal3d,
        semilla: (s.seed ?? 42) + (s.round ?? 0),
        gp: done ? undefined : gpNombre(s.round),
        trazado: CIRCUITS[cal[Math.min(s.round, cal.length - 1)]]?.puntos,
      }),
    )
    .then((e) => {
      if (!vivo) { e?.dispose(); return; }
      escena = e;
      fade.classList.remove("on");
      renderPanel();
    })
    .catch(() => {
      if (!vivo) return;
      fade.classList.remove("on");
      renderPanel();
    });
}
