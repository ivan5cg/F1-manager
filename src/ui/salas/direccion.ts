import { TEAMS, DRIVERS, GRID_CHANGES, getTrack } from "../data";
import { esc } from "../common";
import type { SeasonState } from "../../sim/season";
import { Weekend } from "../../sim/weekend";
import { puPenalty, puPenaltyDetails, PU_ELEM_SHORT } from "../../sim/powerunit";
import { swapsPanel } from "../temporadaMeta";
import { helmetSvg } from "../visual";
import { Nav, SalaHandle, SalaOpciones, abrirSalaHoja } from "./comun";

interface PendingPen {
  nombre: string;
  teamColor: string;
  mine: boolean;
  places: number;
  why: string;
  pitLane?: boolean;
}

/** Recoge todas las sanciones pendientes de parrilla (arrastradas, unidad de potencia y pit-lane). */
export function sancionesPendientes(s: SeasonState): PendingPen[] {
  const out: PendingPen[] = [];
  const st = s.weekend && !s.weekend.preseason ? s.weekend : null;
  if (st) {
    for (const [idStr, pls] of Object.entries(st.pitLaneStart ?? {})) {
      const d = DRIVERS[Number(idStr)];
      if (!d) continue;
      out.push({ nombre: d.d.nombre, teamColor: d.team.color, mine: d.team.id === s.playerTeam, places: 0, why: pls.why, pitLane: true });
    }
    for (const [idStr, g] of Object.entries(st.gridPens ?? {})) {
      const d = DRIVERS[Number(idStr)];
      if (!d) continue;
      out.push({ nombre: d.d.nombre, teamColor: d.team.color, mine: d.team.id === s.playerTeam, places: g.places, why: `${g.why} (carrera anterior)` });
    }
    if (st.pu) {
      for (const d of DRIVERS) {
        const p = st.pu[d.id];
        const pen = p ? puPenalty(p) : 0;
        if (pen > 0) {
          const det = p.elements ? puPenaltyDetails(p).map((x) => `${PU_ELEM_SHORT[x.key]} +${x.places}`).join(", ") : "";
          out.push({ nombre: d.d.nombre, teamColor: d.team.color, mine: d.team.id === s.playerTeam, places: pen, why: det ? `unidad de potencia (${det})` : "unidad de potencia fuera del cupo" });
        }
      }
    }
  } else {
    for (const g of s.gridPens ?? []) {
      const d = DRIVERS.find((x) => x.d.nombre === g.nombre);
      out.push({ nombre: g.nombre, teamColor: d?.team.color ?? "#888", mine: d?.team.id === s.playerTeam, places: g.places, why: g.why });
    }
  }
  return out;
}

// ------------------------------------------------------------ sala: dirección de carrera
export function abrir(_nav: Nav, s: SeasonState, opts: SalaOpciones = {}): SalaHandle {
  const st = s.weekend && !s.weekend.preseason ? s.weekend : null;

  const render = () => {
    const pens = sancionesPendientes(s);
    const pensHtml = `<div class="panel"><div class="hd"><span class="t">⚖️ Sanciones pendientes</span></div><div class="bd small">
      ${pens.length
        ? pens.map((p) => `<div style="margin:3px 0"><span class="teamdot" style="background:${p.teamColor}"></span><b class="${p.mine ? "yellow" : ""}">${esc(p.nombre)}</b>: ${p.pitLane ? `<span class="redt">salida desde Pit Lane</span>` : `<span class="redt">+${p.places} puestos</span> en la parrilla`} <span class="dim">(${esc(p.why)})</span></div>`).join("")
        : `<div class="dim">Sin sanciones de parrilla pendientes para la próxima carrera.</div>`}
    </div></div>`;

    let startingGridHtml = "";
    if (st) {
      const wk = new Weekend(st, getTrack(st.circuitId), TEAMS, s.playerTeam);
      const hasRaceGrid = !!st.results.Q?.length;
      const hasSprintGrid = !hasRaceGrid && !!st.results.SQ?.length;
      if (hasRaceGrid || hasSprintGrid) {
        const kind = hasRaceGrid ? "RACE" : "SPRINT";
        const order = wk.grid(kind);
        const penMap = kind === "RACE" ? wk.penalties() : {};
        startingGridHtml = `<div class="panel"><div class="hd"><span class="t">Parrilla de salida · ${kind === "RACE" ? "Carrera" : "Sprint"}</span></div><div class="bd" style="padding:0">
          <table class="tv">${order.map((id, i) => {
            const d = DRIVERS[id];
            const pen = penMap[id] ?? 0;
            const pit = !!st.pitLaneStart?.[id];
            return `<tr class="${d.team.id === s.playerTeam ? "me" : ""}"><td class="mono"><span class="pos">${pit ? "PIT" : i + 1}</span></td><td class="hcell">${helmetSvg(d.team.color, d.d.numero, d.d.abrev, 22, d.d.nombre)}${esc(d.d.nombre)}</td><td class="dim small">${esc(d.team.nombre)}</td><td class="mono small" style="text-align:right">${pit ? `<span class="redt">PIT</span>` : pen ? `<span class="redt">+${pen} p.</span>` : ""}</td></tr>`;
          }).join("")}</table>
        </div></div>`;
      }
    }

    const customChangesHtml = s.equipo && GRID_CHANGES.length
      ? `<div class="panel"><div class="hd"><span class="t">La parrilla tras tus fichajes</span></div><div class="bd small">${GRID_CHANGES.map((c) => `${esc(c.team)}: ${c.what === "piloto" ? `${esc(c.in)} por ${esc(c.out)}` : `interino por ${esc(c.out)}`}`).join("<br>")}</div></div>`
      : "";

    const lineupHtml = `<div class="panel"><div class="hd"><span class="t">Alineaciones actuales</span></div><div class="bd" style="padding:0">
      ${TEAMS.map((t) => `<div class="list-item"${t.id === s.playerTeam ? ` style="background:rgba(255,216,74,.08)"` : ""}>
        <span class="teamdot" style="background:${t.color};height:28px"></span>
        <div class="grow" style="min-width:0"><b class="up${t.id === s.playerTeam ? " yellow" : ""}">${esc(t.nombre)}</b> <span class="small dim">· ${esc(t.motor)}</span><br><span class="small">${t.pilotos.map((p) => `#${p.numero} ${esc(p.nombre)}`).join(" · ")}</span></div>
      </div>`).join("")}
    </div></div>`;

    return `
      <div class="sala-sec" data-sec="mesa_comisarios">${pensHtml}</div>
      <div class="sala-sec" data-sec="parrilla">
        ${startingGridHtml}
        ${customChangesHtml}
        ${swapsPanel(s)}
        ${lineupHtml}
      </div>`;
  };

  return abrirSalaHoja("Dirección de carrera", "🏁", render, () => {}, {
    seccion: opts.seccion,
    onChange: opts.onChange,
    onClose: opts.onClose,
    subtitulo: "Comisarios, sanciones y parrilla",
  });
}
