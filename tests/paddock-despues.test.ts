// Después de la carrera (PLAN-PADDOCK-GP.md, fase 5): la zona mixta (siempre) y el debrief (solo si la carrera se
// corrió), con los hechos de la carrera, el plan de la reunión contra lo que pasó y efectos que pasan a la ronda
// siguiente.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import equiposJson from "../data/equipos-2026.json";
import type { SeasonState } from "../src/sim/season";
import type { TeamDef } from "../src/sim/session";
import { buildTrack } from "../src/sim/track";
import { Weekend, newWeekend } from "../src/sim/weekend";
import { aplicarEncuentro, asegurarEstadoPaddock } from "../src/sim/encuentros";
import { debrief, prepararTrasCarrera, tocaTrasCarrera, trasCarreraDePrueba, zonaMixta } from "../src/sim/despuesCarrera";
import { replicaDe, resolverDialogo } from "../src/paddock/dialogos";

const EQUIPOS = (equiposJson as unknown as { equipos: TeamDef[] }).equipos;
const EQUIPO = "ferrari";
const FER = EQUIPOS.find((t) => t.id === EQUIPO)!;
const [A, B] = FER.pilotos.map((p) => p.nombre);
const apellido = (n: string) => n.split(" ").slice(1).join(" ") || n;

/** La temporada justo después de la carrera de la ronda 2 (ya corre la 3). */
function temporada(simulada = false): SeasonState {
  return { v: 1, playerTeam: EQUIPO, seed: 5, round: 3, weekend: null, rounds: [], grid: EQUIPOS, trasCarrera: trasCarreraDePrueba(FER, EQUIPOS, 2, "monza", simulada) } as SeasonState;
}

describe("Fase 5 · Zona mixta y debrief", () => {
  it("qué toca: la zona mixta siempre; el debrief, solo si se corrió y hubo reunión; nada en el gran premio suelto", () => {
    const s = temporada();
    assert.equal(tocaTrasCarrera(s), true);
    s.trasCarrera!.zonaHecha = true;
    assert.equal(tocaTrasCarrera(s), true, "Falta el debrief");
    s.trasCarrera!.debriefHecho = true;
    assert.equal(tocaTrasCarrera(s), false);
    const sim = temporada(true);
    sim.trasCarrera!.zonaHecha = true;
    assert.equal(tocaTrasCarrera(sim), false, "Simulada: sin debrief");
    const gp = temporada();
    gp.gp = { circuit: "monza" } as any;
    assert.equal(tocaTrasCarrera(gp), false);
  });

  it("zona mixta: una pregunta, o dos si hay otra historia de peso, con sus datos y sin huecos", () => {
    const s = temporada();
    const z = zonaMixta(s, s.trasCarrera!, 7, EQUIPOS);
    assert.ok(z.medios.length >= 1 && z.medios.length <= 2, `${z.medios.length} medios`);
    assert.equal(new Set(z.medios.map((m) => m.id)).size, z.medios.length);
    assert.ok(z.encuentros.every((e) => e.tipo === "zona_mixta" && e.ronda === 2 && e.obligatorio));
    const usados = new Set<string>();
    const lineas = z.encuentros.map((e) => resolverDialogo(e, usados).linea);
    for (const l of lineas) assert.ok(!l.includes("{") && !/undefined|NaN/.test(l), `Hueco sin rellenar: «${l}»`);
    assert.equal(new Set(lineas).size, lineas.length, "Se repite una pregunta");
    // la tele pregunta por el abandono o por la remontada, con sus datos
    assert.ok(lineas.some((l) => /23|daños del toque|8\.º|3\.º|5 puestos/.test(l)), `Sin datos de la carrera: ${lineas.join(" | ")}`);
    for (const [i, m] of z.medios.entries()) if (m.id === "tele") assert.ok(m.nombre.includes(apellido(z.encuentros[i].contexto.pilotoPropio!)), "La tele es la de casa de su piloto");
    for (const e of z.encuentros) e.opciones.forEach((_o, i) => assert.ok(replicaDe(e, i), `Sin réplica: ${e.tema}`));
    assert.deepStrictEqual(zonaMixta(temporada(), temporada().trasCarrera!, 7, EQUIPOS), z, "Misma semilla, misma zona mixta");
  });

  it("dar la cara tras una mala carrera es prometer que habrá reacción; lo que dices se recuerda en el gran premio siguiente", () => {
    const s = temporada();
    // (sin el toque entre compañeros, lo gordo es el abandono)
    s.trasCarrera!.hechos = s.trasCarrera!.hechos.filter((h) => h.tipo === "abandono");
    const mala = zonaMixta(s, s.trasCarrera!, 7, EQUIPOS).encuentros[0];
    const i = mala.opciones.findIndex((o) => o.claveTexto === "prn_culpa_yo");
    assert.ok(i >= 0, `Se pregunta por la culpa: ${mala.tema}`);
    aplicarEncuentro(s, mala, i, 7);
    assert.ok(s.paddock!.promesas!.some((p) => !p.piloto && p.estado === "pendiente" && p.ronda === 3), "Promesa para la próxima");
    const rec = s.paddock!.recuerdos!.find((r) => r.quien === mala.quien);
    assert.ok(rec && rec.ronda === 2, "El recuerdo es de la ronda que se corrió");
    // y en el gran premio siguiente (ya corre la ronda 3) se puede recordar: es de una ronda anterior
    assert.ok(rec.ronda < (s.round ?? 0));
  });

  it("debrief: el plan contra lo que pasó, la regla rota y la opinión de cada piloto y su ingeniero", () => {
    const s = temporada();
    const d = debrief(s, s.trasCarrera!, 3);
    const apertura = d.apertura.map((l) => l.texto).join(" ");
    assert.ok(/plan B/.test(apertura) && /desgaste/.test(apertura), `El estratega cuenta el plan B: ${apertura}`);
    assert.ok(/vuelta 22/.test(apertura) && /congeladas/.test(apertura), "Y la regla rota");
    assert.ok(new RegExp(`${apellido(A)} tenía prioridad`).test(apertura), "Y la prioridad");
    assert.equal(d.pilotos.length, 2);
    for (const p of d.pilotos) {
      assert.deepEqual(p.lineas.map((l) => l.quien), [`p${p.carId}`, `i${p.carId}`]);
      assert.ok(p.lineas.every((l) => l.texto.length > 10 && !/undefined/.test(l.texto)));
    }
    // solo te toca contestar a uno: aquí se tocaron, así que va de poner orden entre los dos
    const conversan = d.pilotos.filter((p) => p.encuentro);
    assert.equal(conversan.length, 1);
    const e = conversan[0].encuentro!;
    assert.equal(e.tipo, "debrief");
    assert.deepEqual(e.opciones.map((o) => o.claveTexto), ["dec_comp_razon", "dec_comp_asumir", "dec_comp_regla"]);
    assert.ok(resolverDialogo(e, new Set()).opciones.every((o) => o.texto !== "Responder" && !o.texto.includes("{")));
    e.opciones.forEach((_o, i) => assert.ok(replicaDe(e, i)));
    const hamilton = d.pilotos.find((p) => p.lineas[0].texto.includes("daños del toque"));
    assert.ok(hamilton, "El que abandonó lo dice con su causa");
    // darle la razón a uno se lo quita al otro
    const el = e.quien, otro = el === A ? B : A;
    aplicarEncuentro(s, e, 0, 3);
    assert.ok((s.moral?.[el] ?? 60) > 60 && (s.moral?.[otro] ?? 60) < 60);
  });

  it("con una carrera de verdad: lo que se guarda al acabar sirve para la zona mixta y el debrief", () => {
    const def = JSON.parse(readFileSync("data/circuitos/silverstone.json", "utf8"));
    const st = newWeekend(def.ronda, def, EQUIPOS, 5);
    const wk = new Weekend(st, buildTrack(def), EQUIPOS, EQUIPO);
    st.next = wk.sessions().indexOf("Q");
    let race: any = null;
    for (const k of ["Q", "RACE"] as const) {
      const ses = wk.build(k);
      ses.autoPlayers = true;
      while (!ses.finished && ses.wall < 4 * 3600) ses.step();
      wk.finish(ses);
      race = ses;
    }
    const tc = prepararTrasCarrera(race, st, 0, false);
    assert.equal(tc.pilotos.length, 2);
    assert.ok(tc.pilotos.every((p) => p.pos >= 1 && p.paradas >= 0));
    assert.ok(tc.hechos.some((h) => h.sesion === "RACE"));
    assert.equal(tc.sinReunion, true, "Sin reunión: no hay debrief");
    const s = { v: 1, playerTeam: EQUIPO, seed: 5, round: 1, weekend: null, rounds: [], grid: EQUIPOS, trasCarrera: tc } as SeasonState;
    asegurarEstadoPaddock(s);
    const z = zonaMixta(s, tc, 5, EQUIPOS);
    assert.ok(z.encuentros.length >= 1, `Muy poca zona mixta: ${z.encuentros.length}`);
    for (const e of z.encuentros) {
      const l = resolverDialogo(e, new Set()).linea;
      assert.ok(!l.includes("{") && !/undefined|NaN/.test(l), l);
    }
  });
});
