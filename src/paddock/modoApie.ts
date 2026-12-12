// Bloque 9 · Modo «a pie» opcional al estilo GTA: joystick virtual (móvil/tableta en horizontal)
// + soporte de teclado WASD/flechas y cámara en tercera persona detrás del avatar.
// Respeta la navegación (rejilla A* exterior y malla NAV interior) y MURO_frente en interiores.
import type { Punto2D } from "./navegacion";

export interface VectorEntrada {
  /** -1 (izquierda) .. +1 (derecha) */
  x: number;
  /** -1 (atrás) .. +1 (adelante) */
  y: number;
  /** 0 .. 1 */
  magnitud: number;
}

export interface ControlJoystick {
  leer(): VectorEntrada;
  fijarVisible(on: boolean): void;
  estaVisible(): boolean;
  dispose(): void;
}

/**
 * Convierte la entrada del joystick (x = derecha, y = adelante) en un vector de dirección en el plano XZ
 * relativo al ángulo azimutal de la cámara (la cámara está en +sin(az), +cos(az) mirando hacia -sin(az), -cos(az)).
 */
export function calcularDireccionMundo(
  entrada: VectorEntrada,
  camAzimut: number,
): { vx: number; vz: number; magnitud: number } {
  if (entrada.magnitud < 0.05) return { vx: 0, vz: 0, magnitud: 0 };
  const cos = Math.cos(camAzimut);
  const sin = Math.sin(camAzimut);
  const vx = entrada.x * cos - entrada.y * sin;
  const vz = -entrada.x * sin - entrada.y * cos;
  return { vx, vz, magnitud: Math.min(1, entrada.magnitud) };
}

export interface LimitesCamaraInterior {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Calcula la posición y el punto de mira de la cámara tercera persona (estilo GTA) detrás del avatar.
 * En interiores usa una distancia más compacta, respeta las paredes laterales y trasera (-Z) para no
 * quedar detrás de ellas, y deja libre +Z donde `MURO_frente` se oculta automáticamente.
 */
export function calcularCamaraAPie(
  avatar: Punto2D,
  camAzimut: number,
  inclinacion: number,
  enInterior: boolean,
  limitesInterior?: LimitesCamaraInterior,
): { pos: [number, number, number]; mira: [number, number, number] } {
  const dist = enInterior ? 3.8 : 5.4;
  const pitch = Math.max(0.16, Math.min(0.68, inclinacion));
  const horiz = dist * Math.cos(pitch);
  const alt = 1.35 + dist * Math.sin(pitch);

  let cx = avatar.x + horiz * Math.sin(camAzimut);
  let cz = avatar.z + horiz * Math.cos(camAzimut);

  if (enInterior && limitesInterior) {
    const margen = 0.55;
    cx = Math.max(limitesInterior.minX + margen, Math.min(limitesInterior.maxX - margen, cx));
    cz = Math.max(limitesInterior.minZ + margen, cz);
  }

  // Mirar ligeramente por delante del avatar a la altura de los hombros
  const mx = avatar.x - Math.sin(camAzimut) * 1.1;
  const mz = avatar.z - Math.cos(camAzimut) * 1.1;
  return {
    pos: [cx, alt, cz],
    mira: [mx, 1.48, mz],
  };
}

// ------------------------------------------------------------------ J2 · Primera persona

/** Vista del paddock: primera persona (por defecto), tercera persona detrás del avatar o desde arriba. */
export type VistaPaddock = "primera" | "tercera" | "arriba";

/** Altura de los ojos (m) y adelanto respecto al centro del avatar, para ver el torso y los pies al mirar abajo. */
export const OJOS_ALTURA = 1.64;
export const OJOS_ADELANTO = 0.14;
/** Límites del cabeceo en primera persona (rad): negativo, mirar abajo. */
export const PITCH_MIN = -1.3;
export const PITCH_MAX = 0.6;
/** Campo de visión vertical en primera persona (grados). En vertical se ve poco de lado: por eso es amplio. */
export const FOV_PRIMERA = 76;

/** Vector «adelante» en el suelo para un azimut de cámara (la cámara mira hacia -sin(az), -cos(az)). */
export function adelanteDe(camAzimut: number): Punto2D {
  return { x: -Math.sin(camAzimut), z: -Math.cos(camAzimut) };
}

/** Yaw del cuerpo del avatar que mira hacia donde mira la cámara. */
export function yawDeAzimut(camAzimut: number): number {
  const f = adelanteDe(camAzimut);
  return Math.atan2(f.x, f.z);
}

/** Posición de los ojos y punto de mira en primera persona. */
export function calcularCamaraPrimeraPersona(
  avatar: Punto2D,
  camAzimut: number,
  pitch: number,
): { pos: [number, number, number]; mira: [number, number, number] } {
  const f = adelanteDe(camAzimut);
  const pp = Math.max(PITCH_MIN, Math.min(PITCH_MAX, pitch));
  const ex = avatar.x + f.x * OJOS_ADELANTO;
  const ez = avatar.z + f.z * OJOS_ADELANTO;
  const c = Math.cos(pp);
  return {
    pos: [ex, OJOS_ALTURA, ez],
    mira: [ex + f.x * c * 4, OJOS_ALTURA + Math.sin(pp) * 4, ez + f.z * c * 4],
  };
}

/**
 * Campo de visión del plano subjetivo de una charla en primera persona (grados), más cerrado que la vista normal.
 * Abarca también lo que tapa el panel del diálogo: en la zona libre se ve un plano medio corto.
 */
export const FOV_SUBJETIVO = 70;
/** Cuánto se inclina hacia el interlocutor en el plano subjetivo (m), sin acercarse a menos de 0,95 m. */
export const ACERCA_SUBJETIVO = 0.12;
/** Altura de la cara del interlocutor (m) a la que se mira en una charla. */
export const ALTURA_CARA = 1.56;

/**
 * Plano subjetivo de una charla en primera persona: desde los ojos del avatar, algo inclinados hacia el
 * interlocutor, mirando a su cara. Da también el azimut y el cabeceo con los que queda la vista al terminar.
 */
export function encuadreSubjetivo(
  avatar: Punto2D,
  npc: Punto2D,
  alturaCara = ALTURA_CARA,
): { pos: [number, number, number]; mira: [number, number, number]; azimut: number; pitch: number } {
  const dx = npc.x - avatar.x;
  const dz = npc.z - avatar.z;
  const d = Math.hypot(dx, dz);
  const ux = d > 1e-6 ? dx / d : 0;
  const uz = d > 1e-6 ? dz / d : -1;
  const azimut = Math.atan2(-ux, -uz);
  const adelanto = Math.max(0, Math.min(OJOS_ADELANTO + ACERCA_SUBJETIVO, d - 0.95));
  const ex = avatar.x + ux * adelanto;
  const ez = avatar.z + uz * adelanto;
  const resto = Math.max(0.3, d - adelanto);
  const pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, Math.atan2(alturaCara - OJOS_ALTURA, resto)));
  return { pos: [ex, OJOS_ALTURA, ez], mira: [npc.x, alturaCara, npc.z], azimut, pitch };
}

/**
 * Calcula un plano medio 3/4 escorado hacia el hombro del jugador para encuadrar un encuentro
 * en la mitad superior de la pantalla, dejando espacio abajo para el bottom sheet.
 */
export function calcularEncuadreEncuentro(
  avatarPos: Punto2D,
  npcPos: Punto2D,
  /** Ancho/alto de la pantalla: en vertical la cámara se aleja y se cierra hacia el eje para que quepan los dos. */
  aspecto = 16 / 9,
): { pos: [number, number, number]; mira: [number, number, number] } {
  const dx = npcPos.x - avatarPos.x;
  const dz = npcPos.z - avatarPos.z;
  const d = Math.hypot(dx, dz);
  const fx = d >= 0.15 ? dx / d : 0;
  const fz = d >= 0.15 ? dz / d : -1;
  const rx = -fz;
  const rz = fx;
  // 0 en horizontal, 1 en un móvil vertical típico (≈ 0,47).
  const t = Math.max(0, Math.min(1, (1 - aspecto) / 0.5));
  const peso = 0.68 - 0.12 * t;
  const mx = avatarPos.x * (1 - peso) + npcPos.x * peso;
  const mz = avatarPos.z * (1 - peso) + npcPos.z * peso;
  const atras = 2.45 + 1.0 * t;
  const lado = 1.35 - 0.45 * t;
  return {
    pos: [mx - fx * atras + rx * lado, 1.58 + 0.12 * t, mz - fz * atras + rz * lado],
    mira: [mx, 1.04 + 0.26 * t, mz],
  };
}

/**
 * Campo de visión vertical (grados) de la imagen completa (`altoTotal` px) para un encuentro: la zona libre
 * que deja el panel (`anchoLibre` × `altoLibre`) debe abarcar al menos 36° en horizontal y 28° en vertical.
 * Nunca baja de 40°, el plano medio de siempre en pantallas anchas.
 */
export function fovEncuentro(anchoLibre: number, altoLibre: number, altoTotal: number): number {
  const focal = Math.min(
    Math.max(1, anchoLibre) / 2 / Math.tan((18 * Math.PI) / 180),
    Math.max(1, altoLibre) / 2 / Math.tan((14 * Math.PI) / 180),
  );
  const v = (2 * Math.atan(altoTotal / 2 / focal) * 180) / Math.PI;
  return Math.min(100, Math.max(40, v));
}

/** Algo con lo que se puede interactuar: una puerta, un objeto de un interior o una persona. */
export interface CandidatoMirada {
  pos: Punto2D;
  /** Distancia máxima a la que se puede usar (m). */
  alcance: number;
}

/** Ángulo máximo (rad) entre lo que miras y el objeto para elegirlo en primera persona. */
export const ANGULO_MIRADA = 0.7;

/**
 * Elige el candidato que tienes delante: dentro de su alcance y, en primera persona, dentro del cono de
 * la mirada (a menos de 1,2 m vale cualquiera). Puntúa la distancia penalizada por el ángulo.
 * Devuelve el índice o -1. Sin `adelante` (tercera persona) elige solo por distancia.
 */
export function elegirObjetivoMirada(candidatos: CandidatoMirada[], origen: Punto2D, adelante?: Punto2D): number {
  let mejor = -1;
  let mejorPunt = Infinity;
  for (let i = 0; i < candidatos.length; i++) {
    const c = candidatos[i];
    const dx = c.pos.x - origen.x;
    const dz = c.pos.z - origen.z;
    const d = Math.hypot(dx, dz);
    if (d > c.alcance) continue;
    let ang = 0;
    if (adelante && d > 1.2) {
      const cos = (dx * adelante.x + dz * adelante.z) / (d || 1);
      ang = Math.acos(Math.max(-1, Math.min(1, cos)));
      if (ang > ANGULO_MIRADA) continue;
    }
    const punt = d * (1 + ang * 2);
    if (punt < mejorPunt) {
      mejorPunt = punt;
      mejor = i;
    }
  }
  return mejor;
}

/** Crea el joystick virtual táctil (más WASD/flechas en escritorio) para el modo a pie. */
export function crearJoystickVirtual(contenedor: HTMLElement): ControlJoystick {
  const wrap = document.createElement("div");
  wrap.className = "pdk-joy";
  wrap.hidden = true;
  wrap.setAttribute("role", "application");
  wrap.setAttribute("aria-label", "Joystick de movimiento del modo a pie");
  wrap.innerHTML = `
    <div class="pdk-joy-base">
      <span class="pdk-joy-dir n" aria-hidden="true">▲</span>
      <span class="pdk-joy-dir s" aria-hidden="true">▼</span>
      <span class="pdk-joy-dir w" aria-hidden="true">◀</span>
      <span class="pdk-joy-dir e" aria-hidden="true">▶</span>
      <div class="pdk-joy-knob"></div>
    </div>`;
  contenedor.appendChild(wrap);

  const base = wrap.querySelector<HTMLDivElement>(".pdk-joy-base")!;
  const knob = wrap.querySelector<HTMLDivElement>(".pdk-joy-knob")!;

  let visible = false;
  let pointerActivo: number | null = null;
  let joyX = 0;
  let joyY = 0;
  let joyMag = 0;
  const teclas = new Set<string>();

  const pintarKnob = (nx: number, ny: number) => {
    const radio = Math.max(24, base.clientWidth * 0.36);
    const px = nx * radio;
    const py = -ny * radio;
    knob.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
    wrap.classList.toggle("active", Math.hypot(nx, ny) > 0.08);
  };

  const resetJoy = () => {
    pointerActivo = null;
    joyX = 0;
    joyY = 0;
    joyMag = 0;
    pintarKnob(0, 0);
  };

  const actualizarDesdePuntero = (clientX: number, clientY: number) => {
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radio = Math.max(24, rect.width * 0.42);
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, radio);
    if (dist < 4) {
      joyX = 0;
      joyY = 0;
      joyMag = 0;
    } else {
      joyX = (dx / dist) * (clamped / radio);
      joyY = -(dy / dist) * (clamped / radio);
      joyMag = clamped / radio;
    }
    pintarKnob(joyX, joyY);
  };

  const onDown = (e: PointerEvent) => {
    if (!visible || pointerActivo !== null) return;
    e.stopPropagation();
    pointerActivo = e.pointerId;
    base.setPointerCapture?.(e.pointerId);
    actualizarDesdePuntero(e.clientX, e.clientY);
  };

  const onMove = (e: PointerEvent) => {
    if (pointerActivo !== e.pointerId) return;
    e.stopPropagation();
    actualizarDesdePuntero(e.clientX, e.clientY);
  };

  const onUp = (e: PointerEvent) => {
    if (pointerActivo !== e.pointerId) return;
    e.stopPropagation();
    resetJoy();
  };

  const esTeclaMov = (code: string) =>
    code === "KeyW" || code === "KeyA" || code === "KeyS" || code === "KeyD" ||
    code === "ArrowUp" || code === "ArrowDown" || code === "ArrowLeft" || code === "ArrowRight";

  const onKeyDown = (e: KeyboardEvent) => {
    if (!visible || !esTeclaMov(e.code)) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    teclas.add(e.code);
  };

  const onKeyUp = (e: KeyboardEvent) => {
    if (esTeclaMov(e.code)) teclas.delete(e.code);
  };

  const onBlur = () => {
    teclas.clear();
    resetJoy();
  };

  base.addEventListener("pointerdown", onDown);
  base.addEventListener("pointermove", onMove);
  base.addEventListener("pointerup", onUp);
  base.addEventListener("pointercancel", onUp);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);

  return {
    leer(): VectorEntrada {
      if (!visible) return { x: 0, y: 0, magnitud: 0 };
      if (joyMag >= 0.06) return { x: joyX, y: joyY, magnitud: joyMag };
      let kx = 0;
      let ky = 0;
      if (teclas.has("KeyW") || teclas.has("ArrowUp")) ky += 1;
      if (teclas.has("KeyS") || teclas.has("ArrowDown")) ky -= 1;
      if (teclas.has("KeyD") || teclas.has("ArrowRight")) kx += 1;
      if (teclas.has("KeyA") || teclas.has("ArrowLeft")) kx -= 1;
      if (kx === 0 && ky === 0) return { x: 0, y: 0, magnitud: 0 };
      const l = Math.hypot(kx, ky);
      return { x: kx / l, y: ky / l, magnitud: 1 };
    },
    fijarVisible(on: boolean) {
      visible = on;
      wrap.hidden = !on;
      if (!on) {
        teclas.clear();
        resetJoy();
      }
    },
    estaVisible() {
      return visible;
    },
    dispose() {
      base.removeEventListener("pointerdown", onDown);
      base.removeEventListener("pointermove", onMove);
      base.removeEventListener("pointerup", onUp);
      base.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      wrap.remove();
    },
  };
}
