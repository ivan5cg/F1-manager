// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto)
// P3 · Bocadillos de lo que dice la gente al pasar a tu lado (a pie, en el exterior). Una persona cada vez, con
// pausas: el más cercano delante de ti que no habló hace poco. El texto lo elige frases.ts.
import * as THREE from "three";
import type { Punto2D } from "./navegacion";

export interface CandidatoComentario {
  id: number;
  pos: Punto2D;
  /** Altura de la cabeza sobre el suelo (m). */
  alto: number;
  frase: () => string | null;
}

export interface Comentarios {
  /** `activo`: a pie, en el exterior y sin diálogo abierto. */
  actualizar(t: number, camara: THREE.Camera, avatar: Punto2D, yawAvatar: number, cerca: CandidatoComentario[], activo: boolean): void;
  dispose(): void;
}

const ENFRIAR_PERSONA = 28;
const ENTRE_FRASES = 3.2;
const DURA = 3.4;

export function crearComentarios(contenedor: HTMLElement): Comentarios {
  const el = document.createElement("div");
  el.className = "pdk-bocadillo";
  el.hidden = true;
  el.setAttribute("aria-live", "polite");
  contenedor.appendChild(el);
  const ultimo = new Map<number, number>();
  let siguiente = 4;
  let actual: { id: number; hasta: number; obj: CandidatoComentario } | null = null;
  const v = new THREE.Vector3();

  const situar = (c: CandidatoComentario, camara: THREE.Camera) => {
    v.set(c.pos.x, c.alto + 0.35, c.pos.z).project(camara);
    if (v.z > 1 || v.x < -1.1 || v.x > 1.1 || v.y < -1.1 || v.y > 1.1) {
      el.style.opacity = "0";
      return;
    }
    const w = contenedor.clientWidth;
    const h = contenedor.clientHeight;
    el.style.opacity = "";
    el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, -100%)`;
  };

  return {
    actualizar(t, camara, avatar, yawAvatar, cerca, activo) {
      if (!activo) {
        el.hidden = true;
        actual = null;
        return;
      }
      if (actual) {
        if (t > actual.hasta) {
          el.hidden = true;
          actual = null;
          siguiente = t + ENTRE_FRASES;
        } else {
          // Sigue a quien habla (puede seguir andando)
          const c = cerca.find((x) => x.id === actual!.id) ?? actual.obj;
          situar(c, camara);
          return;
        }
      }
      if (t < siguiente) return;
      // El más cercano, a menos de 4,5 m y por delante del avatar (en un cono amplio)
      const fx = Math.sin(yawAvatar);
      const fz = Math.cos(yawAvatar);
      let mejor: CandidatoComentario | null = null;
      let mejorD = 4.5;
      for (const c of cerca) {
        const dx = c.pos.x - avatar.x;
        const dz = c.pos.z - avatar.z;
        const d = Math.hypot(dx, dz);
        if (d >= mejorD || d < 0.6) continue;
        if ((dx * fx + dz * fz) / d < -0.2) continue;
        if (t - (ultimo.get(c.id) ?? -1e9) < ENFRIAR_PERSONA) continue;
        mejor = c;
        mejorD = d;
      }
      if (!mejor) return;
      const frase = mejor.frase();
      ultimo.set(mejor.id, t);
      if (!frase) {
        siguiente = t + 1;
        return;
      }
      el.textContent = frase;
      el.hidden = false;
      actual = { id: mejor.id, hasta: t + DURA, obj: mejor };
      situar(mejor, camara);
    },
    dispose() {
      el.remove();
    },
  };
}
