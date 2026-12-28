import { salidaInterior } from "../salidaBoxes";
import type { Track } from "../../sim/track";
import type { TrackVisualGeoref, TrackVisualProfile } from "../trackVisualsSchema";
import { detectarCurvas, fuentesFondoPara, GEOREF_BASE, type CurvaEditor, type FuenteFondo2D } from "./datosCircuitosEditor";
import { type GradaOsm2D, type ObstaculosEntorno2D } from "./encaje";
import {
  CAPAS_MAP,
  calcularAlineacionSimilitud,
  leerRangoElemento,
  obtenerListaCapa,
  type CapaEditor,
  type ParAlineacion,
  type RefElemento,
  type RangoElemento,
} from "./estado";

export type { GradaOsm2D } from "./encaje";
export type Herramienta2D = "seleccionar" | "dibujar" | "regla" | "moverFondo" | "alinear";
export type TipoFondo2D = "ninguno" | "ortofoto" | "osm" | "satelite" | "imagen";

export interface OpcionesVista2D {
  canvas: HTMLCanvasElement;
  onSeleccionar: (refs: RefElemento[], s?: number, side?: -1 | 1) => void;
  onModificarRango: (
    ref: RefElemento,
    cambios: { s0?: number; s1?: number; side?: -1 | 0 | 1; lateralM?: number; offsetM?: number | null },
    definitivo: boolean,
    altLibre?: boolean,
  ) => void;
  onMoverElemento: (
    ref: RefElemento,
    deltaS: number,
    nuevoSide: -1 | 0 | 1 | undefined,
    definitivo: boolean,
    altLibre?: boolean,
  ) => void;
  onModificarBoxes: (cambios: { pitBoxRange?: [number, number] }, definitivo: boolean) => void;
  onCrearElemento: (capa: CapaEditor, s0: number, s1: number, side: -1 | 1) => void;
  onActualizarGeoref: (geo: TrackVisualGeoref | undefined, definitivo?: boolean) => void;
  onMenuContextual: (clientX: number, clientY: number, ref: RefElemento | null) => void;
  onCursorInfo: (info: { s: number; side: -1 | 1; anchoM: number; distBordeM: number; reglaM: number | null; imanTxt: string | null }) => void;
}

const mod = (a: number, n: number) => ((a % n) + n) % n;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export class Vista2DEditor {
  private cv: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private opts: OpcionesVista2D;

  private track!: Track;
  private trackId = "monza";
  private perfil!: TrackVisualProfile;
  private curvas: CurvaEditor[] = [];
  private cx = 0;
  private cy = 0;

  private camX = 0;
  private camY = 0;
  private camScale = 1;

  private herramienta: Herramienta2D = "seleccionar";
  private capaActiva: CapaEditor = "grava";
  private capasVisibles: Record<CapaEditor, boolean> = {
    pianos: true, salchichas: true, grava: true, tirasGrava: true,
    pintura: true, escapatorias: true, barreras: true, margenMuro: true,
    vallas: true, gradas: true, boxes: true,
  };
  private seleccion: RefElemento[] = [];
  private imanActivo = true;
  private mostrarNombresCurvas = true;
  private osmGradas: GradaOsm2D[] = [];
  private obstaculos: ObstaculosEntorno2D = { gradasOsm: [], edificiosOsm: [] };

  // Hover y etiqueta flotante al arrastrar
  private hover: { ref: RefElemento | null; zona: "s0" | "s1" | "edge" | "body" | "pit0" | "pit1" | null } = {
    ref: null,
    zona: null,
  };
  private dragLabel: { sx: number; sy: number; texto: string } | null = null;

  // Fondo de referencia
  private fondoTipo: TipoFondo2D = "osm";
  private fondoActivo = true;
  private fondoOpacidad = 0.58;
  private fondoZoom = 16;
  private fondoZoomAuto = true;
  private fijarEscalaFondo = true;
  private fondoImgLocal: HTMLImageElement | null = null;
  private tiles = new Map<string, HTMLImageElement | "loading" | "err">();
  private atribucionActual = "";

  // Herramientas temporales
  private reglaPts: [number, number][] = [];
  private paresAlineacion: ParAlineacion[] = [];
  private puntoAlineacionPendiente: { srcX: number; srcY: number } | null = null;
  private imanTxtActual: string | null = null;

  private spaceDown = false;
  private drag:
    | { kind: "pan"; sx: number; sy: number; cx0: number; cy0: number; rightBtn?: boolean; rx0?: number; ry0?: number }
    | { kind: "handle"; ref: RefElemento; modo: "s0" | "s1" | "lat"; s0Ini: number; s1Ini: number; side: -1 | 0 | 1 }
    | { kind: "body"; ref: RefElemento; sIni: number; downX: number; downY: number; movido: boolean; sideIni: -1 | 0 | 1; deltaS: number; nuevoSide: -1 | 0 | 1 | undefined }
    | { kind: "pit"; modo: "p0" | "p1"; rangeIni: [number, number] }
    | { kind: "draw"; s0: number; s1: number; side: -1 | 1 }
    | { kind: "moveBg"; modo: "mover" | "rotar"; sx: number; sy: number; geoIni: Required<TrackVisualGeoref>; ang0: number }
    | null = null;

  constructor(opts: OpcionesVista2D) {
    this.opts = opts;
    this.cv = opts.canvas;
    this.ctx = this.cv.getContext("2d")!;
    this.enlazarEventos();
  }

  setCircuito(id: string, track: Track, perfil: TrackVisualProfile, encuadrar = true): void {
    this.trackId = id;
    this.track = track;
    this.perfil = perfil;
    this.curvas = detectarCurvas(track, id);
    let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
    for (let i = 0; i < track.xs.length; i++) {
      minx = Math.min(minx, track.xs[i]);
      maxx = Math.max(maxx, track.xs[i]);
      miny = Math.min(miny, track.ys[i]);
      maxy = Math.max(maxy, track.ys[i]);
    }
    this.cx = (minx + maxx) * 0.5;
    this.cy = (miny + maxy) * 0.5;
    this.tiles.clear();
    this.osmGradas = [];
    this.obstaculos = { gradasOsm: [], edificiosOsm: [] };
    this.hover = { ref: null, zona: null };
    this.dragLabel = null;
    this.reglaPts = [];
    this.paresAlineacion = [];
    this.puntoAlineacionPendiente = null;
    if (encuadrar) this.encuadrarTodo();
    this.dibujar();
  }

  setPerfil(perfil: TrackVisualProfile): void {
    this.perfil = perfil;
    this.dibujar();
  }

  setSeleccion(refs: RefElemento[]): void {
    this.seleccion = refs;
    this.dibujar();
  }

  setCapasVisibles(vis: Record<CapaEditor, boolean>): void {
    this.capasVisibles = { ...vis };
    this.dibujar();
  }

  setCapaActiva(capa: CapaEditor): void {
    this.capaActiva = capa;
    this.dibujar();
  }

  setHerramienta(h: Herramienta2D): void {
    this.herramienta = h;
    if (h !== "regla") this.reglaPts = [];
    if (h !== "alinear") this.puntoAlineacionPendiente = null;
    this.actualizarCursor();
    this.dibujar();
  }

  private actualizarCursor(): void {
    if (this.drag?.kind === "moveBg" || this.drag?.kind === "pan") {
      this.cv.style.cursor = "grabbing";
    } else if (this.drag?.kind === "body") {
      this.cv.style.cursor = "grabbing";
    } else if (this.drag?.kind === "handle" || this.drag?.kind === "pit") {
      this.cv.style.cursor = this.drag.kind === "handle" && this.drag.modo === "lat" ? "ns-resize" : "ew-resize";
    } else if (this.herramienta === "moverFondo") {
      this.cv.style.cursor = "grab";
    } else if (this.herramienta === "alinear" || this.herramienta === "regla" || this.herramienta === "dibujar") {
      this.cv.style.cursor = "crosshair";
    } else if (this.hover.zona === "s0" || this.hover.zona === "s1" || this.hover.zona === "pit0" || this.hover.zona === "pit1") {
      this.cv.style.cursor = "ew-resize";
    } else if (this.hover.zona === "edge") {
      this.cv.style.cursor = "ns-resize";
    } else if (this.hover.zona === "body") {
      const sel = this.hover.ref && this.esSeleccionado(this.hover.ref.capa, this.hover.ref.indice);
      this.cv.style.cursor = sel ? "grab" : "pointer";
    } else {
      this.cv.style.cursor = "default";
    }
  }

  setIman(activo: boolean): void {
    this.imanActivo = activo;
    this.dibujar();
  }

  setMostrarCurvas(v: boolean): void {
    this.mostrarNombresCurvas = v;
    this.dibujar();
  }

  setOsmGradas(gradas: GradaOsm2D[]): void {
    this.osmGradas = gradas;
    this.dibujar();
  }

  setObstaculos(obs: ObstaculosEntorno2D): void {
    this.obstaculos = obs;
    this.osmGradas = obs.gradasOsm;
    this.dibujar();
  }

  setFondo(cfg: { tipo?: TipoFondo2D; activo?: boolean; opacidad?: number; zoom?: number; zoomAuto?: boolean }): void {
    if (cfg.tipo !== undefined) this.fondoTipo = cfg.tipo;
    if (cfg.activo !== undefined) this.fondoActivo = cfg.activo;
    if (cfg.opacidad !== undefined) this.fondoOpacidad = clamp(cfg.opacidad, 0, 1);
    if (cfg.zoom !== undefined) this.fondoZoom = clamp(Math.round(cfg.zoom), 12, 19);
    if (cfg.zoomAuto !== undefined) this.fondoZoomAuto = cfg.zoomAuto;
    this.dibujar();
  }

  setFijarEscalaFondo(v: boolean): void {
    this.fijarEscalaFondo = v;
    if (this.paresAlineacion.length >= 2) {
      const fit = calcularAlineacionSimilitud(this.paresAlineacion, this.fijarEscalaFondo);
      if (fit) {
        const base = this.obtenerGeoref();
        this.opts.onActualizarGeoref({ ...base, ...fit }, true);
      }
    }
    this.dibujar();
  }

  deshacerPuntoAlineacion(): void {
    if (this.puntoAlineacionPendiente) {
      this.puntoAlineacionPendiente = null;
      this.dibujar();
      return;
    }
    if (this.paresAlineacion.length === 0) return;
    this.paresAlineacion.pop();
    if (this.paresAlineacion.length >= 2) {
      const fit = calcularAlineacionSimilitud(this.paresAlineacion, this.fijarEscalaFondo);
      if (fit) {
        const base = this.obtenerGeoref();
        this.opts.onActualizarGeoref({ ...base, ...fit }, true);
      }
    } else if (this.paresAlineacion.length === 1) {
      const par = this.paresAlineacion[0];
      const base = this.obtenerGeoref();
      const rad = (base.rot * Math.PI) / 180;
      const rx = base.scale * (par.srcX * Math.cos(rad) - par.srcY * Math.sin(rad));
      const ry = base.scale * (par.srcX * Math.sin(rad) + par.srcY * Math.cos(rad));
      this.opts.onActualizarGeoref(
        {
          ...base,
          dx: Math.round((par.dstX - rx) * 100) / 100,
          dy: Math.round((par.dstY - ry) * 100) / 100,
        },
        true,
      );
    }
    this.dibujar();
  }

  setImagenLocal(img: HTMLImageElement | null): void {
    this.fondoImgLocal = img;
    if (img) {
      this.fondoTipo = "imagen";
      this.fondoActivo = true;
    }
    this.dibujar();
  }

  limpiarAlineacion(): void {
    this.paresAlineacion = [];
    this.puntoAlineacionPendiente = null;
    this.opts.onActualizarGeoref(undefined, true);
    this.dibujar();
  }

  estadoAlineacion(): { pares: number; esperandoPista: boolean } {
    return { pares: this.paresAlineacion.length, esperandoPista: this.puntoAlineacionPendiente !== null };
  }

  getAtribucion(): string {
    return this.atribucionActual;
  }

  getCurvas(): CurvaEditor[] {
    return this.curvas;
  }

  encuadrarTodo(): void {
    if (!this.track) return;
    let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
    for (let i = 0; i < this.track.xs.length; i++) {
      minx = Math.min(minx, this.track.xs[i]);
      maxx = Math.max(maxx, this.track.xs[i]);
      miny = Math.min(miny, this.track.ys[i]);
      maxy = Math.max(maxy, this.track.ys[i]);
    }
    this.camX = (minx + maxx) * 0.5;
    this.camY = (miny + maxy) * 0.5;
    const span = Math.max(maxx - minx, maxy - miny, 200);
    const w = this.cv.clientWidth || 640;
    const h = this.cv.clientHeight || 480;
    this.camScale = (Math.min(w, h) * 0.8) / span;
    this.dibujar();
  }

  encuadrarTramo(s0: number, s1: number): void {
    if (!this.track) return;
    const L = this.track.length;
    const span = s0 === s1 ? 60 : mod(s1 - s0, L);
    const steps = Math.max(2, Math.min(40, Math.ceil(span / 15)));
    let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
    for (let i = 0; i <= steps; i++) {
      const p = this.muestrear(mod(s0 + (span * i) / steps, L));
      minx = Math.min(minx, p.x);
      maxx = Math.max(maxx, p.x);
      miny = Math.min(miny, p.y);
      maxy = Math.max(maxy, p.y);
    }
    this.camX = (minx + maxx) * 0.5;
    this.camY = (miny + maxy) * 0.5;
    const boxSpan = Math.max(maxx - minx, maxy - miny, 85);
    const w = this.cv.clientWidth || 640;
    const h = this.cv.clientHeight || 480;
    this.camScale = clamp((Math.min(w, h) * 0.6) / boxSpan, 0.25, 8);
    this.dibujar();
  }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.cv.clientWidth || 1;
    const h = this.cv.clientHeight || 1;
    if (this.cv.width !== Math.round(w * dpr) || this.cv.height !== Math.round(h * dpr)) {
      this.cv.width = Math.round(w * dpr);
      this.cv.height = Math.round(h * dpr);
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.dibujar();
  }

  private worldToScreen(gx: number, gy: number): [number, number] {
    const w = this.cv.clientWidth || 1;
    const h = this.cv.clientHeight || 1;
    return [w * 0.5 + (gx - this.camX) * this.camScale, h * 0.5 - (gy - this.camY) * this.camScale];
  }

  private screenToWorld(sx: number, sy: number): [number, number] {
    const w = this.cv.clientWidth || 1;
    const h = this.cv.clientHeight || 1;
    return [this.camX + (sx - w * 0.5) / this.camScale, this.camY - (sy - h * 0.5) / this.camScale];
  }

  private muestrear(s: number): { x: number; y: number; tx: number; ty: number; rx: number; ry: number; hw: number } {
    const L = this.track.length;
    const ds = this.track.ds;
    const n = this.track.xs.length;
    const sm = mod(s, L);
    const f = sm / ds;
    const i0 = Math.floor(f) % n;
    const i1 = (i0 + 1) % n;
    const t = f - Math.floor(f);
    const x = this.track.xs[i0] + (this.track.xs[i1] - this.track.xs[i0]) * t;
    const y = this.track.ys[i0] + (this.track.ys[i1] - this.track.ys[i0]) * t;
    const ip = (i0 - 1 + n) % n;
    const inext = (i0 + 1) % n;
    const dx = this.track.xs[inext] - this.track.xs[ip];
    const dy = this.track.ys[inext] - this.track.ys[ip];
    const dl = Math.hypot(dx, dy) || 1;
    const tx = dx / dl;
    const ty = dy / dl;
    // En 2D (gx, gy), derecha (+1) respecto al avance (tx, ty) es (ty, -tx) porque Z = -(gy - cy)
    const rx = ty;
    const ry = -tx;
    const hw = this.track.wReal * (this.track.wr[i0] + (this.track.wr[i1] - this.track.wr[i0]) * t);
    return { x, y, tx, ty, rx, ry, hw };
  }

  private proyectarEnPista(gx: number, gy: number): { s: number; side: -1 | 1; latM: number; hw: number } {
    const n = this.track.xs.length;
    let bestI = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < n; i++) {
      const d2 = (this.track.xs[i] - gx) ** 2 + (this.track.ys[i] - gy) ** 2;
      if (d2 < bestD2) { bestD2 = d2; bestI = i; }
    }
    const baseS = bestI * this.track.ds;
    const p0 = this.muestrear(baseS);
    const delta = (gx - p0.x) * p0.tx + (gy - p0.y) * p0.ty;
    const s = mod(baseS + delta, this.track.length);
    const p = this.muestrear(s);
    const latSigned = (gx - p.x) * p.rx + (gy - p.y) * p.ry;
    return { s, side: latSigned >= 0 ? 1 : -1, latM: Math.abs(latSigned), hw: p.hw };
  }

  private aplicarIman(sRaw: number, ignorar?: RefElemento): { s: number; etiqueta: string | null } {
    const L = this.track.length;
    const s = mod(sRaw, L);
    if (!this.imanActivo) return { s: Math.round(s * 10) / 10, etiqueta: null };

    const tolM = clamp(12 / this.camScale, 2.5, 28);
    let bestS = s;
    let bestD = tolM;
    let etiqueta: string | null = null;

    const probar = (cand: number, lbl: string) => {
      const c = mod(cand, L);
      const d = Math.min(mod(c - s, L), mod(s - c, L));
      if (d < bestD) { bestD = d; bestS = c; etiqueta = lbl; }
    };

    for (const c of this.curvas) {
      probar(c.inicio, `Inicio ${c.nombre}`);
      probar(c.vertice, `Vértice ${c.nombre}`);
      probar(c.salida, `Salida ${c.nombre}`);
    }

    for (const capa of ["pianos", "grava", "tirasGrava", "pintura", "escapatorias", "barreras", "gradas"] as CapaEditor[]) {
      const lista = obtenerListaCapa(this.perfil, capa);
      for (let i = 0; i < lista.length; i++) {
        if (ignorar && ignorar.capa === capa && ignorar.indice === i) continue;
        const r = leerRangoElemento(this.perfil, { capa, indice: i });
        if (!r) continue;
        probar(r.s0, `Extremo ${CAPAS_MAP[capa].nombre}`);
        if (!r.esPuntual) probar(r.s1, `Extremo ${CAPAS_MAP[capa].nombre}`);
      }
    }

    // Marcas cada 10 m
    const m10 = Math.round(s / 10) * 10;
    probar(m10, `${mod(m10, Math.round(L))} m (10 m)`);

    return { s: Math.round(bestS * 10) / 10, etiqueta };
  }

  obtenerGeoref(): Required<TrackVisualGeoref> {
    const base = GEOREF_BASE[this.trackId] ?? { lat: 45.62, lon: 9.28 };
    const g = this.perfil?.georef;
    return {
      lat: g?.lat ?? base.lat,
      lon: g?.lon ?? base.lon,
      rot: g?.rot ?? base.rot ?? 0,
      scale: g?.scale ?? base.scale ?? 1,
      dx: g?.dx ?? 0,
      dy: g?.dy ?? 0,
    };
  }

  /** Convierte un clic en pantalla a coordenadas sin transformar del fondo (relativas a cx, cy en metros). */
  private screenToRawFondo(sx: number, sy: number): [number, number] {
    const [gx, gy] = this.screenToWorld(sx, sy);
    const geo = this.obtenerGeoref();
    const ux = gx - this.cx - geo.dx;
    const uy = gy - this.cy - geo.dy;
    const rad = (-geo.rot * Math.PI) / 180;
    const cosR = Math.cos(rad);
    const sinR = Math.sin(rad);
    const invS = 1 / Math.max(0.01, geo.scale);
    return [(ux * cosR - uy * sinR) * invS, (ux * sinR + uy * cosR) * invS];
  }

  private dibujarFondo(): void {
    this.atribucionActual = "";
    if (!this.fondoActivo || this.fondoTipo === "ninguno") return;
    const geo = this.obtenerGeoref();

    if (this.fondoTipo === "imagen") {
      if (!this.fondoImgLocal) {
        this.atribucionActual = "Sin imagen local cargada";
        return;
      }
      const [cxS, cyS] = this.worldToScreen(this.cx + geo.dx, this.cy + geo.dy);
      this.ctx.save();
      this.ctx.globalAlpha = this.fondoOpacidad;
      this.ctx.translate(cxS, cyS);
      this.ctx.rotate((-geo.rot * Math.PI) / 180);
      const mw = this.fondoImgLocal.width * geo.scale * this.camScale;
      const mh = this.fondoImgLocal.height * geo.scale * this.camScale;
      this.ctx.drawImage(this.fondoImgLocal, -mw * 0.5, -mh * 0.5, mw, mh);
      this.ctx.restore();
      this.atribucionActual = "Imagen local de referencia";
      return;
    }

    const fuentes = fuentesFondoPara(this.trackId);
    const fuente: FuenteFondo2D | undefined =
      this.fondoTipo === "ortofoto"
        ? fuentes.find((f) => f.id === "ortofoto") ?? fuentes[0]
        : fuentes.find((f) => f.id === this.fondoTipo) ?? fuentes[0];
    if (!fuente) return;

    const w = this.cv.clientWidth || 640;
    const h = this.cv.clientHeight || 480;
    const mPerPx = 1 / Math.max(0.05, this.camScale * geo.scale);
    let z = this.fondoZoomAuto
      ? clamp(
          Math.round(Math.log2((40075016.686 * Math.cos((geo.lat * Math.PI) / 180)) / (256 * mPerPx))),
          12,
          fuente.maxZoom,
        )
      : Math.min(fuente.maxZoom, this.fondoZoom);

    const lon2x = (lon: number, n: number) => ((lon + 180) / 360) * n;
    const lat2y = (lat: number, n: number) => {
      const r = (lat * Math.PI) / 180;
      return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
    };

    const corners = [
      this.screenToRawFondo(0, 0),
      this.screenToRawFondo(w, 0),
      this.screenToRawFondo(w, h),
      this.screenToRawFondo(0, h),
    ];

    let n = 2 ** z;
    let x0 = lon2x(geo.lon, n);
    let y0 = lat2y(geo.lat, n);
    let mPerTile = (40075016.686 * Math.cos((geo.lat * Math.PI) / 180)) / n;
    let txMin = 0, txMax = 0, tyMin = 0, tyMax = 0;

    while (true) {
      n = 2 ** z;
      x0 = lon2x(geo.lon, n);
      y0 = lat2y(geo.lat, n);
      mPerTile = (40075016.686 * Math.cos((geo.lat * Math.PI) / 180)) / n;
      let minTx = Infinity, maxTx = -Infinity, minTy = Infinity, maxTy = -Infinity;
      for (const [rx, ry] of corners) {
        const tx = x0 + rx / mPerTile;
        const ty = y0 - ry / mPerTile;
        minTx = Math.min(minTx, tx);
        maxTx = Math.max(maxTx, tx);
        minTy = Math.min(minTy, ty);
        maxTy = Math.max(maxTy, ty);
      }
      txMin = Math.floor(minTx) - 1;
      txMax = Math.ceil(maxTx) + 1;
      tyMin = Math.max(0, Math.floor(minTy) - 1);
      tyMax = Math.min(n - 1, Math.ceil(maxTy) + 1);
      const total = (txMax - txMin + 1) * (tyMax - tyMin + 1);
      if (total <= 80 || z <= 12) break;
      z--;
    }

    const [cxS, cyS] = this.worldToScreen(this.cx + geo.dx, this.cy + geo.dy);

    this.ctx.save();
    this.ctx.globalAlpha = this.fondoOpacidad;
    this.ctx.translate(cxS, cyS);
    this.ctx.rotate((-geo.rot * Math.PI) / 180);

    for (let tx = txMin; tx <= txMax; tx++) {
      for (let ty = tyMin; ty <= tyMax; ty++) {
        if (ty < 0 || ty >= n) continue;
        const txWrap = ((tx % n) + n) % n;
        const key = `${fuente.id}/${z}/${txWrap}/${ty}`;
        let im = this.tiles.get(key);
        if (!im) {
          this.tiles.set(key, "loading");
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.onload = () => { this.tiles.set(key, img); this.dibujar(); };
          img.onerror = () => { this.tiles.set(key, "err"); };
          img.src = fuente.url(z, txWrap, ty);
          im = "loading";
        }
        const px0 = (tx - x0) * mPerTile * geo.scale * this.camScale;
        const py0 = (ty - y0) * mPerTile * geo.scale * this.camScale;
        const sz = mPerTile * geo.scale * this.camScale + 0.6;
        if (im !== "loading" && im !== "err") {
          this.ctx.drawImage(im, px0, py0, sz, sz);
        }
      }
    }
    this.ctx.restore();
    this.atribucionActual = `${fuente.atribucion} · z${z}`;
  }

  private trazarBanda(
    s0: number,
    s1: number,
    side: -1 | 0 | 1,
    d0M: number,
    d1M: number,
    fill: string,
    stroke?: string,
  ): void {
    const L = this.track.length;
    const span = mod(s1 - s0, L);
    if (span < 0.2) return;
    const steps = Math.max(2, Math.min(180, Math.ceil(span / 4)));
    const sides: (-1 | 1)[] = side === 0 ? [-1, 1] : [side];
    for (const sd of sides) {
      const inner: [number, number][] = [];
      const outer: [number, number][] = [];
      for (let i = 0; i <= steps; i++) {
        const s = mod(s0 + (span * i) / steps, L);
        const p = this.muestrear(s);
        const rIn = p.hw + d0M;
        const rOut = p.hw + d1M;
        inner.push(this.worldToScreen(p.x + p.rx * sd * rIn, p.y + p.ry * sd * rIn));
        outer.push(this.worldToScreen(p.x + p.rx * sd * rOut, p.y + p.ry * sd * rOut));
      }
      this.ctx.beginPath();
      inner.forEach(([x, y], i) => (i === 0 ? this.ctx.moveTo(x, y) : this.ctx.lineTo(x, y)));
      for (let i = outer.length - 1; i >= 0; i--) this.ctx.lineTo(outer[i][0], outer[i][1]);
      this.ctx.closePath();
      this.ctx.fillStyle = fill;
      this.ctx.fill();
      if (stroke) {
        this.ctx.strokeStyle = stroke;
        this.ctx.lineWidth = 1.2;
        this.ctx.stroke();
      }
    }
  }

  private esSeleccionado(capa: CapaEditor, indice: number): boolean {
    return this.seleccion.some((r) => r.capa === capa && r.indice === indice);
  }

  private esHovered(capa: CapaEditor, indice: number): boolean {
    return this.hover.ref?.capa === capa && this.hover.ref.indice === indice;
  }

  private distanciaGrada2D(s0: number, s1: number, side: -1 | 0 | 1, offsetM?: number): number {
    if (typeof offsetM === "number" && Number.isFinite(offsetM)) return offsetM;
    const isSemi = !this.track.street && (this.track.urban ?? 0) > 0;
    const sh = this.perfil.shoulderBase ?? (this.track.street ? 1.22 : isSemi ? 1.38 : 1.7);
    const L = this.track.length;
    const sm = mod(s0 + mod(s1 - s0, L) * 0.5, L);
    const p = this.muestrear(sm);
    const baseGap = (sh - 1.08) * p.hw;
    const runW = this.anchoEscapatoriaCubre(s0, s1, side) ?? 0;
    return Math.round(Math.max(4, baseGap + runW + 4.5) * 10) / 10;
  }

  private limitesLateralesVisual(ref: RefElemento, r: RangoElemento): { dIn: number; dOut: number; dragEn: "in" | "out" | null } {
    switch (ref.capa) {
      case "escapatorias":
        return { dIn: 0, dOut: r.lateralM ?? 18, dragEn: "out" };
      case "grava": {
        const off = r.lateralM ?? 0;
        const wRun = this.anchoEscapatoriaCubre(r.s0, r.s1, r.side);
        const dOut = wRun !== null ? Math.max(off + 1.5, wRun) : off + 14;
        return { dIn: off, dOut, dragEn: "in" };
      }
      case "tirasGrava":
        return { dIn: 1.2, dOut: 1.2 + (r.lateralM ?? 2.8), dragEn: "out" };
      case "pintura":
        return { dIn: 0, dOut: 9, dragEn: null };
      case "pianos":
        return { dIn: 0, dOut: Math.max(0.8, r.lateralM ?? this.perfil.kerbWidth ?? 1.35), dragEn: "out" };
      case "barreras":
        return { dIn: 4.2, dOut: 6.0, dragEn: null };
      case "margenMuro": {
        const dBase = Math.max(0.5, 5 + (r.lateralM ?? 0));
        return { dIn: dBase, dOut: dBase + 1.6, dragEn: "in" };
      }
      case "gradas": {
        const dIn = this.distanciaGrada2D(r.s0, r.s1, r.side, r.offsetM);
        return { dIn, dOut: dIn + (r.lateralM ?? 16), dragEn: "in" };
      }
      default:
        return { dIn: 0, dOut: 6, dragEn: null };
    }
  }

  private anchoEscapatoriaCubre(s0: number, s1: number, side: -1 | 0 | 1): number | null {
    const L = this.track.length;
    const expand = (a: number, b: number): [number, number][] => {
      const ma = mod(a, L);
      const mb = mod(b, L);
      return ma <= mb ? [[ma, mb]] : [[ma, L], [0, mb]];
    };
    const ia = expand(s0, s1);
    let minW: number | null = null;
    for (const rz of this.perfil.runoffZones ?? []) {
      if (side !== 0 && rz[2] !== 0 && rz[2] !== side) continue;
      const ib = expand(rz[0], rz[1]);
      let hit = false;
      for (const [x0, x1] of ia) {
        for (const [y0, y1] of ib) {
          if (Math.min(x1, y1) - Math.max(x0, y0) > 1) { hit = true; break; }
        }
        if (hit) break;
      }
      if (hit) minW = minW === null ? rz[3] : Math.min(minW, rz[3]);
    }
    return minW;
  }

  private trazarArista(s0: number, s1: number, side: -1 | 0 | 1, distM: number, color: string, widthPx: number): void {
    const L = this.track.length;
    const span = mod(s1 - s0, L);
    if (span < 0.2) return;
    const steps = Math.max(2, Math.min(180, Math.ceil(span / 4)));
    const sides: (-1 | 1)[] = side === 0 ? [-1, 1] : [side];
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = widthPx;
    for (const sd of sides) {
      this.ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const s = mod(s0 + (span * i) / steps, L);
        const p = this.muestrear(s);
        const [sx, sy] = this.worldToScreen(p.x + p.rx * sd * (p.hw + distM), p.y + p.ry * sd * (p.hw + distM));
        if (i === 0) this.ctx.moveTo(sx, sy); else this.ctx.lineTo(sx, sy);
      }
      this.ctx.stroke();
    }
  }

  dibujar(): void {
    if (!this.track || !this.perfil) return;
    const w = this.cv.clientWidth || 1;
    const h = this.cv.clientHeight || 1;
    const ctx = this.ctx;

    ctx.fillStyle = "#11161f";
    ctx.fillRect(0, 0, w, h);

    this.dibujarFondo();

    // Rejilla métrica
    const stepM = this.camScale > 2.5 ? 20 : this.camScale > 0.6 ? 50 : 200;
    const [wx0, wy1] = this.screenToWorld(0, 0);
    const [wx1, wy0] = this.screenToWorld(w, h);
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.floor(wx0 / stepM) * stepM; x <= wx1; x += stepM) {
      const [sx] = this.worldToScreen(x, 0);
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, h);
    }
    for (let y = Math.floor(wy0 / stepM) * stepM; y <= wy1; y += stepM) {
      const [, sy] = this.worldToScreen(0, y);
      ctx.moveTo(0, sy);
      ctx.lineTo(w, sy);
    }
    ctx.stroke();

    // Capas de superficie (escapatorias, grava, pintura, tiras)
    if (this.capasVisibles.escapatorias) {
      for (const [i, rz] of (this.perfil.runoffZones ?? []).entries()) {
        const sel = this.esSeleccionado("escapatorias", i);
        const hov = this.esHovered("escapatorias", i);
        this.trazarBanda(rz[0], rz[1], rz[2], 0, rz[3], sel ? "rgba(45,212,191,0.52)" : hov ? "rgba(45,212,191,0.42)" : "rgba(45,212,191,0.28)", sel || hov ? "#5eead4" : "#2dd4bf");
      }
    }
    if (this.capasVisibles.grava) {
      for (const [i, gz] of (this.perfil.gravelZones ?? []).entries()) {
        const n = Array.isArray(gz) ? { s0: gz[0], s1: gz[1], side: 0 as const, startOffset: 0 } : { side: 0 as const, startOffset: 0, ...gz };
        const sel = this.esSeleccionado("grava", i);
        const hov = this.esHovered("grava", i);
        const off = n.startOffset ?? 0;
        const wRun = this.anchoEscapatoriaCubre(n.s0, n.s1, (n.side ?? 0) as -1 | 0 | 1);
        const dOut = wRun !== null ? Math.max(off + 1.5, wRun) : off + 14;
        this.trazarBanda(n.s0, n.s1, (n.side ?? 0) as -1 | 0 | 1, off, dOut, sel ? "rgba(214,179,124,0.68)" : hov ? "rgba(214,179,124,0.54)" : "rgba(214,179,124,0.38)", sel || hov ? "#fde68a" : "#d6b37c");
      }
    }
    if (this.capasVisibles.tirasGrava) {
      for (const [i, gs] of (this.perfil.gravelStrips ?? []).entries()) {
        const n = Array.isArray(gs) ? { s0: gs[0], s1: gs[1], side: 0 as const, width: 2.8 } : { side: 0 as const, width: 2.8, ...gs };
        const sel = this.esSeleccionado("tirasGrava", i);
        const hov = this.esHovered("tirasGrava", i);
        this.trazarBanda(n.s0, n.s1, (n.side ?? 0) as -1 | 0 | 1, 1.2, 1.2 + (n.width ?? 2.8), sel ? "rgba(251,191,36,0.75)" : hov ? "rgba(251,191,36,0.6)" : "rgba(251,191,36,0.42)", sel || hov ? "#fef08a" : "#f59e0b");
      }
    }
    if (this.capasVisibles.pintura) {
      for (const [i, pz] of (this.perfil.paintZones ?? []).entries()) {
        const sel = this.esSeleccionado("pintura", i);
        const hov = this.esHovered("pintura", i);
        this.trazarBanda(pz.s0, pz.s1, pz.side, 0, 9, sel ? "rgba(56,189,248,0.6)" : hov ? "rgba(56,189,248,0.48)" : "rgba(56,189,248,0.32)", sel || hov ? "#bae6fd" : "#38bdf8");
      }
    }

    // Pista 1:1
    const nPts = this.track.xs.length;
    const izq: [number, number][] = [];
    const der: [number, number][] = [];
    for (let i = 0; i < nPts; i++) {
      const p = this.muestrear(i * this.track.ds);
      izq.push(this.worldToScreen(p.x - p.rx * p.hw, p.y - p.ry * p.hw));
      der.push(this.worldToScreen(p.x + p.rx * p.hw, p.y + p.ry * p.hw));
    }
    ctx.fillStyle = "rgba(55, 65, 81, 0.88)";
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    izq.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    for (let i = der.length - 1; i >= 0; i--) (i === der.length - 1 ? ctx.moveTo(der[i][0], der[i][1]) : ctx.lineTo(der[i][0], der[i][1]));
    ctx.closePath();
    ctx.fill("evenodd");
    ctx.stroke();

    // Línea de meta
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(izq[0][0], izq[0][1]);
    ctx.lineTo(der[0][0], der[0][1]);
    ctx.stroke();

    // Pit-lane y edificio de boxes
    if (this.capasVisibles.boxes) {
      const L = this.track.length;
      const ps = this.track.def.boxes.lado === "izquierda" ? -1 : 1;
      const sEnt = mod(this.track.pit.entry - (this.perfil.pitEntryLead ?? 0), L);
      const sSal = mod(this.track.pit.exit + (this.perfil.pitExitExtend ?? 0), L);
      const curva = this.perfil.pitInterior;
      const sep = this.track.def.id === "jeddah" ? 2.9 : 2.15;
      if (curva) {
        const ctx = this.ctx;
        ctx.save();
        ctx.beginPath();
        const largo = mod(curva[0] - sEnt, L);
        for (let d = 0; d < largo; d += 3) {
          const p = this.muestrear(sEnt + d), f = Math.min(1, d / (this.perfil.pitRampIn ?? 72));
          const lat = ps * sep * p.hw * f * f * (3 - 2 * f);
          ctx.lineTo(...this.worldToScreen(p.x + p.rx * lat, p.y + p.ry * lat));
        }
        for (const [x, y] of salidaInterior(curva, sSal, ps, sep, s => this.muestrear(s))) ctx.lineTo(...this.worldToScreen(x, y));
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#f472b6";
        ctx.stroke();
        ctx.restore();
      } else this.trazarBanda(sEnt, sSal, ps, 2.2, 7.5, "rgba(244,114,182,0.28)", "#f472b6");
      const pbr = this.perfil.pitBoxRange;
      if (pbr) {
        if (this.capaActiva === "boxes") {
          const [a, b] = this.perfil.pitLimites ?? [32, 32];
          for (const s of [pbr[0] - a, pbr[1] + b]) {
            const lat = this.muestrear(s).hw * ((this.track.def.boxes.invertido ? 4.75 : sep) - 1);
            this.trazarBanda(s - 1, s + 1, ps, lat - 4, lat + 4, "#fde047", "#fef9c3");
          }
        }
        this.trazarBanda(mod(pbr[0], L), mod(pbr[1], L), ps, 8.5, 19, "rgba(244,114,182,0.45)", "#f9a8d4");
      }
    }

    // Pianos
    if (this.capasVisibles.pianos) {
      for (const [i, kz] of (this.perfil.kerbZones ?? []).entries()) {
        const sel = this.esSeleccionado("pianos", i);
        const hov = this.esHovered("pianos", i);
        const wK = Math.max(0.8, kz.width ?? this.perfil.kerbWidth ?? 1.35);
        this.trazarBanda(kz.s0, kz.s1, kz.side, 0, wK, sel ? "rgba(248,113,113,0.9)" : hov ? "rgba(248,113,113,0.8)" : "rgba(239,68,68,0.68)", sel || hov ? "#fef08a" : "#fca5a5");
      }
    }

    // Barreras y márgenes de muro
    if (this.capasVisibles.barreras) {
      for (const [i, bz] of (this.perfil.barrierZones ?? []).entries()) {
        const sel = this.esSeleccionado("barreras", i);
        const hov = this.esHovered("barreras", i);
        const cMap: Record<string, string> = { tecpro: "#ef4444", tyres: "#f59e0b", concrete: "#e2e8f0", armco: "#a78bfa" };
        this.trazarBanda(bz.s0, bz.s1, bz.side, 4.2, 6.0, sel ? "rgba(250,204,21,0.75)" : hov ? "rgba(167,139,250,0.65)" : "rgba(167,139,250,0.45)", sel || hov ? "#fef08a" : cMap[bz.type] ?? "#a78bfa");
      }
    }
    if (this.capasVisibles.margenMuro) {
      for (const [i, wm] of (this.perfil.wallMargins ?? []).entries()) {
        const sel = this.esSeleccionado("margenMuro", i);
        const hov = this.esHovered("margenMuro", i);
        const dBase = Math.max(0.5, 5 + wm.margin);
        this.trazarBanda(wm.s0, wm.s1, wm.side, dBase, dBase + 1.6, sel ? "rgba(192,132,252,0.85)" : hov ? "rgba(192,132,252,0.68)" : "rgba(192,132,252,0.45)", sel || hov ? "#fef08a" : "#c084fc");
      }
    }

    // Gradas (manuales del perfil y automáticas de OSM)
    if (this.capasVisibles.gradas) {
      if (!this.perfil.ignoreOsmGradas && this.osmGradas.length >= 2) {
        for (const [gx, gy, glen, gdep, ang, gname] of this.osmGradas) {
          const [sx, sy] = this.worldToScreen(gx, gy);
          const pw = glen * this.camScale;
          const ph = clamp(gdep, 12, 30) * this.camScale;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(-ang);
          ctx.fillStyle = "rgba(96, 165, 250, 0.22)";
          ctx.strokeStyle = "#93c5fd";
          ctx.lineWidth = 1.3;
          ctx.setLineDash([5, 3]);
          ctx.fillRect(-pw * 0.5, -ph * 0.5, pw, ph);
          ctx.strokeRect(-pw * 0.5, -ph * 0.5, pw, ph);
          ctx.setLineDash([]);
          ctx.restore();
          if (gname && pw > 38 && this.camScale >= 0.4) {
            ctx.font = "600 10px system-ui, sans-serif";
            const tw = ctx.measureText(gname).width + 8;
            ctx.fillStyle = "rgba(15, 23, 42, 0.8)";
            ctx.fillRect(sx - tw * 0.5, sy - 7, tw, 14);
            ctx.fillStyle = "#bfdbfe";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(gname, sx, sy);
          }
        }
      }
      for (const [i, gs] of (this.perfil.grandstands ?? []).entries()) {
        const sel = this.esSeleccionado("gradas", i);
        const hov = this.esHovered("gradas", i);
        const dep = gs.depth ?? (gs.main ? 22 : 16);
        const dIn = this.distanciaGrada2D(gs.s0, gs.s1, gs.side, gs.offset);
        this.trazarBanda(gs.s0, gs.s1, gs.side, dIn, dIn + dep, sel ? "rgba(96,165,250,0.7)" : hov ? "rgba(96,165,250,0.52)" : "rgba(96,165,250,0.34)", sel || hov ? "#fef08a" : "#60a5fa");
      }
    }

    // Salchichas y pórticos
    if (this.capasVisibles.salchichas) {
      for (const [i, sk] of (this.perfil.sausageKerbs ?? []).entries()) {
        const sel = this.esSeleccionado("salchichas", i);
        const hov = this.esHovered("salchichas", i);
        const p = this.muestrear(sk.s);
        const off = p.hw + (sk.offset ?? 0.9);
        const [sx, sy] = this.worldToScreen(p.x + p.rx * sk.side * off, p.y + p.ry * sk.side * off);
        ctx.fillStyle = sel || hov ? "#fef08a" : "#f59e0b";
        ctx.strokeStyle = "#111827";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(sx, sy, sel ? 8 : hov ? 6.5 : 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    if (this.capasVisibles.vallas) {
      for (const [i, br] of (this.perfil.bridges ?? []).entries()) {
        const sel = this.esSeleccionado("vallas", i);
        const hov = this.esHovered("vallas", i);
        const p = this.muestrear(br.s);
        const [xA, yA] = this.worldToScreen(p.x - p.rx * (p.hw + 3), p.y - p.ry * (p.hw + 3));
        const [xB, yB] = this.worldToScreen(p.x + p.rx * (p.hw + 3), p.y + p.ry * (p.hw + 3));
        ctx.strokeStyle = sel || hov ? "#fef08a" : "#e2e8f0";
        ctx.lineWidth = sel ? 4.5 : hov ? 3.5 : 2.5;
        ctx.beginPath();
        ctx.moveTo(xA, yA);
        ctx.lineTo(xB, yB);
        ctx.stroke();
      }
    }

    // Marcas cada 250 m y nombres de curvas
    ctx.font = "11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let s = 250; s < this.track.length - 120; s += 250) {
      const p = this.muestrear(s);
      const [sx, sy] = this.worldToScreen(p.x, p.y);
      ctx.fillStyle = "rgba(15,23,42,0.75)";
      ctx.fillRect(sx - 16, sy - 8, 32, 16);
      ctx.fillStyle = "#cbd5e1";
      ctx.fillText(`${s}`, sx, sy);
    }

    if (this.mostrarNombresCurvas) {
      ctx.font = "600 11px system-ui, sans-serif";
      for (const c of this.curvas) {
        const p = this.muestrear(c.vertice);
        const off = p.hw + 18 / Math.max(0.4, Math.min(2, this.camScale));
        const [sx, sy] = this.worldToScreen(p.x - p.rx * c.lado * off, p.y - p.ry * c.lado * off);
        const tw = ctx.measureText(c.nombre).width + 10;
        ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
        ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(sx - tw * 0.5, sy - 9, tw, 18, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#e2e8f0";
        ctx.fillText(c.nombre, sx, sy);
      }
    }

    // Tiradores de la selección (s0, s1 y arista lateral completa)
    for (const ref of this.seleccion) {
      const r = leerRangoElemento(this.perfil, ref);
      if (!r) continue;
      if (!r.esPuntual) {
        const lim = this.limitesLateralesVisual(ref, r);
        if (lim.dragEn !== null) {
          const edgeM = lim.dragEn === "in" ? lim.dIn : lim.dOut;
          const esEdgeHov = this.hover.zona === "edge" && this.esHovered(ref.capa, ref.indice);
          this.trazarArista(r.s0, r.s1, r.side, edgeM, esEdgeHov ? "#ffffff" : "#22d3ee", esEdgeHov ? 3.8 : 2.8);

          const L = this.track.length;
          const span = mod(r.s1 - r.s0, L);
          const sMid = mod(r.s0 + span * 0.5, L);
          const sd = r.side === 0 ? 1 : r.side;
          const p = this.muestrear(sMid);
          const latD = p.hw + Math.max(0.5, edgeM);
          const [lx, ly] = this.worldToScreen(p.x + p.rx * sd * latD, p.y + p.ry * sd * latD);
          ctx.fillStyle = esEdgeHov ? "#ffffff" : "#22d3ee";
          ctx.strokeStyle = "#0f172a";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(lx, ly - 9.5);
          ctx.lineTo(lx + 9.5, ly);
          ctx.lineTo(lx, ly + 9.5);
          ctx.lineTo(lx - 9.5, ly);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#0f172a";
          ctx.font = "700 10px system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("↔", lx, ly + 0.5);
        }
        this.dibujarTiradorS(r.s1, r.side, "#fb7185", "s1", this.hover.zona === "s1" && this.esHovered(ref.capa, ref.indice));
      }
      this.dibujarTiradorS(r.s0, r.side, "#facc15", r.esPuntual ? "s" : "s0", this.hover.zona === "s0" && this.esHovered(ref.capa, ref.indice));
    }

    // Tiradores de edificio de boxes cuando la capa activa es Boxes
    if (this.capaActiva === "boxes" && this.capasVisibles.boxes) {
      const L = this.track.length;
      const ps: -1 | 1 = this.track.def.boxes.lado === "izquierda" ? -1 : 1;
      const pbr = this.perfil.pitBoxRange ?? [this.track.pit.entry + 40, this.track.pit.exit - 40];
      this.dibujarTiradorS(mod(pbr[0], L), ps, "#f472b6", "box0", this.hover.zona === "pit0", 11);
      this.dibujarTiradorS(mod(pbr[1], L), ps, "#f9a8d4", "box1", this.hover.zona === "pit1", 11);
    }

    // Previsualización de dibujo sobre la pista
    if (this.drag?.kind === "draw") {
      this.trazarBanda(
        Math.min(this.drag.s0, this.drag.s1),
        Math.max(this.drag.s0, this.drag.s1),
        this.drag.side,
        0.5,
        8,
        "rgba(34, 211, 238, 0.4)",
        "#22d3ee",
      );
    }

    // Regla métrica
    if (this.reglaPts.length > 0) {
      ctx.strokeStyle = "#22d3ee";
      ctx.lineWidth = 2;
      ctx.beginPath();
      this.reglaPts.forEach(([gx, gy], i) => {
        const [sx, sy] = this.worldToScreen(gx, gy);
        if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
      for (const [gx, gy] of this.reglaPts) {
        const [sx, sy] = this.worldToScreen(gx, gy);
        ctx.fillStyle = "#22d3ee";
        ctx.beginPath();
        ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (this.reglaPts.length >= 2) {
        const a = this.reglaPts[0];
        const b = this.reglaPts[this.reglaPts.length - 1];
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const [mx, my] = this.worldToScreen((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5);
        ctx.fillStyle = "rgba(15,23,42,0.9)";
        ctx.fillRect(mx - 32, my - 10, 64, 20);
        ctx.fillStyle = "#67e8f9";
        ctx.fillText(`${d.toFixed(1)} m`, mx, my);
      }
    }

    // Puntos de alineación y guía visual del ajuste de fondo
    if (this.herramienta === "alinear") {
      const geo = this.obtenerGeoref();
      const rad = (geo.rot * Math.PI) / 180;
      const cosR = Math.cos(rad);
      const sinR = Math.sin(rad);
      this.paresAlineacion.forEach((par, idx) => {
        const ax = this.cx + geo.dx + geo.scale * (par.srcX * cosR - par.srcY * sinR);
        const ay = this.cy + geo.dy + geo.scale * (par.srcX * sinR + par.srcY * cosR);
        const bx = this.cx + par.dstX;
        const by = this.cy + par.dstY;
        const [saX, saY] = this.worldToScreen(ax, ay);
        const [sbX, sbY] = this.worldToScreen(bx, by);
        ctx.strokeStyle = "#facc15";
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(saX, saY);
        ctx.lineTo(sbX, sbY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#facc15";
        ctx.beginPath();
        ctx.arc(sbX, sbY, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fef08a";
        ctx.fillText(`P${idx + 1}`, sbX + 10, sbY - 8);
      });
      if (this.puntoAlineacionPendiente) {
        const p = this.puntoAlineacionPendiente;
        const ax = this.cx + geo.dx + geo.scale * (p.srcX * cosR - p.srcY * sinR);
        const ay = this.cy + geo.dy + geo.scale * (p.srcX * sinR + p.srcY * cosR);
        const [saX, saY] = this.worldToScreen(ax, ay);
        ctx.fillStyle = "#fb7185";
        ctx.beginPath();
        ctx.arc(saX, saY, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      const msg = this.puntoAlineacionPendiente
        ? "Paso 2: pulsa ahora el punto equivalente en la PISTA"
        : `Alinear por puntos (${this.paresAlineacion.length} hecho${this.paresAlineacion.length === 1 ? "" : "s"}) · Paso 1: pulsa un punto reconocible en el SATÉLITE/IMAGEN`;
      this.dibujarBanner(msg, this.puntoAlineacionPendiente ? "#fb7185" : "#38bdf8");
    } else if (this.herramienta === "moverFondo") {
      this.dibujarBanner("Arrastra el fondo para acoplarlo · Alt+arrastrar para girar · Botón derecho para mover cámara", "#38bdf8");
    }

    // Lectura métrica flotante junto al cursor durante un arrastre
    if (this.dragLabel) {
      const { sx, sy, texto } = this.dragLabel;
      ctx.font = "600 12px system-ui, sans-serif";
      const tw = ctx.measureText(texto).width + 16;
      const bx = clamp(sx + 14, 8, Math.max(8, w - tw - 8));
      const by = clamp(sy - 34, 8, Math.max(8, h - 30));
      ctx.fillStyle = "rgba(15, 23, 42, 0.94)";
      ctx.strokeStyle = "#22d3ee";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, 24, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#f8fafc";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(texto, bx + 8, by + 12);
    }
  }

  private dibujarBanner(texto: string, acento: string): void {
    const ctx = this.ctx;
    const w = this.cv.clientWidth || 640;
    ctx.font = "600 12px system-ui, sans-serif";
    const tw = Math.min(w - 24, ctx.measureText(texto).width + 24);
    const x = (w - tw) * 0.5;
    const y = 10;
    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.strokeStyle = acento;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(x, y, tw, 26, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f8fafc";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(texto, w * 0.5, y + 13, tw - 12);
  }

  private dibujarTiradorS(s: number, side: -1 | 0 | 1, color: string, etiqueta: string, hover = false, radio = 8.5): void {
    const p = this.muestrear(s);
    const sd = side === 0 ? 0 : side * (p.hw * 0.65);
    const [sx, sy] = this.worldToScreen(p.x + p.rx * sd, p.y + p.ry * sd);
    const r = hover ? radio + 2 : radio;
    if (hover) {
      this.ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
      this.ctx.beginPath();
      this.ctx.arc(sx, sy, r + 4, 0, Math.PI * 2);
      this.ctx.fill();
    }
    this.ctx.fillStyle = color;
    this.ctx.strokeStyle = "#0f172a";
    this.ctx.lineWidth = 2;
    this.ctx.beginPath();
    this.ctx.arc(sx, sy, r, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.stroke();
    this.ctx.fillStyle = "#f8fafc";
    this.ctx.font = "700 10.5px system-ui, sans-serif";
    this.ctx.textAlign = "center";
    this.ctx.textBaseline = "bottom";
    this.ctx.fillText(etiqueta, sx, sy - r - 3);
  }

  private distPuntoSegmento(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
    const dx = bx - ax;
    const dy = by - ay;
    const l2 = dx * dx + dy * dy;
    if (l2 < 1e-6) return Math.hypot(px - ax, py - ay);
    const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  private hitAristaExterior(sx: number, sy: number, r: RangoElemento, edgeM: number): boolean {
    const L = this.track.length;
    const span = mod(r.s1 - r.s0, L);
    if (span < 0.2) return false;
    const steps = Math.max(3, Math.min(90, Math.ceil(span / 6)));
    const sides: (-1 | 1)[] = r.side === 0 ? [-1, 1] : [r.side];
    for (const sd of sides) {
      let prev: [number, number] | null = null;
      for (let i = 0; i <= steps; i++) {
        const s = mod(r.s0 + (span * i) / steps, L);
        const p = this.muestrear(s);
        const cur = this.worldToScreen(p.x + p.rx * sd * (p.hw + edgeM), p.y + p.ry * sd * (p.hw + edgeM));
        if (prev && this.distPuntoSegmento(sx, sy, prev[0], prev[1], cur[0], cur[1]) <= 10) {
          return true;
        }
        prev = cur;
      }
    }
    return false;
  }

  private hitPitHandle(sx: number, sy: number): "p0" | "p1" | null {
    if (this.capaActiva !== "boxes" || !this.capasVisibles.boxes) return null;
    const L = this.track.length;
    const ps: -1 | 1 = this.track.def.boxes.lado === "izquierda" ? -1 : 1;
    const pbr = this.perfil.pitBoxRange ?? [this.track.pit.entry + 40, this.track.pit.exit - 40];
    const p0 = this.muestrear(mod(pbr[0], L));
    const [x0, y0] = this.worldToScreen(p0.x + p0.rx * ps * (p0.hw * 0.65), p0.y + p0.ry * ps * (p0.hw * 0.65));
    if (Math.hypot(sx - x0, sy - y0) <= 14) return "p0";
    const p1 = this.muestrear(mod(pbr[1], L));
    const [x1, y1] = this.worldToScreen(p1.x + p1.rx * ps * (p1.hw * 0.65), p1.y + p1.ry * ps * (p1.hw * 0.65));
    if (Math.hypot(sx - x1, sy - y1) <= 14) return "p1";
    return null;
  }

  private hitHandle(sx: number, sy: number): { ref: RefElemento; modo: "s0" | "s1" | "lat"; s0Ini: number; s1Ini: number; side: -1 | 0 | 1 } | null {
    for (const ref of this.seleccion) {
      const r = leerRangoElemento(this.perfil, ref);
      if (!r) continue;
      const p0 = this.muestrear(r.s0);
      const sd = r.side === 0 ? 0 : r.side * (p0.hw * 0.65);
      const [x0, y0] = this.worldToScreen(p0.x + p0.rx * sd, p0.y + p0.ry * sd);
      if (Math.hypot(sx - x0, sy - y0) <= 14) {
        return { ref, modo: "s0", s0Ini: r.s0, s1Ini: r.s1, side: r.side };
      }
      if (!r.esPuntual) {
        const p1 = this.muestrear(r.s1);
        const [x1, y1] = this.worldToScreen(p1.x + p1.rx * sd, p1.y + p1.ry * sd);
        if (Math.hypot(sx - x1, sy - y1) <= 14) {
          return { ref, modo: "s1", s0Ini: r.s0, s1Ini: r.s1, side: r.side };
        }
        const lim = this.limitesLateralesVisual(ref, r);
        if (lim.dragEn !== null) {
          const edgeM = lim.dragEn === "in" ? lim.dIn : lim.dOut;
          const L = this.track.length;
          const span = mod(r.s1 - r.s0, L);
          const sMid = mod(r.s0 + span * 0.5, L);
          const pM = this.muestrear(sMid);
          const sdLat = r.side === 0 ? 1 : r.side;
          const latD = pM.hw + Math.max(0.5, edgeM);
          const [lx, ly] = this.worldToScreen(pM.x + pM.rx * sdLat * latD, pM.y + pM.ry * sdLat * latD);
          if (Math.hypot(sx - lx, sy - ly) <= 14 || this.hitAristaExterior(sx, sy, r, edgeM)) {
            return { ref, modo: "lat", s0Ini: r.s0, s1Ini: r.s1, side: r.side };
          }
        }
      }
    }
    return null;
  }

  private hitElemento(s: number, side: -1 | 1, distBordeM = 6): RefElemento | null {
    const ordenCapas: CapaEditor[] = ["salchichas", "pianos", "tirasGrava", "grava", "pintura", "escapatorias", "barreras", "margenMuro", "gradas", "vallas"];
    const L = this.track.length;
    const dCirc = (a: number, b: number) => Math.min(mod(a - b, L), mod(b - a, L));

    // Prioriza los ya seleccionados si el cursor está encima de su banda, y luego la capa activa
    const seleccionados = this.seleccion.filter((r) => this.capasVisibles[r.capa]);
    for (const ref of seleccionados) {
      const r = leerRangoElemento(this.perfil, ref);
      if (!r) continue;
      if (r.side !== 0 && r.side !== side && ref.capa !== "vallas") continue;
      if (r.esPuntual) {
        if (dCirc(s, r.s0) <= 16 && distBordeM <= 14) return ref;
      } else {
        const a = mod(r.s0, L);
        const b = mod(r.s1, L);
        const dentroS = a <= b ? (s >= a - 4 && s <= b + 4) : (s >= a - 4 || s <= b + 4);
        const lim = this.limitesLateralesVisual(ref, r);
        const dMin = lim.dIn === 0 ? -4 : lim.dIn - 4;
        if (dentroS && distBordeM >= dMin && distBordeM <= lim.dOut + 6) return ref;
      }
    }

    const listaOrden = [this.capaActiva, ...ordenCapas.filter((c) => c !== this.capaActiva)];
    for (const capa of listaOrden) {
      if (!this.capasVisibles[capa]) continue;
      const lista = obtenerListaCapa(this.perfil, capa);
      for (let i = 0; i < lista.length; i++) {
        const ref: RefElemento = { capa, indice: i };
        const r = leerRangoElemento(this.perfil, ref);
        if (!r) continue;
        if (r.side !== 0 && r.side !== side && capa !== "vallas") continue;
        if (r.esPuntual) {
          if (dCirc(s, r.s0) <= 16 && distBordeM <= 16) return ref;
        } else {
          const a = mod(r.s0, L);
          const b = mod(r.s1, L);
          const dentroS = a <= b ? (s >= a - 4 && s <= b + 4) : (s >= a - 4 || s <= b + 4);
          const lim = this.limitesLateralesVisual(ref, r);
          const dMin = lim.dIn === 0 ? -4 : lim.dIn - 4;
          if (dentroS && distBordeM >= dMin && distBordeM <= lim.dOut + 6) return ref;
        }
      }
    }
    return null;
  }

  private actualizarHover(sx: number, sy: number, gx: number, gy: number): void {
    const prevRef = this.hover.ref;
    const prevZona = this.hover.zona;
    let nextRef: RefElemento | null = null;
    let nextZona: typeof prevZona = null;

    if (this.herramienta === "seleccionar") {
      const pit = this.hitPitHandle(sx, sy);
      if (pit) {
        nextZona = pit === "p0" ? "pit0" : "pit1";
      } else {
        const h = this.hitHandle(sx, sy);
        if (h) {
          nextRef = h.ref;
          nextZona = h.modo === "lat" ? "edge" : h.modo;
        } else {
          const proj = this.proyectarEnPista(gx, gy);
          if (proj.latM <= proj.hw + 180) {
            const elHit = this.hitElemento(proj.s, proj.side, Math.max(0, proj.latM - proj.hw));
            if (elHit) {
              nextRef = elHit;
              nextZona = "body";
            }
          }
        }
      }
    }

    const igual =
      prevZona === nextZona &&
      ((!prevRef && !nextRef) || (prevRef && nextRef && prevRef.capa === nextRef.capa && prevRef.indice === nextRef.indice));
    if (!igual) {
      this.hover = { ref: nextRef, zona: nextZona };
      this.actualizarCursor();
      this.dibujar();
    }
  }

  private enlazarEventos(): void {
    window.addEventListener("keydown", (e) => {
      if (e.code === "Space" && (document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "SELECT")) {
        this.spaceDown = true;
      }
    });
    window.addEventListener("keyup", (e) => {
      if (e.code === "Space") this.spaceDown = false;
    });

    this.cv.addEventListener("contextmenu", (e) => e.preventDefault());

    this.cv.addEventListener("mousedown", (e) => {
      const rect = this.cv.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const [gx, gy] = this.screenToWorld(sx, sy);

      if (e.button === 1 || e.button === 2 || this.spaceDown) {
        this.drag = {
          kind: "pan",
          sx: e.clientX,
          sy: e.clientY,
          cx0: this.camX,
          cy0: this.camY,
          rightBtn: e.button === 2,
          rx0: sx,
          ry0: sy,
        };
        this.actualizarCursor();
        return;
      }

      if (this.herramienta === "regla") {
        if (this.reglaPts.length >= 2) this.reglaPts = [];
        this.reglaPts.push([gx, gy]);
        this.dibujar();
        return;
      }

      if (this.herramienta === "moverFondo") {
        const geoIni = this.obtenerGeoref();
        const [refX, refY] = this.worldToScreen(this.cx + geoIni.dx, this.cy + geoIni.dy);
        const ang0 = Math.atan2(-(sy - refY), sx - refX);
        this.drag = {
          kind: "moveBg",
          modo: e.altKey ? "rotar" : "mover",
          sx: e.clientX,
          sy: e.clientY,
          geoIni,
          ang0,
        };
        this.actualizarCursor();
        return;
      }

      if (this.herramienta === "alinear") {
        if (!this.puntoAlineacionPendiente) {
          const [rawX, rawY] = this.screenToRawFondo(sx, sy);
          this.puntoAlineacionPendiente = { srcX: rawX, srcY: rawY };
        } else {
          this.paresAlineacion.push({
            srcX: this.puntoAlineacionPendiente.srcX,
            srcY: this.puntoAlineacionPendiente.srcY,
            dstX: gx - this.cx,
            dstY: gy - this.cy,
          });
          this.puntoAlineacionPendiente = null;
          if (this.paresAlineacion.length === 1) {
            const par = this.paresAlineacion[0];
            const base = this.obtenerGeoref();
            const rad = (base.rot * Math.PI) / 180;
            const rx = base.scale * (par.srcX * Math.cos(rad) - par.srcY * Math.sin(rad));
            const ry = base.scale * (par.srcX * Math.sin(rad) + par.srcY * Math.cos(rad));
            this.opts.onActualizarGeoref(
              {
                ...base,
                dx: Math.round((par.dstX - rx) * 100) / 100,
                dy: Math.round((par.dstY - ry) * 100) / 100,
              },
              true,
            );
          } else {
            const fit = calcularAlineacionSimilitud(this.paresAlineacion, this.fijarEscalaFondo);
            if (fit) {
              const base = this.obtenerGeoref();
              this.opts.onActualizarGeoref({ ...base, ...fit }, true);
            }
          }
        }
        this.dibujar();
        return;
      }

      const pitHit = this.hitPitHandle(sx, sy);
      if (pitHit) {
        const L = this.track.length;
        const pbr = this.perfil.pitBoxRange ?? [this.track.pit.entry + 40, this.track.pit.exit - 40];
        this.drag = { kind: "pit", modo: pitHit, rangeIni: [mod(pbr[0], L), mod(pbr[1], L)] };
        this.actualizarCursor();
        return;
      }

      const hHit = this.hitHandle(sx, sy);
      if (hHit) {
        this.drag = { kind: "handle", ...hHit };
        this.actualizarCursor();
        return;
      }

      const proj = this.proyectarEnPista(gx, gy);

      if (this.herramienta === "dibujar") {
        if (!CAPAS_MAP[this.capaActiva].esLista) return;
        const snap = this.aplicarIman(proj.s);
        this.drag = { kind: "draw", s0: snap.s, s1: snap.s, side: proj.side };
        this.dibujar();
        return;
      }

      if (proj.latM <= proj.hw + 180) {
        const elHit = this.hitElemento(proj.s, proj.side, Math.max(0, proj.latM - proj.hw));
        if (elHit) {
          if (e.shiftKey) {
            const ya = this.seleccion.some((r) => r.capa === elHit.capa && r.indice === elHit.indice);
            const nueva = ya
              ? this.seleccion.filter((r) => !(r.capa === elHit.capa && r.indice === elHit.indice))
              : [...this.seleccion, elHit];
            this.opts.onSeleccionar(nueva, proj.s, proj.side);
          } else {
            this.opts.onSeleccionar([elHit], proj.s, proj.side);
            const r = leerRangoElemento(this.perfil, elHit);
            if (r) {
              this.drag = {
                kind: "body",
                ref: elHit,
                sIni: proj.s,
                downX: e.clientX,
                downY: e.clientY,
                movido: false,
                sideIni: r.side,
                deltaS: 0,
                nuevoSide: undefined,
              };
              this.actualizarCursor();
            }
          }
          return;
        }
      }

      // Si no pulsó ningún elemento, desplazar el mapa (pan) y reportar la estación
      this.drag = { kind: "pan", sx: e.clientX, sy: e.clientY, cx0: this.camX, cy0: this.camY };
      this.actualizarCursor();
      if (proj.latM <= proj.hw + 18) {
        this.opts.onSeleccionar([], proj.s, proj.side);
      }
    });

    window.addEventListener("mousemove", (e) => {
      if (!this.track) return;
      const rect = this.cv.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const [gx, gy] = this.screenToWorld(sx, sy);

      if (sx >= 0 && sy >= 0 && sx <= rect.width && sy <= rect.height) {
        const proj = this.proyectarEnPista(gx, gy);
        const reglaM =
          this.reglaPts.length === 1
            ? Math.hypot(gx - this.reglaPts[0][0], gy - this.reglaPts[0][1])
            : this.reglaPts.length >= 2
              ? Math.hypot(this.reglaPts[1][0] - this.reglaPts[0][0], this.reglaPts[1][1] - this.reglaPts[0][1])
              : null;
        this.opts.onCursorInfo({
          s: proj.s,
          side: proj.side,
          anchoM: proj.hw * 2,
          distBordeM: Math.max(0, proj.latM - proj.hw),
          reglaM,
          imanTxt: this.imanTxtActual,
        });
        if (!this.drag) this.actualizarHover(sx, sy, gx, gy);
      }

      if (!this.drag) return;
      if (this.drag.kind === "pan") {
        this.camX = this.drag.cx0 - (e.clientX - this.drag.sx) / this.camScale;
        this.camY = this.drag.cy0 + (e.clientY - this.drag.sy) / this.camScale;
        this.dibujar();
      } else if (this.drag.kind === "moveBg") {
        const g0 = this.drag.geoIni;
        if (this.drag.modo === "mover") {
          const dx = Math.round((g0.dx + (e.clientX - this.drag.sx) / this.camScale) * 100) / 100;
          const dy = Math.round((g0.dy - (e.clientY - this.drag.sy) / this.camScale) * 100) / 100;
          this.opts.onActualizarGeoref({ ...g0, dx, dy }, false);
        } else {
          const [refX, refY] = this.worldToScreen(this.cx + g0.dx, this.cy + g0.dy);
          const ang = Math.atan2(-(sy - refY), sx - refX);
          let deltaDeg = ((ang - this.drag.ang0) * 180) / Math.PI;
          if (deltaDeg > 180) deltaDeg -= 360;
          if (deltaDeg < -180) deltaDeg += 360;
          const rot = Math.round((g0.rot + deltaDeg) * 100) / 100;
          this.opts.onActualizarGeoref({ ...g0, rot }, false);
        }
      } else if (this.drag.kind === "handle") {
        const proj = this.proyectarEnPista(gx, gy);
        const libreTxt = e.altKey ? " · Alt: libre" : "";
        if (this.drag.modo === "lat") {
          const distBorde = Math.max(0, proj.latM - proj.hw);
          if (this.drag.ref.capa === "gradas") {
            const valR = Math.round(clamp(distBorde, 0, 150) * 10) / 10;
            this.dragLabel = { sx, sy, texto: `Distancia pista: ${valR.toFixed(1)} m${libreTxt}` };
            this.opts.onModificarRango(this.drag.ref, { offsetM: valR }, false, e.altKey);
          } else {
            const distPos = Math.max(0.4, distBorde);
            const val =
              this.drag.ref.capa === "margenMuro"
                ? distPos - 5
                : this.drag.ref.capa === "tirasGrava"
                  ? Math.max(0.5, distPos - 1.2)
                  : distPos;
            const valR = Math.round(val * 10) / 10;
            const etq =
              this.drag.ref.capa === "grava"
                ? "Inicio grava"
                : this.drag.ref.capa === "margenMuro"
                  ? "Margen muro"
                  : "Ancho";
            this.dragLabel = { sx, sy, texto: `${etq}: ${valR.toFixed(1)} m${libreTxt}` };
            this.opts.onModificarRango(this.drag.ref, { lateralM: valR }, false, e.altKey);
          }
        } else {
          const snap = e.altKey ? { s: Math.round(proj.s * 10) / 10, etiqueta: null } : this.aplicarIman(proj.s, this.drag.ref);
          this.imanTxtActual = snap.etiqueta;
          this.dragLabel = {
            sx,
            sy,
            texto: `${this.drag.modo === "s0" ? "Inicio s0" : "Fin s1"}: ${Math.round(snap.s)} m${snap.etiqueta ? ` (${snap.etiqueta})` : libreTxt}`,
          };
          this.opts.onModificarRango(
            this.drag.ref,
            this.drag.modo === "s0" ? { s0: snap.s } : { s1: snap.s },
            false,
            e.altKey,
          );
        }
      } else if (this.drag.kind === "body") {
        if (!this.drag.movido && Math.hypot(e.clientX - this.drag.downX, e.clientY - this.drag.downY) < 4) return;
        this.drag.movido = true;
        const proj = this.proyectarEnPista(gx, gy);
        const L = this.track.length;
        let dS = proj.s - this.drag.sIni;
        if (dS > L * 0.5) dS -= L;
        if (dS < -L * 0.5) dS += L;
        const stepS = Math.round(dS * 10) / 10;
        const incS = stepS - this.drag.deltaS;
        this.drag.deltaS = stepS;

        const pCur = this.muestrear(proj.s);
        const latSigned = (gx - pCur.x) * pCur.rx + (gy - pCur.y) * pCur.ry;
        let nuevoSide: -1 | 0 | 1 | undefined = undefined;
        if (this.drag.sideIni !== 0 && Math.abs(latSigned) > pCur.hw * 0.45) {
          const candSide = latSigned >= 0 ? 1 : -1;
          if (candSide !== (this.drag.nuevoSide ?? this.drag.sideIni)) {
            nuevoSide = candSide;
            this.drag.nuevoSide = candSide;
          }
        }
        const ladoAct = this.drag.nuevoSide ?? this.drag.sideIni;
        const ladoTxt = ladoAct === 0 ? "Ambos" : ladoAct > 0 ? "Der (+1)" : "Izq (-1)";
        this.dragLabel = {
          sx,
          sy,
          texto: `Mover: ${stepS >= 0 ? "+" : ""}${Math.round(stepS)} m · ${ladoTxt}${e.altKey ? " · Alt: libre" : ""}`,
        };
        if (Math.abs(incS) >= 0.05 || nuevoSide !== undefined) {
          this.opts.onMoverElemento(this.drag.ref, incS, nuevoSide, false, e.altKey);
        }
      } else if (this.drag.kind === "pit") {
        const proj = this.proyectarEnPista(gx, gy);
        const sSnap = e.altKey ? Math.round(proj.s) : this.aplicarIman(proj.s).s;
        const next: [number, number] =
          this.drag.modo === "p0" ? [Math.round(sSnap), this.drag.rangeIni[1]] : [this.drag.rangeIni[0], Math.round(sSnap)];
        this.dragLabel = { sx, sy, texto: `Edificio boxes ${this.drag.modo === "p0" ? "inicio" : "fin"}: ${Math.round(sSnap)} m` };
        this.opts.onModificarBoxes({ pitBoxRange: next }, false);
      } else if (this.drag.kind === "draw") {
        const proj = this.proyectarEnPista(gx, gy);
        const snap = this.aplicarIman(proj.s);
        this.imanTxtActual = snap.etiqueta;
        this.drag.s1 = snap.s;
        this.dragLabel = {
          sx,
          sy,
          texto: `Nuevo tramo: ${Math.round(Math.min(this.drag.s0, this.drag.s1))}–${Math.round(Math.max(this.drag.s0, this.drag.s1))} m`,
        };
        this.dibujar();
      }
    });

    window.addEventListener("mouseup", (e) => {
      if (!this.drag) return;
      const d = this.drag;
      this.drag = null;
      this.dragLabel = null;
      this.imanTxtActual = null;
      this.actualizarCursor();
      if (d.kind === "pan" && d.rightBtn && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5) {
        const rect = this.cv.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const [gx, gy] = this.screenToWorld(sx, sy);
        const proj = this.proyectarEnPista(gx, gy);
        const hit =
          proj.latM <= proj.hw + 180 ? this.hitElemento(proj.s, proj.side, Math.max(0, proj.latM - proj.hw)) : null;
        if (hit && !this.esSeleccionado(hit.capa, hit.indice)) {
          this.opts.onSeleccionar([hit], proj.s, proj.side);
        }
        this.opts.onMenuContextual(e.clientX, e.clientY, hit ?? this.seleccion[0] ?? null);
      } else if (d.kind === "handle") {
        this.opts.onModificarRango(d.ref, {}, true, e.altKey);
      } else if (d.kind === "body") {
        if (d.movido) this.opts.onMoverElemento(d.ref, 0, undefined, true, e.altKey);
      } else if (d.kind === "pit") {
        this.opts.onModificarBoxes({}, true);
      } else if (d.kind === "draw") {
        this.opts.onCrearElemento(this.capaActiva, d.s0, d.s1, d.side);
      } else if (d.kind === "moveBg") {
        this.opts.onActualizarGeoref(this.obtenerGeoref(), true);
      }
      this.dibujar();
    });

    this.cv.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const rect = this.cv.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const [wx, wy] = this.screenToWorld(sx, sy);
        const f = e.deltaY < 0 ? 1.15 : 1 / 1.15;
        this.camScale = clamp(this.camScale * f, 0.08, 25);
        const [wx2, wy2] = this.screenToWorld(sx, sy);
        this.camX += wx - wx2;
        this.camY += wy - wy2;
        this.dibujar();
      },
      { passive: false },
    );
  }
}
