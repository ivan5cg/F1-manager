// Banco del duelo en tres zonas (bloque 3 de PLAN-REALISMO-EN-PISTA.md).
//   npx tsx scripts/duelo.ts [zona] [--semillas=3] [--pareja=ALB-SAI] [--desgaste=0.35] [--sin-duelo] [--todo] [--avisos]
//                            [--umbral-real]
// Zonas: santa-devota (Mónaco), variante (Monza, primera variante desde la salida de Parabólica) y brooklands
// (Silverstone, Brooklands y Luffield). Sin zona, las tres.
//
// Dos coches y nadie más en pista: una carrera de banco corre unas vueltas en verde, se aparcan los demás y se ponen
// los dos a la salida de la curva anterior con una aproximación fija (hueco, combustible, gomas, batería y modos). El
// que ataca lleva el medio nuevo y el que defiende el mismo compuesto con `--desgaste`; los dos, la batería al 60 %
// (en los casos de batería, solo cambia la del que ataca). Cada caso se corre con los dos
// y con cada uno solo (aire limpio), para medir lo que pierde cada uno en la pelea. De cada caso sale:
// - la decisión antes de la frenada (duelo, espera o no lo intenta) y el solape previsto;
// - el metro en el que el morro del que ataca llega al eje trasero del otro y lo que le queda hasta la frenada;
// - el solape al empezar a frenar, por qué lado va, quién va delante a la salida (y en la curva siguiente) y por cuánto;
// - el tiempo que pierde cada uno frente a su vuelta en aire limpio hasta 150 m después de la zona.
// Las ganas de atacar (la decisión del piloto, `will`) siguen siendo las del modelo de antes y se calibran en el
// bloque 4: aquí se fuerzan (umbral de adelantamiento muy bajo) para ver qué decide la geometría. --umbral-real deja
// el del circuito. --avisos saca cada aviso de la sonda; --todo, cada semilla.
import { benchRace } from "./banco";
import { SOC_MAX, setPassT, type Car, type Session, type SondaEvento } from "../src/sim/session";

const args = process.argv.slice(2);
const opt = (k: string) => args.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];
const pos = args.filter((a) => !a.startsWith("--"));
const nSem = Number(opt("semillas") ?? 3);
const [abA, abD] = (opt("pareja") ?? "ALB-SAI").toUpperCase().split("-");
const wearD = Number(opt("desgaste") ?? 0.35);
const duelo = !args.includes("--sin-duelo");
const todo = args.includes("--todo");
const avisos = args.includes("--avisos");
// las ganas de atacar son las del modelo de antes (bloque 4): aquí se fuerzan para ver qué hace la geometría
const umbralReal = args.includes("--umbral-real");
if (!umbralReal) setPassT(-10);
const CAR_LEN = 5.6, EJE = 0.9; // el eje trasero, a 0,9 m de la trasera

/** `defiende`: el defensor tapa el interior (si no, pelea normal). */
interface Caso { nombre: string; hueco: number; soc?: number; malaSalida?: number; bloqueo?: number; defiende?: boolean }
interface Zona { id: string; circuito: string; nombre: string; vertice: number; desde: number; curvas: number; casos: Caso[] }
const huecos = (xs: number[]): Caso[] => xs.map((h) => ({ nombre: `hueco ${h.toFixed(2)} s`, hueco: h }));
const ZONAS: Zona[] = [
  {
    id: "santa-devota", circuito: "monaco", nombre: "Santa Devota", vertice: 243, desde: 3090, curvas: 1,
    casos: [
      ...huecos([0.1, 0.15, 0.25, 0.35, 0.5]),
      { nombre: "hueco 0.10 s, tapa el interior", hueco: 0.1, defiende: true },
      // el defensor sale mal de la última curva, o se pasa de frenada en Santa Devota
      { nombre: "mala salida del defensor (0,3 s)", hueco: 0.35, malaSalida: 0.3 },
      { nombre: "bloqueo del defensor (0,5 s)", hueco: 0.35, bloqueo: 0.5 },
    ],
  },
  {
    id: "variante", circuito: "monza", nombre: "Primera variante", vertice: 975, desde: 5450, curvas: 1,
    casos: [
      // solo la salida de Parabólica (el hueco con el que sale a la recta) o solo la batería
      ...huecos([0.3, 0.45, 0.6, 0.8]),
      ...[0.15, 0.5, 0.95].map((k) => ({ nombre: `batería ${Math.round(k * 100)} %`, hueco: 0.6, soc: k })),
      { nombre: "hueco 0.45 s, tapa el interior", hueco: 0.45, defiende: true },
    ],
  },
  {
    id: "brooklands", circuito: "silverstone", nombre: "Brooklands y Luffield", vertice: 2007, desde: 1310, curvas: 2,
    casos: [...huecos([0.2, 0.3, 0.4, 0.5]), { nombre: "hueco 0.30 s, tapa el interior", hueco: 0.3, defiende: true }],
  },
];

const L0 = 4; // vuelta en la que se ponen
/** Carrera de banco con unas vueltas en verde: así hay gomas usadas, rebufo y modos en marcha. */
function preparar(circuito: string, semilla: number): Session {
  const s = benchRace(circuito, semilla, true, false);
  s.duelo = duelo;
  while (!s.finished && (s.leaderLap < 3 || s.flag !== "green" || s.yellows.length)) s.step();
  return s;
}

interface Medida {
  decision: string; solape?: number; hace?: number; eje?: number; margen?: number; solapeFrena?: number; lado?: string;
  delante: boolean; dif: number; delante2?: boolean; cambios?: number; tA: number; tD: number; pase: boolean;
}

/** Corre un caso: con los dos o con uno solo (`solo`). Devuelve lo medido. */
function correr(z: Zona, semilla: number, caso: Caso, solo?: "A" | "D"): Medida {
  const s = preparar(z.circuito, semilla);
  const tr = s.track, L = tr.length;
  const cvI = tr.curvas.findIndex((c) => Math.abs(c.vertice - z.vertice) < 30);
  if (cvI < 0) throw new Error(`no encuentro la curva de ${z.nombre} en ${z.circuito}`);
  const cv = tr.curvas[cvI], ultima = tr.curvas[(cvI + z.curvas - 1) % tr.curvas.length];
  const fw = (x: number, y: number) => (((y - x) % L) + L) % L;
  const A = s.cars.find((c) => c.d.abrev === abA)!, D = s.cars.find((c) => c.d.abrev === abD)!;
  if (!A || !D) throw new Error(`no encuentro ${abA} o ${abD}`);
  for (const c of s.cars) if (c !== A && c !== D) c.loc = "garage";
  // la aproximación: D a la salida de la curva anterior; A, el hueco por detrás (a la velocidad de referencia)
  const vAt = (p: number) => tr.vref[Math.min(tr.vref.length - 1, Math.floor((((p % L) + L) % L) / tr.ds))];
  const sD = L0 * L + z.desde, sA = sD - caso.hueco * vAt(z.desde);
  const ref = A.tyres!;
  for (const [c, s0] of [[D, sD], [A, sA]] as [Car, number][]) {
    c.loc = "track";
    c.s = s0;
    c.msK = Math.floor(s0 / L) * s.N + s.msIndexAt(s0);
    c.v = vAt(s0);
    c.fuel = A.fuel; c.push = 2; c.engine = 1; c.ers = A.ers;
    c.soc = (c === A ? caso.soc ?? 0.6 : 0.6) * SOC_MAX; c.socAvg = c.soc;
    c.delay = 0; c.fx = undefined; c.offWide = undefined; c.maneuver = undefined; c.duelDe = undefined; c.passedBy = undefined;
    c.lastTry = undefined; c.grant = -1; c.passLog = undefined; c.stuck = undefined; c.pitRequest = null; c.letPass = undefined;
    c.lat = 0; c.latOff = 0; c.wing = 0; c.floor = 0;
    // el que ataca venía a menos de 1 s en la detección: lleva el modo adelantamiento (con la batería que tenga)
    c.drsEligible = c === A; c.drs = false;
    // las mismas gomas (medio), con el desgaste de cada uno
    const t = c.tyres!;
    t.c = "M"; t.flatSpot = 0; t.punctured = false;
    for (const k of ["F", "R"] as const) { t[k].tSurf = ref[k].tSurf; t[k].tBulk = ref[k].tBulk; t[k].grain = 0; t[k].blister = 0; t[k].wear = c === D ? wearD : 0; }
  }
  if (solo === "A") D.loc = "garage";
  if (solo === "D") A.loc = "garage";
  if (caso.malaSalida) D.delay = caso.malaSalida;
  // cómo pelea el defensor: por su puesto en la última vuelta (P1-P3 tapan el interior; ver `fightMode`)
  const parked = s.cars.filter((c) => c !== A && c !== D).map((c) => c.id);
  const orden = caso.defiende ? [D.id, A.id, ...parked] : [...parked.slice(0, 6), D.id, A.id, ...parked.slice(6)];
  // la sonda: lo que decide el que ataca y cómo acaba
  const ev: SondaEvento[] = [];
  s.sonda = (e) => { if (e.c === A.id && e.a === D.id) ev.push(e); };
  const meta = L0 * L + z.desde + fw(z.desde, ultima.salida) + 150; // hasta 150 m tras la zona (en la vuelta de D)
  const frenaS = L0 * L + z.desde + fw(z.desde, cv.frena);
  let eje: number | undefined, tA = NaN, tD = NaN, bloqueado = false;
  const t0 = s.t;
  while (s.t - t0 < 90) {
    s.lapOrder[s.leaderLap] = orden;
    s.step();
    for (const c of [A, D]) c.pitRequest = null;
    if (caso.bloqueo && !bloqueado && D.s >= frenaS) { bloqueado = true; D.delay += caso.bloqueo; D.fx = { k: "lock", t: s.t }; }
    if (solo !== "D" && solo !== "A" && eje === undefined && A.s >= D.s - CAR_LEN + EJE) eje = A.s;
    if (isNaN(tA) && A.s >= meta) tA = s.t - t0;
    if (isNaN(tD) && D.s >= meta) tD = s.t - t0;
    if ((solo === "D" || !isNaN(tA)) && (solo === "A" || !isNaN(tD))) break;
  }
  // el duelo puede cerrarse (y el pase contarse) un poco después de la meta de medida
  for (const t1 = s.t; s.t - t1 < 15 && (A.maneuver?.duel || A.passLog); ) s.step();
  if (avisos && !solo) for (const e of ev) console.log(`    · ${e.fase} ${e.m.toFixed(0)} m hueco ${e.hueco.toFixed(2)} s dist ${e.dist.toFixed(1)} m lat ${e.lat.toFixed(1)} ${JSON.stringify(e.datos ?? {}, (_k, v) => (typeof v === "number" ? +v.toFixed(2) : v))}`);
  // la decisión en la frenada de la zona (antes de ella puede haber otras curvas)
  // (el modelo de antes no dice la curva: vale lo que pase entre 150 m antes de la frenada y el vértice)
  const enZona = (e: SondaEvento) => (e.datos?.vertice !== undefined ? Math.abs((e.datos.vertice as number) - cv.vertice) < 1 : fw(e.m, cv.vertice) < fw(cv.frena, cv.vertice) + 150);
  const dec = ev.find((e) => (e.fase === "duelo" || e.fase === "espera" || e.fase === "pasa" || e.fase === "falla") && enZona(e));
  const fin = ev.find((e) => e.fase === "fin");
  const conf = ev.some((e) => e.fase === "confirma");
  // quién va delante a la salida de la zona: el que cruzó antes la meta de medida
  const dif = (tD - tA) * vAt(ultima.salida);
  return {
    decision: dec ? dec.fase : ev.some((e) => e.fase === "evalua" && enZona(e)) ? "no lo intenta" : "no llega",
    solape: dec?.datos?.solape as number | undefined, hace: dec?.datos?.hace as number | undefined,
    eje: eje === undefined ? undefined : ((eje % L) + L) % L, margen: eje === undefined ? undefined : frenaS - eje,
    solapeFrena: fin?.datos?.solapeFrena as number | undefined,
    lado: dec?.datos?.fuera === undefined ? undefined : dec.datos.fuera ? "fuera" : "dentro",
    delante: tA < tD, dif, cambios: fin?.datos?.cambios as number | undefined, tA, tD, pase: conf,
  };
}

const f1 = (x?: number) => (x === undefined || isNaN(x) ? "-" : x.toFixed(1));
const f2 = (x?: number) => (x === undefined || isNaN(x) ? "-" : x.toFixed(2));
const zonas = pos.length ? ZONAS.filter((z) => pos.includes(z.id)) : ZONAS;
console.log(`Duelo en tres zonas · ${abA} ataca a ${abD} · defensor con el medio al ${Math.round(wearD * 100)} % de desgaste · ${duelo ? "con duelo" : "SIN duelo (modelo anterior)"} · ${umbralReal ? "ganas de atacar del circuito" : "ganas de atacar forzadas"} · semillas 42-${41 + nSem}`);
for (const z of zonas) {
  const tr = preparar(z.circuito, 42).track;
  const cv = tr.curvas.find((c) => Math.abs(c.vertice - z.vertice) < 30)!;
  console.log(`\n${z.nombre} (${z.circuito}): frenada ${cv.frena.toFixed(0)} m, vértice ${cv.vertice.toFixed(0)} m, salida ${cv.salida.toFixed(0)} m, radio ${cv.r.toFixed(0)} m, por dentro a la ${cv.interior > 0 ? "derecha" : "izquierda"}. Salen de ${z.desde} m.`);
  console.log(`  ${"caso".padEnd(34)} sem  ${"decisión".padEnd(13)} solape/hace  eje(m) margen  sol.fren lado    delante  dif(m) camb  pierde A/D (s)`);
  for (const caso of z.casos) {
    const filas: Medida[] = [];
    for (let k = 0; k < nSem; k++) {
      const sem = 42 + k;
      const m = correr(z, sem, caso), a = correr(z, sem, caso, "A"), d = correr(z, sem, caso, "D");
      filas.push(m);
      if (!todo && k > 0) continue;
      console.log(`  ${(k === 0 ? caso.nombre : "").padEnd(34)} ${String(sem).padStart(3)}  ${m.decision.padEnd(13)} ${`${f1(m.solape)}/${f1(m.hace)}`.padStart(11)}  ${f1(m.eje).padStart(6)} ${f1(m.margen).padStart(6)}  ${f1(m.solapeFrena).padStart(7)} ${(m.lado ?? "-").padEnd(7)} ${(m.delante ? "ataca" : "defiende").padEnd(8)} ${f1(m.dif).padStart(6)} ${String(m.cambios ?? "-").padStart(4)}  ${f2(m.tA - a.tA)}/${f2(m.tD - d.tD)}`);
    }
    if (nSem > 1) {
      const n = (f: (m: Medida) => boolean) => filas.filter(f).length;
      console.log(`  ${"".padEnd(34)} → ${nSem} semillas: ${n((m) => m.decision === "duelo")} duelos, ${n((m) => m.decision === "espera")} esperas, ${n((m) => m.decision === "no lo intenta" || m.decision === "no llega")} sin intento; delante a la salida el que ataca ${n((m) => m.delante)}, pases contados ${n((m) => m.pase)}`);
    }
  }
}
