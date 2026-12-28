import teamsJson from "../../../data/equipos-2026.json";
import type { TeamDef } from "../../sim/session";
import { buildTrack, type Track } from "../../sim/track";
import { Weekend, newWeekend } from "../../sim/weekend";
import { CIRCUITS } from "../data";
import { rettifilo } from "./rettifilo";
import { createMap3d, loadTrackEnv } from "../map3d";
import { setTrackVisualOverride } from "../trackVisuals";
import type { TrackVisualProfile } from "../trackVisualsSchema";
import type { EdificioOsm2D, GradaOsm2D, ObstaculosEntorno2D } from "./encaje";
import type { CapaEditor } from "./estado";

const TEAMS = teamsJson.equipos as unknown as TeamDef[];

export type ModoCamara3D = "libre" | "abordo" | "heli" | "cenital" | "boxes";

export interface EstadoCamara3D {
  modo: ModoCamara3D;
  s: number;
  altura: number;
  yaw: number;
  pitch: number;
  lateral: number;
  fov: number;
  cenitalS?: number;
  cenitalSpan?: number;
  centro?: [number, number];
  heliDist?: number;
  heliAltura?: number;
}

export interface OpcionesVista3D {
  tramoLocal?: typeof rettifilo;
  canvas: HTMLCanvasElement;
  labels: HTMLElement;
  box: HTMLElement;
  onBoxes?: (plano: ReturnType<typeof import("../map3d/boxes").planoBoxes>) => void;
  onPickTrack: (s: number, side: -1 | 1) => void;
  onDragTrack?: (s: number, definitivo: boolean, altLibre: boolean) => void;
  onEstadoCamara?: (modo: ModoCamara3D) => void;
}

export class Vista3DEditor {
  private opts: OpcionesVista3D;
  private m3d: any = null;
  private curId = "monza";
  private curTrack: Track | null = null;
  private rafId = 0;
  private lastT = performance.now();
  private rebuildTimer: number | null = null;

  private camCfg: EstadoCamara3D = {
    modo: "cenital",
    s: 945,
    altura: 0.96,
    yaw: 0,
    pitch: -3,
    lateral: 0,
    fov: 60,
  };
  private hora = 14;
  private nubes = 0.2;
  private capasVisibles: Record<string, boolean> = {};
  private ultimoHighlight: { s0: number; s1?: number; side?: -1 | 0 | 1; pointS?: number } | null = null;

  constructor(opts: OpcionesVista3D) {
    this.opts = opts;
    this.enlazarRaton();
    this.iniciarLoop();
  }

  async cargarCircuito(id: string, perfil: TrackVisualProfile): Promise<ObstaculosEntorno2D> {
    this.curId = id;
    if (this.m3d) {
      this.m3d.dispose?.();
      this.m3d = null;
      // dispose() llama a forceContextLoss() en el canvas; recreamos el elemento DOM para el nuevo WebGLRenderer
      const nuevo = this.opts.canvas.cloneNode(false) as HTMLCanvasElement;
      this.opts.canvas.replaceWith(nuevo);
      this.opts.canvas = nuevo;
    }
    setTrackVisualOverride(id, perfil);
    const def = JSON.parse(JSON.stringify(CIRCUITS[id]));
    const tr = buildTrack(def);
    this.curTrack = tr;
    const wk = new Weekend(newWeekend(1, def, TEAMS, 42), tr, TEAMS, TEAMS[0].id);
    const sess = wk.build("RACE");
    for (let i = 0; i < 400; i++) sess.step();

    const env = await loadTrackEnv(id);
    if (this.curId !== id) return { gradasOsm: [], edificiosOsm: [] };

    this.m3d = createMap3d({
      canvas: this.opts.canvas,
      labels: this.opts.labels,
      box: this.opts.box,
      sess,
      env,
      mine: () => [sess.cars[0]],
      selId: () => sess.cars[0].id,
      alpha: () => 1,
      paused: () => true,
      speed: () => 1,
      ghosts: () => [],
      quality: 3,
      targetFps: () => 60,
      autoTv: () => false,
      scale1a1: true,
      editor: true,
      tramoLocal: this.opts.tramoLocal ?? (new URLSearchParams(location.search).get("rettifilo") === "1" ? rettifilo : undefined),
    });

    this.opts.onBoxes?.(this.m3d.getEditorPit());
    this.m3d.setEditorLayerVisibility(this.capasVisibles);
    this.m3d.setEditorEnv({ hour: this.hora, clouds: this.nubes });
    this.aplicarCamara();
    if (this.ultimoHighlight) this.m3d.setEditorHighlight(this.ultimoHighlight);
    return {
      gradasOsm: (env?.gradas ?? []) as GradaOsm2D[],
      edificiosOsm: (env?.edificios ?? env?.buildings ?? []) as EdificioOsm2D[],
    };
  }

  actualizarPerfil(id: string, perfil: TrackVisualProfile, inmediato = false): void {
    setTrackVisualOverride(id, perfil);
    if (!this.m3d || this.curId !== id) return;
    if (this.rebuildTimer !== null) {
      window.clearTimeout(this.rebuildTimer);
      this.rebuildTimer = null;
    }
    const ejecutar = () => {
      this.rebuildTimer = null;
      if (!this.m3d || this.curId !== id) return;
      this.m3d.rebuildVisuals();
      this.opts.onBoxes?.(this.m3d.getEditorPit());
      this.m3d.setEditorLayerVisibility(this.capasVisibles);
      if (this.ultimoHighlight) this.m3d.setEditorHighlight(this.ultimoHighlight);
      this.m3d.draw(0, performance.now());
    };
    if (inmediato) ejecutar();
    else this.rebuildTimer = window.setTimeout(ejecutar, 95);
  }

  setCapasVisibles(vis: Record<CapaEditor, boolean>): void {
    this.capasVisibles = { ...vis };
    this.m3d?.setEditorLayerVisibility(this.capasVisibles);
  }

  setHighlight(sel: { s0: number; s1?: number; side?: -1 | 0 | 1; pointS?: number } | null): void {
    this.ultimoHighlight = sel;
    this.m3d?.setEditorHighlight(sel);
  }

  setCamara(parcial: Partial<EstadoCamara3D>): void {
    this.camCfg = { ...this.camCfg, ...parcial };
    this.aplicarCamara();
    this.opts.onEstadoCamara?.(this.camCfg.modo);
  }

  getCamara(): EstadoCamara3D {
    return { ...this.camCfg };
  }

  encuadrarTramo(s0: number, s1?: number, side?: -1 | 0 | 1): void {
    if (!this.m3d) return;
    if (this.camCfg.modo === "abordo") {
      this.camCfg.s = s0;
      this.aplicarCamara();
      return;
    }
    this.camCfg.modo = "libre";
    this.m3d.setEditorCamera({ mode: "encuadre", s0, s1: s1 ?? s0, side: side ?? 0 });
    this.opts.onEstadoCamara?.("libre");
  }

  setEntorno(hora: number, nubes: number): void {
    this.hora = hora;
    this.nubes = nubes;
    this.m3d?.setEditorEnv({ hour: hora, clouds: nubes });
  }

  resize(): void {
    this.m3d?.resize?.();
  }

  dispose(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this.rebuildTimer !== null) window.clearTimeout(this.rebuildTimer);
    this.m3d?.dispose?.();
    this.m3d = null;
  }

  private aplicarCamara(): void {
    if (!this.m3d) return;
    const c = this.camCfg;
    if (c.modo === "abordo") {
      this.m3d.setEditorCamera({
        mode: "abordo",
        s: c.s,
        altura: c.altura,
        yaw: c.yaw,
        pitch: c.pitch,
        lateral: c.lateral,
        fov: c.fov,
      });
    } else if (c.modo === "heli") {
      this.m3d.setEditorCamera({
        mode: "heli",
        s: c.s,
        ...(c.heliDist !== undefined ? { dist: c.heliDist } : {}),
        ...(c.heliAltura !== undefined ? { altura: c.heliAltura } : {}),
      });
    } else if (c.modo === "cenital") {
      this.m3d.setEditorCamera({
        mode: "cenital",
        centro: c.centro,
        ...(c.cenitalS !== undefined ? { s: c.cenitalS, span: c.cenitalSpan ?? 130 } : {}),
      });
    } else if (c.modo === "boxes") {
      this.m3d.setEditorCamera({ mode: "boxes" });
    }
  }

  private iniciarLoop(): void {
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - this.lastT) / 1000);
      this.lastT = now;
      if (this.m3d) {
        this.m3d.draw(dt, now);
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private enlazarRaton(): void {
    const box = this.opts.box;
    let down = false;
    let moved = 0;
    let lastX = 0;
    let lastY = 0;
    let pan = false;
    let dragEdit = false;

    box.addEventListener("contextmenu", (e) => {
      if (e.target === this.opts.canvas) e.preventDefault();
    });
    box.addEventListener("mousedown", (e) => {
      if (e.target !== this.opts.canvas) return;
      down = true;
      moved = 0;
      lastX = e.clientX;
      lastY = e.clientY;
      dragEdit = e.button === 0 && e.ctrlKey && !!this.opts.onDragTrack;
      pan = !dragEdit && (e.button === 2 || e.button === 1 || e.shiftKey);
    });

    window.addEventListener("mousemove", (e) => {
      if (!down || !this.m3d) return;
      if (dragEdit && this.opts.onDragTrack) {
        const hit = this.m3d.pickTrackS?.(e.clientX, e.clientY);
        if (hit) this.opts.onDragTrack(hit.s, false, e.altKey);
        return;
      }
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      moved += Math.hypot(dx, dy);
      if (pan) {
        this.m3d.panEditor?.(dx, dy);
      } else {
        this.m3d.orbitEditor?.(dx * 0.006, dy * 0.005);
      }
    });

    window.addEventListener("mouseup", (e) => {
      if (!down) return;
      down = false;
      if (dragEdit && this.opts.onDragTrack && this.m3d) {
        dragEdit = false;
        const hit = this.m3d.pickTrackS?.(e.clientX, e.clientY);
        if (hit) this.opts.onDragTrack(hit.s, true, e.altKey);
        return;
      }
      dragEdit = false;
      if (moved < 5 && this.m3d && e.target === this.opts.canvas) {
        const hit = this.m3d.pickTrackS?.(e.clientX, e.clientY);
        if (hit && this.curTrack) {
          this.camCfg.s = Math.round(hit.s);
          this.opts.onPickTrack(hit.s, hit.side);
        }
      }
    });

    box.addEventListener(
      "wheel",
      (e) => {
        if (e.target !== this.opts.canvas) return;
        e.preventDefault();
        if (!this.m3d) return;
        const f = e.deltaY < 0 ? 0.88 : 1.14;
        this.m3d.zoomEditor?.(f);
      },
      { passive: false },
    );
  }
}
