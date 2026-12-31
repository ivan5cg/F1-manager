// Tests rápidos de piezas concretas (unos segundos).
import { test } from "node:test";
import { headlines } from "../src/ui/prensa";
import type { RaceSummary } from "../src/sim/season";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { benchRace, circuit, TEAMS } from "../scripts/banco";
import { Weekend, newWeekend, newPreseasonWeekend, sprintLapsOf, horarioFor, BARCELONA_MARCH_CLIMA } from "../src/sim/weekend";
import {
  newAeroPlan, makeAeroPkg, aeroGains, aeroPkgCount, aeroPkgRound, aeroSigma, measurePkg, aeroPosterior,
  newDev, devLeft, AERO_BAD, DRAG_PER_GRIP, aduoMult, motorCapFor, catchUpMult, carLevel as simCarLevel, orderPart,
} from "../src/sim/development";
import { developPlayerWinter, DEFAULT_WINTER, normalizeGridScale } from "../src/sim/career";
import { randomSprintsFor, calendarForSeason, ajustaCalendario2027 } from "../src/ui/nextSeason";
import { CIRCUITS, CALENDARS, CALENDARIO_2027 } from "../src/ui/data";
import type { SeasonState } from "../src/sim/season";
import { buildTrack } from "../src/sim/track";
import { trackGrip, WET } from "../src/sim/tyres";
import { carLevel } from "../src/ui/rendimiento";
import { ENV_TRACK_IDS, TRACK_VISUALS } from "../src/ui/trackVisuals";
import { carSetup, proposedSetup } from "../src/sim/setup";
import { isPracticeKind } from "../src/sim/session";
import { snapshotSession, parseSnapshot, applySnapshot } from "../src/sim/snapshot";

test("la simulación es determinista: la misma carrera da lo mismo dos veces", () => {
  const run = () => {
    const s = benchRace("monza", 3);
    for (let i = 0; i < 6000; i++) s.step(); // ~5 minutos de carrera
    return s.cars.map((c) => `${c.id}:${c.s.toFixed(3)}:${c.lapTimes.length}`).join(",");
  };
  assert.equal(run(), run());
});

test("túnel de viento: uno de cada ocho paquetes sale mal (entre el 9 y el 15 %)", () => {
  const a = newAeroPlan(40);
  let bad = 0, n = 0;
  for (let seed = 1; seed <= 600; seed++) for (let p = 0; p < 2; p++) {
    const pk = makeAeroPkg(a, p, 9, seed, 95)!;
    n++;
    if (pk.real < pk.expect * 0.5) bad++;
  }
  const k = bad / n;
  assert.ok(k > AERO_BAD - 0.03 && k < AERO_BAD + 0.03, `salen mal el ${(k * 100).toFixed(1)} %`);
});

test("túnel de viento: el reparto no cambia lo que da un paquete en un circuito medio", () => {
  for (const split of [[1, 0, 0, 0], [0, 0, 0, 1], [0.25, 0.25, 0.25, 0.25], [0.6, 0, 0.4, 0]]) {
    const a = newAeroPlan(40);
    a.pkgs.push({ period: 0, ready: 3, split, atr: 95, expect: 0.3, real: 0.3 });
    const g = aeroGains(a, 3);
    // en un circuito medio (rendimiento.ts): media de las tres curvas más la resistencia pasada a agarre
    const avg = (g.curvas[0] + g.curvas[1] + g.curvas[2]) / 3 - g.drag / DRAG_PER_GRIP;
    assert.ok(Math.abs(avg - 0.3) < 1e-9, `reparto ${split}: ${avg}`);
    assert.equal(aeroGains(a, 2).total, 0, "antes de llegar no cuenta");
    a.pkgs[0].montar = false;
    assert.equal(aeroGains(a, 3).total, 0, "descartado no cuenta");
  }
});

test("túnel de viento: paquetes por calendario, reserva y error de la medida", () => {
  assert.equal(aeroPkgCount(9), 2);
  assert.equal(aeroPkgCount(23), 5);
  assert.equal(aeroPkgRound(2, 9), null, "el último periodo no da paquete en la temporada");
  const d = newDev(null);
  d.aero = newAeroPlan(d.budget);
  assert.equal(devLeft(d), 24, "40 M menos el 40 % de fabricación");
  assert.ok(aeroSigma(40) < aeroSigma(16) && aeroSigma(16) < aeroSigma(0, 115), "más vueltas de prueba, menos error");
  const pk = makeAeroPkg(newAeroPlan(40), 0, 9, 7, 95)!;
  measurePkg(pk, 7);
  const m1 = pk.medido;
  measurePkg(pk, 7);
  assert.equal(pk.medido, m1, "la medida es siempre la misma");
});

test("libres: el programa «validar» cambia las tandas largas de tus pilotos por pruebas de piezas", () => {
  const { def, track } = circuit("silverstone");
  const kinds = (prog?: "validar" | "neumaticos") => {
    const st = newWeekend(def.ronda, def, TEAMS, 1017);
    st.pkgTest = prog;
    const s = new Weekend(st, track, TEAMS, "williams").build("FP1");
    const mine = s.cars.filter((c) => c.player).flatMap((c) => c.queue.map((r) => r.kind));
    const rival = s.cars.filter((c) => !c.player).flatMap((c) => c.queue.map((r) => r.kind));
    return { mine, rival };
  };
  const v = kinds("validar"), n = kinds("neumaticos"), none = kinds();
  assert.ok(v.mine.includes("test") && !v.mine.includes("long"), `validar: ${v.mine}`);
  assert.ok(!n.mine.includes("test") && n.mine.includes("long"), `neumáticos: ${n.mine}`);
  assert.deepEqual(none.mine, n.mine, "sin paquete, como priorizar neumáticos");
  assert.ok(!v.rival.includes("test"), "los rivales no cambian");
});

test("reglajes: tras cada libre el coche vuelve a lo que propone el ingeniero; el parque cerrado no se toca", () => {
  const { def, track } = circuit("silverstone");
  const st = newWeekend(def.ronda, def, TEAMS, 1017);
  const wk = new Weekend(st, track, TEAMS, "williams");
  const team = TEAMS.find((t) => t.id === "williams")!;
  const ss = st.setup!;
  const fp = wk.build("FP1");
  const id = fp.cars.find((c) => c.player)!.id;
  ss.cars[id] = { a: -2, r: 2 };
  wk.finish(fp);
  assert.deepEqual(ss.cars, {}, "el cambio a mano se borra al acabar el libre");
  assert.deepEqual(carSetup(ss, id, team, true), proposedSetup(ss, team));
  // en la clasificación (parque cerrado) se queda lo que haya
  for (let k = wk.nextKind(); k && isPracticeKind(k); k = wk.nextKind()) wk.finish(wk.build(k));
  ss.cars[id] = { a: 2, r: -2 };
  const q = wk.build(wk.nextKind()!);
  assert.deepEqual(carSetup(ss, id, team, true), { a: 2, r: -2 }, "parque cerrado con el reglaje elegido");
  wk.finish(q);
  assert.deepEqual(carSetup(ss, id, team, true), { a: 2, r: -2 });
});

test("rendimiento: el orden de los coches de 2026 (Mercedes delante, Aston Martin detrás)", () => {
  const order = [...TEAMS].sort((a, b) => carLevel(b) - carLevel(a)).map((t) => t.id);
  assert.equal(order[0], "mercedes");
  assert.equal(order[order.length - 1], "astonmartin");
  assert.deepEqual(order.slice(0, 4).sort(), ["ferrari", "mclaren", "mercedes", "redbull"]);
  const simOrder = [...TEAMS].sort((a, b) => simCarLevel(b) - simCarLevel(a)).map((t) => t.id);
  assert.equal(simOrder[0], "mercedes");
  assert.equal(simOrder[simOrder.length - 1], "astonmartin");
  // atributos físicos explícitos de carrera 2026 (energia y aireSucio medidos por equipo, sin ritmoCarrera)
  assert.ok(TEAMS.every((t) => t.ritmoCarrera === undefined), "sin ritmoCarrera genérico en equipos-2026");
  const ens = new Set(TEAMS.map((t) => t.energia ?? 1));
  const das = new Set(TEAMS.map((t) => t.aireSucio ?? 1));
  assert.ok(ens.size >= 7 && das.size >= 5, `energia/aireSucio deben variar por equipo: en=${ens.size}, da=${das.size}`);
});

test("concesiones ADUO FIA 2026 y posterior bayesiano del túnel", () => {
  const merc = TEAMS.find((t) => t.id === "mercedes")!;
  const am = TEAMS.find((t) => t.id === "astonmartin")!;
  assert.equal(aduoMult(merc.potencia, merc.potencia, true), 1);
  assert.ok(aduoMult(am.potencia, merc.potencia, true) > 1.35, "Honda recibe concesiones ADUO");
  assert.ok(motorCapFor(am, merc.potencia) > 1.0, "Tope de motor ampliado por ADUO");
  assert.ok(catchUpMult(simCarLevel(am), simCarLevel(merc)) > catchUpMult(simCarLevel(merc), simCarLevel(merc)));
  // Posterior bayesiano: ruido leve negativo (-0.002 con sigma 0.075) no descarta paquete esperado de +0.11
  const pNoisy = { period: 0, ready: 4, split: [0.25, 0.25, 0.25, 0.25], atr: 115, expect: 0.11, real: 0.095, medido: -0.002, sigma: 0.075 };
  assert.ok(aeroPosterior(pNoisy).mean > 0, "no descarta falso negativo leve");
  // Un paquete muy negativo (-0.10 con sigma 0.04) sí se descarta
  const pBad = { period: 0, ready: 4, split: [0.25, 0.25, 0.25, 0.25], atr: 115, expect: 0.11, real: -0.04, medido: -0.10, sigma: 0.04 };
  assert.ok(aeroPosterior(pBad).mean < 0, "sí descarta paquete malo claro");
});

test("sprints 2027+: 10 al azar con vueltas y horarios válidos en los 24 circuitos", () => {
  const cal = CALENDARS.completa.ids;
  const s27 = randomSprintsFor(cal, 2027, 42);
  const s28 = randomSprintsFor(cal, 2028, 42);
  assert.equal(s27.sprintIds.length, 10);
  assert.equal(s28.sprintIds.length, 10);
  assert.notDeepEqual(s27.sprintIds, s28.sprintIds, "cambian al azar entre temporadas");
  for (const def of Object.values(CIRCUITS)) {
    assert.ok(sprintLapsOf(def) >= 12, `${def.id} vueltasSprint`);
    const hs = horarioFor(def, true);
    const hn = horarioFor(def, false);
    assert.ok(hs.fp1 && hs.sq && hs.sprint && hs.q && hs.carrera, `${def.id} horario sprint`);
    assert.ok(hn.fp1 && hn.fp2 && hn.fp3 && hn.q && hn.carrera, `${def.id} horario normal`);
  }
});

test("desarrollo de invierno conserva mejoras y normalización uniforme mantiene intactas las brechas", () => {
  const am = TEAMS.find((t) => t.id === "astonmartin")!;
  const res = developPlayerWinter(am, TEAMS, 120, DEFAULT_WINTER, 101, 2027, 1);
  assert.ok(res.team.potencia > am.potencia, "motor mejora en invierno");
  assert.ok(res.team.fiabilidad < am.fiabilidad, "fiabilidad mejora y no se resetea");
  assert.ok((res.team.energia ?? 1) < (am.energia ?? 1), "eficiencia energética ERS mejora con el desarrollo");
  assert.ok((res.team.aireSucio ?? 1) < (am.aireSucio ?? 1), "estabilidad en aire sucio mejora con el desarrollo");
  // Normalización uniforme conserva las diferencias entre equipos
  const boosted = TEAMS.map((t) => ({ ...t, agarre: t.agarre + 0.6, potencia: t.potencia + 0.5 }));
  const gapBefore = boosted[0].agarre - boosted[boosted.length - 1].agarre;
  const norm = normalizeGridScale(boosted, 0.71, 0.2);
  const gapAfter = norm[0].agarre - norm[norm.length - 1].agarre;
  assert.ok(Math.abs(gapBefore - gapAfter) < 0.02, "brechas entre equipos intactas");
});

test("test de pretemporada de 8 horas en Barcelona (clima de marzo)", () => {
  const { def, track } = circuit("barcelona");
  const st = newPreseasonWeekend(def, TEAMS, 202601, 2026);
  assert.equal(st.preseason, true);
  assert.equal(st.circuitId, "barcelona");
  assert.equal(BARCELONA_MARCH_CLIMA.maxima, 16.5);
  const wk = new Weekend(st, track, TEAMS, "astonmartin");
  assert.deepEqual(wk.sessions(), ["TEST"]);
  const sess = wk.build("TEST");
  assert.equal(sess.durationS, 480 * 60, "dura exactamente 8 horas");
  // Avanzar 40 minutos para comprobar que los coches salen y completan vueltas sin errores
  for (let i = 0; i < 40 * 60 * 20 && !sess.finished; i++) sess.step();
  const totalLaps = sess.results().reduce((a, r) => a + r.laps, 0);
  assert.ok(totalLaps > 100, `deben completarse vueltas en el test: ${totalLaps}`);
});

test("bandera roja: al pit-lane en fila, vuelta tras el coche de seguridad y salida parada desde la parrilla", () => {
  const s = benchRace("bahrein", 3);
  const L = s.L, laneEnd = L + s.track.pit.exit;
  while (s.leaderLap < 12 && !s.finished) s.step();
  s.redFlag("prueba");
  const ord0 = s.order().filter((c) => c.loc === "track").map((c) => c.id);
  // todos acaban parados en la fila del fast lane, en el orden de carrera y dentro del pit-lane
  let n = 0;
  while (s.cars.some((c) => c.loc === "track" && !c.redQ?.held) && n++ < 20000) s.step();
  const q = s.order().filter((c) => c.loc === "track");
  assert.deepEqual(q.map((c) => c.id), ord0);
  for (const c of q) {
    assert.equal(c.v, 0);
    const pos = ((c.s % L) + L) % L;
    assert.ok(pos >= s.track.pit.entry || pos + L < laneEnd, `${c.d.abrev} fuera del pit-lane (${pos.toFixed(0)} m)`);
  }
  // ahí se puede cambiar el morro (y las gomas) sin perder nada
  const me = q[0];
  me.wing = 0.01;
  assert.ok(s.redFlagNose(me));
  assert.equal(me.wing, 0);
  // se reanuda: coche de seguridad, a la parrilla y semáforos
  const saw = { sc: false, grid: false };
  n = 0;
  while (!(s as unknown as { restartHold: boolean }).restartHold && n++ < 40000) {
    s.step();
    if (s.flag === "sc") saw.sc = true;
    if (s.gridForm) saw.grid = true;
  }
  assert.ok(saw.sc && saw.grid, "sale detrás del coche de seguridad y forma la parrilla");
  const grid = s.order().filter((c) => c.loc === "track");
  assert.deepEqual(grid.map((c) => c.id), ord0, "la parrilla, en el orden de carrera");
  const line = Math.round((grid[0].s + 12) / L) * L;
  grid.forEach((c, i) => assert.ok(Math.abs(c.s - (line - 12 - i * 8)) < 0.6, `${c.d.abrev} en su casilla`));
  assert.ok(grid.every((c) => !c.redQ && c.v === 0));
  while (!s.finished) s.step();
  assert.ok(s.cars.some((c) => c.loc === "fin"));
});

test("bandera roja: quien llega a fondo a la entrada del pit-lane da otra vuelta, y el que puede frenar entra", () => {
  const s = benchRace("bahrein", 3), L = s.L, entrada = s.track.pit.entry;
  const falta = (c: { s: number }) => entrada - (((c.s % L) + L) % L);
  const cerca = () => s.cars.find((c) => c.loc === "track" && !c.pitRequest && c.v > 60 && falta(c) > 0 && falta(c) < 40);
  while (!(s.leaderLap >= 8 && cerca()) && !s.finished) s.step();
  const c = cerca()!;
  s.redFlag("prueba");
  assert.ok(c.redQ!.extra && c.redQ!.entry - c.s > L * 0.9, "no puede frenar en 40 m: pasa de largo");
  for (const o of s.cars) if (o.loc === "track" && falta(o) > 200) assert.ok(!o.redQ!.extra, `${o.d.abrev} tiene sitio para frenar`);
  // nadie cambia de velocidad de golpe al tomar el pit-lane
  for (let n = 0; n < 20000 && s.cars.some((o) => o.loc === "track" && !o.redQ?.held); n++) {
    const antes = s.cars.map((o) => ({ o, v: o.v, dentro: !!o.redQ && o.s >= o.redQ.entry }));
    s.step();
    for (const { o, v, dentro } of antes) if (!dentro && o.redQ && !o.redQ.extra && o.s >= o.redQ.entry) assert.ok(v < s.track.pit.limit + 3, `${o.d.abrev} entra a ${(v * 3.6).toFixed(0)} km/h`);
  }
});

test("bandera roja: los doblados salen primero del pit-lane, se desdoblan y se ponen a la cola", () => {
  // la primera semilla con algún doblado a esas alturas de la carrera
  const conDoblados = (semilla: number) => {
    const s = benchRace("silverstone", semilla);
    while (s.leaderLap < 40 && !s.finished) s.step();
    const lead = s.order()[0];
    return { s, lapped: s.order().filter((c) => c.loc === "track" && lead.s - c.s > s.L).map((c) => c.id) };
  };
  let caso = conDoblados(3);
  for (let semilla = 4; semilla <= 8 && !caso.lapped.length; semilla++) caso = conDoblados(semilla);
  const { s, lapped } = caso, L = s.L;
  assert.ok(lapped.length > 0, "hay doblados");
  s.redFlag("prueba");
  const ord0 = s.order().filter((c) => c.loc === "track").map((c) => c.id);
  let n = 0, sawOut = false;
  while (!(s as unknown as { restartHold: boolean }).restartHold && n++ < 60000) {
    s.step();
    // mientras la fila espera, los doblados ya han salido del pit-lane
    if (s.trainHold && lapped.every((id) => !s.carById(id).redQ)) sawOut = true;
  }
  assert.ok(sawOut, "los doblados salen antes que la fila");
  const grid = s.order().filter((c) => c.loc === "track");
  assert.deepEqual(grid.map((c) => c.id), ord0, "a la cola, en el orden de carrera");
  const laps = new Set(grid.map((c) => Math.round((c.s + 12) / L)));
  assert.equal(laps.size, 1, "todos en la misma vuelta: desdoblados");
  assert.ok(s.t - (s as unknown as { gridFormT: number }).gridFormT < 2.5 * s.lapRefRace + 60, "llegan a la parrilla sin forzarlos");
});

test("agarre de la pista: baja con el agua, sube con la goma y elige el compuesto que mejor va", () => {
  const seco = trackGrip(0, 35, 0.5);
  assert.ok(seco.pct > 0.97 && seco.pct <= 1, `seco ${seco.pct}`);
  assert.ok(["S", "M", "H"].includes(seco.best));
  assert.ok(trackGrip(0, 35, 1).pct > trackGrip(0, 35, 0).pct, "la goma suma");
  let prev = 2;
  for (const w of [0, 0.1, 0.3, 0.8, 1.5, 3]) { const p = trackGrip(w, 30, 0.5).pct; assert.ok(p < prev, `agua ${w}`); prev = p; }
  assert.equal(trackGrip(WET.si + 0.1, 30, 0.5).best, "I");
  assert.equal(trackGrip(WET.iw + 0.3, 30, 0.5).best, "W");
});

test("circuitos 3D: trazado, sentido y configuración de boxes de los 31 circuitos", () => {
  const dir = path.join(process.cwd(), "data", "circuitos");
  const envDir = path.join(process.cwd(), "public", "assets", "env-tracks");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  assert.equal(files.length, 31, "deben existir 31 circuitos");
  const leftPits = new Set(["austin", "baku", "estambul", "interlagos", "jeddah", "lasvegas", "montreal", "singapur"]);

  for (const f of files) {
    const id = f.replace(/\.json$/, "");
    const d = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    assert.ok(typeof d.fuenteTrazado === "string" && d.fuenteTrazado.length > 0, `${id}: falta fuenteTrazado`);
    assert.ok(CIRCUITS[id], `${id}: debe estar registrado en CIRCUITS`);
    const tr = buildTrack(d);
    assert.ok(tr.length > 3000 && tr.refLap > 55, `${id}: buildTrack válido (${tr.length} m, ${tr.refLap} s)`);

    // Sentido geométrico mediante área signada de puntos
    const pts: number[][] = d.puntos;
    let area = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
      area += x0 * y1 - x1 * y0;
    }
    const sentidoGeom = area < 0 ? "horario" : "antihorario";
    assert.equal(d.sentido, sentidoGeom, `${id}: sentido declarado (${d.sentido}) != geométrico (${sentidoGeom})`);

    // Lado de boxes esperado y coherente con OSM si existe polilínea de pit-lane
    const expectedSide = leftPits.has(id) ? "izquierda" : "derecha";
    assert.equal(d.boxes?.lado, expectedSide, `${id}: boxes.lado debe ser ${expectedSide}`);

    if (id === "monaco") assert.equal(d.boxes?.invertido, true, "monaco debe tener boxes.invertido=true");
    else assert.ok(!d.boxes?.invertido, `${id}: solo monaco lleva boxes.invertido`);

    const pt = TRACK_VISUALS[id]?.pitTunnel;
    if (pt) {
      assert.ok(pt.s0 < pt.s1 && pt.s1 < pt.sMerge, `${id}: pitTunnel debe cumplir s0 < s1 < sMerge`);
      const laneLen = d.boxes.entrada + d.boxes.salida;
      const gM = Math.min(100, laneLen * 0.25);
      const pitBuildingEnd = d.boxes.salida - gM + 24;
      assert.ok(pt.s0 > pitBuildingEnd, `${id}: portal de entrada (${pt.s0}) debe quedar tras fin de garajes (${pitBuildingEnd})`);
    }

    assert.ok(ENV_TRACK_IDS.has(id), `${id}: debe estar en ENV_TRACK_IDS`);

    const vis = TRACK_VISUALS[id];
    const bridges = vis?.bridges ?? [];
    if (bridges.length > 0) {
      const nPts = tr.curv.length, win = Math.round(45 / tr.ds);
      for (const br of bridges) {
        const sMod = ((br.s % tr.length) + tr.length) % tr.length;
        // Con los pilares medidos en la foto vale cualquier sitio, mientras no pisen la pista.
        if (br.right !== undefined) {
          const giro = Math.cos(((br.angle ?? 0) * Math.PI) / 180), medio = tr.wReal * (tr.wr?.[Math.floor(sMod / tr.ds)] ?? 1);
          for (const m of [br.right, br.left!]) assert.ok(m * giro > medio, `${id}: un pilar del puente s=${br.s} pisa la pista`);
          continue;
        }
        assert.ok(sMod < tr.length - d.boxes.entrada && sMod > d.boxes.salida, `${id}: pórtico s=${br.s} cae en la zona de boxes`);
        const center = Math.floor(sMod / tr.ds) % nPts;
        let acc = 0;
        for (let k = -win; k <= win; k++) acc += Math.abs(tr.curv[(center + k + nPts) % nPts]);
        const kAbs = acc / (2 * win + 1);
        assert.ok(kAbs <= 0.0045, `${id}: pórtico s=${br.s} supera curvatura máxima (kAbs=${kAbs.toFixed(5)})`);
      }
    }

    if (id === "jeddah") {
      const banks = vis?.bankings ?? [];
      assert.ok(banks.length >= 1 && banks[0].angle > 0.15, "jeddah debe tener peralte positivo en T13");
      const b0 = banks[0];
      let sumCurv = 0, cCnt = 0;
      for (let i = 0; i < tr.curv.length; i++) {
        const s = i * tr.ds;
        if (s >= b0.s0 && s <= b0.s1) { sumCurv += tr.curv[i]; cCnt++; }
      }
      assert.ok(cCnt > 0 && sumCurv / cCnt > 0, "jeddah: el peralte de T13 debe corresponder a una curva a izquierdas (curv > 0)");
    }

    const envPath = path.join(envDir, f);
    assert.ok(fs.existsSync(envPath), `${id}: debe existir public/assets/env-tracks/${f}`);
    const en = JSON.parse(fs.readFileSync(envPath, "utf8"));
    if (Array.isArray(en.pit) && en.pit.length >= 6) {
      let sumLat = 0, cnt = 0;
      const m0 = Math.floor(en.pit.length * 0.25), m1 = Math.ceil(en.pit.length * 0.75);
      for (let k = m0; k < m1; k++) {
        const [px, py] = en.pit[k];
        // al segmento más cercano, no al vértice: en un trazado ligero (Mugello) hay vértices a más de 100 m
        let bestD = 1e18, lat = 0;
        for (let i = 0; i < pts.length; i++) {
          const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length], tx = bx - ax, ty = by - ay, tl = Math.hypot(tx, ty) || 1;
          const f = Math.max(0, Math.min(1, ((px - ax) * tx + (py - ay) * ty) / (tl * tl))), dx = px - ax - tx * f, dy = py - ay - ty * f;
          if (Math.hypot(dx, dy) < bestD) { bestD = Math.hypot(dx, dy); lat = (dx * ty - dy * tx) / tl; }
        }
        sumLat += lat;
        cnt++;
      }
      const osmSide = sumLat / Math.max(1, cnt) > 0 ? "derecha" : "izquierda";
      assert.equal(d.boxes.lado, osmSide, `${id}: boxes.lado (${d.boxes.lado}) != OSM (${osmSide})`);
    }
  }
});

test("calendario: 2026 intacto, 2027 el oficial (24 carreras) y rotación de 25 desde 2028", () => {
  const cal26 = CALENDARS.completa.ids;
  assert.equal(cal26.length, 23, "2026 mantiene sus 23 carreras");
  const same26 = calendarForSeason(cal26, 2026, 42);
  assert.deepEqual(same26.ids, cal26);
  assert.equal(same26.added.length, 0);

  const corta = CALENDARS.corta.ids;
  assert.deepEqual(calendarForSeason(corta, 2027, 42).ids, corta, "calendario corto no cambia");

  const c27 = calendarForSeason(cal26, 2027, 42);
  assert.deepEqual(c27.ids, CALENDARIO_2027.ids, "2027 es el calendario oficial");
  assert.equal(c27.ids.length, 24);
  assert.equal(c27.ids[0], "bahrein");
  assert.equal(c27.ids[23], "yasmarina");
  for (const id of c27.ids) assert.ok(id in CIRCUITS, `${id} está en el juego`);
  assert.deepEqual(Object.keys(CALENDARIO_2027.formatos).filter((id) => CALENDARIO_2027.formatos[id] === "sprint"),
    ["bahrein", "melbourne", "suzuka", "montreal", "monaco", "silverstone", "monza", "interlagos", "lusail", "yasmarina"]);
  assert.equal(CALENDARIO_2027.fechas.hungaroring, "2027-08-01");

  const c28 = calendarForSeason(c27.ids, 2028, 42);
  assert.equal(c28.ids.length, 25, "2028 pasa a 25 carreras");
  assert.ok(c28.added.length >= 4 && c28.dropped.length >= 4, "rotación real entre 2027 y 2028");
  assert.deepEqual(calendarForSeason(c27.ids, 2028, 42), c28, "rotación determinista");
});

test("partidas ya empezadas en 2027: pasan al calendario oficial sin tocar lo corrido", () => {
  const viejo = ["melbourne", "shanghai", "suzuka", "bahrein", "jeddah", "miami", "montreal", "imola", "monaco", "zandvoort", "spielberg", "silverstone", "spa", "hungaroring", "monza", "madrid", "fuji", "singapur", "austin", "mexico", "interlagos", "lasvegas", "lusail", "yasmarina", "barcelona"];
  const base = { v: 1, playerTeam: "williams", seed: 1, year: 2027, weekend: null, rounds: [] } as unknown as SeasonState;
  // sin empezar: el oficial entero
  const a = { ...base, round: 0, calendar: [...viejo], formatos: { melbourne: "sprint" } as Record<string, "normal" | "sprint"> };
  assert.equal(ajustaCalendario2027(a), true);
  assert.deepEqual(a.calendar, CALENDARIO_2027.ids);
  assert.equal(a.formatos!.melbourne, "sprint");
  assert.equal(a.formatos!.shanghai, "normal");
  assert.equal(ajustaCalendario2027(a), false, "ya está ajustada");
  // con dos carreras corridas: se quedan y el resto es el oficial sin repetir
  const b = { ...base, round: 2, calendar: [...viejo] };
  assert.equal(ajustaCalendario2027(b), true);
  assert.deepEqual(b.calendar!.slice(0, 2), ["melbourne", "shanghai"]);
  assert.deepEqual(b.calendar!.slice(2), CALENDARIO_2027.ids.filter((id) => id !== "melbourne" && id !== "shanghai"));
  // 2026 y el calendario corto no se tocan
  assert.equal(ajustaCalendario2027({ ...base, year: 2026, round: 0, calendar: [...viejo] }), false);
  assert.equal(ajustaCalendario2027({ ...base, round: 0, calendar: [...CALENDARS.corta.ids] }), false);
});

test("gasolina: la proyección sigue al ritmo y al motor, y el aviso para la sesión una sola vez", () => {
  const s = benchRace("monza", 3);
  s.laps = 6; // carrera corta: todo está dentro de la ventana del aviso (las 8 últimas vueltas)
  const c = s.cars[0];
  c.player = true;
  s.autoFight = false;
  c.push = 2; c.engine = 1;
  c.fuel = s.fuelLap(c) * 5.6; // sin moverse aún, faltan ~0,4 vueltas
  const now = s.fuelProjection(c), save = s.fuelProjection(c, true);
  assert.ok(Math.abs(now - -0.4) < 0.05, `proyección ${now}`);
  assert.ok(save > 0.2, `ahorrando debería llegar: ${save}`);
  c.push = 4; c.engine = 2;
  assert.ok(s.fuelProjection(c) < now, "atacar gasta más");
  c.push = 2; c.engine = 1;
  const avisos: string[] = [];
  s.onEvent = (e) => { if (e.code === "gasolina") { avisos.push(e.text); assert.ok(e.pause); } };
  for (let i = 0; i < 40000 && s.lapsDone(c) < 3 && c.loc !== "out"; i++) s.step();
  assert.equal(avisos.length, 1, avisos.join(" | "));
  assert.match(avisos[0], /no llegamos/);
});

test("pelea automática con gasolina «Exacto»: no se enciende y apaga dentro de la vuelta y la corta la gasolina", () => {
  const s = benchRace("monza", 3);
  s.laps = 20;
  s.autoFight = true;
  s.flag = "green";
  const [c, a] = s.cars;
  c.player = true; c.push = 2; c.engine = 1;
  for (const x of [c, a]) x.loc = "track";
  c.aheadId = a.id;
  c.followGap = 0.5; // a tiro del de delante
  const fight = (vuelta: number, sobra: number) => {
    c.s = s.L * vuelta; a.s = c.s + 40;
    c.fuel = s.fuelLap(c) * (s.laps - vuelta + sobra);
    (s as any).playerFight(c);
    return !!c.fightBoost;
  };
  // «Exacto» en Monza: sobran 0,5 kg, unas 0,45 vueltas
  const exacto = 0.5 / s.fuelLap(c);
  assert.ok(fight(5.2, exacto), "entra en la pelea");
  // antes, pasado el ~60 % de la vuelta la condición fallaba y la pelea se apagaba hasta la vuelta siguiente
  assert.ok(fight(5.8, exacto), "sigue en la pelea al final de la vuelta");
  assert.ok(fight(6.3, 0.15), "con lo justo, sigue (histéresis)");
  assert.ok(!fight(6.5, 0.05), "sin gasolina de sobra, deja de pelear");
  assert.equal(c.engine, 1, "y devuelve el motor como estaba");
  assert.ok(!fight(6.6, 0.2), "y no vuelve a entrar hasta que sobren 0,3 vueltas");
});

test("neumático de salida usado: el plan cuenta con las vueltas que ya lleva", () => {
  const s = benchRace("bahrein", 3);
  const c = s.cars[0];
  c.player = true;
  const nuevo = c.e.sets.find((x) => x.c === "M" && x.laps === 0 && !x.returned)!;
  s.setStartTyre(c, nuevo.id);
  const fin0 = c.plan.stints[0].endLap;
  // el mismo juego con 12 vueltas encima (como uno de la clasificación)
  const usado = { ...nuevo, id: `${nuevo.id}-usado`, laps: 12 };
  c.e.sets.push(usado);
  s.setStartTyre(c, usado.id);
  assert.equal(c.plan.stints[0].c, "M");
  assert.ok(c.plan.stints[0].endLap < fin0, `con uno nuevo para en la ${fin0}; con 12 vueltas, en la ${c.plan.stints[0].endLap}`);
});

test("ritmo en «Auto»: el ingeniero lo lleva también en tus coches; si no, se respeta el tuyo", () => {
  const corre = (auto: boolean) => {
    const s = benchRace("monza", 3);
    s.laps = 10;
    s.autoFight = false;
    const c = s.cars[0];
    c.player = true; c.autoPush = auto; c.push = 2; c.engine = 1;
    c.fuel = s.fuelLap(c) * 9; // no llega: hay que levantar
    for (let i = 0; i < 40000 && s.lapsDone(c) < 2 && c.loc !== "out"; i++) s.step();
    return c.push;
  };
  assert.equal(corre(false), 2, "sin «Auto», el ritmo que pusiste");
  assert.ok(corre(true) <= 1, "con «Auto» y sin gasolina, el ingeniero levanta");
});

test("portada del lunes: saca los titulares del paddock guardados con la carrera", () => {
  const sum: RaceSummary = { laps: 10, lapOrder: [[0, 1, 2]], order: [0, 1, 2], stints: {}, ends: {}, mine: [2], key: [] };
  const plantón = "Plantón en la rueda de prensa del jueves: malestar entre la prensa del paddock";
  const sin = headlines(sum, undefined, "Gran Premio de Italia", "x");
  const con = headlines({ ...sum, paddock: [plantón] }, undefined, "Gran Premio de Italia", "x");
  assert.ok(!sin.side.includes(plantón));
  assert.ok(con.side.includes(plantón), con.side.join(" | "));
  assert.equal(con.title, sin.title, "la portada no cambia por lo demás");
});

test("modo de parada: en la doble parada, la normal pasa sola a la segura; la rápida se respeta", () => {
  const modo = (pitMode: number, doble: boolean) => {
    const s = benchRace("bahrein", 3);
    const [c, mate] = s.cars.filter((x) => x.team.id === s.cars[0].team.id);
    for (const x of [c, mate]) x.player = true;
    c.loc = "track"; c.s = s.L * 3.9; c.pitMode = pitMode;
    c.pitRequest = c.e.sets.find((x) => x.c === "H" && !x.returned)!.id;
    if (doble) mate.loc = "pit";
    (s as any).enterPit(c, c.s);
    return c.pit!.mode;
  };
  assert.equal(modo(1, false), 1);
  assert.equal(modo(1, true), 0, "doble parada en normal: segura");
  assert.equal(modo(2, true), 2, "la rápida que pediste se respeta");
});

test("batería: «Gastar» dura dos vueltas y vuelve sola a «Auto»", () => {
  const s = benchRace("monza", 3);
  s.laps = 8;
  const c = s.cars[0];
  c.player = true; c.autoPush = false;
  let i = 0;
  for (; i < 40000 && s.lapsDone(c) < 1; i++) s.step();
  s.ersTactic(c, 2);
  assert.equal(c.autoErs, false);
  for (; i < 80000 && s.lapsDone(c) < 2; i++) s.step();
  assert.equal(c.autoErs, false, "a mitad de la orden sigue mandando el jugador");
  for (; i < 120000 && s.lapsDone(c) < 3 && c.loc !== "out"; i++) s.step();
  assert.equal(c.autoErs, true, "pasadas las dos vueltas, vuelve a «Auto»");
  assert.equal(c.ersHasta, undefined);
});

test("tiempo: el mismo día avanzando a pasos de 5 s (en sesión) o de 1 min (al recrearlo para la sesión siguiente)", async () => {
  const { createDayWeather, stepWeather, rainAt } = await import("../src/sim/weather");
  const { Rng } = await import("../src/sim/rng");
  const clima = circuit("silverstone").def.clima;
  for (const sc of ["seco", "chubascos", "frente", "llovizna"] as const) for (let s = 1; s <= 4; s++) {
    const a = createDayWeather(new Rng(s), clima, sc, 0), b = createDayWeather(new Rng(s), clima, sc, 0);
    for (let m = 0; m < 240; m++) stepWeather(a, 1);
    for (let k = 0; k < 240 * 12; k++) stepWeather(b, 5 / 60);
    assert.equal(b.clock, a.clock);
    assert.equal(b.cells.length, a.cells.length, `${sc} ${s}: células`);
    assert.equal(b.history.length, a.history.length);
    for (const [x, y] of [[0, 0], [1.5, -2], [-3, 1]]) assert.ok(Math.abs(rainAt(a, x, y) - rainAt(b, x, y)) < 1e-6, `${sc} ${s}: lluvia en (${x}, ${y})`);
    assert.ok(Math.abs(a.trackT - b.trackT) < 1e-6 && Math.abs(a.surfaceWind - b.surfaceWind) < 1e-9);
  }
});

test("tiempo: masas de aire estables sin tormentas; frentes que cambian el aire y llegan del viento dominante", async () => {
  const { createDayWeather, stepWeather, windNow, drizzleAt } = await import("../src/sim/weather");
  const { Rng } = await import("../src/sim/rng");
  const clima = circuit("silverstone").def.clima;
  // llovizna y la lluvia de un frente cálido: solo lluvia estratiforme, también horas después
  for (let s = 1; s <= 6; s++) {
    for (const sc of ["llovizna", "frente"] as const) {
      const w = createDayWeather(new Rng(s * 31), clima, sc, 0);
      if (sc === "frente" && w.frontKind !== "calido") continue;
      while (w.clock < 20 * 60 && !w.frontPassed) {
        stepWeather(w, 1);
        assert.ok(w.cells.every((c) => c.conv === 0), `${sc} ${s}: célula convectiva a las ${w.clock}`);
        // (lluvia estratiforme: hasta unos 10 mm/h en lo más intenso)
        assert.ok(w.cells.every((c) => c.peak < 10), `${sc} ${s}: ${Math.max(...w.cells.map((c) => c.peak)).toFixed(1)} mm/h`);
      }
    }
  }
  // frente frío: más frío, el viento rola (a la derecha en el norte, a la izquierda en el sur) y llega del viento dominante
  for (const [lat, sign] of [[52, -1], [-37, 1]] as const) {
    const cl = { ...clima, latitud: lat };
    let n = 0;
    for (let s = 1; n < 4 && s < 60; s++) {
      const w = createDayWeather(new Rng(s), cl, "frente", 0);
      if (w.frontKind !== "frio" || w.frontAt < 11 * 60 || w.frontAt > 17 * 60) continue;
      n++;
      const from = ((((-90 - (w.windDir * 180) / Math.PI) % 360) + 720) % 360);
      assert.ok(Math.abs(from - cl.vientoDominante) < 3 * cl.vientoDispersion * 0.5, `llega del ${from.toFixed(0)}°`);
      while (w.clock < w.frontAt - 30) stepWeather(w, 1);
      const t0 = w.airT, d0 = windNow(w).dir;
      while (w.clock < w.frontAt + 120) stepWeather(w, 1);
      assert.ok(w.airT < t0 - 1.5, `latitud ${lat}: ${t0.toFixed(1)} → ${w.airT.toFixed(1)} °C`);
      const turn = ((((windNow(w).dir - d0) * 180) / Math.PI + 540) % 360) - 180;
      assert.ok(turn * sign > 25, `latitud ${lat}: el viento gira ${turn.toFixed(0)}°`);
    }
    assert.equal(n, 4);
  }
  // la llovizna viaja con el viento: en 10 min, su campo se desplaza lo que el viento (a un 80 %) y hacia donde sopla
  const w = createDayWeather(new Rng(3), clima, "llovizna", 0);
  const ux = Math.cos(w.windDir), uy = Math.sin(w.windDir), dkm = (0.8 * w.windSpeed * 10) / 60;
  const dz0 = [...w.dz!] as [number, number];
  stepWeather(w, 10);
  const mx = w.dz![0] - dz0[0], my = w.dz![1] - dz0[1];
  // (el viento varía algo de un minuto a otro: un 1 % de margen)
  assert.ok(Math.abs(Math.hypot(mx, my) / dkm - 1) < 0.01 && (mx * ux + my * uy) / dkm > 0.99, `se mueve ${mx.toFixed(2)}, ${my.toFixed(2)} km`);
  assert.ok(Math.abs(drizzleAt({ drizzle: 1, dz: w.dz }, 1 + mx, 2 + my) - drizzleAt({ drizzle: 1, dz: dz0 }, 1, 2)) < 1e-9);
});

test("ficheros sin comprobación de tipos: no llaman por error a funciones globales del navegador", () => {
  // En un fichero con // @ts-nocheck, una función que se usa sin importarla no da error de compilación si se llama
  // como una global del navegador: blur() era window.blur(), que devuelve undefined, y el mapa 3D no se abría en ningún
  // circuito (se había movido a map3d/biomas.ts sin añadirla al import). Cada nombre así que se llame suelto tiene que
  // estar definido o importado en el propio fichero.
  const GLOBALES = ["blur", "focus", "close", "open", "stop", "print", "scroll", "scrollTo", "scrollBy", "find", "moveTo", "moveBy", "resizeTo", "resizeBy", "alert", "confirm", "prompt", "getSelection"];
  const files: string[] = [];
  const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.ts$/.test(e.name)) files.push(p); } };
  walk("src");
  const sinTipos = files.filter((f) => fs.readFileSync(f, "utf8").startsWith("// @ts-nocheck"));
  assert.ok(sinTipos.includes(path.join("src", "ui", "map3d.ts")));
  const fallos: string[] = [];
  for (const f of sinTipos) {
    const src = fs.readFileSync(f, "utf8");
    for (const n of GLOBALES) {
      if (!new RegExp(`(?<![\\w.$])${n}\\s*\\(`).test(src)) continue;
      const def = new RegExp(`(function\\s+${n}\\b|(const|let|var)\\s+${n}\\b|import\\s*\\{[^}]*\\b${n}\\b[^}]*\\}|[(,]\\s*${n}\\s*[,)=])`);
      if (!def.test(src)) fallos.push(`${f}: ${n}() sin definir ni importar (sería window.${n})`);
    }
  }
  assert.deepEqual(fallos, []);
});

test("instantánea de sesión: omite y reinicia timers sin fallar al restaurar", () => {
  const { def, track } = circuit("bahrein");
  const st = newWeekend(def.ronda, def, TEAMS, 11);
  const s1 = new Weekend(st, track, TEAMS, "-").build("RACE");
  for (let i = 0; i < 400; i++) s1.step();
  let fired1 = false, fired2 = false;
  s1.timers.push({ t: s1.t + 5, fn: () => { fired1 = true; } });
  const raw = snapshotSession(s1, st);
  assert.ok(!raw.includes('"timers"'), "snapshotSession no debe serializar closures de timers");
  const snap = parseSnapshot(raw)!;
  const s2 = new Weekend(snap.weekend, track, TEAMS, "-").restore(snap);
  assert.deepEqual(s2.timers, [], "restore debe dejar timers vacíos");
  for (let i = 0; i < 100; i++) { s1.step(); s2.step(); }
  assert.equal(fired1, true, "el timer de s1 sigue activo en s1");
  assert.equal(Math.round(s2.cars[0].s * 100), Math.round(s1.cars[0].s * 100), "la simulación restaurada sigue el mismo paso");
  // comprobar también que applySnapshot limpia timers previos en la instancia destino
  const s3 = new Weekend(snap.weekend, track, TEAMS, "-").build("RACE");
  s3.timers.push({ t: snap.sess.t as number + 1, fn: () => { fired2 = true; } });
  applySnapshot(s3, snap);
  assert.deepEqual(s3.timers, [], "applySnapshot debe limpiar timers previos");
  for (let i = 0; i < 50; i++) s3.step();
  assert.equal(fired2, false, "un timer antiguo no debe dispararse tras applySnapshot");
});

test("reglajes: un cambio manual del jugador se conserva entre libres; los no tocados siguen la propuesta", () => {
  const { def, track } = circuit("silverstone");
  const st = newWeekend(def.ronda, def, TEAMS, 2029);
  const wk = new Weekend(st, track, TEAMS, "williams");
  const ss = st.setup!;
  const fp = wk.build("FP1");
  const [c0, c1] = fp.cars.filter((c) => c.player);
  ss.cars[c0.id] = { a: -2, r: 2 };
  ss.manual = { [c0.id]: true };
  ss.cars[c1.id] = { a: 2, r: -2 }; // sin marcar manual: se borra al acabar el libre
  wk.finish(fp);
  assert.deepEqual(ss.cars[c0.id], { a: -2, r: 2 }, "el ajuste manual debe sobrevivir a FP1");
  assert.equal(ss.cars[c1.id], undefined, "el no manual se reinicia a la propuesta del ingeniero");
});

test("fábrica: máximo 2 piezas simultáneas, tope de motor y bono +12 % en piezas grandes", () => {
  const d = newDev(null);
  const p1 = orderPart(d, "aero", 1, 0, 1, 1);
  const p2 = orderPart(d, "fiab", 1, 0, 1, 1);
  const p3 = orderPart(d, "motor", 1, 0, 1, 1);
  assert.ok(p1 && p2, "deben permitirse 2 piezas simultáneas");
  assert.equal(p3, null, "no se debe permitir una 3.ª pieza simultánea");
  const d2 = newDev(null);
  const pm = orderPart(d2, "motor", 2, 0, 1, 1, 1, 1, 1, 0.01);
  assert.ok(pm);
  const pm2 = orderPart(d2, "motor", 1, 5, 1, 1, 1, 1, 1, 0.01);
  assert.equal(pm2, null, "debe bloquear pedidos de motor una vez alcanzado motorCap");
  // Grande rinde +12 % por millón respecto a Pequeña
  const d3 = newDev(null);
  const small = orderPart(d3, "aero", 1, 0, 99, 1)!;
  const large = orderPart(d3, "aero", 3, 0, 99, 1)!;
  assert.ok(Math.abs((large.expect / large.cost) / (small.expect / small.cost) - 1.12) < 1e-6);
});


