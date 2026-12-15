// Fotogramas de la animación del radar: se dibujan de uno en uno en un Web Worker (en trozos si no hay workers), en el
// orden que pide la hoja del radar, y se guardan como bandas de color (un byte por píxel) en una caché que sobrevive a
// cerrar y abrir la hoja.
import type { RadarFrame } from "../sim/weather";
import { renderField, toBands } from "./radar";

export interface RadarJob { key: string; frame: RadarFrame; cx: number; cy: number; R: number; S: number }

export class RadarFrames {
  private worker: Worker | null = null;
  private busy: string | null = null;
  private next: () => RadarJob | null = () => null;
  private dead = false;

  /** cache: la de la sesión (por vista e instante); onReady: un fotograma nuevo listo. */
  constructor(public cache: Map<string, Uint8Array>, private onReady: (key: string) => void) {
    if (typeof Worker === "undefined") return;
    try {
      this.worker = new Worker(new URL("./radarWorker.ts", import.meta.url), { type: "module" });
      this.worker.onmessage = (ev: MessageEvent<{ key: string; bands: Uint8Array }>) => this.done(ev.data.key, ev.data.bands);
      this.worker.onerror = () => { this.worker?.terminate(); this.worker = null; this.busy = null; this.kick(); };
    } catch { this.worker = null; }
  }

  /** El que decide qué fotograma toca ahora (null: ninguno). Se le pregunta cada vez que el dibujante queda libre. */
  source(next: () => RadarJob | null) { this.next = next; this.kick(); }

  /** ¿Se está dibujando ya este? */
  pending(key: string) { return this.busy === key; }

  /** Dibuja uno ya, en este hilo (el primero al abrir la hoja, para no enseñarla vacía). */
  now(job: RadarJob) { this.cache.set(job.key, toBands(renderField(job.frame, job.cx, job.cy, job.R, job.S))); }

  kick() {
    if (this.dead || this.busy) return;
    const job = this.next();
    if (!job) return;
    this.busy = job.key;
    if (this.worker) { this.worker.postMessage(job); return; }
    setTimeout(() => this.done(job.key, toBands(renderField(job.frame, job.cx, job.cy, job.R, job.S))), 0);
  }

  private done(key: string, bands: Uint8Array) {
    if (this.dead) return;
    this.busy = null;
    this.cache.set(key, bands);
    this.onReady(key);
    this.kick();
  }

  dispose() { this.dead = true; this.worker?.terminate(); this.worker = null; }
}
