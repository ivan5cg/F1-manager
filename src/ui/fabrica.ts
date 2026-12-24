// La fábrica entre carreras (PLAN-PADDOCK-GP.md, fase 6): nave 3D con vistas fijas por zona
// (túnel y CFD, banco de motor, taller y dirección técnica). En modo 2D o sin WebGL2, abre la oficina de hoy.
import { CIRCUITS, TEAMS, calendarOf, devBonuses, devContext, ensureAeroPkgs, myAtr, useSeason } from "./data";
import { esc, setBack } from "./common";
import { loadPrefs, saveSeason } from "./store";
import type { SeasonState } from "../sim/season";
import {
  DEV_AREAS,
  DEV_SIZES,
  atrMult,
  devExpect,
  devLeft,
  isWorks,
  motorCapFor,
  orderPart,
  type DevArea,
  type DevSize,
} from "../sim/development";
import { informeFabrica, type ZonaFabrica } from "../sim/fabrica";
import type { FabricaEscena3D } from "../paddock/fabrica3d";
import { jefeDelJugador } from "../paddock/jefes";
import { tunnelHtml, wireTunnel } from "./tunel";
import { devPlanoHtml } from "./planos";
import { abrirSala } from "./salas";
import type { Nav } from "./salas/comun";

function hayWebGL2(): boolean {
  try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; }
}

const AERO_S = 0.98;
const POWER_S = 0.22;
const fmtS = (x: number) => `${x >= 0 ? "−" : "+"}${Math.abs(x).toFixed(2).replace(".", ",")} s`;
function gainTxt(area: DevArea, x: number): string {
  if (area === "aero") return `${fmtS(x * AERO_S)}/v`;
  if (area === "motor") return `${fmtS(x * POWER_S)}/v`;
  return `−${Math.round(x * 100)} % averías`;
}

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
      <div class="pdk-title">🏭 Fábrica · ${esc(team.nombre)}</div>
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
    return `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px">${items
      .map((it) => `<button type="button" class="${zona === it.id ? "red" : ""}" data-zona="${it.id ?? "general"}" style="flex:1 1 auto;padding:6px 8px;font-size:12px">${it.label}</button>`)
      .join("")}</div>`;
  };

  const renderPanel = () => {
    if (!vivo) return;
    const d = s.dev;
    const { topPotencia, motorK } = devBonuses(s);
    const inf = informeFabrica(s, team, cal, gpNombre, topPotencia);
    const ctx = devContext(s);
    const aeroK = atrMult(myAtr(s, s.round));
    const left = d ? devLeft(d) : 0;

    let cuerpo = "";
    if (!zona) {
      cuerpo = `
        <div class="pdk-dlg-hd"><div>
          <span class="pdk-dlg-tag tecnico">Vista general · ${String(inf.presupuestoLibre).replace(".", ",")} M libres</span>
          <div class="pdk-dlg-title">Fábrica de ${esc(team.nombre)}</div>
        </div></div>
        <div class="pdk-dlg-line">Toca una zona para enfocar la cámara y hablar con su responsable. Piezas en curso: <b>${inf.piezasEnCurso}</b>.</div>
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
      if (zona === "tunel" && d?.aero) {
        controles = `<div style="max-height:34vh;overflow:auto;margin-top:6px">${tunnelHtml(s, done)}</div>`;
      } else if (zona === "motor" && d && !done) {
        const cap = motorCapFor(team, topPotencia);
        const areas: DevArea[] = ["motor", "fiab"];
        controles = `<div style="margin-top:6px;display:grid;gap:6px">${areas.map((a) => `
          <div class="devrow">
            <div class="dv-h"><b>${DEV_AREAS[a].name}</b> <span class="dim small">${a === "motor" ? `tope ${gainTxt("motor", cap)}${isWorks(team) ? "" : " · cliente"}` : DEV_AREAS[a].what}</span></div>
            <div class="seg">${([1, 2, 3] as DevSize[]).map((z) => {
              const sz = DEV_SIZES[z], ready = s.round + sz.delay, ok = left >= sz.cost && ready < cal.length;
              return `<button type="button" data-dev="${a}" data-size="${z}"${ok ? "" : " disabled"}>${sz.name}<br><span class="small">${sz.cost} M · ${gainTxt(a, devExpect(a, z, ctx.pubK, aeroK, motorK))}</span></button>`;
            }).join("")}</div>
          </div>`).join("")}</div>`;
      } else if (zona === "taller" && d) {
        const parts = d.parts.slice().sort((a, b) => b.id - a.id).slice(0, 6);
        controles = `<div style="max-height:30vh;overflow:auto;margin-top:6px">
          ${devPlanoHtml(d, s.round, gpNombre)}
          ${parts.length ? `<div class="dv-parts" style="margin-top:6px">${parts.map((p) => {
            const arrived = p.ready <= s.round;
            return `<div class="dv-part"><span class="grow"><b>${DEV_AREAS[p.area].name}</b> · ${DEV_SIZES[p.size].name.toLowerCase()}<br><small class="dim">${arrived ? "montada" : `llega al ${gpNombre(p.ready)}`}</small></span><b>${gainTxt(p.area, arrived ? p.real : p.expect)}</b></div>`;
          }).join("")}</div>` : `<div class="small dim">Todavía no hay piezas encargadas esta temporada.</div>`}
        </div>`;
      } else if (zona === "director") {
        controles = `<div style="margin-top:6px;display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="red" id="fab-oficina-full">Abrir informe completo de oficina</button>
        </div>`;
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
    if (zona === "tunel") wireTunnel(s, () => { guardar(); renderPanel(); });
    if (zona === "motor" && d) {
      panel.querySelectorAll<HTMLButtonElement>("[data-dev]").forEach((b) => {
        b.onclick = () => {
          const a = b.dataset.dev as DevArea;
          const z = Number(b.dataset.size) as DevSize;
          const sz = DEV_SIZES[z];
          if (!confirm(`¿Pedir una pieza ${sz.name.toLowerCase()} de ${DEV_AREAS[a].name.toLowerCase()} por ${sz.cost} M? Llega en ${sz.delay} rondas.`)) return;
          if (orderPart(d, a, z, s.round, s.seed, ctx.pubK, ctx.realK, aeroK, motorK)) {
            guardar();
            useSeason(s);
            renderPanel();
          }
        };
      });
    }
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
