import { TEAMS, DRIVERS, calendarOf, circuitOf, person, whoAt } from "../data";
import { esc, fmtDate, flagHtml } from "../common";
import { isClassified, SeasonState, driverStandings, teamStandings } from "../../sim/season";
import { SESSION_NAMES, type SessionKind } from "../../sim/sessionMeta";
import { historyPanel, yearOf } from "../temporadaMeta";
import { helmetSvg, circuitSvg, reducedMotion, teamCrest } from "../visual";
import { perfPanel, drawPerfChart, perfSeries } from "../rendimiento";
import { Nav, SalaHandle, SalaOpciones, abrirSalaHoja, resultsSheet, roundSheet } from "./comun";

/**
 * Mundial ronda a ronda: puntos acumulados de los cinco primeros y de tus pilotos (línea gruesa),
 * cada uno con el color de su equipo y su abreviatura al final. Se dibuja de izquierda a derecha.
 */
function drawChampChart(cv: HTMLCanvasElement, s: SeasonState, cal: string[]) {
  const n = s.rounds.length;
  const per: Map<number, number>[] = [new Map()];
  for (let r = 1; r <= n; r++) per.push(new Map(driverStandings({ ...s, rounds: s.rounds.slice(0, r) }, DRIVERS.length).map((x) => [x.id, x.points])));
  const final = driverStandings(s, DRIVERS.length);
  const ids = [...new Set([...final.slice(0, 5).map((x) => x.id), ...final.filter((x) => x.id < 1000 && DRIVERS[x.id].team.id === s.playerTeam).map((x) => x.id)])];
  const dpr = window.devicePixelRatio || 1;
  const W = cv.clientWidth || 360, H = 200;
  cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + "px";
  const g = cv.getContext("2d")!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const L = 30, R = 46, T = 12, B = 24;
  const max = Math.max(10, ...ids.map((id) => per[n].get(id) ?? 0));
  const X = (r: number) => L + ((W - L - R) * r) / Math.max(1, cal.length);
  const Y = (p: number) => T + (H - T - B) * (1 - p / max);
  const FONT = (w: number, px: number) => `${w} ${px}px "Titillium Web", sans-serif`;
  const seenTeam = new Set<string>();
  const series = ids.map((id) => {
    const d = person(id);
    const dash = seenTeam.has(d.team.id);
    seenTeam.add(d.team.id);
    return { id, d, mine: d.team.id === s.playerTeam, dash, pts: per.map((m) => m.get(id) ?? 0) };
  });
  const frame = (k: number) => {
    g.clearRect(0, 0, W, H);
    g.strokeStyle = "rgba(255,255,255,.08)"; g.lineWidth = 1; g.fillStyle = "#8e95a0"; g.font = FONT(600, 10);
    const step = max > 150 ? 50 : max > 60 ? 25 : 10;
    for (let p = 0; p <= max; p += step) { g.beginPath(); g.moveTo(L, Y(p) + 0.5); g.lineTo(W - R, Y(p) + 0.5); g.stroke(); g.textAlign = "right"; g.fillText(String(p), L - 5, Y(p) + 3); }
    g.textAlign = "center";
    for (let r = 1; r <= cal.length; r++) g.fillText(String(r), X(r), H - 8);
    g.save();
    g.beginPath(); g.rect(0, 0, L + (W - L - R) * k * (n / Math.max(1, cal.length)) + 2, H); g.clip();
    for (const sr of [...series].sort((a, b) => Number(a.mine) - Number(b.mine))) {
      g.strokeStyle = sr.d.team.color; g.lineWidth = sr.mine ? 3.2 : 1.8; g.globalAlpha = sr.mine ? 1 : 0.85;
      g.setLineDash(sr.dash ? [5, 3] : []);
      g.beginPath();
      sr.pts.forEach((p, r) => (r ? g.lineTo(X(r), Y(p)) : g.moveTo(X(r), Y(p))));
      g.stroke();
    }
    g.restore();
    g.globalAlpha = 1; g.setLineDash([]);
    if (k >= 1) {
      const labels = series.map((sr) => ({ sr, y: Y(sr.pts[n]) })).sort((a, b) => a.y - b.y);
      for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < 11) labels[i].y = labels[i - 1].y + 11;
      g.textAlign = "left"; g.font = FONT(900, 10.5);
      for (const { sr, y } of labels) {
        g.fillStyle = sr.d.team.color; g.beginPath(); g.arc(X(n), Y(sr.pts[n]), sr.mine ? 3.5 : 2.5, 0, 7); g.fill();
        g.fillStyle = sr.mine ? "#ffd84a" : "#e6e8ec"; g.fillText(sr.d.d.abrev, X(n) + 6, y + 3.5);
      }
    }
  };
  if (reducedMotion()) return frame(1);
  const t0 = performance.now();
  const tick = (now: number) => { if (!cv.isConnected) return; const k = Math.min(1, (now - t0) / 1100); frame(k); if (k < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}

// ------------------------------------------------------------ sala: tablón y pantallas de cronometraje
export function abrir(_nav: Nav, s: SeasonState, opts: SalaOpciones = {}): SalaHandle {
  let perfCache: ReturnType<typeof perfSeries> | undefined;
  const render = () => {
    if (s.gp && !s.copa) {
      const st = s.weekend;
      const entries = st ? (Object.keys(st.results) as SessionKind[]).filter((k) => st.results[k]?.length) : [];
      return `
        <div class="sala-sec" data-sec="pantalla_crono">
          <div class="panel"><div class="hd"><span class="t">Sesiones disputadas</span></div><div class="bd" style="padding:0">
            ${entries.length
              ? entries.map((k) => `<div class="list-item"><b class="up grow">${SESSION_NAMES[k]}</b><button data-gpres="${k}">Ver</button></div>`).join("")
              : `<div class="sala-empty">Todavía no se ha completado ninguna sesión de este gran premio.</div>`}
          </div></div>
        </div>
        <div class="sala-sec" data-sec="tablon">
          <div class="panel"><div class="hd"><span class="t">Tablón</span></div><div class="bd small dim">El calendario, los mundiales de pilotos y constructores y el historial son de la temporada y del campeonato a medida.</div></div>
        </div>`;
    }

    const cal = calendarOf(s);
    const ds = driverStandings(s, DRIVERS.length);
    const ts = teamStandings(s, TEAMS);
    const prevPos = new Map(driverStandings({ ...s, rounds: s.rounds.slice(0, -1) }, DRIVERS.length).map((x, i) => [x.id, i]));
    perfCache = s.copa ? undefined : perfSeries(s);

    return `
      <div class="sala-sec" data-sec="tablon">
        <div class="panel"><div class="hd"><span class="t">${s.copa ? esc(s.copa.nombre) : `Calendario ${yearOf(s)}`}</span><span class="small dim">${s.rounds.length}/${cal.length}</span></div><div class="bd" style="padding:0">
          <div class="calstrip" id="calstrip">${cal.map((id, i) => {
            const c = circuitOf(s, id);
            const r = s.rounds.find((x) => x.round === i + 1);
            const win = r?.race?.find(isClassified);
            const best = r?.race ? r.race.map((row, k) => ({ row, k })).filter(({ row }) => DRIVERS[row.id].team.id === s.playerTeam && isClassified(row)).map(({ k }) => k + 1) : [];
            const b = best[0];
            const badge = !r ? "" : b ? `<span class="cbadge ${b <= 3 ? "pod" : b <= (r?.raceTable?.length ?? 10) ? "pts" : ""}">P${b}</span>` : `<span class="cbadge out">—</span>`;
            const cls = r ? " done" : i === s.round ? " next" : "";
            return `<div class="calcard${cls}"${r ? ` data-round="${i + 1}"` : ""}>
              <div class="cc-top"><span class="cc-n">${i + 1}</span>${flagHtml(c.bandera)}${c.formato === "sprint" ? '<span class="cc-spr">Sprint</span>' : ""}</div>
              <div class="cc-sil">${circuitSvg(c, 104, 60, r ? "#8a909a" : i === s.round ? "#ffffff" : "#c9ccd2", 2.2)}</div>
              <b class="cc-gp">${esc(c.gp.replace("Gran Premio de ", ""))}</b>
              <span class="cc-date">${fmtDate(c.fecha)}</span>
              <div class="cc-res">${r ? `${win ? `🏁 ${esc(whoAt(s, i, win.id).d.abrev)}` : ""}${badge}` : i === s.round ? `<span class="cc-next">Siguiente</span>` : ""}</div>
            </div>`;
          }).join("")}</div>
        </div></div>
      </div>
      <div class="sala-sec" data-sec="pantalla_crono">
        ${perfCache ? perfPanel(s, perfCache) : ""}
        <div class="panel"><div class="hd"><span class="t">${s.copa ? "Pilotos" : "Mundial de pilotos"}</span></div><div class="bd" style="padding:0">
          ${s.rounds.length ? `<canvas class="champchart" id="champchart"></canvas><div class="small dim" style="padding:0 10px 6px">Puntos acumulados ronda a ronda: los cinco primeros y tus pilotos (línea gruesa).</div>` : ""}
          <table class="tv">${ds.map((x, i) => {
            const d = person(x.id);
            const was = prevPos.get(x.id);
            const mv = s.rounds.length > 1 && was !== undefined ? was - i : 0;
            return `<tr class="${d.team.id === s.playerTeam ? "me" : ""}"><td class="mono"><span class="pos">${i + 1}</span></td><td class="hcell">${helmetSvg(d.team.color, d.d.numero, d.d.abrev, 24, d.d.nombre)}${esc(d.d.nombre)}${mv ? ` <span class="${mv > 0 ? "green" : "redt"} small">${mv > 0 ? "▲" : "▼"}${Math.abs(mv)}</span>` : ""}</td><td class="dim small">${esc(d.team.nombre)}</td><td class="mono" style="text-align:right"><b>${x.points}</b></td></tr>`;
          }).join("")}</table>
        </div></div>
        <div class="panel"><div class="hd"><span class="t">${s.copa ? "Constructores" : "Mundial de constructores"}</span></div><div class="bd cbars">
          ${ts.map((x, i) => `<div class="cbar${x.team.id === s.playerTeam ? " me" : ""}"><span class="pos">${i + 1}</span><span class="cn">${x.team.id === s.playerTeam && s.equipo ? teamCrest(s.equipo, 13) + " " : ""}${esc(x.team.nombre)}</span><span class="cb"><i style="--w:${ts[0].points ? Math.max(1.5, (100 * x.points) / ts[0].points) : 1.5}%;background:${x.team.color};animation-delay:${i * 45}ms"></i></span><b class="mono">${x.points}</b></div>`).join("")}
        </div></div>
      </div>
      ${historyPanel(s)}`;
  };

  const wire = (root: HTMLElement) => {
    if (s.gp && !s.copa) {
      const st = s.weekend;
      if (!st) return;
      root.querySelectorAll<HTMLElement>("[data-gpres]").forEach((b) => (b.onclick = () => {
        const kind = b.dataset.gpres as SessionKind;
        if (st.results[kind]) resultsSheet(kind, st.results[kind]!, s.playerTeam, st.scoring?.[kind], st.summaries?.[kind]);
      }));
      return;
    }
    const cal = calendarOf(s);
    const strip = root.querySelector<HTMLElement>("#calstrip");
    const nextCard = strip?.querySelector<HTMLElement>(".calcard.next");
    if (strip && nextCard) requestAnimationFrame(() => { strip.scrollLeft = Math.max(0, nextCard.offsetLeft - 12); });
    const cc = root.querySelector<HTMLCanvasElement>("#champchart");
    if (cc) requestAnimationFrame(() => { if (cc.isConnected) drawChampChart(cc, s, cal); });
    const pc = root.querySelector<HTMLCanvasElement>("#perfchart");
    if (pc) requestAnimationFrame(() => { if (pc.isConnected) drawPerfChart(pc, s, perfCache); });
    root.querySelectorAll<HTMLElement>("[data-round]").forEach((el) => (el.onclick = () => {
      const r = s.rounds.find((x) => x.round === Number(el.dataset.round));
      if (r) roundSheet(r, s.playerTeam, (s.hitos ?? []).filter((h) => h.year === yearOf(s)));
    }));
  };

  return abrirSalaHoja("Tablón y cronometraje", "📊", render, wire, {
    seccion: opts.seccion,
    onChange: opts.onChange,
    onClose: opts.onClose,
    subtitulo: s.copa ? "Calendario y clasificación del campeonato" : s.gp ? "Tiempos del gran premio" : "Calendario, mundiales y rendimiento",
  });
}
