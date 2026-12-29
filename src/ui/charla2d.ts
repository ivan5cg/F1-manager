// Una charla del paddock en las salas 2D: la misma que en el paddock 3D (src/paddock/prueba.ts), en una hoja. Se carga
// aparte porque arrastra los textos de los diálogos.
import { esc, sheet } from "./common";
import type { Encuentro, ResultadoEncuentro } from "../sim/encuentros";
import { clasePistaDialogo, resolverDialogo, textoResultadoDialogo } from "../paddock/dialogos";

/**
 * Abre la charla. Cerrar la hoja sin contestar la deja para luego. `usados`, las frases ya oídas; `resolver` aplica la
 * respuesta (-1, no pararse) y guarda, con las frases oídas al día.
 */
export function abrirCharla2d(enc: Encuentro, usados: string[], resolver: (opcion: number, usados: string[]) => ResultadoEncuentro): void {
  // (con una copia: si lo dejas para luego y vuelves, te dice lo mismo)
  const oidas = new Set(usados);
  const d = resolverDialogo(enc, oidas);
  const h = sheet(`<div class="pdk-dlg-enc" style="display:flex;flex-direction:column;gap:10px">
    <div class="pdk-dlg-hd">
      <div><div class="pdk-dlg-title">${esc(d.titulo)}</div><div class="pdk-dlg-sub">${esc(d.subtitulo)}</div></div>
      <button type="button" data-luego>Ahora no</button>
    </div>
    <div class="pdk-dlg-line">«${esc(d.linea)}»</div>
    <div class="pdk-dlg-opts">
      ${d.opciones.map((o, i) => `<button type="button" class="pdk-dlg-opt" data-opt="${i}"><span class="opt-txt">${esc(o.texto)}</span>${o.pista ? `<small class="pdk-pill ${clasePistaDialogo(o.pista)}">${esc(o.pista)}</small>` : ""}</button>`).join("")}
      <button type="button" class="pdk-dlg-opt ign" data-opt="-1">${esc(d.textoIgnorar)}</button>
    </div>
  </div>`);
  h.el.querySelector<HTMLButtonElement>("[data-luego]")!.onclick = h.close;
  h.el.querySelectorAll<HTMLButtonElement>("[data-opt]").forEach((b) => (b.onclick = () => {
    const res = resolver(Number(b.dataset.opt), [...oidas]);
    h.el.querySelector(".pdk-dlg-line")!.textContent = textoResultadoDialogo(enc, res);
    const ops = h.el.querySelector<HTMLElement>(".pdk-dlg-opts")!;
    ops.innerHTML = `<button type="button" class="red" data-fin>Seguir</button>`;
    h.el.querySelector<HTMLElement>("[data-luego]")!.hidden = true;
    ops.querySelector<HTMLButtonElement>("[data-fin]")!.onclick = h.close;
  }));
}
