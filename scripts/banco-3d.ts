// Prueba de rendimiento del 3D en el móvil (banco.html, desde Ajustes). Compara dos o más formas de dibujar la misma
// carrera: cada bloque vuelve a empezar con la semilla 42, en el mismo instante y con las mismas cámaras, y los bloques se
// alternan para que el calentamiento afecte a todos por igual. Al acabar deja un JSON. No envía nada.
//   banco.html?prueba=sectores&c=spa&q=2&clima=seco&cam=12&auto=1 la lanza sola; el resultado queda en window.resultado.
import teamsJson from "../data/equipos-2027.json";
import type { TeamDef } from "../src/sim/session";
import { buildTrack } from "../src/sim/track";
import { Weekend, newWeekend } from "../src/sim/weekend";
import { CIRCUITS } from "../src/ui/data";
import { crearMapaPorTandas, loadTrackEnv } from "../src/ui/map3d";
import { usaReconstruidos } from "../src/ui/map3d/reconstruidos";
import { Registro, dispositivo, guardaJson, resume } from "../src/ui/map3d/diagnostico";

declare const __BUILD__: string;
usaReconstruidos(true);
const TEAMS = teamsJson.equipos as unknown as TeamDef[];
const SEMILLA = 42;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
let CAMS = ["abordo", "tele", "seguir", "piloto", "circuito"]; // siempre en el mismo orden

interface Variante { nombre: string; q?: number; hd?: boolean; circuito?: string; prueba?: Record<string, unknown> }
const q3 = (nombre: string, prueba = {}): Variante => ({ nombre, q: 3, prueba });
/** vueltas: cuántas veces se repite la serie de variantes. */
const M = 1e6, lastre = (n: number): Variante => ({ nombre: `+${String(n).replace(".", ",")} M`, hd: true, prueba: { lastre: n * M } });
const PRUEBAS: Record<string, { variantes: Variante[]; vueltas: number; camaras?: string[] }> = {
  piezas: {
    // qué parte del HD cuesta en este teléfono: la misma escena quitando una cosa cada vez
    variantes: [
      { nombre: "normal" }, { nombre: "HD", hd: true },
      { nombre: "HD, mitad de píxeles", hd: true, prueba: { escala: Math.SQRT1_2 } },
      { nombre: "sin árboles cercanos", hd: true, prueba: { sin: ["bosque-hd", "plantas-hd"] } },
      { nombre: "sin bosque lejano", hd: true, prueba: { sin: ["bosque-hd-lejos"] } },
      { nombre: "sin matas", hd: true, prueba: { sin: ["matas-hd"] } },
      { nombre: "sin público ni campas", hd: true, prueba: { sin: ["publico-hd", "campa-hd", "ciudad-hd"] } },
      { nombre: "sin asfalto HD", hd: true, prueba: { asfaltoHd: false } },
      { nombre: "solo asfalto HD", hd: true, prueba: { sin: ["bosque-hd", "plantas-hd", "bosque-hd-lejos", "matas-hd", "publico-hd", "campa-hd", "ciudad-hd"] } },
    ],
    vueltas: 1, camaras: ["seguir"],
  },
  hd: { variantes: [{ nombre: "normal" }, { nombre: "HD", hd: true }], vueltas: 2 },
  limite: {
    // de menos a más, sin alternar: se busca dónde deja de llegar a 60
    variantes: [{ nombre: "HD", hd: true }, ...[0.5, 1, 2, 3, 4.5, 6].map(lastre), ...[1.25, 1.5].map((escala) => ({ nombre: `resolución ×${String(escala).replace(".", ",")}`, hd: true, prueba: { escala } }))],
    vueltas: 1, camaras: ["seguir"],
  },
  sectores: { variantes: [{ nombre: "antes", prueba: { sectores: false } }, { nombre: "ahora" }], vueltas: 3 },
  calidades: { variantes: [0, 1, 2, 3].map((q) => ({ nombre: `calidad ${q}`, q })), vueltas: 2 },
  efectos: {
    variantes: [q3("completa"), q3("sombras de 4096", { sombra: 4096 }), q3("sombras de 1024", { sombra: 1024 }), q3("sin oclusión", { ao: false }), q3("sin desenfoque", { dof: false })],
    vueltas: 2,
  },
  larga: { variantes: [{ nombre: "seguida" }], vueltas: 20 },
  cambios: { variantes: [{ nombre: "spa", circuito: "spa" }, { nombre: "monaco", circuito: "monaco" }], vueltas: 5 },
};

const url = new URLSearchParams(location.search);
const selC = $<HTMLSelectElement>("c");
for (const [id, c] of Object.entries(CIRCUITS).sort((a, b) => a[1].nombre.localeCompare(b[1].nombre, "es")))
  selC.add(new Option(c.nombre, id, false, id === "spa"));
for (const id of ["prueba", "c", "q", "clima"]) if (url.has(id)) $<HTMLSelectElement>(id).value = url.get(id)!;
const camS = Math.max(1, Number(url.get("cam")) || 12);
const minutos = () => { const p = PRUEBAS[$<HTMLSelectElement>("prueba").value]; return Math.ceil(p.variantes.length * p.vueltas * ((p.camaras ?? CAMS).length * camS + 12) / 60); };
const pintaDuracion = () => { $("dura").textContent = `Dura unos ${minutos()} minutos.`; };
$("prueba").onchange = pintaDuracion; pintaDuracion();
$("empezar").onclick = () => void empezar();
$("otra").onclick = () => location.reload();

const espera = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const fotograma = () => new Promise<number>((r) => requestAnimationFrame(r));

/** La carrera, siempre igual: 30 s después de la salida. */
function carrera(id: string, lluvia: boolean) {
  const def = JSON.parse(JSON.stringify(CIRCUITS[id]));
  const st = newWeekend(1, def, TEAMS, SEMILLA);
  st.year = 2027;
  const sess: any = new Weekend(st, buildTrack(def), TEAMS, TEAMS[0].id).build("RACE");
  if (lluvia) {
    // lluvia pareja en toda la pista, sin células que lleguen o se vayan según el momento
    sess.weather.cells = []; sess.weather.drizzle = 1.4; sess.weather.baseCloud = sess.weather.cloud = 1;
  }
  for (let i = 0; i < 1800; i++) sess.step();
  return sess;
}

async function empezar() {
  const tipo = $<HTMLSelectElement>("prueba").value, id = selC.value, q = +$<HTMLSelectElement>("q").value, lluvia = $<HTMLSelectElement>("clima").value === "lluvia";
  const { variantes, vueltas } = PRUEBAS[tipo];
  if (PRUEBAS[tipo].camaras) CAMS = PRUEBAS[tipo].camaras!;
  $("inicio").style.display = "none";
  const box = document.querySelector<HTMLElement>(".mapbox")!, hud = $("hud"), parar = $("parar");
  box.style.display = hud.style.display = parar.style.display = "block";
  let wake: any = null, stop = false, oculta = 0;
  try { wake = await (navigator as any).wakeLock?.request("screen"); } catch { /* que no se apague la pantalla a mano */ }
  parar.onclick = () => { stop = true; };
  document.addEventListener("visibilitychange", () => { if (document.hidden) oculta++; });
  const bateria = async () => { try { const b = await (navigator as any).getBattery(); return { nivel: b.level, cargando: b.charging }; } catch { return null; } };
  const antes = await bateria(), bloques: any[] = [], orden: Variante[] = [];
  // ida y vuelta (A B, B A…) para que ninguna variante vaya siempre después de la otra
  for (let v = 0; v < vueltas; v++) orden.push(...(v % 2 ? [...variantes].reverse() : variantes));
  let equipo: any = null, error: string | null = null;

  for (const [n, va] of orden.entries()) {
    if (stop) break;
    try {
      hud.textContent = `Bloque ${n + 1} de ${orden.length} · ${va.nombre} · cargando…`;
      await fotograma(); await espera(30);
      const b = await bloque(va, va.circuito ?? id, va.q ?? q, lluvia, box, () => stop, (t) => { hud.textContent = `Bloque ${n + 1} de ${orden.length} · ${va.nombre} · ${t}`; });
      equipo ??= b.equipo; delete (b as any).equipo;
      bloques.push(b);
    } catch (e) { error = `${va.nombre}: ${(e as Error).message}`; console.error(e); break; }
  }
  try { await wake?.release(); } catch { /* nada */ }
  box.style.display = hud.style.display = parar.style.display = "none";
  ensena({
    tipo: "muro-banco-3d", formato: 1, version: typeof __BUILD__ === "string" ? __BUILD__ : "dev", fecha: new Date().toISOString(),
    prueba: tipo, circuito: id, semilla: SEMILLA, clima: lluvia ? "lluvia" : "el de la carrera", calidad: q, segundosPorCamara: camS,
    completa: !stop && !error && bloques.length === orden.length, error, vecesOculta: oculta,
    dispositivo: equipo, bateria: { antes, despues: await bateria() }, resumen: resumen(variantes, bloques), bloques,
  });
}

async function bloque(va: Variante, id: string, q: number, lluvia: boolean, box: HTMLElement, parado: () => boolean, di: (t: string) => void) {
  // cada bloque estrena lienzo: al cerrar el mapa se suelta el contexto WebGL
  const canvas = document.createElement("canvas"), labels = document.createElement("div");
  box.replaceChildren(canvas, labels);
  const sess = carrera(id, lluvia), t0 = performance.now(), env = await loadTrackEnv(id);
  let leftover = 0, perdidas = 0;
  canvas.addEventListener("webglcontextlost", () => { perdidas++; });
  const m: any = await crearMapaPorTandas({
    canvas, labels, box, sess, env, medirGpu: true,
    mine: () => sess.cars.filter((c: any) => c.team.id === TEAMS[0].id), selId: () => (sess.leaderId >= 0 ? sess.leaderId : sess.cars[0].id),
    alpha: () => Math.min(1, leftover / sess.dt), paused: () => false, speed: () => 1, ghosts: () => [],
    quality: q, hd: !!va.hd, targetFps: () => 60, autoTv: () => false,
  });
  try {
    m.setPrueba(va.prueba ?? {});
    await m.warmUp?.();
    // el primer gesto: mover la cámara y ver el fotograma que ya responde
    m.setCamera("circuito");
    m.orbit(0.02, 0);
    m.draw(1 / 60, performance.now());
    await fotograma();
    const primerGesto = Math.round(performance.now() - t0);
    m.resetOrbit();
    let hd: unknown, montado = false;
    void m.hdListo().then((d: unknown) => { hd = d; montado = true; });
    while (!montado && !parado()) { m.draw(1 / 60, performance.now()); await fotograma(); }
    if (va.hd) m.setPrueba(va.prueba ?? {}); // las piezas del HD ya existen
    const montarHd = va.hd ? Math.round(performance.now() - t0) - primerGesto : 0;
    // texturas y modelos que llegan después de abrir, antes de empezar a medir
    for (const fin = performance.now() + 3000; performance.now() < fin && !parado();) { m.draw(1 / 60, performance.now()); await fotograma(); }

    // cada fotograma medido se dibuja una sola vez: si otro bucle dibuja a la vez, la medida no vale
    let dibujos = 0, medidos = 0;
    const dibuja = m.draw;
    m.draw = (...a: unknown[]) => { dibujos++; return dibuja.apply(m, a); };
    const reg = new Registro();
    let last = await fotograma(), sim = 0, real = 0;
    for (const cam of CAMS) {
      if (parado() || perdidas) break;
      m.setCamera(cam);
      const ini = last;
      while (last - ini < camS * 1000 && !parado() && !perdidas) {
        const now = await fotograma(), dt = Math.min(0.1, (now - last) / 1000);
        real += (now - last) / 1000; last = now; leftover += dt;
        const tope = performance.now() + 10; // como en el juego: unos 10 ms de simulación por fotograma
        for (let n = 0; leftover >= sess.dt && !sess.finished; n++) {
          m.beforeStep(); sess.step(); leftover -= sess.dt; sim += sess.dt;
          if ((n & 15) === 15 && performance.now() > tope) { leftover = Math.min(leftover, sess.dt * 4); break; }
        }
        m.draw(dt, now); medidos++;
        // el primer segundo de cada cámara no cuenta: es el corte
        const s = m.stats();
        if (now - ini > Math.min(1000, camS * 250)) reg.fotograma(now, m.escena(), s.tris, s.calls); else reg.corta();
        if (Math.floor(now / 500) !== Math.floor((now - dt * 1000) / 500)) di(`${cam} · ${s.fps.toFixed(0)} fps`);
      }
    }
    if (dibujos !== medidos) throw Error(`se han hecho ${dibujos} dibujos en ${medidos} fotogramas`);
    return {
      variante: va.nombre, circuito: id, primerGestoMs: primerGesto, montarHdMs: montarHd, hd, perdidasContexto: perdidas, ritmoSim: real ? Math.round(100 * sim / real) / 100 : 0,
      total: resume(reg.todos()), escenas: reg.informe(), memoria: m.memoria(), pasadas: perdidas ? null : m.desglose()?.pasadas, equipo: dispositivo(canvas.getContext("webgl2")),
      memoriaJs: (performance as any).memory?.usedJSHeapSize ?? null,
    };
  } finally {
    m.dispose(); box.replaceChildren();
    await espera(300);
  }
}

const media = (l: number[]) => (l.length ? Math.round(10 * l.reduce((a, b) => a + b, 0) / l.length) / 10 : 0);
/** Media de los bloques de cada variante, entera y por cámara. */
function resumen(variantes: Variante[], bloques: any[]) {
  return variantes.map(({ nombre }) => {
    const bs = bloques.filter((b) => b.variante === nombre), de = (l: any[]) => ({
      fps: media(l.map((x) => x.fps)), mediana: media(l.map((x) => x.mediana)), p95: media(l.map((x) => x.p95)), p99: media(l.map((x) => x.p99)), pausas: l.reduce((a, x) => a + x.pausas, 0),
    });
    return {
      variante: nombre, bloques: bs.length, ...de(bs.map((b) => b.total)), primerGestoMs: media(bs.map((b) => b.primerGestoMs)), picoGpuMB: media(bs.map((b) => (b.memoria?.pico ?? 0) / 1048576)),
      camaras: Object.fromEntries(CAMS.map((cam) => {
        const l = bs.flatMap((b) => b.escenas.filter((e: any) => e.cam === cam));
        return [cam, { ...de(l), triangulos: Math.round(media(l.map((x) => x.triangulos))), llamadas: Math.round(media(l.map((x) => x.llamadas))) }];
      })),
    };
  });
}

function ensena(r: any) {
  (window as any).resultado = r;
  const n = (x: number, d = 1) => x.toFixed(d).replace(".", ",");
  const tabla = (tit: string, filas: string[][]) => `<h2>${tit}</h2><table>${filas.map((f, i) => `<tr>${f.map((c) => `<${i ? "td" : "th"}>${c}</${i ? "td" : "th"}>`).join("")}</tr>`).join("")}</table>`;
  $("veredicto").innerHTML = (r.completa ? "" : `<p class="mal">Prueba incompleta${r.error ? `: ${r.error.replace(/</g, "&lt;")}` : ""}.</p>`)
    + (r.vecesOculta ? `<p class="mal">La pantalla se ocultó ${r.vecesOculta} veces: conviene repetirla.</p>` : "")
    + tabla("Total", [["", "FPS", "p95 ms", "p99 ms", "Pausas", "GPU MB"], ...r.resumen.map((v: any) => [v.variante, n(v.fps), n(v.p95), n(v.p99), String(v.pausas), n(v.picoGpuMB, 0)])])
    + CAMS.map((c) => tabla(c, [["", "FPS", "p95 ms", "Triáng.", "Llam."], ...r.resumen.map((v: any) => { const x = v.camaras[c]; return [v.variante, n(x.fps), n(x.p95), `${Math.round(x.triangulos / 1000)} k`, String(x.llamadas)]; })])).join("");
  $("fin").style.display = "block";
  $("guardar").onclick = () => guardaJson(`muro-3d-${r.prueba}-${r.circuito}-${r.fecha.slice(0, 16).replace(/[:T]/g, "-")}.json`, r);
  $("copiar").onclick = async () => {
    try { await navigator.clipboard.writeText(JSON.stringify(r)); $("copiar").textContent = "Copiado"; } catch { $("copiar").textContent = "No se puede copiar: usa el botón de guardar"; }
  };
}
if (url.has("auto")) void empezar();
