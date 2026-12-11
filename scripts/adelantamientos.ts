// Reconstrucción de los adelantamientos de una carrera (bloque 2 de PLAN-REALISMO-EN-PISTA.md).
//   npx tsx scripts/adelantamientos.ts [circuito] [semilla] [--parrilla] [--clima] [--pareja=NOR-PIA] [--json=archivo]
// Por defecto, Mónaco 45 en seco y con la clasificación simulada (--parrilla: parrilla por ritmo, más rápida).
// Corre la carrera dos veces, sin sonda y con ella, y comprueba que el resultado es el mismo. Después cuenta:
// - cada pase que da por hecho el contador (`passCount`) y de dónde viene: maniobra (dentro/fuera), el de delante
//   que cede, orden de equipo o coche lento (con la causa);
// - cada intento (maniobra con o sin pase, toque) con su zona, la distancia a la frenada y cómo están a la salida
//   de la curva siguiente: puesto conservado, devuelto, intento abortado o interrumpido (boxes, bandera, abandono).
import { writeFileSync } from "fs";
import { benchRace } from "./banco";
import type { Session, SondaEvento } from "../src/sim/session";
import type { Track } from "../src/sim/track";

const args = process.argv.slice(2);
const opt = (k: string) => args.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];
const pos = args.filter((a) => !a.startsWith("--"));
const id = pos[0] ?? "monaco";
const seed = Number(pos[1] ?? 45);
const quali = !args.includes("--parrilla");
const dry = !args.includes("--clima");
const pareja = opt("pareja")?.toUpperCase().split("-");
const CAR_LEN = 5.6; // como en session.ts: el solape se mide del morro del que ataca a la trasera del otro

// ---------------------------------------------------------------- geometría de las curvas
/** Una curva: dónde empieza a frenar, el vértice (velocidad mínima) y la salida (recupera el 60 % de lo perdido). */
interface Curva { frena: number; vertice: number; salida: number; vMax: number; vMin: number }
function curvas(tr: Track): Curva[] {
  const v = tr.vref, n = v.length, ds = tr.ds, out: Curva[] = [];
  const at = (i: number) => v[((i % n) + n) % n];
  // vértices: mínimos locales en ±40 m con al menos 8 m/s de frenada desde el máximo anterior
  const win = Math.max(1, Math.round(40 / ds));
  for (let i = 0; i < n; i++) {
    let min = true;
    for (let k = 1; k <= win && min; k++) if (at(i - k) < v[i] || at(i + k) <= v[i]) min = false;
    if (!min) continue;
    let j = i, vMax = v[i];
    while (j > i - n / 2 && at(j - 1) >= at(j)) { j--; vMax = at(j); }
    if (vMax - v[i] < 8) continue;
    let e = i;
    while (e < i + n / 2 && at(e) - v[i] < 0.6 * (vMax - v[i])) e++;
    out.push({ frena: (((j * ds) % tr.length) + tr.length) % tr.length, vertice: i * ds, salida: (e * ds) % tr.length, vMax, vMin: v[i] });
  }
  return out;
}
/** Distancia (m) hacia delante de a a b en una vuelta. */
const fwd = (a: number, b: number, L: number) => (((b - a) % L) + L) % L;
/** La próxima curva desde el metro m (la que se está frenando o la siguiente). */
function proxima(cs: Curva[], m: number, L: number): Curva {
  let best = cs[0], d = Infinity;
  for (const c of cs) { const x = fwd(m, c.vertice, L); if (x < d) { d = x; best = c; } }
  return best;
}

// ---------------------------------------------------------------- carrera
/** La misma carrera sin sonda: para comprobar que la sonda no cambia nada. */
function correr() {
  const s = benchRace(id, seed, dry, quali);
  while (!s.finished && s.wall < 6 * 3600) s.step();
  return s;
}

const base = { s: correr() };
const huella = (s: Session) => JSON.stringify({ r: s.results().map((r) => [r.id, r.pos, r.time, r.laps, r.status]), n: s.passCount, st: s.stats });
// la segunda ejecución, con la sonda y con el seguimiento a la salida de cada curva
const s = benchRace(id, seed, dry, quali);
const tr = s.track, L = tr.length, cs = curvas(tr);
const ab = (i: number) => s.carById(i).d.abrev;
type Ev = SondaEvento & { sC: number; sA: number };
const ev: Ev[] = [];
/** Intento en curso: se sigue hasta que los dos pasan la salida de la curva siguiente. */
interface Intento {
  ev: Ev; curva: Curva; meta: number; frenaC: number;
  solapeFrena?: number; confirma?: Ev; fin?: string;
  resultado?: string; causa?: string; dSalida?: number; tSalida?: number; delante?: boolean;
}
const todos: Intento[] = [], abiertos: Intento[] = [], cerrados: Intento[] = [];
s.sonda = (e) => {
  const x: Ev = { ...e, sC: s.carById(e.c).s, sA: s.carById(e.a).s };
  ev.push(x);
  // (la confirmación y el final de la maniobra pueden llegar después de la salida de la curva)
  const ultimo = () => [...todos].reverse().find((i) => i.ev.c === x.c && i.ev.a === x.a);
  if (x.fase === "confirma") { const it = ultimo(); if (it && !it.confirma && x.t - it.ev.t < 12) it.confirma = x; }
  if (x.fase === "fin") { const it = ultimo(); if (it && !it.fin) it.fin = String(x.datos?.motivo); }
  if (x.fase === "pasa" || x.fase === "falla" || x.fase === "toque" || x.fase === "cede") {
    // un intento nuevo de la misma pareja cierra el anterior, que aún no había salido de la curva
    const k = abiertos.findIndex((i) => i.ev.c === x.c && i.ev.a === x.a);
    if (k >= 0) { abiertos[k].resultado = "relevado"; cerrados.push(abiertos[k]); abiertos.splice(k, 1); }
    const cu = proxima(cs, x.m, L);
    const dS = fwd(x.m, cu.salida, L);
    todos.push({ ev: x, curva: cu, meta: x.sC + dS, frenaC: x.sC + (fwd(x.m, cu.frena, L) < fwd(x.m, cu.vertice, L) ? fwd(x.m, cu.frena, L) : 0) });
    abiertos.push(todos[todos.length - 1]);
  }
};
while (!s.finished && s.wall < 6 * 3600) {
  s.step();
  for (let k = abiertos.length - 1; k >= 0; k--) {
    const it = abiertos[k], c = s.carById(it.ev.c), a = s.carById(it.ev.a);
    if (it.solapeFrena === undefined && c.s >= it.frenaC) it.solapeFrena = CAR_LEN - (a.s - c.s);
    let causa: string | undefined;
    if (c.loc !== "track" || a.loc !== "track") causa = c.loc === "pit" || a.loc === "pit" ? "boxes" : "abandono";
    else if (s.flag !== "green") causa = `bandera ${s.flag}`;
    if (!causa && (c.s < it.meta || a.s < it.meta)) continue;
    it.causa = causa;
    it.dSalida = a.s - c.s;
    it.tSalida = s.t;
    it.delante = c.s > a.s;
    if (causa) it.resultado = "interrumpido";
    cerrados.push(it);
    abiertos.splice(k, 1);
  }
}
const igual = huella(base.s) === huella(s);
// cómo están a la salida de la curva, sabiendo ya si el contador dio el pase y cuándo
for (const it of cerrados) {
  if (it.resultado) continue; // relevado por otro intento o interrumpido
  const antes = it.confirma && it.confirma.t <= it.tSalida!;
  if (antes) it.resultado = it.delante ? "conservado" : "devuelto";
  else if (it.delante) it.resultado = "delante sin confirmar";
  else if (it.confirma) it.resultado = "pasa tras la salida";
  else it.resultado = it.ev.fase === "falla" ? "abortado" : "no completa";
}
const RESULTADOS = [["conservado", "conserv"], ["devuelto", "devuelto"], ["pasa tras la salida", "tras_sal"], ["delante sin confirmar", "sin_conf"], ["no completa", "no_compl"], ["abortado", "abortado"], ["relevado", "relevado"], ["interrumpido", "interr"]] as const;

// ---------------------------------------------------------------- informe
const f1 = (x: number) => x.toFixed(1);
console.log(`${tr.name} · semilla ${seed} · ${dry ? "seco" : "con el tiempo de la semilla"} · ${quali ? "clasificación simulada" : "parrilla por ritmo"}`);
console.log(`Con sonda y sin ella: ${igual ? "mismo resultado, contador y estadísticas" : "¡DISTINTO! la sonda cambia la carrera"} · contador ${s.passCount} (sin sonda ${base.s.passCount})`);
console.log(`Curvas (frenada → vértice → salida, m): ${cs.map((c) => `${c.frena.toFixed(0)}→${c.vertice.toFixed(0)}→${c.salida.toFixed(0)}`).join("  ")}`);

// de dónde viene cada pase del contador: el último aviso de la pareja antes de confirmarlo
const origen = (x: Ev) => {
  let o: Ev | undefined;
  for (const e of ev) { if (e.t > x.t) break; if (e.c === x.c && e.a === x.a && e.fase !== "confirma" && e.fase !== "fin" && e.fase !== "evalua") o = e; }
  return o;
};
const conf = ev.filter((e) => e.fase === "confirma");
const tipo = (o?: Ev) => {
  if (!o) return "sin origen";
  if (o.fase === "pasa") return o.datos?.fuera ? "maniobra por fuera" : "maniobra por dentro";
  if (o.fase === "lento") return o.datos?.pinchazo ? "lento: pinchazo" : o.datos?.efecto ? `lento: ${o.datos.efecto}` : (o.datos?.demora as number) > 0.8 ? "lento: demora" : "lento: ritmo";
  return o.fase;
};
const porTipo = new Map<string, number>();
for (const x of conf) { const k = tipo(origen(x)); porTipo.set(k, (porTipo.get(k) ?? 0) + 1); }
console.log(`\nPases confirmados por origen (${conf.length}):`);
for (const [k, n] of [...porTipo].sort((a, b) => b[1] - a[1])) console.log(`  ${k.padEnd(22)} ${n}`);

// intentos por curva
const fases = ["pasa", "cede", "falla", "toque"] as const;
const porCurva = new Map<number, Intento[]>();
for (const it of cerrados) { const k = it.curva.vertice; porCurva.set(k, [...(porCurva.get(k) ?? []), it]); }
const evalua = ev.filter((e) => e.fase === "evalua");
console.log(`\nIntentos por curva (evalúa: llega pegado y no se mete; solape en m al empezar a frenar, + = morro por delante de la trasera):`);
console.log(`Resultado a la salida: conserv/devuelto (el contador ya lo había dado), tras_sal (lo da después), sin_conf (delante sin que lo dé), no_compl (pase decidido que no llega), abortado, relevado (otro intento de la pareja), interr (boxes, bandera, abandono).`);
console.log(`  ${"vértice".padStart(7)} ${"evalúa".padStart(6)} ${fases.map((f) => f.padStart(5)).join(" ")}  ${RESULTADOS.map(([, h]) => h.padStart(8)).join(" ")}  solape medio`);
for (const [k, its] of [...porCurva].sort((a, b) => b[1].length - a[1].length)) {
  const cnt = (r: string) => its.filter((i) => i.resultado === r).length;
  const sol = its.filter((i) => i.solapeFrena !== undefined).map((i) => i.solapeFrena!);
  const ne = evalua.filter((e) => proxima(cs, e.m, L).vertice === k).length;
  console.log(`  ${k.toFixed(0).padStart(7)} ${String(ne).padStart(6)} ${fases.map((f) => String(its.filter((i) => i.ev.fase === f).length).padStart(5)).join(" ")}  ${RESULTADOS.map(([r]) => String(cnt(r)).padStart(8)).join(" ")}  ${sol.length ? f1(sol.reduce((x, y) => x + y, 0) / sol.length) : "-"}`);
}

// pases a coches lentos: quién, cuándo y por qué
const lentos = conf.map((x) => ({ x, o: origen(x) })).filter((p) => p.o?.fase === "lento");
if (lentos.length) {
  console.log(`\nPases a coches lentos:`);
  const g = new Map<string, number[]>();
  for (const { x, o } of lentos) { const k = `${ab(x.a)} v${x.vuelta} (${tipo(o)})`; g.set(k, [...(g.get(k) ?? []), x.m]); }
  for (const [k, ms] of g) console.log(`  ${k}: ${ms.length} pases, confirmados entre los metros ${Math.min(...ms).toFixed(0)} y ${Math.max(...ms).toFixed(0)}`);
}

// una pareja de cerca: todos sus avisos
if (pareja) {
  const [c, a] = pareja.map((x) => s.cars.find((k) => k.d.abrev === x)?.id);
  console.log(`\n${pareja.join(" a ")}: cada aviso (t, vuelta, metro, fase, hueco s, distancia m, lateral m, velocidades km/h)`);
  for (const e of ev.filter((e) => e.c === c && e.a === a)) {
    const d = e.datos ?? {};
    const extra = Object.entries(d).filter(([, v]) => v !== undefined && v !== false).map(([k, v]) => `${k}=${typeof v === "number" ? v.toFixed(2) : v}`).join(" ");
    console.log(`  ${e.t.toFixed(2)} v${e.vuelta} ${e.m.toFixed(0).padStart(5)} m ${e.fase.padEnd(8)} ${e.hueco.toFixed(2)} s ${f1(e.dist)} m lat ${f1(e.lat)} ${(e.vC * 3.6).toFixed(0)}/${(e.vA * 3.6).toFixed(0)} ${extra}`);
  }
  for (const it of cerrados.filter((i) => i.ev.c === c && i.ev.a === a)) console.log(`  intento ${it.ev.fase} a ${it.ev.t.toFixed(2)} s → ${it.resultado}${it.causa ? ` (${it.causa})` : ""} a la salida (${it.curva.salida.toFixed(0)} m), solape a la frenada ${it.solapeFrena === undefined ? "-" : f1(it.solapeFrena)} m`);
}

const json = opt("json");
if (json) {
  writeFileSync(json, JSON.stringify({ circuito: id, semilla: seed, seco: dry, clasificacion: quali, igual, contador: s.passCount, curvas: cs, avisos: ev.map((e) => ({ ...e, ca: ab(e.c), aa: ab(e.a) })), intentos: cerrados.map((i) => ({ fase: i.ev.fase, t: i.ev.t, c: ab(i.ev.c), a: ab(i.ev.a), vuelta: i.ev.vuelta, m: i.ev.m, vertice: i.curva.vertice, solapeFrena: i.solapeFrena, resultado: i.resultado, causa: i.causa, confirma: i.confirma?.t, fin: i.fin })) }, null, 1));
  console.log(`\nGuardado en ${json}`);
}
if (!igual) process.exitCode = 1;
