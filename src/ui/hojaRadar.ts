// Radar meteorológico, el mismo en la sesión, en la parrilla y en la reunión de estrategia: la hoja con la animación de los
// últimos 30 minutos y la previsión del meteorólogo, y el radar en pequeño que la abre.
import { dirName } from "./common";
import { Rng } from "../sim/rng";
import type { Track } from "../sim/track";
import { forecast, frameBetween, radarFrame, type RadarFrame, type WeatherState } from "../sim/weather";
import { renderField, colorize, terrain, terrainRGB, paintBands, RADAR_STEPS, fmtHour } from "./radar";
import { RadarFrames } from "./radarAnim";

export interface OpcionesRadar {
  w: WeatherState;
  track: Track;
  /** Lo bueno que es tu meteorólogo. */
  meteo: number;
  /** Semilla de la previsión (con su propio generador: mirarla no puede cambiar la carrera). */
  semilla: () => number;
  /** Fotogramas ya dibujados (bandas de color), por vista e instante: sobreviven a cerrar y abrir la hoja. */
  cache: Map<string, Uint8Array>;
  abrir: (html: string, wire: (el: HTMLElement) => void) => void;
}

export function hojaRadar(o: OpcionesRadar) {
  const { w, track } = o;
  const pts = track.ms.filter((_, i) => i % 3 === 0).map((m) => [m.x / 1000, m.y / 1000] as [number, number]);
  // previsión y fotogramas: se rehacen mientras la hoja sigue abierta y la sesión corre (el de ahora cada 30 s de
  // reloj, la previsión cada minuto)
  const fcBars = () => {
    const f = forecast(w, o.meteo, new Rng(o.semilla()), 30, [0, 5, 10, 15, 20, 25, 30, 40, 50, 60], pts);
    return f.horizons.map((h, i) => `<div><span>${Math.round(f.prob[i] * 100)}%</span><i style="height:${Math.max(2, f.prob[i] * 46)}px;opacity:${0.4 + Math.min(0.6, f.p50[i] / 8)}"></i><span>${h === 0 ? "ya" : "+" + h}</span></div>`).join("");
  };
  /** Paso de la animación (min de reloj): entre los fotogramas de cada minuto, los intermedios salen de frameBetween. */
  const STEP = 0.25;
  /** Velocidad de la animación: minutos de reloj por segundo (los 30 min en 5 s). */
  const SPEED = 6;
  // fotogramas guardados (uno por minuto, los últimos 30) + ahora, y los instantes de la animación
  let keys: RadarFrame[] = [], times: number[] = [], keyTimes = new Set<string>();
  const tk = (t: number) => t.toFixed(3);
  const buildFrames = () => {
    const now = radarFrame(w);
    keys = [...w.history.filter((h) => w.clock - h.clock <= 30.5 && w.clock - h.clock > 1e-6), now];
    times = [];
    for (let k = 0; k < keys.length - 1; k++) for (let t = keys[k].clock; t < keys[k + 1].clock - 1e-6; t += STEP) times.push(t);
    times.push(now.clock);
    keyTimes = new Set(keys.map((f) => tk(f.clock)));
  };
  buildFrames();
  const nowT = () => times[times.length - 1];
  /** El campo en el instante t: el fotograma guardado si lo hay; si no, reconstruido entre los dos que lo rodean. */
  const frameAt = (t: number): RadarFrame => {
    let k = keys.length - 1;
    while (k > 0 && keys[k].clock > t + 1e-6) k--;
    return Math.abs(keys[k].clock - t) < 1e-6 || k === keys.length - 1 ? keys[k] : frameBetween(keys[k], keys[k + 1], t);
  };
  const radarInfo = () => `Últimos ${Math.round(w.clock - keys[0].clock)} min: una imagen por minuto y los pasos intermedios cada 15 s. Viento en altura ${w.windSpeed.toFixed(0)} km/h hacia ${dirName(w.windDir)}.`;
  let fcClock = w.clock;
  let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
  for (let i = 0; i < track.xs.length; i++) { minx = Math.min(minx, track.xs[i]); maxx = Math.max(maxx, track.xs[i]); miny = Math.min(miny, track.ys[i]); maxy = Math.max(maxy, track.ys[i]); }
  const tcx = (minx + maxx) / 2000, tcy = (miny + maxy) / 2000;
  const views = {
    reg: { cx: 0, cy: 0, R: 40, rings: [10, 20, 30, 40], scale: 10, S: 240 },
    cir: { cx: tcx, cy: tcy, R: (Math.max(maxx - minx, maxy - miny) / 2000) * 1.7, rings: [] as number[], scale: 1, S: 160 },
  };
  let view: keyof typeof views = "reg";
  const ck = (t: number) => `${view}|${tk(t)}`;
  const job = (t: number) => { const v = views[view]; return { key: ck(t), frame: frameAt(t), cx: v.cx, cy: v.cy, R: v.R, S: v.S }; };
  // fondo de mapa y lienzo de cada vista, una vez
  const bgs: Partial<Record<keyof typeof views, { bg: Uint8ClampedArray; img: ImageData; cv: HTMLCanvasElement }>> = {};
  const layer = () => {
    const v = views[view];
    if (!bgs[view]) { const c = document.createElement("canvas"); c.width = c.height = v.S; bgs[view] = { bg: terrainRGB(v.cx, v.cy, v.R, v.S), img: new ImageData(v.S, v.S), cv: c }; }
    return bgs[view]!;
  };
  let cur = nowT();
  let playing = keys.length > 1;
  const legend = RADAR_STEPS.map(([v, col]) => `<div style="background:${col}"><span>${v}</span></div>`).join("");
  o.abrir(`<div class="row"><span class="tab">Radar meteorológico</span><span class="grow"></span><div class="seg" id="rv" style="margin:0"><button data-v="reg" class="on">40 km</button><button data-v="cir">Circuito</button></div></div>
    <canvas id="radar" class="radar" style="margin-top:6px"></canvas>
    <div class="row" style="margin-top:4px"><button id="rplay" style="min-width:44px">${playing ? "⏸" : "▶"}</button><input type="range" id="rslide" class="grow" min="${times[0]}" max="${nowT()}" step="any" value="${cur}"><span class="mono small" id="rlab"></span></div>
    <div class="rlegend">${legend}<em>mm/h</em></div>
    <div class="small dim" style="margin:4px 0" id="rinfo">${radarInfo()}</div>
    <h2>Previsión de tu meteorólogo (lluvia en algún punto del circuito)</h2>
    <div class="fc" id="rfc">${fcBars()}</div>
    <div class="small dim" style="margin:6px 0">Extrapola lo que ve el radar; no sabe qué chubascos nacerán ni cuándo se desharán. Lisos hasta ~0,15 mm de agua en pista, intermedios ~0,15–1 mm, lluvia por encima.</div>
    <button data-close style="width:100%">Cerrar</button>`, (el) => {
    const cv = el.querySelector<HTMLCanvasElement>("#radar")!;
    const slide = el.querySelector<HTMLInputElement>("#rslide")!;
    const lab = el.querySelector<HTMLElement>("#rlab")!;
    const playBtn = el.querySelector<HTMLButtonElement>("#rplay")!;
    let drawn = "";
    const painter = new RadarFrames(o.cache, (key) => { if (key.startsWith(view + "|")) drawn = ""; });
    /** Qué dibujar ahora: primero el instante que se ve, luego los fotogramas de cada minuto y al final los
     *  intermedios, de los más nuevos a los más viejos (la animación se va afinando mientras se mira). */
    painter.source(() => {
      const free = (t: number) => !o.cache.has(ck(t)) && !painter.pending(ck(t));
      const shown = times.reduce((b, t) => (Math.abs(t - cur) < Math.abs(b - cur) ? t : b), times[0]);
      if (free(shown)) return job(shown);
      for (let i = times.length - 1; i >= 0; i--) if (keyTimes.has(tk(times[i])) && free(times[i])) return job(times[i]);
      for (let i = times.length - 1; i >= 0; i--) if (free(times[i])) return job(times[i]);
      return null;
    });
    /** El fotograma más cercano a cur que ya está dibujado (antes que él, si lo hay). */
    const shownTime = () => {
      let best = -1;
      for (const t of times) if (o.cache.has(ck(t))) { if (t <= cur + 1e-6 || best < 0) best = t; if (t > cur + 1e-6) break; }
      return best;
    };
    const draw = (t: number) => {
      const dpr = window.devicePixelRatio || 1;
      const W = cv.clientWidth * dpr;
      if (cv.width !== W) { cv.width = W; cv.height = W; }
      const g = cv.getContext("2d")!;
      const v = views[view], L = layer();
      // nada dibujado aún en esta vista (al abrir o al cambiarla): el de ahora, ya, en este hilo
      if (t < 0) { t = nowT(); painter.now(job(t)); }
      L.cv.getContext("2d")!.putImageData(paintBands(o.cache.get(ck(t))!, L.img, L.bg), 0, 0);
      g.imageSmoothingEnabled = true;
      g.drawImage(L.cv, 0, 0, W, W);
      const k = W / (2 * v.R); // px por km
      const px = (x: number) => W / 2 + (x - v.cx) * k, py = (y: number) => W / 2 - (y - v.cy) * k;
      // anillos de distancia
      g.strokeStyle = "rgba(255,255,255,.22)"; g.lineWidth = 1 * dpr;
      g.fillStyle = "rgba(255,255,255,.55)"; g.font = `600 ${10 * dpr}px "Titillium Web", sans-serif`;
      for (const r of v.rings) { g.beginPath(); g.arc(px(0), py(0), r * k, 0, 7); g.stroke(); g.fillText(`${r} km`, px(0) + 3 * dpr, py(0) - r * k + 11 * dpr); }
      // circuito
      if (view === "cir") {
        g.lineJoin = "round"; g.lineCap = "round";
        for (const [col, lw] of [["rgba(0,0,0,.7)", 5], ["#fff", 2.2]] as const) {
          g.strokeStyle = col; g.lineWidth = lw * dpr; g.beginPath();
          for (let i = 0; i < track.xs.length; i += 3) { const x = px(track.xs[i] / 1000), y = py(track.ys[i] / 1000); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
          g.closePath(); g.stroke();
        }
      } else { g.fillStyle = "#fff"; g.strokeStyle = "#000"; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(px(0), py(0), 4 * dpr, 0, 7); g.fill(); g.stroke(); }
      // norte y escala
      g.fillStyle = "#fff"; g.font = `900 ${11 * dpr}px "Titillium Web", sans-serif`; g.textAlign = "center";
      g.beginPath(); g.moveTo(W - 18 * dpr, 10 * dpr); g.lineTo(W - 23 * dpr, 24 * dpr); g.lineTo(W - 13 * dpr, 24 * dpr); g.closePath(); g.fill();
      g.fillText("N", W - 18 * dpr, 36 * dpr); g.textAlign = "left";
      const sl = v.scale * k;
      g.fillRect(10 * dpr, W - 14 * dpr, sl, 3 * dpr);
      g.font = `700 ${10 * dpr}px "Titillium Web", sans-serif`; g.fillText(`${v.scale} km`, 10 * dpr, W - 19 * dpr);
      // hora del fotograma (rótulo de tele)
      const live = w.clock - t < 0.01;
      const tag = live ? "AHORA" : `−${Math.max(1, Math.round(w.clock - t))} MIN`;
      g.font = `900 ${13 * dpr}px "Titillium Web", sans-serif`;
      const t1 = fmtHour(t), w1 = g.measureText(t1).width + 14 * dpr, w2 = g.measureText(tag).width + 14 * dpr;
      g.fillStyle = "rgba(0,0,0,.85)"; g.fillRect(8 * dpr, 8 * dpr, w1, 22 * dpr);
      g.fillStyle = live ? "#e3261c" : "#ffd84a"; g.fillRect(8 * dpr + w1, 8 * dpr, w2, 22 * dpr);
      g.fillStyle = "#fff"; g.fillText(t1, 15 * dpr, 24 * dpr);
      g.fillStyle = live ? "#fff" : "#000"; g.fillText(tag, 15 * dpr + w1, 24 * dpr);
      if (document.activeElement !== slide) slide.value = String(cur);
      lab.textContent = fmtHour(t);
      drawn = ck(t);
    };
    /** La sesión sigue corriendo con la hoja abierta: fotograma de ahora nuevo, y los del historial que entran y salen. */
    const refresh = () => {
      if (w.clock - nowT() < 0.5) return;
      const live = cur >= nowT() - 1e-6;
      buildFrames();
      const keep = new Set(times.map(tk));
      for (const key of [...o.cache.keys()]) if (!keep.has(key.slice(key.indexOf("|") + 1))) o.cache.delete(key);
      if (live) cur = nowT(); else cur = Math.max(cur, times[0]);
      slide.min = String(times[0]); slide.max = String(nowT());
      el.querySelector<HTMLElement>("#rinfo")!.textContent = radarInfo();
      if (w.clock - fcClock >= 1) { fcClock = w.clock; el.querySelector<HTMLElement>("#rfc")!.innerHTML = fcBars(); }
      drawn = "";
      painter.kick();
    };
    // animación: los 30 min en 5 s, con una pausa en «ahora»; solo se redibuja cuando cambia el fotograma
    let last = performance.now(), hold = 0, lastRefresh = last;
    const tick = (ts: number) => {
      if (!document.body.contains(cv)) { painter.dispose(); return; }
      const dt = Math.min(0.1, (ts - last) / 1000);
      last = ts;
      if (ts - lastRefresh > 500) { lastRefresh = ts; refresh(); }
      if (playing) {
        if (cur >= nowT() - 1e-6) { hold += dt; if (hold > 1.4) { hold = 0; cur = times[0]; painter.kick(); } }
        else cur = Math.min(nowT(), cur + dt * SPEED);
      }
      const t = shownTime();
      if (t < 0 || ck(t) !== drawn) draw(t);
      requestAnimationFrame(tick);
    };
    draw(shownTime());
    requestAnimationFrame(tick);
    playBtn.onclick = () => { playing = !playing; playBtn.textContent = playing ? "⏸" : "▶"; };
    slide.oninput = () => { cur = Number(slide.value); playing = false; playBtn.textContent = "▶"; painter.kick(); };
    el.querySelectorAll<HTMLButtonElement>("#rv button").forEach((b) => (b.onclick = () => {
      view = b.dataset.v as keyof typeof views;
      el.querySelectorAll("#rv button").forEach((x) => x.classList.toggle("on", x === b));
      drawn = "";
      painter.kick();
    }));
  });
}

/** Radar en pequeño: la lluvia de ahora alrededor del circuito, con el trazado y el viento. */
export function miniRadar(cv: HTMLCanvasElement, w: WeatherState, track: Track) {
  let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
  for (let i = 0; i < track.xs.length; i++) { minx = Math.min(minx, track.xs[i]); maxx = Math.max(maxx, track.xs[i]); miny = Math.min(miny, track.ys[i]); maxy = Math.max(maxy, track.ys[i]); }
  const cx = (minx + maxx) / 2000, cy = (miny + maxy) / 2000;
  const R = Math.max(8, (Math.max(maxx - minx, maxy - miny) / 2000) * 3);
  const S = 96;
  const now = radarFrame(w);
  const src = document.createElement("canvas");
  src.width = S; src.height = S;
  src.getContext("2d")!.putImageData(colorize(renderField(now, cx, cy, R, S), S, S, terrain(cx, cy, R, S)), 0, 0);
  const dpr = window.devicePixelRatio || 1;
  const Wp = Math.round(cv.clientWidth * dpr) || S;
  cv.width = Wp; cv.height = Wp;
  const g = cv.getContext("2d")!;
  g.imageSmoothingEnabled = true;
  g.drawImage(src, 0, 0, Wp, Wp);
  const k = Wp / (2 * R);
  const px = (x: number) => Wp / 2 + (x - cx) * k, py = (y: number) => Wp / 2 - (y - cy) * k;
  g.lineJoin = "round";
  for (const [col, lw] of [["rgba(0,0,0,.8)", 3.5], ["#fff", 1.6]] as const) {
    g.strokeStyle = col; g.lineWidth = lw * dpr; g.beginPath();
    for (let i = 0; i < track.xs.length; i += 4) { const x = px(track.xs[i] / 1000), y = py(track.ys[i] / 1000); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
    g.closePath(); g.stroke();
  }
  // flecha del viento en altura (hacia dónde se mueven los chubascos)
  const ax = Wp - 14 * dpr, ay = 14 * dpr, L = 9 * dpr, ux = Math.cos(w.windDir), uy = -Math.sin(w.windDir);
  g.strokeStyle = "#fff"; g.fillStyle = "#fff"; g.lineWidth = 2 * dpr;
  g.beginPath(); g.moveTo(ax - ux * L, ay - uy * L); g.lineTo(ax + ux * L, ay + uy * L); g.stroke();
  g.beginPath(); g.moveTo(ax + ux * (L + 3 * dpr), ay + uy * (L + 3 * dpr)); g.lineTo(ax + ux * L - uy * 4 * dpr, ay + uy * L + ux * 4 * dpr); g.lineTo(ax + ux * L + uy * 4 * dpr, ay + uy * L - ux * 4 * dpr); g.closePath(); g.fill();
  g.font = `700 ${9 * dpr}px "Titillium Web", sans-serif`; g.fillStyle = "rgba(255,255,255,.8)";
  g.fillText(`${Math.round(R)} km`, 4 * dpr, 12 * dpr);
}
