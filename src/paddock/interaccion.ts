// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Interacción del recinto 3D del paddock (Bloque 3): rótulos flotantes encima de cada edificio/puerta
// con avisos en vivo, tocar para ir andando hasta la puerta (o doble toque para abrir al instante),
// transición corta con difuminado al abrir una sala y aviso al tocar un garaje rival.
import * as THREE from "three";
import { esc } from "../ui/common";
import type { SalaId } from "../ui/salas/comun";
import type { PuertaMundo } from "./mundo";
import type { Punto2D } from "./navegacion";

export interface AvisoSala3D {
  icono: string;
  titulo: string;
  aviso?: string;
  urgente?: boolean;
}

export interface OpcionesInteraccion {
  capaRotulos: HTMLElement;
  capaEscena: HTMLElement;
  puertas: PuertaMundo[];
  obtenerAvisos?: () => Partial<Record<SalaId, AvisoSala3D>>;
  onIrA: (destino: Punto2D) => void;
  onAbrirPuerta: (puerta: PuertaMundo) => void;
  onAviso?: (texto: string) => void;
}

export interface ControlInteraccion {
  actualizar(camara: THREE.Camera, avatarPos: Punto2D, ancho: number, alto: number): void;
  refrescarAvisos(): void;
  alCerrarSala(): void;
  fijarPuertas(puertas: PuertaMundo[]): void;
  probarToqueEnSuelo(punto: Punto2D, avatarPos: Punto2D): boolean;
  dispose(): void;
}

const DIST_ABRIR = 2.6;
const DIST_CERCA = 3.8;
const DOBLE_TOQUE_MS = 420;

export function crearInteraccionPaddock(opts: OpcionesInteraccion): ControlInteraccion {
  const { capaRotulos, capaEscena } = opts;
  let puertas = opts.puertas;
  let puertaObjetivo: PuertaMundo | null = null;
  let bloqueadaHasta = 0;
  let transicionTimer: number | null = null;
  const ultimoToque = new Map<string, number>();

  const chips = new Map<string, HTMLButtonElement>();
  const v3 = new THREE.Vector3();

  const dispararApertura = (puerta: PuertaMundo) => {
    if (!puerta.sala) {
      opts.onAviso?.(puerta.equipoNombre ? `Garaje de ${puerta.equipoNombre} · Solo acceso a tu equipo` : puerta.etiqueta);
      return;
    }
    if (performance.now() < bloqueadaHasta) return;
    bloqueadaHasta = performance.now() + 900;
    puertaObjetivo = null;

    // Transición corta: leve acercamiento/difuminado del 3D antes de abrir la hoja de sala
    capaEscena.classList.add("pdk-blur");
    if (transicionTimer !== null) window.clearTimeout(transicionTimer);
    transicionTimer = window.setTimeout(() => {
      transicionTimer = null;
      opts.onAbrirPuerta(puerta);
    }, 180);
  };

  const reconstruirChips = () => {
    capaRotulos.innerHTML = "";
    chips.clear();
    const avisos = opts.obtenerAvisos?.() ?? {};

    for (const p of puertas) {
      // Mostramos rótulo interactivo en las 7 salas + carteles discretos en garajes rivales
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = p.sala ? "pdk-pin" : "pdk-pin rival";
      btn.style.setProperty("--pin-col", p.color);
      btn.dataset.pinId = p.id;
      pintarContenidoChip(btn, p, p.sala ? avisos[p.sala] : undefined);

      btn.onclick = (ev) => {
        ev.stopPropagation();
        const ahora = performance.now();
        const prev = ultimoToque.get(p.id) ?? 0;
        ultimoToque.set(p.id, ahora);

        if (!p.sala) {
          opts.onAviso?.(`Garaje de ${p.equipoNombre ?? p.etiqueta} · Solo puedes entrar a tu garaje`);
          opts.onIrA(p.umbral);
          return;
        }
        // Doble toque: abre la sala directamente sin esperar a caminar
        if (ahora - prev < DOBLE_TOQUE_MS) {
          dispararApertura(p);
          return;
        }
        puertaObjetivo = p;
        opts.onIrA(p.umbral);
      };

      capaRotulos.appendChild(btn);
      chips.set(p.id, btn);
    }
  };

  const pintarContenidoChip = (btn: HTMLButtonElement, p: PuertaMundo, av?: AvisoSala3D) => {
    if (!p.sala) {
      btn.innerHTML = `<span class="dot"></span><span class="nm">${esc(p.etiqueta)}</span>`;
      return;
    }
    const ico = av?.icono ?? "📍";
    const titulo = p.etiqueta;
    const badge = av?.aviso
      ? `<span class="badge${av.urgente ? " urg" : ""}">${esc(av.aviso)}</span>`
      : "";
    btn.classList.toggle("urg", !!av?.urgente);
    btn.innerHTML = `<span class="ico">${ico}</span><span class="nm">${esc(titulo)}</span>${badge}`;
  };

  reconstruirChips();

  return {
    refrescarAvisos() {
      const avisos = opts.obtenerAvisos?.() ?? {};
      for (const p of puertas) {
        const btn = chips.get(p.id);
        if (btn) pintarContenidoChip(btn, p, p.sala ? avisos[p.sala] : undefined);
      }
    },

    fijarPuertas(nuevas) {
      puertas = nuevas;
      reconstruirChips();
    },

    alCerrarSala() {
      capaEscena.classList.remove("pdk-blur");
      bloqueadaHasta = performance.now() + 900;
      puertaObjetivo = null;
    },

    probarToqueEnSuelo(punto, avatarPos) {
      // Comprobar si el usuario tocó muy cerca de una puerta o de su umbral
      for (const p of puertas) {
        const dPos = Math.hypot(punto.x - p.pos.x, punto.z - p.pos.z);
        const dUmb = Math.hypot(punto.x - p.umbral.x, punto.z - p.umbral.z);
        if (dPos < 2.8 || dUmb < 2.2) {
          if (!p.sala) {
            opts.onAviso?.(`Garaje de ${p.equipoNombre ?? p.etiqueta} · Solo acceso a tu equipo`);
            opts.onIrA(p.umbral);
            return true;
          }
          const dAv = Math.hypot(avatarPos.x - p.umbral.x, avatarPos.z - p.umbral.z);
          if (dAv <= DIST_CERCA) {
            dispararApertura(p);
          } else {
            puertaObjetivo = p;
            opts.onIrA(p.umbral);
          }
          return true;
        }
      }
      // Si toca otro punto del suelo, cancelamos la puerta objetivo previa
      puertaObjetivo = null;
      return false;
    },

    actualizar(camara, avatarPos, ancho, alto) {
      // 1. Comprobar llegada del avatar a la puerta objetivo
      if (puertaObjetivo && performance.now() >= bloqueadaHasta) {
        const d = Math.hypot(avatarPos.x - puertaObjetivo.umbral.x, avatarPos.z - puertaObjetivo.umbral.z);
        if (d <= DIST_ABRIR) {
          dispararApertura(puertaObjetivo);
        }
      }

      // 2. Proyectar rótulos 3D a coordenadas de pantalla
      const camPos = camara.position;
      for (const p of puertas) {
        const btn = chips.get(p.id);
        if (!btn) continue;

        // Los garajes rivales solo muestran cartel cuando la cámara está a una distancia media (< 70 m)
        const distCam = Math.hypot(camPos.x - p.pos.x, camPos.z - p.pos.z);
        if (!p.sala && distCam > 70) {
          btn.style.display = "none";
          continue;
        }

        v3.set(p.pos.x, p.alturaRotulo, p.pos.z);
        v3.project(camara);
        if (v3.z < -1 || v3.z > 1) {
          btn.style.display = "none";
          continue;
        }

        const sx = (v3.x * 0.5 + 0.5) * ancho;
        const sy = (-v3.y * 0.5 + 0.5) * alto;
        if (sx < -80 || sx > ancho + 80 || sy < 46 || sy > alto - 40) {
          btn.style.display = "none";
          continue;
        }

        btn.style.display = "";
        btn.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      }
    },

    dispose() {
      if (transicionTimer !== null) window.clearTimeout(transicionTimer);
      capaEscena.classList.remove("pdk-blur");
      capaRotulos.innerHTML = "";
      chips.clear();
    },
  };
}
