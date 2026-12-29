// Las decisiones del paddock (src/sim/decisiones.ts), cuántas charlas salen, las promesas y lo que cambia la moral.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { ResultRow, TeamDef } from "../src/sim/session";
import type { SeasonState } from "../src/sim/season";
import type { WeekendState } from "../src/sim/weekend";
import { GUSTO, decisionesDe, puedePrometer, type FamiliaDecision } from "../src/sim/decisiones";
import type { Caracter } from "../src/sim/caracter";
import { CHARLAS_FINDE, acotarEfecto, aplicarEncuentro, asegurarEstadoPaddock, charlasDelMomento, evaluarPromesasTrasCarrera, opcionesDecision, type EfectoEncuentro, type Encuentro, type MomentoPaddock } from "../src/sim/encuentros";
import { convocadoRueda } from "../src/sim/ruedaPrensa";
import { cronicaDePrueba } from "../src/sim/anclas";
import { hilosAhora } from "../src/sim/cronica";
import { MORAL_QUIERE_IRSE, moralErrorK, moralPaceK, primaRenovacion, wantsRenew } from "../src/sim/morale";
import { PATROCINIO_TEMPORADA, aplicarPatrocinio, patrocinioPorCarrera } from "../src/sim/patrocinio";
import { newDev } from "../src/sim/development";
import { DECISIONES, PREGUNTAS_PILOTO } from "../src/paddock/dialogosDecisiones";
import { replicaDe, resolverDialogo } from "../src/paddock/dialogos";

const EQUIPOS = JSON.parse(readFileSync("data/equipos-2026.json", "utf8")).equipos as TeamDef[];
const FER = EQUIPOS.find((t) => t.id === "ferrari")!;
const [A, B] = FER.pilotos.map((p) => p.nombre);
/** Un piloto de cada carácter. */
const DE: Record<Caracter, string> = { volcanico: "Charles Leclerc", quejica: "Max Verstappen", socarron: "Fernando Alonso", cerebral: "George Russell", novato: "Kimi Antonelli", autocritico: "Lando Norris", calmado: "Lewis Hamilton" };
const FAMILIAS: FamiliaDecision[] = ["protesta", "companeros", "duelo", "error", "racha", "coche", "exito", "contrato", "promesa", "promesa_rota", "casa", "pique", "irse", "p_culpa", "p_exito", "p_companeros", "p_pique", "p_contrato", "p_promesa", "p_promesa_rota", "p_casa", "p_jefe", "p_irse"];
const temporada = (extra: Partial<SeasonState> = {}) => ({ v: 1, playerTeam: "ferrari", seed: 4, round: 2, weekend: null, rounds: [], grid: EQUIPOS, year: 2026, ...extra }) as SeasonState;
const opciones = (f: FamiliaDecision, piloto: string, s = temporada()) =>
  decisionesDe(f, { s, equipo: "X", piloto, companero: "Carlos Sainz", rival: "Pierre Gasly", rivalEquipoId: "alpine", promesaEquipo: "puntos" }).map((o) => ({ ...o, efecto: acotarEfecto(o.efecto) }));

/** Cada cosa que mueve una decisión, en una escala en la que más es mejor. Comprometerse (promesa, contrato) es un coste. */
const ejes = (e: EfectoEncuentro, yo: string) => [
  e.moral?.[yo] ?? 0, e.moral?.["Carlos Sainz"] ?? 0, e.repPrensa ?? 0, e.repRival?.delta ?? 0, -(e.rival?.k ?? 0),
  e.promesa || e.promesaAccion === "doblar" ? -1 : e.promesaAccion === "retirar" ? 1 : 0, e.renovacion ? -1 : 0,
  e.ajusteTecnico === "validar" ? 1 : 0, e.ajusteTecnico === "conservador" ? 1 : 0,
];

describe("Decisiones del paddock", () => {
  it("ninguna familia tiene una respuesta mejor que las demás para todos los caracteres", () => {
    for (const f of FAMILIAS) {
      const n = opciones(f, A).length;
      assert.equal(n, 3, f);
      for (let i = 0; i < n; i++) {
        const domina = (Object.keys(DE) as Caracter[]).every((c) => {
          const e = opciones(f, DE[c]).map((o) => ejes(o.efecto, DE[c]));
          return e.every((x, j) => j === i || x.every((v, k) => e[i][k] >= v));
        });
        assert.ok(!domina, `${f}: «${opciones(f, A)[i].claveTexto}» es siempre la mejor`);
      }
    }
  });

  it("lo que más le sube la moral a un piloto depende de su carácter", () => {
    const mejores = new Set((Object.keys(GUSTO) as Caracter[]).map((c) => Object.entries(GUSTO[c]).sort((x, y) => y[1] - x[1])[0][0]));
    assert.ok(mejores.size >= 3, [...mejores].join(", "));
    const mejor = (c: Caracter) => opciones("error", DE[c]).sort((x, y) => (y.efecto.moral?.[DE[c]] ?? 0) - (x.efecto.moral?.[DE[c]] ?? 0))[0].claveTexto;
    assert.equal(mejor("volcanico"), "dec_error_asumir");
    assert.equal(mejor("cerebral"), "dec_error_verdad");
    assert.equal(mejor("autocritico"), "dec_error_calma");
  });

  it("todas las decisiones tienen texto, réplica y recuerdo, y no se repiten", () => {
    const claves = new Set(FAMILIAS.flatMap((f) => opciones(f, A).map((o) => o.claveTexto)));
    assert.deepEqual([...claves].sort(), Object.keys(DECISIONES).sort());
    const textos = Object.values(DECISIONES).flatMap((x) => [...x.t, x.rec]);
    assert.equal(new Set(textos).size, textos.length);
    for (const xs of Object.values(PREGUNTAS_PILOTO)) assert.ok(xs!.length >= 2);
    for (const c of Object.keys(DE) as Caracter[]) for (const f of FAMILIAS.filter((x) => !x.startsWith("p_"))) {
      const e = { id: `x_${f}`, tipo: "mi_piloto", rolNpc: "piloto", quien: DE[c], caracter: c, tema: "mi_piloto_balance", variante: 1, contexto: { pilotoPropio: DE[c], companero: "Carlos Sainz", pilotoRival: "Pierre Gasly" }, opciones: opciones(f, DE[c]) } as unknown as Encuentro;
      resolverDialogo(e, new Set()).opciones.forEach((o, i) => {
        assert.ok(o.texto !== "Responder" && !o.texto.includes("{") && !/undefined/.test(o.texto), o.texto);
        const r = replicaDe(e, i);
        assert.ok(r && !r.includes("{"), `${f}/${o.id}: ${r}`);
      });
    }
  });
});

describe("Promesas", () => {
  const promete = (s: SeasonState, piloto: string, id: string) => {
    const ops = opcionesDecision(s, { tema: "ctx_bate_companero", polaridad: "bueno", datos: {} }, { equipo: "Ferrari", piloto, companero: piloto === A ? B : A, teams: EQUIPOS, promesaEquipo: "podio" });
    const i = ops.findIndex((o) => o.efecto.promesa);
    if (i >= 0) aplicarEncuentro(s, { id, tipo: "mi_piloto", quien: piloto, opciones: ops, alIgnorar: {}, contexto: {} } as unknown as Encuentro, i, 1);
    return i >= 0;
  };
  it("la prioridad es para uno solo: al otro ya no se le puede ofrecer", () => {
    const s = temporada();
    assert.ok(promete(s, A, "a"));
    assert.equal(puedePrometer(s, "prioridad", B), false);
    assert.equal(promete(s, B, "b"), false);
    assert.equal(s.paddock!.promesas!.length, 1);
  });
  const filas = (pos: string[]) => pos.map((n) => ({ id: n === A ? 1 : 2, status: "fin" })) as unknown as ResultRow[];
  const mios = [{ id: 1, nombre: A }, { id: 2, nombre: B }];
  it("la prioridad depende de lo que hagas: pedir que le dejen pasar cumple; mandarle apartarse, no; si abandona, no cuenta", () => {
    const con = (rows: ResultRow[], orders: any[] = []) => { const s = temporada(); promete(s, A, "a"); return evaluarPromesasTrasCarrera(s, rows, mios, orders); };
    assert.equal(con(filas([A, B])).cumplidas.length, 1);
    assert.equal(con(filas([B, A])).incumplidas.length, 1);
    assert.equal(con(filas([B, A]), [{ carId: 2, kind: "dejarPasar", mate: 1, obeyed: false }]).cumplidas.length, 1);
    assert.equal(con(filas([A, B]), [{ carId: 1, kind: "dejarPasar", mate: 2, obeyed: true }]).incumplidas.length, 1);
    const dnf = con([{ id: 2, status: "fin" }, { id: 1, status: "out" }] as unknown as ResultRow[]);
    assert.deepEqual([dnf.cumplidas.length, dnf.incumplidas.length], [0, 0]);
  });
});

describe("Pocas charlas y con motivo", () => {
  const MOMENTOS: [MomentoPaddock, number][] = [["antes_libres", 0], ["despues_libres", 1], ["despues_libres", 2], ["antes_clasi", 3], ["antes_carrera", 4]];
  it("como mucho una por momento y tres por gran premio, sin repetir interlocutor; volver a mirar no trae otra", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const s = temporada({ seed, cronica: cronicaDePrueba(FER, EQUIPOS) });
      asegurarEstadoPaddock(s).ruedaCerrada = true;
      const tipos: string[] = [];
      for (const [m, next] of MOMENTOS) {
        const st = { circuitId: "monza", sprint: false, seed, next, results: {} } as unknown as WeekendState;
        const mira = () => charlasDelMomento(s, m, seed, EQUIPOS, st);
        const l = mira();
        assert.ok(l.length <= 1);
        for (const e of l.filter((x) => x.resuelto === undefined)) { tipos.push(e.tipo); aplicarEncuentro(s, e, 0, seed); }
        assert.ok(mira().every((e) => e.resuelto !== undefined), "Sale otra charla en el mismo momento");
      }
      assert.ok(tipos.length <= CHARLAS_FINDE && new Set(tipos).size === tipos.length, tipos.join(", "));
    }
  });
  it("a la rueda de prensa se va el primer jueves y cuando hay lío; si no, de vez en cuando", () => {
    assert.ok(convocadoRueda(temporada({ round: 0 })));
    const veces = Array.from({ length: 60 }, (_, i) => convocadoRueda(temporada({ round: i + 1 }))).filter(Boolean).length;
    assert.ok(veces >= 10 && veces <= 32, `${veces} de 60`);
    const s = temporada({ round: 5 });
    asegurarEstadoPaddock(s).ultimaPromesaRota = { ronda: 4, tipo: "podio" };
    assert.ok(convocadoRueda(s));
  });
});

describe("Lo que cambia la moral y la imagen", () => {
  it("ritmo y errores: neutros en lo normal y sin moral; peor hundido, mejor motivado", () => {
    for (const k of [moralErrorK, moralPaceK]) assert.deepEqual([k(undefined), k(60)], [1, 1]);
    assert.ok(moralErrorK(20) > 1.5 && moralErrorK(5) <= 1.7 && moralErrorK(95) <= 0.71);
    assert.ok(moralPaceK(20) < 1 && moralPaceK(100) > 1);
  });
  it("contratos: hundido se puede ir y pide más; si quedasteis en separaros, se va; asegurárselo le hace aguantar", () => {
    const siguen = (moral: number, dicho?: "si" | "no") => Array.from({ length: 200 }, (_, seed) => {
      const s = temporada({ seed, moral: { [A]: moral } });
      if (dicho) asegurarEstadoPaddock(s).renovaciones = { [A]: dicho };
      return wantsRenew(s, A);
    }).filter(Boolean).length;
    assert.equal(siguen(60), 200);
    assert.ok(siguen(20) < 150 && siguen(20, "si") > siguen(20));
    assert.equal(siguen(90, "no"), 0);
    assert.equal(primaRenovacion(60, 30), 0);
    assert.ok(primaRenovacion(20, 30) > 5);
  });
  it("un piloto hundido saca el tema de irse", () => {
    const seats = EQUIPOS.flatMap((t) => t.pilotos.map((p) => ({ nombre: p.nombre, equipo: t.nombre, mine: t.id === "ferrari", debut: 0 })));
    const s = temporada({ moral: { [A]: MORAL_QUIERE_IRSE - 5 }, rounds: [{ round: 1, circuitId: "monza", race: seats.map((_x, id) => ({ id, pos: id + 1, status: "fin" })) }] as any });
    const h = () => hilosAhora(s, { at: (_r: number, i: number) => seats[i], bandera: () => "", esperado: 5 } as any).filter((x) => x.tipo === "quiere_irse");
    assert.deepEqual(h().map((x) => x.pilotos), [[A]]);
    asegurarEstadoPaddock(s).renovaciones = { [A]: "no" };
    assert.equal(h().length, 0);
  });
  it("patrocinadores: nada con una imagen normal, un tope por temporada y nunca más de lo que queda", () => {
    assert.equal(patrocinioPorCarrera(50, 24), 0);
    assert.equal(patrocinioPorCarrera(58, 24), 0);
    for (const n of [9, 24]) assert.ok(Math.abs(patrocinioPorCarrera(100, n) * n - PATROCINIO_TEMPORADA) < 0.2);
    const s = temporada({ dev: { ...newDev(null), budget: 0.1 } });
    asegurarEstadoPaddock(s).repPrensa = 0;
    aplicarPatrocinio(s, 9);
    assert.equal(s.dev!.budget, 0);
  });
});
