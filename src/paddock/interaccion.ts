// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// Interacción del recinto 3D del paddock (Bloque 3): rótulos flotantes encima de cada edificio/puerta
// con avisos en vivo, tocar para ir andando hasta la puerta (o doble toque para abrir al instante),
// transición corta con difuminado al abrir una sala y aviso al tocar un garaje rival.
import * as THREE from "three";
import { esc } from "../ui/common";
import { reducedMotion } from "../ui/visual";
import type { SalaId } from "../ui/salas/comun";
import type { Encuentro } from "../sim/encuentros";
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
  encuentros?: Encuentro[];
  obtenerAvisos?: () => Partial<Record<SalaId, AvisoSala3D>>;
  obtenerPosEncuentro?: (encId: string) => Punto2D | null;
  onIrA: (destino: Punto2D) => void;
  onAbrirPuerta: (puerta: PuertaMundo) => void;
  onAbrirEncuentro?: (enc: Encuentro) => void;
  onAsomarseGaraje?: (equipoId: string, equipoNombre: string) => void;
  /** J6: al llegar al rincón discreto, abrir la reunión de mercado. */
  onAbrirReunion?: () => void;
  onAviso?: (texto: string) => void;
}

export interface ControlInteraccion {
  actualizar(camara: THREE.Camera, avatarPos: Punto2D, ancho: number, alto: number): void;
  refrescarAvisos(): void;
  alCerrarSala(): void;
  fijarPuertas(puertas: PuertaMundo[]): void;
  fijarEncuentros(encuentros: Encuentro[]): void;
  probarToqueEnSuelo(punto: Punto2D, avatarPos: Punto2D): boolean;
  dispose(): void;
}

const DIST_ABRIR = 2.6;
const DIST_CERCA = 3.8;
const DOBLE_TOQUE_MS = 420;

export function crearInteraccionPaddock(opts: OpcionesInteraccion): ControlInteraccion {
  const { capaRotulos, capaEscena } = opts;
  let puertas = opts.puertas;
  let encuentros: Encuentro[] = opts.encuentros ?? [];
  let puertaObjetivo: PuertaMundo | null = null;
  let encuentroObjetivo: Encuentro | null = null;
  let bloqueadaHasta = 0;
  let transicionTimer: number | null = null;
  const ultimoToque = new Map<string, number>();

  const chips = new Map<string, HTMLButtonElement>();
  const burbujas = new Map<string, HTMLButtonElement>();
  const v3 = new THREE.Vector3();

  const dispararApertura = (puerta: PuertaMundo) => {
    if (puerta.reunion) {
      puertaObjetivo = null;
      if (performance.now() < bloqueadaHasta) return;
      bloqueadaHasta = performance.now() + 900;
      opts.onAbrirReunion?.();
      return;
    }
    if (!puerta.sala) {
      if (puerta.esRival && puerta.equipoId && opts.onAsomarseGaraje) {
        puertaObjetivo = null;
        opts.onAsomarseGaraje(puerta.equipoId, puerta.equipoNombre ?? puerta.etiqueta);
        return;
      }
      opts.onAviso?.(puerta.equipoNombre ? `Garaje de ${puerta.equipoNombre} · Solo acceso a tu equipo` : puerta.etiqueta);
      return;
    }
    if (performance.now() < bloqueadaHasta) return;
    bloqueadaHasta = performance.now() + 900;
    puertaObjetivo = null;
    encuentroObjetivo = null;

    // Transición corta: leve acercamiento/difuminado del 3D antes de abrir la hoja de sala (instantánea con reducedMotion)
    if (transicionTimer !== null) {
      window.clearTimeout(transicionTimer);
      transicionTimer = null;
    }
    if (reducedMotion()) {
      opts.onAbrirPuerta(puerta);
      return;
    }
    capaEscena.classList.add("pdk-blur");
    transicionTimer = window.setTimeout(() => {
      transicionTimer = null;
      opts.onAbrirPuerta(puerta);
    }, 180);
  };

  const dispararEncuentro = (enc: Encuentro) => {
    if (!opts.onAbrirEncuentro) return;
    if (performance.now() < bloqueadaHasta) return;
    bloqueadaHasta = performance.now() + 500;
    encuentroObjetivo = null;
    puertaObjetivo = null;
    opts.onAbrirEncuentro(enc);
  };

  const reconstruirBurbujas = () => {
    for (const el of burbujas.values()) el.remove();
    burbujas.clear();
    for (const enc of encuentros) {
      if (enc.resuelto !== undefined) continue;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `pdk-bubble${enc.obligatorio ? " urg" : ""}`;
      btn.dataset.encId = enc.id;
      const ap = enc.quien.split(" ").slice(1).join(" ") || enc.quien;
      btn.innerHTML = `<span class="ico">${enc.icono}</span><span class="nm">${esc(ap)}</span>`;
      btn.onclick = (ev) => {
        ev.stopPropagation();
        const ahora = performance.now();
        const prev = ultimoToque.get(`enc:${enc.id}`) ?? 0;
        ultimoToque.set(`enc:${enc.id}`, ahora);
        const pos = opts.obtenerPosEncuentro?.(enc.id);
        if (!pos || ahora - prev < DOBLE_TOQUE_MS) {
          dispararEncuentro(enc);
          return;
        }
        encuentroObjetivo = enc;
        puertaObjetivo = null;
        opts.onIrA(pos);
      };
      capaRotulos.appendChild(btn);
      burbujas.set(enc.id, btn);
    }
  };

  const reconstruirChips = () => {
    capaRotulos.innerHTML = "";
    chips.clear();
    burbujas.clear();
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

        if (p.reunion) {
          if (ahora - prev < DOBLE_TOQUE_MS) {
            dispararApertura(p);
            return;
          }
          puertaObjetivo = p;
          encuentroObjetivo = null;
          opts.onIrA(p.umbral);
          return;
        }
        if (!p.sala) {
          if (p.esRival && p.equipoId && opts.onAsomarseGaraje) {
            if (ahora - prev < DOBLE_TOQUE_MS) {
              opts.onAsomarseGaraje(p.equipoId, p.equipoNombre ?? p.etiqueta);
              return;
            }
            puertaObjetivo = p;
            encuentroObjetivo = null;
            opts.onIrA(p.umbral);
            return;
          }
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
        encuentroObjetivo = null;
        opts.onIrA(p.umbral);
      };

      capaRotulos.appendChild(btn);
      chips.set(p.id, btn);
    }
    reconstruirBurbujas();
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

    fijarEncuentros(nuevos) {
      encuentros = nuevos;
      reconstruirBurbujas();
    },

    alCerrarSala() {
      capaEscena.classList.remove("pdk-blur");
      bloqueadaHasta = performance.now() + 350;
      puertaObjetivo = null;
      encuentroObjetivo = null;
    },

    probarToqueEnSuelo(punto, avatarPos) {
      // Comprobar si el usuario tocó muy cerca de una puerta o de su umbral
      for (const p of puertas) {
        const dPos = Math.hypot(punto.x - p.pos.x, punto.z - p.pos.z);
        const dUmb = Math.hypot(punto.x - p.umbral.x, punto.z - p.umbral.z);
        if (dPos < 2.8 || dUmb < 2.2) {
          if (p.reunion) {
            const dAv = Math.hypot(avatarPos.x - p.umbral.x, avatarPos.z - p.umbral.z);
            if (dAv <= DIST_CERCA) dispararApertura(p);
            else { puertaObjetivo = p; encuentroObjetivo = null; opts.onIrA(p.umbral); }
            return true;
          }
          if (!p.sala) {
            if (p.esRival && p.equipoId && opts.onAsomarseGaraje) {
              const dAv = Math.hypot(avatarPos.x - p.umbral.x, avatarPos.z - p.umbral.z);
              if (dAv <= DIST_CERCA) opts.onAsomarseGaraje(p.equipoId, p.equipoNombre ?? p.etiqueta);
              else { puertaObjetivo = p; encuentroObjetivo = null; opts.onIrA(p.umbral); }
              return true;
            }
            opts.onAviso?.(`Garaje de ${p.equipoNombre ?? p.etiqueta} · Solo acceso a tu equipo`);
            opts.onIrA(p.umbral);
            return true;
          }
          const dAv = Math.hypot(avatarPos.x - p.umbral.x, avatarPos.z - p.umbral.z);
          if (dAv <= DIST_CERCA) {
            dispararApertura(p);
          } else {
            puertaObjetivo = p;
            encuentroObjetivo = null;
            opts.onIrA(p.umbral);
          }
          return true;
        }
      }
      // Si toca otro punto del suelo, cancelamos el objetivo previo
      puertaObjetivo = null;
      encuentroObjetivo = null;
      return false;
    },

    actualizar(camara, avatarPos, ancho, alto) {
      // 1. Comprobar llegada del avatar a la puerta o encuentro objetivo
      if (puertaObjetivo && performance.now() >= bloqueadaHasta) {
        const d = Math.hypot(avatarPos.x - puertaObjetivo.umbral.x, avatarPos.z - puertaObjetivo.umbral.z);
        if (d <= DIST_ABRIR) {
          dispararApertura(puertaObjetivo);
        }
      }
      if (encuentroObjetivo && performance.now() >= bloqueadaHasta) {
        const posEnc = opts.obtenerPosEncuentro?.(encuentroObjetivo.id);
        if (posEnc) {
          const d = Math.hypot(avatarPos.x - posEnc.x, avatarPos.z - posEnc.z);
          if (d <= DIST_ABRIR + 0.6) {
            dispararEncuentro(encuentroObjetivo);
          }
        }
      }

      // 2. Proyectar rótulos 3D de puertas a coordenadas de pantalla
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

        if (p.rotulo) v3.set(p.rotulo.x, p.rotulo.y, p.rotulo.z);
        else v3.set(p.pos.x, p.alturaRotulo, p.pos.z);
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

      // 3. Proyectar burbujas estilo Los Sims encima de personajes con encuentros pendientes
      for (const enc of encuentros) {
        const btn = burbujas.get(enc.id);
        if (!btn) continue;
        const pos = opts.obtenerPosEncuentro?.(enc.id);
        if (!pos) {
          btn.style.display = "none";
          continue;
        }
        v3.set(pos.x, 2.35, pos.z);
        v3.project(camara);
        if (v3.z < -1 || v3.z > 1) {
          btn.style.display = "none";
          continue;
        }
        const sx = (v3.x * 0.5 + 0.5) * ancho;
        const sy = (-v3.y * 0.5 + 0.5) * alto;
        if (sx < -60 || sx > ancho + 60 || sy < 46 || sy > alto - 40) {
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
      burbujas.clear();
    },
  };
}
