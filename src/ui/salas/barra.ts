import type { SessionSnapshot } from "../../sim/snapshot";
import { CIRCUITS, TEAMS, DRIVERS, getTrack, calendarOf } from "../data";
import { esc, sheet } from "../common";
import { SeasonState, teamStandings } from "../../sim/season";
import { Weekend } from "../../sim/weekend";
import { SESSION_NAMES, SessionKind } from "../../sim/session";
import { devLeft } from "../../sim/development";
import { moralOf, moralLabel } from "../../sim/morale";
import { puPenalty } from "../../sim/powerunit";
import { yearOf } from "../nextSeason";
import { getActiveSlot, exportDue } from "../store";
import { questions } from "../vestuario";
import { weekendPkg } from "../tunel";
import { allTrofeos } from "../../sim/hitos";
import { seatAt, gpOf } from "../ritual";
import { necesitaReunion } from "../reunion";
import { Nav, SalaHandle, SalaId, SalaOpciones, USO_A_SALA, empezarFinDeSemana, lanzarConGuarda, ord, seasonTeam } from "./comun";
import * as garaje from "./garaje";
import * as oficina from "./oficina";
import * as hospitality from "./hospitality";
import * as prensa from "./prensa";
import * as tablon from "./tablon";
import * as direccion from "./direccion";
import * as salida from "./salida";
import { empezarFueraDeTemporada } from "../finTemporada";

export type HubModo = "temporada" | "finde";

export interface SalaResumen {
  id: SalaId;
  nombre: string;
  corto: string;
  icono: string;
  resumen: string;
  aviso?: string;
  urgente?: boolean;
  acento: string;
}

const SALAS: Record<SalaId, { abrir(nav: Nav, s: SeasonState, opts?: SalaOpciones): SalaHandle }> = {
  garaje,
  oficina,
  hospitality,
  prensa,
  tablon,
  direccion,
  salida,
};

/** Abre cualquiera de las 7 salas como hoja independiente. */
export function abrirSala(id: SalaId, nav: Nav, s: SeasonState, opts?: SalaOpciones): SalaHandle {
  return SALAS[id].abrir(nav, s, opts);
}

/** Abre la sala y sección correspondientes a un ancla `USO_*` de CONTRATO-RECURSOS.md. */
export function abrirUso(uso: string, nav: Nav, s: SeasonState, opts?: SalaOpciones): SalaHandle | null {
  const dest = USO_A_SALA[uso];
  if (!dest) return null;
  return abrirSala(dest.sala, nav, s, { ...opts, seccion: opts?.seccion ?? dest.seccion });
}

const SHORT_SESSION: Record<SessionKind, string> = {
  TEST: "Test",
  FP1: "Libres 1",
  FP2: "Libres 2",
  FP3: "Libres 3",
  SQ: "Cl. Sprint",
  SPRINT: "Sprint",
  Q: "Clasif.",
  RACE: "Carrera",
};

/** Calcula el resumen y los avisos en vivo de las 7 salas para las tarjetas 2D y la barra rápida. */
export function resumenSalas(
  s: SeasonState,
  modo: HubModo,
  pending: SessionSnapshot | null = null,
  backupDue?: boolean,
): Record<SalaId, SalaResumen> {
  const cal = calendarOf(s);
  const done = !s.gp && s.round >= cal.length;
  const st = s.weekend && !s.weekend.preseason ? s.weekend : null;
  const team = TEAMS.find((t) => t.id === s.playerTeam);
  const accentTeam = seasonTeam(s).color;
  const due = backupDue ?? (!s.gp && exportDue(getActiveSlot(), s.rounds.length));

  // Garaje
  let garResumen = "Sesiones, reglajes, neumáticos y motores";
  let garAviso: string | undefined;
  let garUrgente = false;
  if (st) {
    const wk = new Weekend(st, getTrack(st.circuitId), TEAMS, s.playerTeam);
    const next = wk.nextKind();
    const hasPuPen = st.pu && st.next === 0 && DRIVERS.filter((d) => d.team.id === s.playerTeam).some((d) => st.pu![d.id] && puPenalty(st.pu![d.id]) > 0);
    if (pending) {
      garResumen = `${SESSION_NAMES[pending.kind]} a medias · reglajes y neumáticos`;
      garAviso = "A medias";
      garUrgente = true;
    } else if (next) {
      garResumen = `Siguiente: ${SESSION_NAMES[next]}${wk.setupLocked() ? " · parque cerrado" : " · reglajes abiertos"}`;
      if (hasPuPen) { garAviso = "Sanción UP"; garUrgente = true; }
    } else {
      garResumen = "Fin de semana completado · resultados y datos";
    }
  } else if (done) {
    garResumen = "Temporada cerrada · garaje recogido";
  } else {
    const c = CIRCUITS[cal[s.round]];
    garResumen = `Próxima cita: ${c.gp.replace("Gran Premio de ", "GP de ")}${s.equipo && s.pu ? " · estado de UP" : ""}`;
  }

  // Oficina técnica
  let ofiResumen = "Desarrollo, túnel de viento y test";
  let ofiAviso: string | undefined;
  let ofiUrgente = false;
  if (s.gp) {
    ofiResumen = "Disponible en el modo temporada";
  } else {
    const prePending = !st && s.round === 0 && !s.rounds.length && !s.preseason?.done;
    const left = s.dev ? devLeft(s.dev) : 0;
    const pkg = st ? weekendPkg(s) : undefined;
    if (pkg) {
      if (pkg.medido === undefined && st && st.next === 0) {
        ofiResumen = `Paquete nuevo del periodo ${pkg.period + 1} · elige programa de libres`;
        ofiAviso = "Paquete";
      } else if (pkg.medido !== undefined && st && !new Weekend(st, getTrack(st.circuitId), TEAMS, s.playerTeam).setupLocked()) {
        ofiResumen = `Paquete medido en libres · decide si se monta`;
        ofiAviso = "Decidir";
        ofiUrgente = true;
      } else {
        ofiResumen = `Paquete del periodo ${pkg.period + 1} · quedan ${String(left).replace(".", ",")} M`;
      }
    } else if (prePending) {
      ofiResumen = `Test de Barcelona (8 h) listo · quedan ${String(left).replace(".", ",")} M`;
      ofiAviso = "Test 8 h";
    } else if (s.dev) {
      const building = s.dev.parts.filter((p) => p.ready > s.round).length;
      ofiResumen = `Quedan ${String(left).replace(".", ",")} M${building ? ` · ${building} en fábrica` : " · túnel ATR"}`;
    }
  }

  // Hospitality
  let hosResumen = "Pilotos, moral del vestuario y trofeos";
  let hosAviso: string | undefined;
  if (s.gp) {
    hosResumen = `${team?.nombre ?? ""} · alineación del gran premio`;
  } else if (done) {
    hosResumen = `Gala de fin de temporada ${yearOf(s)} y sala de trofeos`;
    hosAviso = "Gala";
  } else {
    const mine = DRIVERS.filter((d) => d.team.id === s.playerTeam);
    const moods = mine.map((d) => `${d.d.abrev} ${moralLabel(moralOf(s, d.d.nombre)).icon}`).join(" · ");
    const cups = allTrofeos(s, seatAt(s), gpOf).length;
    hosResumen = `${moods}${cups ? ` · ${cups} ${cups === 1 ? "podio" : "podios"}` : " · vestuario y fichajes"}`;
  }
  // antes de la carrera, la reunión de estrategia (PLAN-PADDOCK-GP.md, fase 1)
  const hosUrgente = !pending && necesitaReunion(s);
  if (hosUrgente) {
    hosResumen = "Reunión de estrategia antes de la carrera";
    hosAviso = "Reunión";
  }

  // Sala de prensa
  let preResumen = "Rueda de prensa, portadas y noticias";
  let preAviso: string | undefined;
  let preUrgente = false;
  if (st && !s.gp) {
    const wk = new Weekend(st, getTrack(st.circuitId), TEAMS, s.playerTeam);
    const next = wk.nextKind();
    if (next === "RACE" && !pending) {
      const qs = st.prensaQs ?? questions(s, st);
      const answered = Object.keys(st.prensa ?? {}).length;
      const leftQ = Math.max(0, qs.length - answered);
      if (leftQ > 0) {
        preResumen = `Rueda de prensa antes de la carrera (${leftQ} ${leftQ === 1 ? "pregunta" : "preguntas"})`;
        preAviso = `${leftQ} preg.`;
        preUrgente = true;
      } else {
        preResumen = "Rueda de prensa atendida · previa y portadas";
      }
    } else {
      preResumen = "Previa del gran premio y archivo de portadas";
    }
  } else if (s.gp) {
    preResumen = "Previa del circuito y claves estratégicas";
  } else {
    const editions = s.rounds.filter((r) => r.summary).length;
    preResumen = editions ? `${editions} ${editions === 1 ? "portada" : "portadas"} · noticias del paddock` : s.news?.length ? `${s.news.length} noticias del mercado` : "Portadas del lunes y noticias";
  }

  // Tablón y cronometraje
  let tabResumen = "Calendario, mundiales y rendimiento";
  if (s.gp) {
    const doneS = st ? Object.keys(st.results).length : 0;
    tabResumen = doneS ? `${doneS} ${doneS === 1 ? "sesión completada" : "sesiones completadas"}` : "Resultados de las sesiones";
  } else if (s.rounds.length) {
    const ts = teamStandings(s, TEAMS);
    const pos = ts.findIndex((x) => x.team.id === s.playerTeam) + 1;
    tabResumen = `${ord(pos)} constructores (${ts[pos - 1]?.points ?? 0} pts) · ${s.rounds.length}/${cal.length} GP`;
  } else {
    tabResumen = `Calendario de ${cal.length} GP · mundiales y gráfica`;
  }

  // Dirección de carrera
  const pens = direccion.sancionesPendientes(s);
  const myPens = pens.filter((p) => p.mine);
  let dirResumen = "Parrilla y comisarios sin sanciones";
  let dirAviso: string | undefined;
  let dirUrgente = false;
  if (myPens.length) {
    dirResumen = `${myPens.map((p) => `${p.nombre.split(" ").slice(-1)[0]} +${p.places}`).join(" · ")} en parrilla`;
    dirAviso = "Sanción";
    dirUrgente = true;
  } else if (pens.length) {
    dirResumen = `${pens.length} ${pens.length === 1 ? "sanción" : "sanciones"} de parrilla en otros equipos`;
    dirAviso = `${pens.length} sanc.`;
  } else if (st && (st.results.Q?.length || st.results.SQ?.length)) {
    dirResumen = "Parrilla de salida confirmada · sin sanciones";
  } else if ((s.swaps?.length ?? 0) > 0) {
    dirResumen = `${s.swaps!.length} ${s.swaps!.length === 1 ? "cambio" : "cambios"} de asiento esta temporada`;
  }

  // Salida y ajustes
  let salResumen = "Inicio, exportar partida y ajustes";
  let salAviso: string | undefined;
  let salUrgente = false;
  if (done) {
    salResumen = `Empezar temporada ${yearOf(s) + 1}, exportar o inicio`;
    salAviso = `${yearOf(s) + 1}`;
    salUrgente = true;
  } else if (due) {
    salResumen = "Conviene exportar una copia de seguridad · ajustes";
    salAviso = "Exportar";
  } else if (modo === "finde" && !s.gp) {
    salResumen = "Volver a temporada, inicio, copia y ajustes";
  }

  return {
    garaje: { id: "garaje", nombre: "Garaje", corto: "Garaje", icono: "🔧", resumen: garResumen, aviso: garAviso, urgente: garUrgente, acento: accentTeam },
    oficina: { id: "oficina", nombre: "Oficina técnica", corto: "Oficina", icono: "📐", resumen: ofiResumen, aviso: ofiAviso, urgente: ofiUrgente, acento: "#3a8be8" },
    hospitality: { id: "hospitality", nombre: "Hospitality", corto: "Hospitality", icono: "🥂", resumen: hosResumen, aviso: hosAviso, urgente: hosUrgente, acento: accentTeam },
    prensa: { id: "prensa", nombre: "Sala de prensa", corto: "Prensa", icono: "🎙️", resumen: preResumen, aviso: preAviso, urgente: preUrgente, acento: "#b25cff" },
    tablon: { id: "tablon", nombre: "Tablón", corto: "Tablón", icono: "📊", resumen: tabResumen, acento: "#33e05f" },
    direccion: { id: "direccion", nombre: "Dirección de carrera", corto: "Dirección", icono: "🏁", resumen: dirResumen, aviso: dirAviso, urgente: dirUrgente, acento: "#e3261c" },
    salida: { id: "salida", nombre: "Salida y ajustes", corto: "Salida", icono: "🚪", resumen: salResumen, aviso: salAviso, urgente: salUrgente, acento: "#8a909a" },
  };
}

/** Orden de las tarjetas en el respaldo 2D según la pantalla y el modo. */
export function ordenSalas2D(s: SeasonState, modo: HubModo): SalaId[] {
  if (s.gp) return ["garaje", "prensa", "direccion", "tablon", "hospitality", "salida"];
  if (modo === "finde") return ["garaje", "oficina", "prensa", "direccion", "hospitality", "tablon", "salida"];
  return ["garaje", "oficina", "hospitality", "prensa", "tablon", "direccion", "salida"];
}

/** HTML de la cuadrícula de tarjetas 2D (una por sala). */
export function tarjetasSalasHtml(s: SeasonState, modo: HubModo, pending: SessionSnapshot | null = null): string {
  const res = resumenSalas(s, modo, pending);
  const ids = ordenSalas2D(s, modo);
  const oddLast = ids.length % 2 === 1 ? ids[ids.length - 1] : null;
  return `<div class="salas-wrap">
    <div class="salas-hd"><span class="t">${modo === "finde" ? "Paddock del circuito" : "Paddock · Salas"}</span><span class="small dim">Toca una sala</span></div>
    <div class="salas-grid">${ids.map((id) => {
      const r = res[id];
      const cls = `salacard${r.aviso ? " alert" : ""}${id === oddLast ? " wide" : ""}`;
      return `<button class="${cls}" data-sala="${id}" style="--sc-accent:${r.acento}">
        <div class="sc-top"><span class="sc-ico">${r.icono}</span><span class="sc-name">${esc(r.nombre)}</span>${r.aviso ? `<span class="sc-badge${r.urgente ? " red" : ""}">${esc(r.aviso)}</span>` : ""}</div>
        <div class="sc-sub">${esc(r.resumen)}</div>
      </button>`;
    }).join("")}</div>
  </div>`;
}

export function wireTarjetasSalas(
  root: ParentNode,
  nav: Nav,
  s: SeasonState,
  pending: SessionSnapshot | null,
  onChange: () => void,
) {
  root.querySelectorAll<HTMLElement>("[data-sala]").forEach((b) => (b.onclick = () => {
    abrirSala(b.dataset.sala as SalaId, nav, s, { pending, onChange });
  }));
}

/** Texto y acción del botón principal de la barra rápida fija abajo. */
function ctaInfo(s: SeasonState, modo: HubModo, pending: SessionSnapshot | null): { icono: string; texto: string; kind: "gp" | "nextyear" | "resume" | "session" | "back" } {
  const cal = calendarOf(s);
  const done = !s.gp && s.round >= cal.length;
  if (modo === "temporada") {
    if (done) return { icono: "🏆", texto: `Temp. ${yearOf(s) + 1}`, kind: "nextyear" };
    const resumed = !!(s.weekend && s.weekend.round === s.round + 1 && s.weekend.next > 0);
    return { icono: "🏁", texto: resumed ? "Seguir GP" : "Ir al GP", kind: "gp" };
  }
  const st = s.weekend;
  if (pending) return { icono: "▶", texto: "Reanudar", kind: "resume" };
  if (st) {
    const wk = new Weekend(st, getTrack(st.circuitId), TEAMS, s.playerTeam);
    const next = wk.nextKind();
    if (next) return { icono: "▶", texto: SHORT_SESSION[next], kind: "session" };
  }
  return { icono: "🏁", texto: s.gp ? "Inicio" : "Temporada", kind: "back" };
}

/** HTML de la barra rápida fija abajo: CTA principal, Garaje, Oficina, Prensa, Tablón y «⋯». */
export function barraRapidaHtml(s: SeasonState, modo: HubModo, pending: SessionSnapshot | null = null): string {
  const res = resumenSalas(s, modo, pending);
  const cta = ctaInfo(s, modo, pending);
  const dot = (r: SalaResumen) => (r.aviso ? `<i class="qdot${r.urgente ? " red" : ""}" aria-hidden="true"></i>` : "");
  const moreUrg = !!(res.hospitality.urgente || res.direccion.urgente || res.salida.urgente);
  const moreAny = !!(res.hospitality.aviso || res.direccion.aviso || res.salida.aviso);
  const qbtn = (id: SalaId) => {
    const r = res[id];
    return `<button data-qsala="${id}" aria-label="${esc(r.nombre)}"><span class="qi">${r.icono}</span><span class="ql">${esc(r.corto)}</span>${dot(r)}</button>`;
  };
  return `<nav class="qbar" aria-label="Barra rápida del paddock">
    <button class="red qcta" data-qcta="${cta.kind}"><span class="qi">${cta.icono}</span><span class="ql">${esc(cta.texto)}</span></button>
    ${qbtn("garaje")}
    ${qbtn("oficina")}
    ${qbtn("prensa")}
    ${qbtn("tablon")}
    <button data-qmore aria-label="Más salas"><span class="qi">⋯</span><span class="ql">Más</span>${moreAny ? `<i class="qdot${moreUrg ? " red" : ""}" aria-hidden="true"></i>` : ""}</button>
  </nav>`;
}

export function wireBarraRapida(
  root: ParentNode,
  nav: Nav,
  s: SeasonState,
  modo: HubModo,
  pending: SessionSnapshot | null,
  onChange: () => void,
) {
  const ctaBtn = root.querySelector<HTMLButtonElement>("[data-qcta]");
  if (ctaBtn) {
    ctaBtn.onclick = () => {
      const k = ctaBtn.dataset.qcta;
      if (k === "gp") empezarFinDeSemana(nav, s);
      else if (k === "nextyear") empezarFueraDeTemporada(nav, s);
      else if (k === "resume" && pending) nav.session(pending.kind, pending);
      else if (k === "session" && s.weekend) {
        const wk = new Weekend(s.weekend, getTrack(s.weekend.circuitId), TEAMS, s.playerTeam);
        const next = wk.nextKind();
        if (next) lanzarConGuarda(() => nav.session(next));
      } else if (k === "back") {
        if (s.gp) nav.home(); else nav.season();
      }
    };
  }
  root.querySelectorAll<HTMLElement>("[data-qsala]").forEach((b) => (b.onclick = () => {
    abrirSala(b.dataset.qsala as SalaId, nav, s, { pending, onChange });
  }));
  const more = root.querySelector<HTMLButtonElement>("[data-qmore]");
  if (more) {
    more.onclick = () => {
      const res = resumenSalas(s, modo, pending);
      const extras: SalaId[] = ["hospitality", "direccion", "salida"];
      const { el, close } = sheet(`<div class="row"><b class="up grow">Más salas</b><button data-close>Cerrar</button></div>
        <div class="menulist" style="margin-top:8px">
          ${extras.map((id) => {
            const r = res[id];
            return `<button class="qmore-btn" data-msala="${id}"><b>${r.icono} ${esc(r.nombre)}${r.aviso ? `<span class="qmore-badge${r.urgente ? " red" : ""}">${esc(r.aviso)}</span>` : ""}</b><span>${esc(r.resumen)}</span></button>`;
          }).join("")}
        </div>`);
      el.querySelectorAll<HTMLElement>("[data-msala]").forEach((b) => (b.onclick = () => {
        const id = b.dataset.msala as SalaId;
        close();
        abrirSala(id, nav, s, { pending, onChange });
      }));
    };
  }
}
