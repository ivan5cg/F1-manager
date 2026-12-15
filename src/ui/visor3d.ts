// Visor 3D de inspección rápida de circuitos (?circuito3d=prueba&circuito=melbourne&cam=abordo&s=250&q=3).
import { buildTrack } from "../sim/track";
import { Weekend, newWeekend } from "../sim/weekend";
import { CIRCUITS, TEAMS } from "./data";
import { cargaPaqueteCircuito, createMap3d, loadTrackEnv, precargaArbolesCircuito } from "./map3d";

export interface Visor3dOpciones {
  circuito: string;
  cam: string;
  s: number;
  q: number;
  hora: string | null;
  nubes?: number | null;
  bandera?: string | null;
  pausa: boolean;
  hud: boolean;
  pit?: string | null;
  onVolver: () => void;
}

declare global {
  interface Window {
    __visor3d?: {
      setS: (s: number) => void;
      setCam: (cam: string) => void;
      setCircuito: (id: string) => Promise<void>;
      setPitPhase: (f: number | null) => void;
      setNubes: (v: number | null) => void;
      setBandera: (f: string | null) => void;
      setHora: (h: string | null) => void;
      paused: (v?: boolean) => boolean;
      stats: () => unknown;
      desglose: () => unknown;
      hasGlb: () => boolean;
      trackLength: () => number;
    };
  }
}

export async function abrirVisorCircuitos3D(opt: Visor3dOpciones): Promise<void> {
  document.body.innerHTML = "";
  document.body.style.margin = "0";
  document.body.style.overflow = "hidden";
  document.body.style.background = "#0b0d12";

  const root = document.createElement("div");
  root.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;overflow:hidden;font-family:system-ui,sans-serif;color:#eef2f7;";

  const box = document.createElement("div");
  box.className = "mapbox";
  box.style.cssText = "position:absolute;inset:0;width:100%;height:100%;";

  const canvas = document.createElement("canvas");
  canvas.style.cssText = "width:100%;height:100%;display:block;";
  const labels = document.createElement("div");
  labels.style.cssText = "position:absolute;inset:0;pointer-events:none;";
  box.append(canvas, labels);
  root.appendChild(box);

  const hud = document.createElement("div");
  hud.style.cssText = [
    "position:fixed;left:12px;top:12px;z-index:20;display:flex;flex-wrap:wrap;gap:6px;align-items:center;",
    "background:rgba(12,15,22,0.82);backdrop-filter:blur(8px);padding:8px 10px;border-radius:10px;",
    "border:1px solid rgba(255,255,255,0.14);font-size:12px;",
  ].join("");
  if (!opt.hud) hud.style.display = "none";

  const sel = document.createElement("select");
  sel.style.cssText = "background:#181d27;color:#fff;border:1px solid #333b4d;border-radius:6px;padding:4px 8px;font-size:12px;";
  for (const [id, c] of Object.entries(CIRCUITS).sort((a, b) => a[1].nombre.localeCompare(b[1].nombre, "es"))) {
    sel.add(new Option(`${c.nombre} (${id})`, id, false, id === (CIRCUITS[opt.circuito] ? opt.circuito : "melbourne")));
  }

  const infoSpan = document.createElement("span");
  infoSpan.style.cssText = "padding:0 6px;opacity:0.9;font-variant-numeric:tabular-nums;";

  const btnStyle = "background:#222836;color:#eef2f7;border:1px solid #384256;border-radius:6px;padding:4px 8px;cursor:pointer;font-size:12px;";
  const mkBtn = (txt: string, fn: () => void) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = txt;
    b.style.cssText = btnStyle;
    b.onclick = fn;
    return b;
  };

  let curId = CIRCUITS[opt.circuito] ? opt.circuito : "melbourne";
  let curCam = opt.cam || "abordo";
  let curS = Math.max(0, opt.s || 0);
  let curNubes: number | null = opt.nubes !== undefined && opt.nubes !== null && Number.isFinite(opt.nubes)
    ? Math.max(0, Math.min(1, opt.nubes))
    : null;
  let curBandera: string | null = opt.bandera ?? null;
  let paused = opt.pausa;
  let wrapLap = 1;
  let m3d: any = null;
  let sess: any = null;
  let tr: any = null;
  let rafId = 0;

  let curHora: string | null = opt.hora ?? null;
  const applyHora = (h = curHora) => {
    curHora = h;
    if (!sess) return;
    if (h === "dia") sess.weather.clock = 14 * 60;
    else if (h === "tarde") sess.weather.clock = 19.2 * 60;
    else if (h === "noche") sess.weather.clock = 21 * 60;
  };

  const applyNubes = (v: number | null) => {
    curNubes = v !== null && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : null;
    if (!sess || curNubes === null) return;
    // En el visor (§5.3) fijamos una cobertura uniforme sin células locales aleatorias ni lluvia salvo que se pidan.
    sess.weather.cells = [];
    sess.weather.drizzle = 0;
    sess.weather.baseCloud = curNubes;
    sess.weather.cloud = curNubes;
  };

  const applyBandera = (f: string | null) => {
    curBandera = f;
    if (!sess) return;
    if (!f || f === "verde") sess.flag = "green";
    else if (f === "sc" || f === "sc_in" || f === "vsc" || f === "red") sess.flag = f;
    else if (f === "amarilla" || f === "yellow") sess.flag = "vsc";
  };

  const placeFollowedAt = (sVal: number) => {
    if (!sess || !tr) return;
    const L = tr.length;
    curS = ((sVal % L) + L) % L;
    wrapLap += 2; // fuerza salto instantáneo en placeCars (delta > 40 m) sin interpolar la vuelta entera
    const c = sess.cars[0];
    const idx = Math.min(tr.vref.length - 1, Math.floor(curS / tr.ds));
    // En el visor de inspección, al saltar a un punto ocupado trasladamos
    // el grupo junto al coche seleccionado y conservamos sus distancias.
    const delta = (d: number) => d - L * Math.round(d / L);
    const resto = sess.cars.filter((otro: typeof c) => otro !== c && otro.loc === "track");
    if (c.loc === "track" && resto.some((otro: typeof c) => Math.abs(delta(otro.s - curS)) < 6)) {
      const avance = delta(curS - c.s);
      for (const otro of resto) otro.s += avance;
    }
    c.loc = "track";
    c.pit = null;
    c.s = wrapLap * L + curS;
    c.v = Math.max(42, tr.vref[idx] ?? 55);
    c.latOff = 0;
    c.inPit = false;
    c.out = false;
    c.finished = false;
    if (m3d) {
      m3d.draw(1 / 60, performance.now());
      m3d.draw(1 / 60, performance.now() + 16);
    }
  };

  let curPitPhase: number | null = opt.pit === "entrada" ? 0.34 : opt.pit === "salida" ? 0.65 : (opt.pit === "parada" || opt.pit === "1" || opt.pit === "true") ? 0.50 : null;
  const setPitPhase = (f: number | null) => {
    curPitPhase = f;
    if (!sess || !tr) return;
    const c = sess.cars[0];
    if (f === null) {
      placeFollowedAt(curS);
      return;
    }
    const L = tr.length;
    wrapLap += 2;
    const entryS = wrapLap * L + tr.pit.entry;
    const dist = L - tr.pit.entry + tr.pit.exit;
    const total = tr.pit.laneLength / tr.pit.limit + 2.4;
    const clampedF = Math.max(0.01, Math.min(0.99, f));
    c.loc = "pit";
    c.pit = {
      noseChange: false,
      t: clampedF * total,
      total,
      entryS,
      dist,
      stationary: 2.4,
      setId: c.e.sets?.[0]?.id ?? 0,
      changed: clampedF > 0.5,
      pen: 0,
    };
    c.s = entryS + dist * clampedF;
    c.v = tr.pit.limit;
    c.latOff = 0;
    c.out = false;
    c.finished = false;
    curS = ((c.s % L) + L) % L;
    if (m3d) {
      m3d.draw(1 / 60, performance.now());
      m3d.draw(1 / 60, performance.now() + 16);
    }
  };

  const onResize = () => { m3d?.resize?.(); };
  window.addEventListener("resize", onResize);

  const camButtons: Record<string, HTMLButtonElement> = {};
  const syncCamButtons = () => {
    for (const [k, b] of Object.entries(camButtons)) {
      b.style.background = k === curCam ? "#d92b36" : "#222836";
      b.style.borderColor = k === curCam ? "#ff5c66" : "#384256";
    }
  };

  const setCam = (cam: string) => {
    curCam = cam;
    m3d?.setCamera(cam);
    syncCamButtons();
  };

  const loadCircuit = async (id: string) => {
    curId = CIRCUITS[id] ? id : "melbourne";
    sel.value = curId;
    infoSpan.textContent = "Cargando…";
    if (m3d) { m3d.dispose?.(); m3d = null; }
    const def = JSON.parse(JSON.stringify(CIRCUITS[curId]));
    tr = buildTrack(def);
    const wk = new Weekend(newWeekend(1, def, TEAMS, 42), tr, TEAMS, TEAMS[0].id);
    sess = wk.build("RACE");
    for (let i = 0; i < 600; i++) sess.step();
    applyHora();
    applyNubes(curNubes);
    applyBandera(curBandera);
    // Esperar al paquete GLB antes de crear la escena para garantizar el primer fotograma con GLB y cotas reales.
    const [env, circuitoGlb] = await Promise.all([
      loadTrackEnv(curId),
      cargaPaqueteCircuito(curId).catch(() => null),
    ]);
    if (circuitoGlb?.meta?.bosque?.borde?.length) {
      await precargaArbolesCircuito(curId).catch(() => null);
    }
    m3d = createMap3d({
      canvas,
      labels,
      box,
      sess,
      env,
      circuitoGlb,
      mine: () => [sess.cars[0]],
      selId: () => sess.cars[0].id,
      alpha: () => 1,
      paused: () => paused,
      speed: () => 1,
      ghosts: () => [],
      quality: opt.q,
      targetFps: () => 60,
      autoTv: () => false,
    });
    m3d.setCamera(curCam);
    if (curPitPhase !== null) setPitPhase(curPitPhase);
    else placeFollowedAt(curS);
    syncCamButtons();
  };

  for (const [id, label] of [["tele", "TV"], ["abordo", "Bordo"], ["heli", "Heli"], ["seguir", "Seguir"], ["boxes", "Boxes"], ["circuito", "Circuito"], ["piloto", "Piloto"]]) {
    const b = mkBtn(label, () => setCam(id));
    camButtons[id] = b;
    hud.appendChild(b);
  }

  const pauseBtn = mkBtn(paused ? "Play" : "Pausa", () => {
    paused = !paused;
    pauseBtn.textContent = paused ? "Play" : "Pausa";
  });

  const pitBtn = mkBtn("Parada", () => {
    const next = curPitPhase === null ? 0.34 : curPitPhase < 0.45 ? 0.50 : curPitPhase < 0.60 ? 0.65 : null;
    setPitPhase(next);
    if (next !== null && curCam !== "heli" && curCam !== "boxes") setCam("boxes");
  });

  hud.append(
    sel,
    mkBtn("-150 m", () => placeFollowedAt(curS - 150)),
    mkBtn("+150 m", () => placeFollowedAt(curS + 150)),
    pitBtn,
    pauseBtn,
    infoSpan,
    mkBtn("Salir", () => {
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(rafId);
      m3d?.dispose?.();
      opt.onVolver();
    }),
  );

  sel.onchange = () => { void loadCircuit(sel.value); };
  root.appendChild(hud);
  document.body.appendChild(root);

  window.__visor3d = {
    setS: (s: number) => placeFollowedAt(s),
    setCam,
    setCircuito: (id: string) => loadCircuit(id),
    setPitPhase,
    setNubes: (v: number | null) => {
      applyNubes(v);
      if (m3d) m3d.draw(1 / 60, performance.now());
    },
    setBandera: (f: string | null) => {
      applyBandera(f);
      if (m3d) m3d.draw(1 / 60, performance.now());
    },
    setHora: (h: string | null) => {
      applyHora(h);
      if (m3d) m3d.draw(1 / 60, performance.now());
    },
    paused: (v?: boolean) => {
      if (v !== undefined) { paused = v; pauseBtn.textContent = paused ? "Play" : "Pausa"; }
      return paused;
    },
    stats: () => m3d?.stats?.(),
    desglose: () => m3d?.desglose?.(),
    hasGlb: () => Boolean(m3d?.hasGlb?.()),
    trackLength: () => tr?.length ?? 0,
  };

  await loadCircuit(curId);

  let last = performance.now();
  let leftover = 0;
  const loop = (now: number) => {
    // Tras crear la escena, el primer RAF puede traer la hora anterior
    // al final de la carga. No retroceder la cámara ni el reloj de iluminación.
    const dt = Math.max(0, Math.min(.05, (now - last) / 1000));
    last = now;
    if (m3d && sess) {
      if (!paused) {
        leftover += dt;
        let steps = 0;
        while (leftover >= sess.dt && steps < 200) {
          m3d.beforeStep?.();
          sess.step();
          leftover -= sess.dt;
          steps++;
        }
        if (tr) curS = ((sess.cars[0].s % tr.length) + tr.length) % tr.length;
      }
      m3d.draw(dt, now);
      const st = m3d.stats?.();
      const fps = st?.fps ? `${st.fps.toFixed(0)} fps` : "";
      const trisK = st?.tris ? `${Math.round(st.tris / 1000)}k tris · ${st.calls ?? 0} calls` : "";
      infoSpan.textContent = `s=${Math.round(curS)}/${Math.round(tr?.length ?? 0)} m${trisK ? ` · ${trisK}` : ""}${fps ? ` · ${fps}` : ""}`;
    }
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);
}
