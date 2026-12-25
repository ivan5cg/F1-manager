// Prueba de rendimiento del 3D en el móvil (banco.html): una carrera de verdad con la cámara rotando, alternando por
// bloques las texturas de ahora (tex/*.webp) y las altas (tex-alta/*.ktx2) para que el calentamiento les afecte por
// igual. Al acabar enseña un resumen para copiar y pegar. No forma parte del juego ni del service worker.
import teamsJson from "../data/equipos-2027.json";
import type { TeamDef } from "../src/sim/session";
import { buildTrack } from "../src/sim/track";
import { Weekend, newWeekend } from "../src/sim/weekend";
import { CIRCUITS } from "../src/ui/data";
import { createMap3d, loadTrackEnv } from "../src/ui/map3d";

const TEAMS = teamsJson.equipos as unknown as TeamDef[];
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const CAMS = ["abordo", "tele", "seguir", "piloto", "circuito"]; // 12 s cada una, siempre en el mismo orden
const CAM_S = 12, WARM_S = 4, BLOQUES = 6; // bloques A B A B A B; los 4 primeros segundos de cada uno no cuentan

interface Bloque { alta: boolean; ms: number[]; sim: number; real: number; perdidas: number }

const selC = $<HTMLSelectElement>("c");
for (const [id, c] of Object.entries(CIRCUITS).sort((a, b) => a[1].nombre.localeCompare(b[1].nombre, "es")))
  selC.add(new Option(c.nombre, id, false, id === "spa"));

$("empezar").onclick = () => void empezar(selC.value, +$<HTMLSelectElement>("q").value, +$<HTMLSelectElement>("d").value);
$("otra").onclick = () => location.reload();

async function empezar(id: string, q: number, minutos: number) {
  $("inicio").style.display = "none";
  const box = document.querySelector<HTMLElement>(".mapbox")!;
  box.style.display = "block";
  const hud = $("hud"), parar = $("parar");
  hud.style.display = "block"; parar.style.display = "block";
  hud.textContent = "Cargando el circuito…";
  let wake: any = null;
  try { wake = await (navigator as any).wakeLock?.request("screen"); } catch { /* sin wake lock: que no se apague la pantalla a mano */ }

  const def = JSON.parse(JSON.stringify(CIRCUITS[id]));
  const st = newWeekend(1, def, TEAMS, 42);
  st.year = 2027;
  const wk = new Weekend(st, buildTrack(def), TEAMS, TEAMS[0].id);
  const sess: any = wk.build("RACE");
  for (let i = 0; i < 1800; i++) sess.step(); // ya con la salida dada
  const env = await loadTrackEnv(id);
  let leftover = 0;
  const m: any = createMap3d({
    canvas: $("c3d"), labels: $("lbl"), box, sess, env,
    mine: () => sess.cars.filter((c: any) => c.team.id === TEAMS[0].id), selId: () => sess.leaderId >= 0 ? sess.leaderId : sess.cars[0].id,
    alpha: () => Math.min(1, leftover / sess.dt), paused: () => false, speed: () => 1, ghosts: () => [],
    quality: q, targetFps: () => 60, autoTv: () => false,
  });
  // las dos texturas cargadas y subidas a la GPU antes de empezar a medir
  hud.textContent = "Preparando las texturas…";
  const tarde = (ms: number) => new Promise((_, no) => setTimeout(() => no(new Error("las texturas altas no cargan")), ms));
  let fmtAlta: string;
  try { fmtAlta = (await Promise.race([m.setTexAlta(true), tarde(60000)])) as string; }
  catch (e) { hud.textContent = `Error: ${(e as Error).message}. Recarga la página para volver a intentarlo.`; return; }
  for (let i = 0; i < 20; i++) { m.draw(1 / 60, performance.now()); await new Promise((r) => requestAnimationFrame(r)); }
  const memAlta = m.gpuMem().detalle;
  const fmtBase = await m.setTexAlta(false);
  for (let i = 0; i < 20; i++) { m.draw(1 / 60, performance.now()); await new Promise((r) => requestAnimationFrame(r)); }
  const memBase = m.gpuMem().detalle;

  const bloqueS = (minutos * 60) / BLOQUES, warm = Math.min(WARM_S, bloqueS * 0.25);
  const bloques: Bloque[] = [];
  let perdido = false;
  const canvas = $<HTMLCanvasElement>("c3d");
  canvas.addEventListener("webglcontextlost", () => { perdido = true; });
  let stop = false;
  parar.onclick = () => { stop = true; };

  for (let b = 0; b < BLOQUES && !stop && !perdido; b++) {
    const alta = b % 2 === 1;
    await m.setTexAlta(alta);
    const blo: Bloque = { alta, ms: [], sim: 0, real: 0, perdidas: 0 };
    bloques.push(blo);
    await new Promise<void>((done) => {
      const t0 = performance.now();
      let last = t0, cam = -1;
      const loop = (now: number) => {
        const dtMs = now - last, real = Math.min(0.1, dtMs / 1000);
        last = now;
        const el = (now - t0) / 1000;
        const ci = Math.floor(el / CAM_S) % CAMS.length;
        if (ci !== cam) { cam = ci; m.setCamera(CAMS[ci]); }
        // la simulación como en la sesión del juego: como mucho ~10 ms por fotograma
        leftover += real;
        let simAdv = 0, n = 0;
        const budget = performance.now() + 10;
        if (!sess.finished) while (leftover >= sess.dt && n < 6000) {
          m.beforeStep?.(); sess.step(); leftover -= sess.dt; simAdv += sess.dt; n++;
          if ((n & 15) === 0 && performance.now() > budget) { leftover = Math.min(leftover, sess.dt * 4); break; }
        }
        m.draw(real, now);
        if (el > warm && el <= bloqueS) {
          blo.ms.push(dtMs); blo.sim += simAdv; blo.real += dtMs / 1000;
          if (dtMs > 33.4) blo.perdidas++;
        }
        const queda = Math.max(0, minutos * 60 - (b * bloqueS + el));
        hud.innerHTML = `Bloque <b>${b + 1}/${BLOQUES}</b> · texturas <b>${alta ? "altas" : "actuales"}</b><br>${m.stats().fps.toFixed(0)} fps · quedan ${Math.floor(queda / 60)}:${String(Math.floor(queda % 60)).padStart(2, "0")}`;
        if (el >= bloqueS || stop || perdido) { done(); return; }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });
  }
  try { await wake?.release(); } catch { /* nada */ }
  resultado({ id, q, minutos, bloques, perdido, fmtAlta, fmtBase, memAlta, memBase, canvas, stats: m.stats() });
  m.dispose?.();
  box.style.display = "none"; hud.style.display = "none"; parar.style.display = "none";
}

function pct(a: number[], p: number) { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; }
const f1 = (x: number) => x.toFixed(1).replace(".", ",");
const mb = (b: number) => f1(b / 1048576) + " MB";

function medir(bs: Bloque[]) {
  const ms = bs.flatMap((b) => b.ms), tot = ms.reduce((a, x) => a + x, 0);
  return {
    fps: ms.length ? (1000 * ms.length) / tot : 0,
    bajo: ms.length ? 1000 / pct(ms, 0.99) : 0, // el 1 % de fotogramas más lentos, en fps
    lentos: ms.length ? (100 * bs.reduce((a, b) => a + b.perdidas, 0)) / ms.length : 0,
    sim: bs.reduce((a, b) => a + b.sim, 0) / Math.max(1e-6, bs.reduce((a, b) => a + b.real, 0)),
  };
}

function resultado(r: any) {
  const gl = (r.canvas.getContext("webgl2") || r.canvas.getContext("webgl")) as WebGLRenderingContext | null;
  const dbg = gl?.getExtension("WEBGL_debug_renderer_info");
  const gpu = gl && dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER) ?? "?";
  const descarga = (dir: string) => performance.getEntriesByType("resource").filter((e) => e.name.includes(`/assets/${dir}/`))
    .reduce((a, e: any) => a + (e.encodedBodySize || e.transferSize || 0), 0);
  const A = r.bloques.filter((b: Bloque) => !b.alta), B = r.bloques.filter((b: Bloque) => b.alta);
  const a = medir(A), b = medir(B);
  const lineas = [
    `Prueba 3D · ${CIRCUITS[r.id].nombre} · calidad ${r.q} · ${r.minutos} min${r.bloques.length < BLOQUES ? ` (parada en el bloque ${r.bloques.length})` : ""}${r.perdido ? " · ¡SE PERDIÓ EL CONTEXTO WEBGL!" : ""}`,
    `Móvil: ${navigator.userAgent}`,
    `Pantalla: ${screen.width}×${screen.height} @${devicePixelRatio} · dibujo ${r.canvas.width}×${r.canvas.height} · GPU: ${gpu}`,
    `Texturas actuales: ${r.fmtBase}, ${mb(r.memBase)} en GPU, ${mb(descarga("tex"))} de descarga`,
    `Texturas altas: ${r.fmtAlta}, ${mb(r.memAlta)} en GPU, ${mb(descarga("tex-alta"))} de descarga`,
    "",
    "Bloque  Texturas   FPS   1% peor  >33 ms  sim",
    ...r.bloques.map((bl: Bloque, i: number) => {
      const s = medir([bl]);
      return `${String(i + 1).padEnd(7)} ${(bl.alta ? "altas" : "actuales").padEnd(9)} ${f1(s.fps).padStart(5)} ${f1(s.bajo).padStart(8)} ${(f1(s.lentos) + " %").padStart(7)}  ${f1(s.sim)}×`;
    }),
    "",
    `Actuales: ${f1(a.fps)} fps, 1% peor ${f1(a.bajo)}, lentos ${f1(a.lentos)} %`,
    `Altas:    ${f1(b.fps)} fps, 1% peor ${f1(b.bajo)}, lentos ${f1(b.lentos)} %`,
  ];
  if (A.length >= 2 && B.length >= 2) {
    const ini = medir([r.bloques[0]]).fps, fin = medir([r.bloques[r.bloques.length - (r.bloques.length % 2 ? 1 : 2)]]).fps;
    lineas.push(`Calentamiento (texturas actuales, primer bloque → último): ${f1(ini)} → ${f1(fin)} fps`);
  }
  $("res").textContent = lineas.join("\n");
  const d = a.fps ? (100 * (b.fps - a.fps)) / a.fps : 0;
  $("veredicto").innerHTML = !B.some((x: Bloque) => x.ms.length) || !A.some((x: Bloque) => x.ms.length) ? "<p>No hay medidas de las dos texturas: la prueba se paró demasiado pronto.</p>"
    : Math.abs(d) < 3 && b.lentos - a.lentos < 1 ? `<p class="ok">Sin diferencia apreciable entre las dos (${d >= 0 ? "+" : ""}${f1(d)} % de fps).</p>`
    : `<p class="${d < 0 ? "mal" : "ok"}">Las texturas altas van un ${f1(Math.abs(d))} % ${d < 0 ? "más lentas" : "más rápidas"} que las actuales.</p>`;
  $("fin").style.display = "block";
  $("copiar").onclick = async () => {
    try { await navigator.clipboard.writeText($("res").textContent!); $("copiar").textContent = "Copiado"; }
    catch { const s = getSelection(), rg = document.createRange(); rg.selectNodeContents($("res")); s?.removeAllRanges(); s?.addRange(rg); $("copiar").textContent = "Selecciona y copia a mano"; }
  };
}
