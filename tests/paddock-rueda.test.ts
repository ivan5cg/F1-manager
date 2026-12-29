// Rueda de prensa del jueves en panel (PLAN-PADDOCK-GP.md, fase 4): tú y dos jefes rivales elegidos por la crónica,
// 4-6 preguntas (alguna cruzada), los rivales contestan con su carácter y tus respuestas tienen efectos (y pueden
// abrir un pique con un jefe rival).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import equiposJson from "../data/equipos-2026.json";
import type { SeasonState } from "../src/sim/season";
import type { TeamDef } from "../src/sim/session";
import type { WeekendState } from "../src/sim/weekend";
import { hilosAhora } from "../src/sim/cronica";
import { aplicarEncuentro, asegurarEstadoPaddock, cerrarRuedaPrensa, encuentrosDe, momentoDe, verificarFaltaPrensaJueves } from "../src/sim/encuentros";
import { ruedaDePrensa, tocaRuedaPrensa, type MotivoPonente, type TonoRival } from "../src/sim/ruedaPrensa";
import { resolverDialogo, replicaDe } from "../src/paddock/dialogos";
import { LINEAS_RUEDA, MODERADORA, PREGUNTA_RIVAL, RESPUESTA_RIVAL, lineaModeradora, lineasRival, type ContextoRueda } from "../src/paddock/dialogosRueda";

const EQUIPOS = (equiposJson as unknown as { equipos: TeamDef[] }).equipos;
const EQUIPO = "ferrari";
const FER = EQUIPOS.find((t) => t.id === EQUIPO)!;
const MCL = EQUIPOS.find((t) => t.id === "mclaren")!;
const ST = { circuitId: "monza", sprint: false, seed: 9, next: 0, results: {} } as unknown as WeekendState;
const CTX: ContextoRueda = { mio: FER.nombre, tu: "Fred Vasseur", gp: "Gran Premio de Italia", circuito: "Monza" };
const EQUIPO_FIJO = /McLaren|Ferrari|Mercedes|Red Bull|Alpine|Williams|Audi|Haas|Cadillac|Aston/;

function temporada(extra: Partial<SeasonState> = {}): SeasonState {
  return { v: 1, playerTeam: EQUIPO, seed: 3, round: 2, weekend: ST, rounds: [], grid: EQUIPOS, ...extra } as SeasonState;
}

describe("Fase 4 · Rueda de prensa del jueves en panel", () => {
  it("tú y dos jefes rivales distintos; dos preguntas para ti; si alguien provoca, una es la cruzada; son las del jueves", () => {
    for (let sem = 1; sem <= 30; sem++) {
      const s = temporada();
      const r = ruedaDePrensa(s, sem, EQUIPOS, ST);
      assert.equal(r.ponentes.length, 2);
      assert.notEqual(r.ponentes[0].equipoId, r.ponentes[1].equipoId);
      assert.ok(r.ponentes.every((p) => p.equipoId !== EQUIPO));
      const tuyas = r.pasos.filter((p) => p.tipo === "tuya").length;
      const rivales = r.pasos.filter((p) => p.tipo === "rival").length;
      assert.equal(rivales, 2);
      assert.equal(tuyas, 2);
      if (r.ponentes.some((p) => p.tono === "provoca")) assert.ok(r.encuentros.some((e) => e.id === "prensa_jueves_cruzada"), "Sin pregunta cruzada");
      assert.ok(r.encuentros.every((e) => e.tipo === "prensa_jueves" && e.obligatorio));
      // encuentrosDe da las mismas preguntas en el momento «jueves»
      const delPaddock = encuentrosDe(temporada(), "jueves", sem, EQUIPOS, ST).filter((e) => e.tipo === "prensa_jueves");
      assert.deepEqual(delPaddock.map((e) => e.id).sort(), r.encuentros.map((e) => e.id).sort());
      assert.deepStrictEqual(ruedaDePrensa(temporada(), sem, EQUIPOS, ST), r, "Misma semilla, misma rueda");
    }
  });

  it("los rivales los elige la crónica: el jefe con el que estás a malas, el que denunciaste o el del pique entre pilotos", () => {
    const conPique = temporada({ rivals: [{ a: FER.pilotos[0].nombre, b: MCL.pilotos[0].nombre, k: 0.6 }] });
    for (let sem = 1; sem <= 10; sem++) {
      const r = ruedaDePrensa(conPique, sem, EQUIPOS, ST);
      const p = r.ponentes.find((x) => x.equipoId === "mclaren");
      assert.ok(p && p.motivo === "pique_rival", `McLaren no se sienta por el pique (${r.ponentes.map((x) => `${x.equipoId}:${x.motivo}`)})`);
    }
    const s = temporada();
    asegurarEstadoPaddock(s).denuncias.push({ ronda: 1, equipoObjetivo: "Mercedes", pieza: "fondo plano", resultado: "advertencia", efectoReputacion: 1 });
    const r = ruedaDePrensa(s, 4, EQUIPOS, ST);
    const merc = r.ponentes.find((x) => x.equipoId === "mercedes");
    assert.ok(merc && merc.motivo === "denuncia" && merc.tono === "provoca", "El jefe denunciado se sienta y provoca");
    assert.ok(lineasRival(r.pasos.find((x) => x.tipo === "rival" && x.equipoId === "mercedes") as any, merc!, CTX).some((l) => l.texto.includes("fondo plano")));
  });

  it("con mala relación el rival provoca, la cruzada va por él y replicar abre un pique entre jefes", () => {
    const s = temporada();
    asegurarEstadoPaddock(s).repRivales = { mclaren: 39 };
    s.rivals = [{ a: FER.pilotos[1].nombre, b: MCL.pilotos[1].nombre, k: 0.5 }];
    const r = ruedaDePrensa(s, 2, EQUIPOS, ST);
    const cruz = r.encuentros.find((e) => e.id === "prensa_jueves_cruzada")!;
    const blanco = r.ponentes.find((p) => p.equipoId === cruz.equipoId)!;
    if (r.ponentes.some((p) => p.tono === "provoca")) assert.equal(blanco.tono, "provoca", "La cruzada va por el que provoca");
    const i = cruz.opciones.findIndex((o) => o.claveTexto === "cruz_replicar");
    const antes = s.paddock!.repRivales[blanco.equipoId] ?? 50;
    aplicarEncuentro(s, cruz, i, 2);
    const despues = s.paddock!.repRivales[blanco.equipoId];
    assert.ok(despues < antes, "Replicar enfría la relación");
    if (blanco.equipoId === "mclaren" && blanco.tono === "provoca") {
      assert.ok(despues < 40);
      const hilos = hilosAhora(s, { at: () => null as any, bandera: () => "", esperado: 5 });
      assert.ok(hilos.some((h) => h.tipo === "pique_jefe" && h.datos.equipo === "mclaren"), "Se abre el pique entre jefes");
    }
    // y el jefe enfadado vuelve a sentarse contigo, provocando
    const s2 = temporada();
    asegurarEstadoPaddock(s2).repRivales = { haas: 20 };
    s2.cronica = { hilos: hilosAhora(s2, { at: () => null as any, bandera: () => "", esperado: 5 }), rondas: [] };
    const r2 = ruedaDePrensa(s2, 5, EQUIPOS, ST);
    const haas = r2.ponentes.find((p) => p.equipoId === "haas");
    assert.ok(haas && haas.motivo === "pique_jefe" && haas.tono === "provoca");
  });

  it("contestar todo cierra la rueda; salir sin contestar cuesta prensa una sola vez y no vuelve a abrirse", () => {
    const s = temporada({ round: 0 }); // (al primer jueves se va siempre)
    assert.equal(tocaRuedaPrensa(s), true);
    assert.equal(momentoDe(ST, asegurarEstadoPaddock(s)), "jueves");
    const r = ruedaDePrensa(s, 6, EQUIPOS, ST);
    for (const e of r.encuentros) aplicarEncuentro(s, e, 1, 6);
    cerrarRuedaPrensa(s, r.encuentros, 6);
    assert.equal(s.paddock!.prensaJuevesHecha, true);
    assert.equal(tocaRuedaPrensa(s), false);
    assert.equal(momentoDe(ST, s.paddock), "antes_libres");

    const sal = temporada();
    const rep0 = asegurarEstadoPaddock(sal).repPrensa;
    const res = cerrarRuedaPrensa(sal, ruedaDePrensa(sal, 6, EQUIPOS, ST).encuentros, 6);
    assert.ok(res.length === 2 && res.every((x) => x.ignorado));
    assert.ok(sal.paddock!.repPrensa < rep0, "Irse sin contestar baja la prensa");
    assert.equal(tocaRuedaPrensa(sal), false, "No vuelve a abrirse");
    assert.equal(momentoDe(ST, sal.paddock), "antes_libres");
    assert.equal(verificarFaltaPrensaJueves(sal, "antes_libres").aplicada, false, "La falta no se cobra dos veces");

    assert.equal(tocaRuedaPrensa(temporada({ gp: { circuit: "monza" } as any })), false, "En el gran premio suelto no hay rueda");
  });

  describe("textos", () => {
    const MOTIVOS = Object.keys(PREGUNTA_RIVAL) as MotivoPonente[];
    const TONOS: TonoRival[] = ["provoca", "elogia", "esquiva"];

    it("cada motivo y cada tono tienen al menos dos frases, sin equipos fijos", () => {
      for (const m of MOTIVOS) {
        assert.ok(PREGUNTA_RIVAL[m].length >= 2, m);
        for (const t of TONOS) assert.ok(RESPUESTA_RIVAL[m][t].length >= 2, `${m}/${t}`);
      }
      const todas = [...MODERADORA.apertura, ...MODERADORA.cierre, ...Object.values(PREGUNTA_RIVAL).flat(), ...Object.values(RESPUESTA_RIVAL).flatMap((x) => Object.values(x).flat()),
        ...Object.values(LINEAS_RUEDA).flat().flatMap((l) => (typeof l === "string" ? [l] : [l.t, ...Object.values(l.o ?? {})]))];
      for (const t of todas) assert.ok(!EQUIPO_FIJO.test(t), `Equipo fijo en «${t}»`);
      assert.equal(new Set(todas).size, todas.length, "Frases repetidas");
    });

    it("el guion entero se lee sin huecos sin rellenar, y tus respuestas tienen réplica", () => {
      for (let sem = 1; sem <= 40; sem++) {
        const s = temporada({ rivals: sem % 2 ? [{ a: FER.pilotos[0].nombre, b: MCL.pilotos[0].nombre, k: 0.5 }] : [] });
        if (sem % 3 === 0) asegurarEstadoPaddock(s).repRivales = { [EQUIPOS[sem % EQUIPOS.length].id]: 25 };
        const r = ruedaDePrensa(s, sem, EQUIPOS, ST);
        const usados = new Set<string>();
        for (const paso of r.pasos) {
          const lineas = paso.tipo === "moderador"
            ? [lineaModeradora(r, paso.momento, CTX, sem).texto]
            : paso.tipo === "rival"
              ? lineasRival(paso, r.ponentes.find((p) => p.equipoId === paso.equipoId)!, CTX).map((l) => l.texto)
              : [resolverDialogo(r.encuentros.find((e) => e.id === paso.encuentroId)!, usados).linea];
          for (const l of lineas) assert.ok(!l.includes("{") && !/undefined|NaN/.test(l), `Hueco sin rellenar: «${l}»`);
        }
        for (const e of r.encuentros) {
          const d = resolverDialogo(e, new Set());
          d.opciones.forEach((o, i) => {
            assert.ok(!o.texto.includes("{") && o.texto !== "Responder", `${e.tema}/${e.opciones[i].claveTexto}: «${o.texto}»`);
            assert.ok(replicaDe(e, i), `Sin réplica para ${e.tema}/${e.opciones[i].claveTexto}`);
          });
        }
      }
    });
  });
});
