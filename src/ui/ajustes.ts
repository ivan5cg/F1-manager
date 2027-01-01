// Ajustes unificados del juego: accesibles desde el hub, el paddock y la sesión.
// Los cambios se guardan al instante y notifican a `onChange` para refrescar la pantalla activa (p. ej. Paddock 3D/2D).
import { loadPrefs, savePrefs, type Prefs, type PausePrefs } from "./store";
import { sheet, esc } from "./common";
import { resumenEntrada, tiemposPaddock } from "./tiemposCarga";

const PAUSA_LABELS: { k: keyof PausePrefs; label: string }[] = [
  { k: "control", label: "Dirección de carrera (SC, banderas)" },
  { k: "partes", label: "Clasificación (fin/inicio de parte)" },
  { k: "estratega", label: "Recomendación de parada" },
  { k: "radio", label: "Radio de pilotos (gomas, lluvia)" },
  { k: "garaje", label: "Piloto sin programa en libres" },
];

export function abrirAjustes(onChange?: () => void) {
  let p: Prefs = loadPrefs();
  const { el, close } = sheet(`<div class="sala-hd row"><div class="grow"><b class="up">⚙️ Ajustes</b></div><button type="button" data-close>Cerrar</button></div><div class="bd" id="aj-body"></div>`);
  const body = el.querySelector<HTMLElement>("#aj-body")!;
  el.querySelector<HTMLButtonElement>("[data-close]")!.onclick = close;

  const commit = (fn: (draft: Prefs) => void) => {
    p = loadPrefs();
    fn(p);
    savePrefs(p);
    onChange?.();
    render();
  };

  const toggle = (id: string, label: string, sub: string, on: boolean) => `
    <label class="row" style="padding:7px 0;border-bottom:1px solid rgba(255,255,255,.06);cursor:pointer;gap:10px">
      <div class="grow"><b class="small">${esc(label)}</b>${sub ? `<div class="small dim">${esc(sub)}</div>` : ""}</div>
      <input type="checkbox" data-aj="${id}" ${on ? "checked" : ""} />
    </label>`;

  const render = () => {
    const pdk = (p.paddock ?? "3d") === "3d";
    const tiempos = tiemposPaddock().map(resumenEntrada);
    body.innerHTML = `
      <div class="small dim" style="margin:2px 0 4px">Flujo y vista</div>
      ${toggle("paddock3d", "Paddock 3D", "Entorno 3D entre sesiones (desactívalo en móviles modestos)", pdk)}
      ${toggle("modoRapido", "Modo rápido de fin de semana", "Salta la reunión previa automática al ir a carrera", !!p.modoRapido)}
      ${toggle("mapa3d", "Mapa de sesión en 3D", "Al abrir libres, clasificación o carrera", p.mapa3d !== false)}
      ${toggle("ahorro3d", "Ahorro de batería (30 fps)", "Limita la tasa de refresco del mapa 3D", !!p.ahorro3d)}
      ${toggle("imagenTv", "Imagen de TV a bordo", "Las cámaras a bordo y de piloto, con el color y la lente de una retransmisión. Necesita calidad 2 o 3", p.imagenTv !== false)}
      ${toggle("hd3d", "Gráficos HD (experimental)", "Bosque, público y ciudad con más detalle en Spa, Mónaco, Monza y Spielberg. Gasta más batería", !!p.hd3d)}
      ${toggle("rendimiento3d", "Medidor de rendimiento 3D", "Muestra FPS, calidad y triángulos", !!p.rendimiento3d)}
      <button type="button" data-banco style="width:100%;margin:8px 0">Prueba de rendimiento 3D</button>
      ${tiempos.length ? `<div class="small dim" style="margin:10px 0 4px">Lo que ha tardado en abrirse el paddock (segundos)</div>
      ${tiempos.map(([t, d]) => `<div class="small" style="padding:5px 0;border-bottom:1px solid rgba(255,255,255,.06)"><b>${esc(t)}</b><div class="dim">${esc(d)}</div></div>`).join("")}
      <button type="button" data-copia-tiempos style="width:100%;margin:8px 0">Copiar estos tiempos</button>` : ""}
      <div class="small dim" style="margin:10px 0 4px">Retransmisión y ayudas</div>
      ${toggle("lobato", "Comentarios de Antonio Lobato", "", p.lobato !== false)}
      ${toggle("experta", "Análisis técnico (Toni Cuquerella)", "", p.experta !== false)}
      ${toggle("rotulos", "Rótulos tácticos sobre el mapa 3D", "Sectores, récords, batallas y radios", p.rotulos !== false)}
      ${toggle("pelea", "Pelea automática", "Tus pilotos suben motor y ritmo en plena lucha", p.pelea !== false)}
      ${toggle("autoTv", "Realización automática (cámara Tele)", "", p.autoTv !== false)}
      ${toggle("haptica", "Vibración háptica", "", p.haptica !== false)}
      <div class="small dim" style="margin:10px 0 4px">Pausas automáticas</div>
      ${PAUSA_LABELS.map(({ k, label }) => toggle(`pause:${k}`, label, "", !!p.pausas[k])).join("")}
      <div class="small dim" style="margin:10px 0 4px">Velocidad por defecto</div>
      <div class="row" style="gap:8px;margin-bottom:6px">
        <span class="small grow">Carrera</span>
        <div class="seg">${[1, 2, 4, 8].map((v) => `<button type="button" data-vel-r="${v}" class="${p.velCarrera === v ? "on" : ""}">×${v}</button>`).join("")}</div>
      </div>
      <div class="row" style="gap:8px;margin-bottom:6px">
        <span class="small grow">Libres / Clasi</span>
        <div class="seg">${[4, 8, 16, 64].map((v) => `<button type="button" data-vel-s="${v}" class="${p.velSesion === v ? "on" : ""}">×${v}</button>`).join("")}</div>
      </div>
    `;

    body.querySelector<HTMLButtonElement>("[data-banco]")!.onclick = () => { location.href = "banco.html"; };
    const copia = body.querySelector<HTMLButtonElement>("[data-copia-tiempos]");
    if (copia) copia.onclick = () => {
      const texto = tiempos.map((t) => t.join("\n")).join("\n\n");
      Promise.resolve().then(() => navigator.clipboard.writeText(texto))
        .then(() => { copia.textContent = "Copiado"; }, () => { copia.textContent = "No se ha podido copiar"; });
    };
    body.querySelectorAll<HTMLInputElement>("[data-aj]").forEach((chk) => {
      chk.onchange = () => {
        const k = chk.dataset.aj!;
        const v = chk.checked;
        commit((draft) => {
          if (k === "paddock3d") draft.paddock = v ? "3d" : "2d";
          else if (k === "modoRapido") draft.modoRapido = v;
          else if (k === "mapa3d") draft.mapa3d = v;
          else if (k === "ahorro3d") draft.ahorro3d = v;
          else if (k === "imagenTv") draft.imagenTv = v;
          else if (k === "hd3d") draft.hd3d = v;
          else if (k === "rendimiento3d") draft.rendimiento3d = v;
          else if (k === "lobato") draft.lobato = v;
          else if (k === "experta") draft.experta = v;
          else if (k === "rotulos") draft.rotulos = v;
          else if (k === "pelea") draft.pelea = v;
          else if (k === "autoTv") draft.autoTv = v;
          else if (k === "haptica") draft.haptica = v;
          else if (k.startsWith("pause:")) {
            const pk = k.slice(6) as keyof PausePrefs;
            draft.pausas = { ...draft.pausas, [pk]: v };
          }
        });
      };
    });
    body.querySelectorAll<HTMLButtonElement>("[data-vel-r]").forEach((b) => (b.onclick = () => commit((d) => { d.velCarrera = Number(b.dataset.velR); })));
    body.querySelectorAll<HTMLButtonElement>("[data-vel-s]").forEach((b) => (b.onclick = () => commit((d) => { d.velSesion = Number(b.dataset.velS); })));
  };

  render();
}
