// Contenedor HTML y cabecera compartida para escenas de diálogo (rueda de prensa, zona mixta y debrief).
import { esc } from "./common";

export interface ActorEscena {
  nombre: string;
  corto: string;
  papel: string;
  tag: string;
  icono: string;
}

export function escenaShellHtml(
  prefix: string,
  titulo: string,
  subtitulo: string,
  salirTexto: string,
  salirTitle: string,
): string {
  return `
  <div class="pdk-screen reu-screen">
    <div class="pdk-stage reu-stage" id="${prefix}-stage"><div class="pdk-fade on" id="${prefix}-fade"></div></div>
    <div class="reu-cast" id="${prefix}-cast" hidden></div>
    <div class="pdk-top">
      <button type="button" id="${prefix}-skip" title="${esc(salirTitle)}">${esc(salirTexto)}</button>
      <div class="pdk-title"><span class="pdk-title-main">${esc(titulo)}</span><span class="pdk-title-sub">${esc(subtitulo)}</span></div>
    </div>
    <div class="pdk-dlg-wrap" id="${prefix}-dlg" hidden></div>
  </div>`;
}

export function actorCabeceraHtml(actor: ActorEscena | undefined, titulo?: string, sub?: string): string {
  return `<div class="pdk-dlg-hd"><div>${actor ? `<span class="pdk-dlg-tag ${actor.tag}">${esc(actor.papel)}</span>` : ""}<div class="pdk-dlg-title">${esc(titulo ?? actor?.nombre ?? "")}</div>${sub ? `<div class="pdk-dlg-sub">${esc(sub)}</div>` : ""}</div></div>`;
}
