// Medidas del mapa 3D para exportar a JSON. Todo se queda en el dispositivo: no se envía nada.

/** Percentil p (0 a 1) de una lista. */
export function percentil(lista: ArrayLike<number>, p: number) {
  if (!lista.length) return 0;
  const s = Float64Array.from(lista).sort();
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))];
}

export interface Resumen { fotogramas: number; segundos: number; fps: number; mediana: number; p95: number; p99: number; pausas: number; peor: number }
const r1 = (x: number) => Math.round(x * 10) / 10;
/** Intervalos entre fotogramas (ms). pausas: los de más de 100 ms. */
export function resume(ms: ArrayLike<number>): Resumen {
  let total = 0, pausas = 0, peor = 0;
  for (let i = 0; i < ms.length; i++) { total += ms[i]; if (ms[i] > 100) pausas++; if (ms[i] > peor) peor = ms[i]; }
  return {
    fotogramas: ms.length, segundos: r1(total / 1000), fps: total ? r1(1000 * ms.length / total) : 0,
    mediana: r1(percentil(ms, 0.5)), p95: r1(percentil(ms, 0.95)), p99: r1(percentil(ms, 0.99)), pausas, peor: r1(peor),
  };
}

const MAX = 20 * 60 * 144; // 20 minutos a 144 Hz por escena
/** Intervalos agrupados por escena (cámara, clima, calidad…). */
export class Registro {
  private escenas = new Map<string, { datos: Record<string, unknown>; ms: number[]; tris: number; llamadas: number }>();
  private previo = 0;
  /** El siguiente intervalo no cuenta: pausa, pestaña oculta o cambio de escena. */
  corta() { this.previo = 0; }
  fotograma(ahora: number, datos: Record<string, unknown>, tris: number, llamadas: number) {
    const ms = this.previo ? ahora - this.previo : 0;
    this.previo = ahora;
    if (ms <= 0) return;
    const clave = JSON.stringify(datos);
    let e = this.escenas.get(clave);
    if (!e) this.escenas.set(clave, (e = { datos, ms: [], tris: 0, llamadas: 0 }));
    if (e.ms.length >= MAX) return;
    e.ms.push(ms); e.tris += tris; e.llamadas += llamadas;
  }
  vacia() { this.escenas.clear(); this.previo = 0; }
  todos() { return [...this.escenas.values()].flatMap((e) => e.ms); }
  informe() {
    return [...this.escenas.values()].map((e) => ({
      ...e.datos, ...resume(e.ms), triangulos: Math.round(e.tris / Math.max(1, e.ms.length)), llamadas: Math.round(e.llamadas / Math.max(1, e.ms.length)),
    }));
  }
}

// ---------- memoria de GPU ----------

type Clase = "texturas" | "geometria" | "superficies";
/** Bytes por píxel de los formatos internos de WebGL2 que usa three. Los comprimidos llegan con su tamaño exacto. */
const BYTES: Record<string, number> = {
  R8: 1, R8UI: 1, RG8: 2, RGB8: 3, SRGB8: 3, RGBA8: 4, SRGB8_ALPHA8: 4, RGB10_A2: 4, R11F_G11F_B10F: 4, RGB9_E5: 4, RGB565: 2, RGBA4: 2, RGB5_A1: 2,
  R16F: 2, RG16F: 4, RGB16F: 6, RGBA16F: 8, R32F: 4, RG32F: 8, RGB32F: 12, RGBA32F: 16, R32UI: 4, RGBA32UI: 16,
  DEPTH_COMPONENT16: 2, DEPTH_COMPONENT24: 4, DEPTH_COMPONENT32F: 4, DEPTH24_STENCIL8: 4, DEPTH32F_STENCIL8: 8,
  RED: 1, RG: 2, RGB: 3, RGBA: 4, LUMINANCE: 1, ALPHA: 1,
};
export const bytesNivel = (bpp: number, w: number, h: number, capas = 1) => Math.max(1, w) * Math.max(1, h) * capas * bpp;
/** Bytes de una textura con sus niveles de detalle. */
export function bytesTextura(bpp: number, niveles: number, w: number, h: number, capas = 1, volumen = false) {
  let t = 0;
  for (let i = 0; i < niveles; i++) t += bytesNivel(bpp, w >> i, h >> i, volumen ? Math.max(1, capas >> i) : capas);
  return t;
}

export interface MemoriaGpu { texturas: number; geometria: number; superficies: number; lienzo: number; total: number; pico: number }

/**
 * Cuenta lo que se reserva en la GPU mirando las llamadas de WebGL: tamaño, formato final y niveles reales, con las sombras y
 * las superficies de los efectos. Es una estimación: el controlador añade alineación y compresión propias. Solo se
 * pone al medir. Las llamadas de cada fotograma no pasan por aquí.
 */
export function cuentaGpu(gl: any) {
  const bpp = new Map<number, number>();
  for (const [k, v] of Object.entries(BYTES)) if (gl[k] !== undefined) bpp.set(gl[k], v);
  const objetos = new Map<object, { clase: Clase; bytes: number }>();
  const suma: Record<Clase, number> = { texturas: 0, geometria: 0, superficies: 0 };
  let pico = 0;
  const lienzo = () => {
    const a = gl.getContextAttributes?.(), n = a?.antialias ? gl.getParameter(gl.SAMPLES) || 1 : 0;
    return gl.drawingBufferWidth * gl.drawingBufferHeight * (4 * (2 + n) + (a?.depth ? 4 * Math.max(1, n) : 0));
  };
  const total = () => suma.texturas + suma.geometria + suma.superficies;
  const pon = (o: object | null, clase: Clase, bytes: number, anade = false) => {
    if (!o) return;
    const e = objetos.get(o);
    if (e) { suma[e.clase] -= e.bytes; if (anade) bytes += e.bytes; clase = e.clase === "superficies" ? "superficies" : clase; }
    objetos.set(o, { clase, bytes }); suma[clase] += bytes;
    pico = Math.max(pico, total());
  };
  const quita = (o: object | null) => { const e = o && objetos.get(o); if (e) { suma[e.clase] -= e.bytes; objetos.delete(o); } };
  const cubo = (t: number) => t === gl.TEXTURE_CUBE_MAP || (t >= gl.TEXTURE_CUBE_MAP_POSITIVE_X && t < gl.TEXTURE_CUBE_MAP_POSITIVE_X + 6);
  const activa = (t: number) => gl.getParameter(cubo(t) ? gl.TEXTURE_BINDING_CUBE_MAP : t === gl.TEXTURE_3D ? gl.TEXTURE_BINDING_3D : t === gl.TEXTURE_2D_ARRAY ? gl.TEXTURE_BINDING_2D_ARRAY : gl.TEXTURE_BINDING_2D);
  const envuelve = (nombre: string, despues: (...a: any[]) => void) => {
    const f = gl[nombre];
    if (typeof f !== "function") return;
    gl[nombre] = (...a: any[]) => { const r = f.apply(gl, a); try { despues(...a); } catch { /* medir nunca rompe el dibujo */ } return r; };
  };
  envuelve("texStorage2D", (t, n, f, w, h) => pon(activa(t), "texturas", bytesTextura(bpp.get(f) ?? (formatoComprimido(gl, f)), n, w, h, cubo(t) ? 6 : 1)));
  envuelve("texStorage3D", (t, n, f, w, h, d) => pon(activa(t), "texturas", bytesTextura(bpp.get(f) ?? formatoComprimido(gl, f), n, w, h, d, t === gl.TEXTURE_3D)));
  envuelve("texImage2D", (t, nivel, f, ...r) => {
    const fuente = r.length < 5 ? r[r.length - 1] : null, w = fuente ? fuente.videoWidth ?? fuente.width : r[0], h = fuente ? fuente.videoHeight ?? fuente.height : r[1];
    pon(activa(t), "texturas", bytesNivel(bpp.get(f) ?? 4, w, h), nivel > 0 || (cubo(t) && t !== gl.TEXTURE_CUBE_MAP_POSITIVE_X));
  });
  envuelve("compressedTexImage2D", (t, nivel, _f, _w, _h, _b, datos) => pon(activa(t), "texturas", datos?.byteLength ?? 0, nivel > 0));
  envuelve("bufferData", (t, d) => pon(gl.getParameter(t === gl.ELEMENT_ARRAY_BUFFER ? gl.ELEMENT_ARRAY_BUFFER_BINDING : t === gl.UNIFORM_BUFFER ? gl.UNIFORM_BUFFER_BINDING : gl.ARRAY_BUFFER_BINDING), "geometria", typeof d === "number" ? d : d?.byteLength ?? 0));
  envuelve("renderbufferStorage", (_t, f, w, h) => pon(gl.getParameter(gl.RENDERBUFFER_BINDING), "superficies", bytesNivel(bpp.get(f) ?? 4, w, h)));
  envuelve("renderbufferStorageMultisample", (_t, n, f, w, h) => pon(gl.getParameter(gl.RENDERBUFFER_BINDING), "superficies", bytesNivel(bpp.get(f) ?? 4, w, h, Math.max(1, n))));
  // una textura que se engancha a un búfer es una superficie de dibujo (sombra, efectos, entorno reflejado)
  envuelve("framebufferTexture2D", (_t, _a, _tt, tex) => {
    const e: { clase: Clase; bytes: number } | undefined = tex && objetos.get(tex);
    if (e && e.clase !== "superficies") { suma[e.clase] -= e.bytes; e.clase = "superficies"; suma.superficies += e.bytes; }
  });
  for (const n of ["deleteTexture", "deleteBuffer", "deleteRenderbuffer"]) envuelve(n, quita);
  return {
    lee(): MemoriaGpu { const l = lienzo(); return { ...suma, lienzo: l, total: total() + l, pico: pico + l }; },
    /** Al perderse el contexto, la GPU lo ha soltado todo. */
    vacia() { objetos.clear(); suma.texturas = suma.geometria = suma.superficies = 0; },
  };
}
/** Bytes por píxel de un formato comprimido reservado con texStorage: ASTC 4×4, BC7 y ETC2 con alfa, 1; ETC2 y DXT1 sin alfa, medio. */
function formatoComprimido(gl: any, f: number) {
  const etc = gl.getExtension("WEBGL_compressed_texture_etc"), dxt = gl.getExtension("WEBGL_compressed_texture_s3tc");
  return f === etc?.COMPRESSED_RGB8_ETC2 || f === dxt?.COMPRESSED_RGB_S3TC_DXT1_EXT || f === dxt?.COMPRESSED_RGBA_S3TC_DXT1_EXT ? 0.5 : 1;
}

/** Datos del dispositivo que hacen falta para comparar dos medidas. */
export function dispositivo(gl: any) {
  const n = navigator as any, d = gl?.getExtension?.("WEBGL_debug_renderer_info"), memoria = (performance as any).memory;
  return {
    navegador: n.userAgent, instalada: matchMedia("(display-mode: standalone)").matches, nucleos: n.hardwareConcurrency, ramGB: n.deviceMemory,
    pantalla: `${screen.width}x${screen.height}`, densidad: devicePixelRatio, gpu: gl ? gl.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : null,
    memoriaJs: memoria?.usedJSHeapSize ?? null,
  };
}

/** Descarga el JSON. En Android queda en Descargas. */
export function guardaJson(nombre: string, datos: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 1)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url; a.download = nombre;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
