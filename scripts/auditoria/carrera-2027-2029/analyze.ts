// Analiza los JSON generados por run-all.ts y genera resultados/informe-crudo.txt.
// Uso:
//   npx tsx scripts/auditoria/carrera-2027-2029/analyze.ts [carpeta-resultados]
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, join, resolve } from "path";
import { fileURLToPath } from "url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../..");
const RES_DIR = process.argv[2] ? resolve(process.argv[2]) : join(HERE, "resultados");
const OUT_TXT = join(RES_DIR, "informe-crudo.txt");

if (!existsSync(RES_DIR)) {
  console.log(`No existe la carpeta de resultados: ${RES_DIR}\nEjecuta primero: npx tsx scripts/auditoria/carrera-2027-2029/run-all.ts`);
  process.exit(0);
}

const files = readdirSync(RES_DIR).filter((f) => f.endsWith(".json")).sort();
if (!files.length) {
  console.log(`No hay archivos .json en: ${RES_DIR}\nEjecuta primero: npx tsx scripts/auditoria/carrera-2027-2029/run-all.ts`);
  process.exit(0);
}

const runs: any[] = files.map((f) => JSON.parse(readFileSync(join(RES_DIR, f), "utf8")));
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const f1 = (x: number) => (Number.isFinite(x) ? x.toFixed(1) : "-");
const f2 = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : "-");
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

const lines: string[] = [];
const p = (s = "") => lines.push(s);

const allSeasons = runs.flatMap((r) => r.seasons);
const allRaces = allSeasons.flatMap((s: any) => s.races);
const allProblems = runs.flatMap((r) => r.problems.map((x: any) => ({ team: r.teamId, seed: r.seed, ...x })));

p(`=== AUDITORÍA CARRERA 2027–2029 ===`);
p(`Equipos completados: ${runs.length} · Temporadas: ${allSeasons.length} · Carreras (GPs reales): ${allRaces.length}`);
p(`Duración total por equipo: ${runs.map((r) => `${r.teamId}=${(r.secs / 60).toFixed(1)}m`).join(", ")}`);
p(`Problemas registrados: ${allProblems.length} (exceptions=${allProblems.filter((x) => x.severity === "exception").length}, bugs=${allProblems.filter((x) => x.severity === "bug").length}, anomalies=${allProblems.filter((x) => x.severity === "anomaly").length})`);
p();

p(`--- 1. PROBLEMAS E INVARIANTES ---`);
const probGroups = new Map<string, number>();
for (const x of allProblems) {
  const key = `[${x.severity}] ${x.msg.replace(/[0-9]+(\.[0-9]+)?/g, "#")}`;
  probGroups.set(key, (probGroups.get(key) ?? 0) + 1);
}
for (const [k, v] of [...probGroups].sort((a, b) => b[1] - a[1])) p(`  (${v}x) ${k}`);
p(`Detalle (primeros 40):`);
for (const x of allProblems.slice(0, 40)) p(`  - ${x.team} #${x.seed} · ${x.where} [${x.severity}]: ${x.msg}`);
p();

p(`--- 2. CARRERAS, FÍSICA Y REGLAMENTO ---`);
const totalCars = allRaces.reduce((a: number, r: any) => a + r.finished + r.dnfs + r.dsq, 0);
const totalDnfs = allRaces.reduce((a: number, r: any) => a + r.dnfs, 0);
const totalDsq = allRaces.reduce((a: number, r: any) => a + r.dsq, 0);
const dsqByReason: Record<string, number> = {};
for (const r of allRaces) for (const rs of r.dsqReasons ?? []) dsqByReason[rs] = (dsqByReason[rs] ?? 0) + 1;
const minFuels = allRaces.map((r: any) => r.minFinishFuel).filter((x: any) => typeof x === "number").sort((a: number, b: number) => a - b);
p(`Adelantamientos (sin V1): media ${f1(mean(allRaces.map((r: any) => r.passesNoLap1)))} · V1: ${f1(mean(allRaces.map((r: any) => r.passLap1)))} · total: ${f1(mean(allRaces.map((r: any) => r.passesTotal)))}`);
const totDuel = allRaces.reduce((a: number, r: any) => a + (r.stats?.duelo ?? 0), 0);
const totDuelPass = allRaces.reduce((a: number, r: any) => a + (r.stats?.dueloPase ?? 0), 0);
const totDuelWait = allRaces.reduce((a: number, r: any) => a + (r.stats?.dueloEspera ?? 0), 0);
p(`Duelos: ${f1(totDuel / allRaces.length)}/GP · pases de duelo: ${f1(totDuelPass / allRaces.length)}/GP (conv ${pct(totDuelPass / Math.max(1, totDuel))}) · esperas: ${f1(totDuelWait / allRaces.length)}/GP`);
p(`Paradas media: ${f2(mean(allRaces.map((r: any) => r.stopsAvg)))} · Hist paradas (coches acabados):`);
const stopsHist: Record<string, number> = {};
const compHist: Record<string, number> = {};
for (const r of allRaces) {
  for (const [k, v] of Object.entries(r.stopsHist ?? {})) stopsHist[k] = (stopsHist[k] ?? 0) + (v as number);
  for (const [k, v] of Object.entries(r.compounds ?? {})) compHist[k] = (compHist[k] ?? 0) + (v as number);
}
p(`  stops=${JSON.stringify(stopsHist)} · compounds=${JSON.stringify(compHist)}`);
p(`Pole→Victoria: ${pct(allRaces.filter((r: any) => r.poleWin).length / allRaces.length)} · Parrilla ganador media: ${f2(mean(allRaces.map((r: any) => r.winnerGrid).filter(Boolean)))} · Ganador desde P4+: ${allRaces.filter((r: any) => r.winnerGrid >= 4).length}`);
p(`SC en ${pct(allRaces.filter((r: any) => (r.stats?.sc ?? 0) > 0).length / allRaces.length)} · VSC en ${pct(allRaces.filter((r: any) => (r.stats?.vsc ?? 0) > 0).length / allRaces.length)} · Roja en ${pct(allRaces.filter((r: any) => (r.stats?.red ?? 0) > 0).length / allRaces.length)} (${allRaces.filter((r: any) => (r.stats?.red ?? 0) > 0).length} GPs)`);
p(`Lluvia en fin de semana: ${pct(allRaces.filter((r: any) => r.wetAny).length / allRaces.length)} · Carrera mojada: ${pct(allRaces.filter((r: any) => r.wetRace).length / allRaces.length)} · lowGrip: ${allRaces.filter((r: any) => r.lowGrip).length} · Alerta calor: ${allRaces.filter((r: any) => r.heatHazard).length} · Acortadas: ${allRaces.filter((r: any) => r.shortened).length}`);
p(`Abandonos: ${totalDnfs}/${totalCars} (${pct(totalDnfs / totalCars)}, ${f2(totalDnfs / allRaces.length)}/GP) · Acaban media: ${f1(mean(allRaces.map((r: any) => r.finished)))} · Doblados media: ${f1(mean(allRaces.map((r: any) => r.lapped)))}`);
p(`DSQ: ${totalDsq} (${JSON.stringify(dsqByReason)}) · Combustible mínimo en meta: p0=${minFuels[0] ?? "-"} p5=${minFuels[Math.floor(minFuels.length * 0.05)] ?? "-"} p50=${minFuels[Math.floor(minFuels.length * 0.5)] ?? "-"}`);
const margP2 = allRaces.map((r: any) => r.marginP2).filter((x: any) => typeof x === "number");
const gapP10 = allRaces.map((r: any) => r.gapP10).filter((x: any) => typeof x === "number");
p(`Margen P1-P2: media ${f1(mean(margP2))} s (mediana ${f1([...margP2].sort((a: number, b: number) => a - b)[Math.floor(margP2.length / 2)] ?? 0)} s) · P1-P10: media ${f1(mean(gapP10))} s`);
p(`Toques/GP: ${f2(mean(allRaces.map((r: any) => r.stats?.contacts ?? 0)))} · Salidas/GP: ${f2(mean(allRaces.map((r: any) => r.stats?.offs ?? 0)))} · Sanciones/GP: ${f2(mean(allRaces.map((r: any) => r.stats?.pens ?? 0)))}`);
p(`Motivos DNF agrupados:`);
const dnfCat: Record<string, number> = {};
for (const r of allRaces) for (const [k, v] of Object.entries(r.dnfReasons ?? {})) {
  const c = /^avería/.test(k) ? k : /^accidente con/.test(k) ? "choque con otro" : /^accidente/.test(k) ? "accidente solo" : /daños/.test(k) ? "daños tras toque" : k;
  dnfCat[c] = (dnfCat[c] ?? 0) + (v as number);
}
for (const [k, v] of Object.entries(dnfCat).sort((a, b) => b[1] - a[1]).slice(0, 15)) p(`  ${k}: ${v}`);

const fpqAll = allSeasons.flatMap((s: any) => s.fpqIssues ?? []);
const fpqOuts = fpqAll.reduce((a: number, x: any) => a + (x.outs?.length ?? 0), 0);
const dnq107 = fpqAll.reduce((a: number, x: any) => a + (x.dnq107 ?? 0), 0);
p(`FP/Q: ${fpqOuts} abandonos mecánicos/pista en sesiones no carrera · ${dnq107} no clasificados por regla del 107%`);
const fpqByReason: Record<string, number> = {};
for (const x of fpqAll) for (const o of x.outs ?? []) fpqByReason[o.reason ?? "?"] = (fpqByReason[o.reason ?? "?"] ?? 0) + 1;
p(`  FP/Q outs detalle: ${JSON.stringify(fpqByReason)}`);
p(`Novatos Art. B1.7.3: sin elegibles=${allSeasons.reduce((a: number, s: any) => a + (s.noRookieRounds?.length ?? 0), 0)} · temporadas sin completar=${allSeasons.filter((s: any) => (s.rookieDone?.[0] ?? 0) < s.rookieTarget || (s.rookieDone?.[1] ?? 0) < s.rookieTarget).length}/${allSeasons.length}`);
p();

p(`--- 3. ADELANTAMIENTOS Y EVENTOS POR CIRCUITO ---`);
const byCirc = new Map<string, any[]>();
for (const r of allRaces) byCirc.set(r.circuitId, [...(byCirc.get(r.circuitId) ?? []), r]);
for (const [cid, rs] of [...byCirc].sort((a, b) => mean(b[1].map((x: any) => x.passesNoLap1)) - mean(a[1].map((x: any) => x.passesNoLap1)))) {
  let obj = NaN, umb = NaN;
  try {
    const j = JSON.parse(readFileSync(join(REPO_ROOT, "data/circuitos", `${cid}.json`), "utf8"));
    obj = j.adelantamientos?.objetivo ?? NaN;
    umb = j.adelantamientos?.umbral ?? NaN;
  } catch { /* ignore */ }
  const passM = mean(rs.map((x: any) => x.passesNoLap1));
  const stopM = mean(rs.map((x: any) => x.stopsAvg));
  const redPct = rs.filter((x: any) => (x.stats?.red ?? 0) > 0).length / rs.length;
  const scPct = rs.filter((x: any) => (x.stats?.sc ?? 0) > 0).length / rs.length;
  const wetPct = rs.filter((x: any) => x.wetRace).length / rs.length;
  const dnfM = mean(rs.map((x: any) => x.dnfs));
  p(`  ${cid.padEnd(13)} n=${String(rs.length).padStart(2)} pass=${f1(passM).padStart(5)} (objReal=${f1(obj).padStart(4)} umb=${f2(umb)}) stops=${f2(stopM)} sc=${pct(scPct).padStart(5)} red=${pct(redPct).padStart(5)} wet=${pct(wetPct).padStart(5)} dnf=${f1(dnfM)}`);
}
p();

p(`--- 4. RESULTADOS POR EQUIPO Y TEMPORADA (JUGADOR) ---`);
for (const r of runs) {
  p(`  ${r.teamId.padEnd(12)} (#${r.seed}, ${r.profile}):`);
  for (const s of r.seasons) {
    const t0 = s.teams0[r.teamId], tE = s.teamsEnd[r.teamId];
    const rk0 = Object.entries(s.teams0).sort((a: any, b: any) => b[1].carLevel - a[1].carLevel).findIndex(([id]) => id === r.teamId) + 1;
    const rkE = Object.entries(s.teamsEnd).sort((a: any, b: any) => b[1].carLevel - a[1].carLevel).findIndex(([id]) => id === r.teamId) + 1;
    p(`    ${s.year}: P${s.myPos} (${s.myPoints} pts) · coche ${rk0}.º(${f2(t0.carLevel)})→${rkE}.º(${f2(tE.carLevel)}) · ag=${f2(t0.agarre)}→${f2(tE.agarre)} pot=${f2(t0.potencia)}→${f2(tE.potencia)} fiab=${f2(t0.fiabilidad)}→${f2(tE.fiabilidad)} res=${f2(t0.resistencia)}→${f2(tE.resistencia)} · pres=${s.budget}M(bonus=${s.devBonus}, sobra=${s.devLeftEnd}M) · piezas=${s.parts.length} · rk=${s.rookieDone.join("/")}/${s.rookieTarget} · campeón=${s.champion.nombre}(${s.champion.equipo})`);
  }
}
p();

p(`--- 5. PROGRESO GLOBAL DE COCHES (2027→2029) Y JUGADOR VS IA ---`);
for (const y of [2027, 2028, 2029]) {
  const ss = allSeasons.filter((s: any) => s.year === y);
  if (!ss.length) continue;
  const sp0 = mean(ss.map((s: any) => { const lv = Object.values(s.teams0).map((t: any) => t.carLevel); return Math.max(...lv) - Math.min(...lv); }));
  const spE = mean(ss.map((s: any) => { const lv = Object.values(s.teamsEnd).map((t: any) => t.carLevel); return Math.max(...lv) - Math.min(...lv); }));
  const agM = mean(ss.flatMap((s: any) => Object.values(s.teamsEnd).map((t: any) => t.agarre)));
  const ptM = mean(ss.flatMap((s: any) => Object.values(s.teamsEnd).map((t: any) => t.potencia)));
  const fiM = mean(ss.flatMap((s: any) => Object.values(s.teamsEnd).map((t: any) => t.fiabilidad)));
  const plGain = mean(ss.map((s: any) => s.teamsEnd[s.teamId].carLevel - s.teams0[s.teamId].carLevel));
  const aiGain = mean(ss.flatMap((s: any) => Object.keys(s.teams0).filter((id) => id !== s.teamId).map((id) => s.teamsEnd[id].carLevel - s.teams0[id].carLevel)));
  const topStarts: Record<string, number> = {};
  for (const s of ss) { const best = Object.entries(s.teams0).sort((a: any, b: any) => b[1].carLevel - a[1].carLevel)[0][0]; topStarts[best] = (topStarts[best] ?? 0) + 1; }
  const champs: Record<string, number> = {};
  for (const s of ss) champs[s.champion.equipo] = (champs[s.champion.equipo] ?? 0) + 1;
  p(`  ${y}: hueco ${f2(sp0)}→${f2(spE)} · fin ag=${f2(agM)} pot=${f2(ptM)} fiab=${f2(fiM)} · ganancia coche jugador=${f2(plGain)} vs IA=${f2(aiGain)} · mejor coche ini=${JSON.stringify(topStarts)} · campeones=${JSON.stringify(champs)}`);
}
const allParts = allSeasons.flatMap((s: any) => s.parts);
const allPkgs = allSeasons.flatMap((s: any) => s.aeroPkgs);
p(`Piezas fábrica: ${f1(allParts.length / allSeasons.length)}/temp · motorCapBloqueos=${allSeasons.reduce((a: number, s: any) => a + s.devLog.motorCapBlocked, 0)} · ratio real/expect=${f2(mean(allParts.map((x: any) => x.real / Math.max(1e-6, x.expect))))}`);
p(`  por área: ${JSON.stringify(allParts.reduce((a: any, x: any) => { a[x.area] = (a[x.area] ?? 0) + 1; return a; }, {}))}`);
p(`  por tamaño: ${JSON.stringify(allParts.reduce((a: any, x: any) => { a[x.size] = (a[x.size] ?? 0) + 1; return a; }, {}))}`);
p(`Paquetes túnel: ${f1(allPkgs.length / allSeasons.length)}/temp · montados=${allPkgs.filter((x: any) => x.montar).length}/${allPkgs.length} · malos(<0)=${allPkgs.filter((x: any) => x.real < 0).length} · montó malo=${allPkgs.filter((x: any) => x.montar && x.real < 0).length} · descartó bueno=${allPkgs.filter((x: any) => x.montar === false && x.real > 0).length}`);
p(`Campeones piloto: ${JSON.stringify(allSeasons.reduce((a: any, s: any) => { a[s.champion.nombre] = (a[s.champion.nombre] ?? 0) + 1; return a; }, {}))}`);
p(`Ganadores distintos/temp: ${f1(mean(allSeasons.map((s: any) => s.winnersDistinct)))} · Equipos ganadores/temp: ${f1(mean(allSeasons.map((s: any) => s.teamsWinning)))}`);
p();

p(`--- 6. MERCADO DE FICHAJES, PILOTOS Y MORAL ---`);
for (const y of [2027, 2028, 2029]) {
  const ss = allSeasons.filter((s: any) => s.year === y);
  if (!ss.length) continue;
  p(`  ${y}: edad parrilla=${f1(mean(ss.map((s: any) => s.agesGrid.mean)))} (${Math.min(...ss.map((s: any) => s.agesGrid.min))}–${Math.max(...ss.map((s: any) => s.agesGrid.max))}) · rating parrilla=${f1(mean(ss.map((s: any) => s.ratingsGrid.mean)))} · pool=${f1(mean(ss.map((s: any) => s.poolSize)))} (edad ${f1(mean(ss.map((s: any) => s.agesPool.mean)))}, rating ${f1(mean(ss.map((s: any) => s.ratingsPool.mean)))})`);
}
const allNews = allSeasons.flatMap((s: any) => s.newsIn ?? []);
const kinds: [string, RegExp][] = [
  ["retiradas", /se retira/],
  ["no renovados", /no renueva/],
  ["traspasos IA", /deja .* y se va/],
  ["novatos F2", /novato/],
  ["fichajes", /ficha a/],
  ["tus fichajes", /^✍️ Fichas/],
  ["multa novatos FIA", /Multa FIA/],
];
p(`Noticias de invierno (${allSeasons.length - runs.length} inviernos): ${kinds.map(([k, re]) => `${k}=${allNews.filter((n: string) => re.test(n)).length}`).join(", ")}`);
const allSwaps = allSeasons.flatMap((s: any) => s.swaps ?? []);
p(`Cambios mitad temporada: ${allSwaps.length} (lesión=${allSwaps.filter((x: any) => /lesi/.test(x.why)).length}, vuelve=${allSwaps.filter((x: any) => /vuelve/.test(x.why)).length}, destitución=${allSwaps.filter((x: any) => /destitu/.test(x.why)).length}, otros=${allSwaps.filter((x: any) => !/lesi|vuelve|destitu/.test(x.why)).length})`);
const pTransfers = allSeasons.flatMap((s: any) => s.playerTransfersOut ?? []);
p(`Fichajes jugador: ${pTransfers.length} (${JSON.stringify(pTransfers.reduce((a: any, x: any) => { a[x.why] = (a[x.why] ?? 0) + 1; return a; }, {}))}, tanteados=${pTransfers.filter((x: any) => x.tanteado).length}, fromPool=${pTransfers.filter((x: any) => x.fromPool).length}, costeMedio=${f1(mean(pTransfers.map((x: any) => x.cost)))}M)`);
const myMorals = allSeasons.flatMap((s: any) => s.myDrivers.map((d: any) => d.moral));
p(`Moral fin de temporada: media=${f1(mean(myMorals))} min=${Math.min(...myMorals)} max=${Math.max(...myMorals)} · <35=${myMorals.filter((m: number) => m < 35).length} · >=85=${myMorals.filter((m: number) => m >= 85).length}`);
p(`Rivalidades vivas fin temp media: ${f1(mean(allSeasons.map((s: any) => s.rivals)))} · Hitos/temp media: ${f1(mean(allSeasons.map((s: any) => s.hitos)))}`);
p();

p(`--- 7. PADDOCK, PRENSA, REUNIONES Y NARRATIVA ---`);
const ps = allSeasons.map((s: any) => s.paddockStats);
p(`Ruedas prensa: ${ps.reduce((a: number, x: any) => a + x.pressConfs, 0)} (${ps.reduce((a: number, x: any) => a + x.pressQuestions, 0)} preg) · Encuentros: ${ps.reduce((a: number, x: any) => a + x.encounters, 0)}`);
const encTypes: Record<string, number> = {};
for (const x of ps) for (const [k, v] of Object.entries(x.encByType ?? {})) encTypes[k] = (encTypes[k] ?? 0) + (v as number);
p(`  tipos encuentro: ${JSON.stringify(encTypes)}`);
p(`Reuniones: ${ps.reduce((a: number, x: any) => a + x.meetings, 0)} (prioridad=${ps.reduce((a: number, x: any) => a + x.meetingsPrioridad, 0)}) · ZonaMixta: ${ps.reduce((a: number, x: any) => a + x.zonaMixta, 0)} · Debriefs: ${ps.reduce((a: number, x: any) => a + x.debriefs, 0)}`);
p(`Promesas: cumplidas=${ps.reduce((a: number, x: any) => a + x.promFulfilled, 0)} · incumplidas=${ps.reduce((a: number, x: any) => a + x.promBroken, 0)} · pendientes al cierre=${allSeasons.reduce((a: number, s: any) => a + (s.paddockEnd?.promesasPending ?? 0), 0)}`);
p(`Acciones: tanteos=${ps.reduce((a: number, x: any) => a + x.actions.tanteo, 0)} (filtradas=${ps.reduce((a: number, x: any) => a + x.actions.tanteoFiltrada, 0)}) · espionaje pillado=${ps.reduce((a: number, x: any) => a + x.actions.spyPillado, 0)} · setupTecnicoAplicado=${ps.reduce((a: number, x: any) => a + x.actions.setupTecnicoAplicado, 0)}`);
const reps = allSeasons.map((s: any) => s.paddockEnd?.repPrensa ?? 50);
p(`repPrensa fin de temp: media=${f1(mean(reps))} min=${Math.min(...reps)} max=${Math.max(...reps)}`);
p(`dialogosUsados max/temp: ${Math.max(...allSeasons.map((s: any) => s.paddockEnd?.dialogosUsados ?? 0))} · repetidosDetectados=${ps.reduce((a: number, x: any) => a + x.repetidosDetectados, 0)}`);

const text = lines.join("\n");
mkdirSync(RES_DIR, { recursive: true });
writeFileSync(OUT_TXT, text);
console.log(text);
