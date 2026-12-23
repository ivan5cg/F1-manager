import { calendarOf } from "../data";
import { esc, haptic, HAPTIC } from "../common";
import type { SeasonState } from "../../sim/season";
import { yearOf } from "../nextSeason";
import { getActiveSlot, exportDue, loadPrefs, savePrefs, aplicaTema, TEMAS, type PausePrefs, type Tema } from "../store";
import { EXPERTA } from "../experta";
import { Nav, SalaHandle, SalaOpciones, abrirSalaHoja, exportarPartida } from "./comun";
import { empezarFueraDeTemporada } from "../finTemporada";
import { usaReconstruidos } from "../map3d/reconstruidos";

const PAUSE_ITEMS: [keyof PausePrefs, string, string][] = [
  ["control", "Dirección de carrera", "Coche de seguridad, VSC, banderas rojas y relanzadas."],
  ["estratega", "Consejos del estratega", "Cuando recomienda parar esta vuelta."],
  ["radio", "Radio de tus pilotos", "Neumáticos que se acaban, pista que se moja o se seca."],
  ["partes", "Partes de la clasificación", "Final y principio de cada parte (Q1, Q2, Q3)."],
  ["garaje", "Piloto sin programa", "En libres y clasificación, cuando uno que llevas tú vuelve al garaje sin nada programado."],
];

// ------------------------------------------------------------ sala: salida del paddock
export function abrir(nav: Nav, s: SeasonState, opts: SalaOpciones = {}): SalaHandle {
  const inWeekend = !!(s.weekend && !s.weekend.preseason);
  const cal = calendarOf(s);
  const done = !s.gp && s.round >= cal.length;

  const render = () => {
    const prefs = loadPrefs();
    const slot = getActiveSlot();
    const due = !s.gp && exportDue(slot, s.rounds.length);
    const hasVoice = typeof speechSynthesis !== "undefined" && speechSynthesis.getVoices().some((v) => /^es\b/i.test(v.lang));
    const lastExp = prefs.ultimaExportacion
      ? new Date(prefs.ultimaExportacion).toLocaleDateString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
      : null;

    return `
      <div class="sala-sec" data-sec="salida">
        <div class="panel"><div class="hd"><span class="t">Salida del paddock</span></div><div class="bd">
          <div class="menulist">
            ${done ? `<button class="red" id="s-nextyear"><b>Empezar la temporada ${yearOf(s) + 1}</b><span>Gala, renovaciones, mercado de fichajes y desarrollo de invierno</span></button>` : ""}
            ${inWeekend && !s.gp ? `<button id="s-season"><b>Volver a la temporada</b><span>Salir del circuito a la pantalla de temporada ${yearOf(s)}</span></button>` : ""}
            <button id="s-home"><b>Ir al inicio</b><span>Cambiar de partida, empezar una nueva, gran premio suelto o escenarios</span></button>
          </div>
        </div></div>
      </div>
      ${!s.gp ? `<div class="sala-sec" data-sec="guardar">
        <div class="panel"><div class="hd"><span class="t">Guardar y exportar</span>${due ? `<span class="small yellow">Recomendado</span>` : ""}</div><div class="bd">
          <div class="small ${due ? "yellow" : "dim"}" style="margin-bottom:8px">${due
            ? `Llevas ${s.rounds.length} carreras sin copia de seguridad. Como el juego no está instalado, el navegador podría borrar la partida: expórtala a un archivo.`
            : lastExp ? `La partida se guarda sola en este navegador. Última copia exportada: ${esc(lastExp)}.` : "La partida se guarda sola en este navegador. Expórtala a un archivo si quieres copia de seguridad o llevarla a otro dispositivo."}</div>
          <button id="s-export" style="width:100%">Exportar partida ${slot} a un archivo</button>
        </div></div>
      </div>` : ""}
      <div class="sala-sec" data-sec="ajustes">
        <div class="panel"><div class="hd"><span class="t">Ajustes</span></div><div class="bd">
          <h2>La sesión se para sola con…</h2>
          ${PAUSE_ITEMS.map(([k, n, d]) => `<label class="optrow"><input type="checkbox" data-p="${k}" ${prefs.pausas[k] ? "checked" : ""}><span><b>${n}</b><br><span class="small dim">${d}</span></span></label>`).join("")}
          <div class="row" style="gap:4px;margin:8px 0"><button id="s-pall" class="grow">Todas</button><button id="s-pnone" class="grow">Ninguna</button></div>
          <h2>Retransmisión y carrera</h2>
          <label class="optrow"><input type="checkbox" id="s-plob" ${prefs.lobato !== false ? "checked" : ""}><span><b>Comentarios de Antonio Lobato</b><br><span class="small dim">Comenta adelantamientos, banderas, paradas, la pole y cómo va la carrera.</span></span></label>
          <label class="optrow"><input type="checkbox" id="s-pexp" ${prefs.experta !== false ? "checked" : ""}><span><b>Comentarios del experto técnico</b><br><span class="small dim">${EXPERTA} explica la estrategia: undercuts, paradas con coche de seguridad, gomas y lluvia.</span></span></label>
          <label class="optrow"><input type="checkbox" id="s-ppel" ${prefs.pelea !== false ? "checked" : ""}><span><b>Atacar solo en la pelea</b><br><span class="small dim">Con uno a menos de 0,7 s, tus pilotos suben motor y ritmo automáticamente si sobra gasolina.</span></span></label>
          <label class="optrow"><input type="checkbox" id="s-prot" ${prefs.rotulos !== false ? "checked" : ""}><span><b>Rótulos de tele en 3D</b><br><span class="small dim">Sectores, récord del circuito, batallas, neumáticos y radio en el mapa 3D.</span></span></label>
          <h2>Sonido y vibración</h2>
          <label class="optrow"><input type="checkbox" id="s-psnd" ${prefs.sonido.sonido ? "checked" : ""}><span><b>Sonido</b><br><span class="small dim">Motores, público, lluvia, viento, paradas, semáforos y choques.</span></span></label>
          <label class="optrow"><input type="checkbox" id="s-pvoz" ${prefs.sonido.voz ? "checked" : ""}><span><b>Voz en la radio</b><br><span class="small dim">Mensajes clave en voz alta con la voz en español del dispositivo.${hasVoice ? "" : ' <span class="yellow">Sin voz en español detectada.</span>'}</span></span></label>
          <label class="optrow"><input type="checkbox" id="s-pvozl" ${prefs.sonido.vozLobato ? "checked" : ""}><span><b>Voz de Lobato</b><br><span class="small dim">Sus comentarios en voz alta, con otra voz.</span></span></label>
          ${([["volumen", "Volumen general"], ["motores", "Motores"], ["ambiente", "Ambiente"], ["radio", "Radio"]] as const).map(([k, n]) => `<label class="optrow volrow"><span class="grow">${n}</span><input type="range" min="0" max="100" step="5" data-vol="${k}" value="${Math.round(prefs.sonido[k] * 100)}" aria-label="${n}"></label>`).join("")}
          <label class="optrow"><input type="checkbox" id="s-phap" ${prefs.haptica !== false ? "checked" : ""}><span><b>Vibración háptica</b><br><span class="small dim">Toque suave en Android con los semáforos, coche de seguridad y controles clave.</span></span></label>
          <h2>Apariencia</h2>
          <div class="optrow" style="display:block"><b>Tema</b><br><span class="small dim">Grafismo de tele: rótulos inclinados y con brillo, como la retransmisión. Limpio: tarjetas planas y redondeadas, más fácil de leer en el móvil.</span>
            <div class="row qsel" style="gap:4px;margin-top:6px">${TEMAS.map(([v, n]) => `<button class="grow${(prefs.tema ?? "grafito") === v ? " on" : ""}" data-tema="${v}">${n}</button>`).join("")}</div>
          </div>
          <h2>Paddock y gráficos 3D</h2>
          <div class="optrow" style="display:block"><b>Paddock 3D o salas 2D</b><br><span class="small dim">En Paddock 3D recorres el recinto y los interiores con tu jefe de equipo; en Salas 2D ves las tarjetas en pantalla plana. Sin WebGL2 se usan siempre las salas 2D.</span>
            <div class="row qsel" style="gap:4px;margin-top:6px">${([["3d", "Paddock 3D"], ["2d", "Salas 2D"]] as const).map(([v, n]) => `<button class="grow${(prefs.paddock ?? "3d") === v ? " on" : ""}" data-pdkmodo="${v}">${n}</button>`).join("")}</div>
          </div>
          <div class="optrow" style="display:block"><b>Cámara del paddock</b><br><span class="small dim">Primera persona: joystick para andar y arrastrar para mirar. También se cambia dentro del paddock con el botón de la vista.</span>
            <div class="row qsel" style="gap:4px;margin-top:6px">${([["primera", "Primera persona"], ["tercera", "Tercera persona"], ["arriba", "Desde arriba"]] as const).map(([v, n]) => `<button class="grow${(prefs.camaraPaddock ?? "primera") === v ? " on" : ""}" data-pdkcam="${v}">${n}</button>`).join("")}</div>
          </div>
          <label class="optrow volrow"><span class="grow">Sensibilidad al mirar (paddock)</span><input type="range" min="50" max="200" step="10" id="s-pdksens" value="${Math.round((prefs.sensibilidadPaddock ?? 1) * 100)}" aria-label="Sensibilidad al mirar en el paddock"></label>
          <label class="optrow"><input type="checkbox" id="s-pm3d" ${prefs.mapa3d ? "checked" : ""}><span><b>Abrir las sesiones en mapa 3D</b><br><span class="small dim">Se puede cambiar también dentro de cada sesión.</span></span></label>
          <label class="optrow"><input type="checkbox" id="s-pperf" ${prefs.rendimiento3d ? "checked" : ""}><span><b>Mostrar rendimiento del 3D</b><br><span class="small dim">Fotogramas por segundo, calidad, resolución y triángulos en una esquina. En el paddock, con el botón FPS de arriba.</span></span></label>
          <label class="optrow"><input type="checkbox" id="s-pahorro" ${prefs.ahorro3d ? "checked" : ""}><span><b>Ahorro de batería (30 fps)</b><br><span class="small dim">Limita el 3D a 30 fotogramas por segundo para gastar menos batería.</span></span></label>
          <label class="optrow"><input type="checkbox" id="s-prec" ${prefs.reconstruidos !== false ? "checked" : ""}><span><b>Circuitos detallados</b><br><span class="small dim">Spa, Baréin, Interlagos, Silverstone, Suzuka, Red Bull Ring, Monza, Hungaroring y Austin, dibujados sobre su foto aérea. Quítalo si ahí el mapa va a tirones.</span></span></label>
          <div class="optrow" style="display:block"><b>Calidad del 3D</b><br><span class="small dim">Automática: empieza alta y baja sola si el dispositivo no llega. 0: básica · 1: sombras · 2: resplandor · 3: oclusión ambiental.</span>
            <div class="row qsel" style="gap:4px;margin-top:6px">${[["auto", "Auto"], ["0", "0"], ["1", "1"], ["2", "2"], ["3", "3"]].map(([v, n]) => `<button class="grow${(prefs.calidad3d === undefined ? "auto" : String(prefs.calidad3d)) === v ? " on" : ""}" data-q="${v}">${n}</button>`).join("")}</div>
          </div>
        </div></div>
      </div>`;
  };

  const wire = (root: HTMLElement, redraw: () => void, close: () => void) => {
    const ny = root.querySelector<HTMLButtonElement>("#s-nextyear");
    if (ny) ny.onclick = () => { close(); empezarFueraDeTemporada(nav, s); };
    const sea = root.querySelector<HTMLButtonElement>("#s-season");
    if (sea) sea.onclick = () => { close(); nav.season(); };
    const home = root.querySelector<HTMLButtonElement>("#s-home");
    if (home) home.onclick = () => { close(); nav.home(); };
    const exp = root.querySelector<HTMLButtonElement>("#s-export");
    if (exp) exp.onclick = () => { exportarPartida(getActiveSlot()); redraw(); };

    const prefs = loadPrefs();
    const boxes = root.querySelectorAll<HTMLInputElement>("[data-p]");
    boxes.forEach((b) => (b.onchange = () => { prefs.pausas[b.dataset.p as keyof PausePrefs] = b.checked; savePrefs(prefs); }));
    const all = (v: boolean) => { boxes.forEach((b) => { b.checked = v; prefs.pausas[b.dataset.p as keyof PausePrefs] = v; }); savePrefs(prefs); };
    const pall = root.querySelector<HTMLButtonElement>("#s-pall");
    const pnone = root.querySelector<HTMLButtonElement>("#s-pnone");
    if (pall) pall.onclick = () => all(true);
    if (pnone) pnone.onclick = () => all(false);

    const bind = (sel: string, fn: (checked: boolean) => void) => {
      const el = root.querySelector<HTMLInputElement>(sel);
      if (el) el.onchange = () => { fn(el.checked); savePrefs(prefs); };
    };
    bind("#s-plob", (v) => { prefs.lobato = v; });
    bind("#s-pexp", (v) => { prefs.experta = v; });
    bind("#s-ppel", (v) => { prefs.pelea = v; });
    bind("#s-prot", (v) => { prefs.rotulos = v; });
    bind("#s-psnd", (v) => { prefs.sonido.sonido = v; });
    bind("#s-pvoz", (v) => { prefs.sonido.voz = v; });
    bind("#s-pvozl", (v) => { prefs.sonido.vozLobato = v; });
    bind("#s-phap", (v) => { prefs.haptica = v; if (v) haptic(HAPTIC.tap); });
    bind("#s-pm3d", (v) => { prefs.mapa3d = v; });
    bind("#s-pperf", (v) => { prefs.rendimiento3d = v; });
    bind("#s-pahorro", (v) => { prefs.ahorro3d = v; });
    bind("#s-prec", (v) => { prefs.reconstruidos = v; usaReconstruidos(v); });

    root.querySelectorAll<HTMLInputElement>("[data-vol]").forEach((r) => (r.oninput = () => {
      prefs.sonido[r.dataset.vol as "volumen" | "motores" | "ambiente" | "radio"] = Number(r.value) / 100;
      savePrefs(prefs);
    }));
    const tb = root.querySelectorAll<HTMLButtonElement>("button[data-tema]");
    tb.forEach((b) => (b.onclick = () => {
      prefs.tema = b.dataset.tema as Tema;
      savePrefs(prefs);
      aplicaTema(prefs.tema);
      tb.forEach((x) => x.classList.toggle("on", x === b));
    }));
    const pb = root.querySelectorAll<HTMLButtonElement>("[data-pdkmodo]");
    pb.forEach((b) => (b.onclick = () => {
      prefs.paddock = b.dataset.pdkmodo === "2d" ? "2d" : "3d";
      savePrefs(prefs);
      pb.forEach((x) => x.classList.toggle("on", x === b));
    }));
    const pcam = root.querySelectorAll<HTMLButtonElement>("[data-pdkcam]");
    pcam.forEach((b) => (b.onclick = () => {
      const v = b.dataset.pdkcam;
      prefs.camaraPaddock = v === "tercera" || v === "arriba" ? v : "primera";
      savePrefs(prefs);
      pcam.forEach((x) => x.classList.toggle("on", x === b));
    }));
    const sens = root.querySelector<HTMLInputElement>("#s-pdksens");
    if (sens) sens.oninput = () => {
      prefs.sensibilidadPaddock = Number(sens.value) / 100;
      savePrefs(prefs);
    };
    const qb = root.querySelectorAll<HTMLButtonElement>("[data-q]");
    qb.forEach((b) => (b.onclick = () => {
      prefs.calidad3d = b.dataset.q === "auto" ? undefined : Number(b.dataset.q);
      savePrefs(prefs);
      qb.forEach((x) => x.classList.toggle("on", x === b));
    }));
  };

  return abrirSalaHoja("Salida y ajustes", "🚪", render, wire, {
    seccion: opts.seccion,
    onChange: opts.onChange,
    subtitulo: "Inicio, copia de seguridad y preferencias",
  });
}
