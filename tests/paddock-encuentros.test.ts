import { describe, it } from "node:test";
import assert from "node:assert/strict";
import equiposJson from "../data/equipos-2026.json";
import type { SeasonState } from "../src/sim/season";
import type { TeamDef } from "../src/sim/session";
import {
  LIMITES_EFECTO,
  acotarEfecto,
  aplicarEfectosPaddockAEquipos,
  aplicarEncuentro,
  aplicarSetupTecnicoPaddock,
  asegurarEstadoPaddock,
  asomarseGarajeRival,
  encuentrosDe,
  evaluarPromesasTrasCarrera,
  interesBaseReunion,
  momentoDe,
  verificarFaltaPrensaJueves,
  type MomentoPaddock,
} from "../src/sim/encuentros";
import { replicaDe, resolverDialogo, textoResultadoDialogo } from "../src/paddock/dialogos";
import * as T from "../src/paddock/dialogosTextos";
import { TEMA_VOZ, VOCES } from "../src/paddock/dialogosPilotos";
import { VOCES_GALA, TEMA_VOZ_GALA } from "../src/paddock/dialogosPilotosGala";
import { claveJefe, TEMA_VOZ_JEFE, VOCES_JEFES } from "../src/paddock/dialogosJefes";
import { PERIODISTAS } from "../src/sim/encuentros";
import { TEMA_VOZ_PERIODISTA, VOCES_PERIODISTAS } from "../src/paddock/dialogosPeriodistas";
import mercadoJson from "../data/mercado-2026.json";

const EQUIPOS = (equiposJson as unknown as { equipos: TeamDef[] }).equipos;

/**
 * Temporada de prueba con crónica (fase 3 de PLAN-PADDOCK-GP.md: sin hechos ni hilos no hay charlas): hilos de tus
 * pilotos (contrato, pique entre ellos y con un rival), lo destacado del GP anterior y las mejoras de un rival.
 */
function temporadaBase(overrides: Partial<SeasonState> = {}): SeasonState {
  const equipo = overrides.playerTeam ?? "ferrari";
  const mios = EQUIPOS.find((t) => t.id === equipo)!.pilotos.map((p) => p.nombre);
  const otro = EQUIPOS.find((t) => t.id !== equipo && t.id !== "mercedes")!;
  const rival = otro.pilotos[0].nombre;
  const [a, b] = mios;
  return {
    v: 1,
    playerTeam: equipo,
    seed: 42,
    round: 2,
    weekend: null,
    rounds: [],
    grid: EQUIPOS,
    cronica: {
      hilos: [
        { id: `contrato:${a}:2026`, tipo: "contrato", desde: 0, pilotos: [a], intensidad: 0.5, datos: { hasta: 2026 }, ultimo: "" },
        { id: `pique_companeros:${[a, b].sort().join("|")}`, tipo: "pique_companeros", desde: 0, pilotos: [a, b], intensidad: 0.6, datos: { k: 0.4 }, ultimo: "" },
        { id: `pique_rival:${b}|${rival}`, tipo: "pique_rival", desde: 0, pilotos: [b, rival], intensidad: 0.5, datos: { k: 0.4 }, ultimo: "" },
        { id: "racha_buena", tipo: "racha_buena", desde: 0, pilotos: [a, b], intensidad: 0.5, datos: { n: 3 }, ultimo: "" },
      ],
      rondas: [{ ronda: 1, circuitoId: "bahrein", hechos: [
        { tipo: "podio", sesion: "RACE", piloto: a, n: 3, mio: true, peso: 0.85, texto: "" },
        { tipo: "toque", sesion: "RACE", piloto: b, otro: rival, n: 12, mio: true, peso: 0.6, texto: "" },
      ] }],
      mundo: { ronda: 1, noticias: [{ texto: "", tipo: "mejora", equipoId: "mercedes", equipo: "Mercedes", peso: 0.6 }] },
    },
    ...overrides,
  };
}

const MOMENTOS: MomentoPaddock[] = [
  "jueves",
  "antes_libres",
  "despues_libres",
  "antes_clasi",
  "despues_clasi",
  "antes_carrera",
  "despues_carrera",
];

describe("Bloque 5 · Encuentros del paddock (reglas puras, límites y diálogos)", () => {
  it("es determinista: misma semilla y estado producen exactamente los mismos encuentros", () => {
    for (const m of MOMENTOS) {
      const s1 = temporadaBase();
      const s2 = temporadaBase();
      const a = encuentrosDe(s1, m, 202605, EQUIPOS);
      const b = encuentrosDe(s2, m, 202605, EQUIPOS);
      assert.deepStrictEqual(a, b, `Los encuentros difieren con la misma semilla en '${m}'`);
    }
  });

  it("prioriza siempre la rueda de prensa del jueves y los avisos técnicos antes que el resto", () => {
    const s = temporadaBase({
      dev: {
        budget: 40,
        parts: [{ id: 1, area: "aero", size: 2, cost: 8, ordered: 0, ready: 2, expect: 0.2, real: 0.2 }],
      },
    });
    const encs = encuentrosDe(s, "jueves", 999, EQUIPOS);
    assert.ok(encs.length >= 3, "Debería generar rueda de prensa + técnico + otros");

    // Comprobar orden no decreciente de prioridad
    for (let i = 1; i < encs.length; i++) {
      assert.ok(
        encs[i].prioridad >= encs[i - 1].prioridad,
        `Orden de prioridad roto entre ${encs[i - 1].id} (${encs[i - 1].prioridad}) y ${encs[i].id} (${encs[i].prioridad})`,
      );
    }

    const idxPrensa = encs.findIndex((e) => e.tipo === "prensa_jueves");
    const idxTec = encs.findIndex((e) => e.tipo === "aviso_tecnico");
    const idxPiloto = encs.findIndex((e) => e.tipo === "mi_piloto");
    assert.equal(idxPrensa, 0, "La rueda de prensa del jueves debe ir primera");
    assert.ok(idxTec > idxPrensa && idxTec < idxPiloto, "El aviso técnico debe ir tras prensa y antes que pilotos/rivales");
  });

  it("todos los efectos (de opciones e ignorar) están estrictamente dentro de LIMITES_EFECTO", () => {
    // 1. Verificar acotarEfecto con extremos
    const extremo = acotarEfecto({
      moral: { "Charles Leclerc": 50, "Lewis Hamilton": -40 },
      repPrensa: 99,
      repRival: { equipoId: "mercedes", delta: -99 },
      rival: { a: "Charles Leclerc", b: "Max Verstappen", k: 0.9 },
      rumor: { piloto: "Max Verstappen", equipoOrigen: "Red Bull", deltaInteres: 80 },
    });
    assert.equal(extremo.moral!["Charles Leclerc"], LIMITES_EFECTO.moralMax);
    assert.equal(extremo.moral!["Lewis Hamilton"], LIMITES_EFECTO.moralMin);
    assert.equal(extremo.repPrensa, LIMITES_EFECTO.repPrensaMax);
    assert.equal(extremo.repRival!.delta, LIMITES_EFECTO.repRivalMin);
    assert.equal(extremo.rival!.k, LIMITES_EFECTO.rivalidadMax);
    assert.equal(extremo.rumor!.deltaInteres, LIMITES_EFECTO.interesMercadoMax);

    // 2. Verificar todos los encuentros generados en múltiples semillas y momentos
    const s = temporadaBase({
      rivals: [{ a: "Charles Leclerc", b: "Max Verstappen", k: 0.6 }],
      moral: { "Charles Leclerc": 35, "Lewis Hamilton": 82 },
    });
    for (const sem of [1, 42, 777, 12345]) {
      for (const m of MOMENTOS) {
        const lista = encuentrosDe(s, m, sem, EQUIPOS);
        for (const enc of lista) {
          const efectos = [...enc.opciones.map((o) => o.efecto), enc.alIgnorar];
          for (const ef of efectos) {
            for (const d of Object.values(ef.moral ?? {})) {
              assert.ok(d >= LIMITES_EFECTO.moralMin && d <= LIMITES_EFECTO.moralMax, `Moral fuera de límite: ${d}`);
            }
            if (ef.repPrensa !== undefined) {
              assert.ok(ef.repPrensa >= LIMITES_EFECTO.repPrensaMin && ef.repPrensa <= LIMITES_EFECTO.repPrensaMax);
            }
            if (ef.repRival) {
              assert.ok(
                ef.repRival.delta >= LIMITES_EFECTO.repRivalMin && ef.repRival.delta <= LIMITES_EFECTO.repRivalMax,
              );
            }
            if (ef.rival) {
              assert.ok(ef.rival.k >= LIMITES_EFECTO.rivalidadMin && ef.rival.k <= LIMITES_EFECTO.rivalidadMax);
            }
          }
        }
      }
    }
  });

  it("rueda de prensa del jueves: obligatoria (2-3 preguntas) y penaliza si llega el viernes sin ir", () => {
    const s = temporadaBase();
    const jueves = encuentrosDe(s, "jueves", 42, EQUIPOS).filter((e) => e.tipo === "prensa_jueves");
    assert.ok(jueves.length >= 3 && jueves.length <= 4, `Se esperaban 3 o 4 preguntas (fase 4: panel con cruzada), salieron ${jueves.length}`);
    assert.ok(jueves.every((e) => e.obligatorio));

    // Si llega el viernes sin responder, aplica penalización una sola vez
    const repAntes = asegurarEstadoPaddock(s).repPrensa;
    const falta1 = verificarFaltaPrensaJueves(s, "antes_libres");
    assert.equal(falta1.aplicada, true);
    assert.ok(falta1.deltaRep < 0);
    assert.ok(falta1.titular && falta1.titular.length > 10);
    assert.equal(s.paddock!.repPrensa, repAntes + falta1.deltaRep);

    const falta2 = verificarFaltaPrensaJueves(s, "despues_libres");
    assert.equal(falta2.aplicada, false, "La penalización no debe duplicarse en la misma ronda");

    // Si se responde el jueves, no penaliza el viernes
    const sOk = temporadaBase();
    const qJ = encuentrosDe(sOk, "jueves", 42, EQUIPOS).filter((e) => e.tipo === "prensa_jueves");
    for (const q of qJ) aplicarEncuentro(sOk, q, 0, 42);
    assert.equal(sOk.paddock!.prensaJuevesHecha, true);
    assert.equal(verificarFaltaPrensaJueves(sOk, "antes_libres").aplicada, false);
  });

  it("rivales: tanteo de fichaje, denuncia FIA determinista y consecuencias al ignorar", () => {
    const s = temporadaBase({ rivals: [{ a: "Charles Leclerc", b: "Max Verstappen", k: 0.55 }] });
    const encs = encuentrosDe(s, "despues_libres", 101, EQUIPOS);

    // Tanteo de fichaje con piloto rival
    const encPiloto = encs.find((e) => e.tipo === "piloto_rival");
    assert.ok(encPiloto);
    const idxTanteo = encPiloto.opciones.findIndex((o) => o.accionEspecial === "tantear_fichaje");
    assert.ok(idxTanteo >= 0);
    aplicarEncuentro(s, encPiloto, idxTanteo, 101);
    assert.ok(s.paddock!.rumores.some((r) => r.piloto === encPiloto.quien && r.estado === "tanteado"));

    // Denuncia FIA contra jefe rival (determinista)
    const encJefe = encs.find((e) => e.tipo === "jefe_rival");
    assert.ok(encJefe);
    const idxFia = encJefe.opciones.findIndex((o) => o.accionEspecial === "denuncia_fia");
    assert.ok(idxFia >= 0);
    const sCopia = temporadaBase({ rivals: [{ a: "Charles Leclerc", b: "Max Verstappen", k: 0.55 }] });
    const encJefeCopia = encuentrosDe(sCopia, "despues_libres", 101, EQUIPOS).find((e) => e.tipo === "jefe_rival")!;
    const res1 = aplicarEncuentro(s, encJefe, idxFia, 101);
    const res2 = aplicarEncuentro(sCopia, encJefeCopia, idxFia, 101);
    assert.ok(res1.denuncia);
    assert.deepStrictEqual(res1.denuncia, res2.denuncia);
    assert.ok(textoResultadoDialogo(encJefe, res1).includes("FIA"));

    // Ignorar a tu piloto baja ligeramente su moral
    const encMio = encs.find((e) => e.tipo === "mi_piloto")!;
    const moralAntes = s.moral?.[encMio.quien] ?? 60;
    const resIgn = aplicarEncuentro(s, encMio, -1, 101);
    assert.equal(resIgn.ignorado, true);
    assert.ok((s.moral?.[encMio.quien] ?? 60) < moralAntes);
  });

  it("asomarse al garaje rival es determinista, incluye error y no duplica la pista en la misma ronda", () => {
    const ferrari = EQUIPOS.find((t) => t.id === "ferrari")!;
    const rivales = EQUIPOS.filter((t) => t.id !== "ferrari");

    // Probar varios rivales hasta encontrar al menos una pista y un caso de biombos
    let pistas = 0;
    let biombos = 0;
    for (const r of rivales) {
      const sA = temporadaBase();
      const sB = temporadaBase();
      const resA = asomarseGarajeRival(sA, r, ferrari, 777);
      const resB = asomarseGarajeRival(sB, r, ferrari, 777);
      assert.deepStrictEqual(resA, resB, "Asomarse al mismo garaje con misma semilla debe ser determinista");
      if (resA.pista) {
        pistas++;
        assert.ok(resA.pista.error > 0, "La pista nunca debe ser exacta (error > 0)");
        // Segunda vez en la misma ronda marca yaVisto
        const rep = asomarseGarajeRival(sA, r, ferrari, 777);
        assert.equal(rep.yaVisto, true);
        assert.equal(sA.paddock!.pistasGaraje.length, 1);
      } else {
        biombos++;
      }
    }
    assert.ok(pistas > 0 && biombos > 0, `Se esperaba mezcla de pistas (${pistas}) y biombos (${biombos})`);
  });

  it("los diálogos interpolan todas las variables y no repiten frases en el mismo fin de semana", () => {
    const s = temporadaBase();
    const usados = new Set<string>();
    const lineas: string[] = [];

    for (const m of ["jueves", "despues_libres", "despues_clasi"] as MomentoPaddock[]) {
      const encs = encuentrosDe(s, m, 333, EQUIPOS);
      for (const enc of encs) {
        const dlg = resolverDialogo(enc, usados);
        assert.ok(!dlg.linea.includes("{"), `Placeholder sin interpolar en diálogo: ${dlg.linea}`);
        assert.ok(dlg.opciones.length >= 2, `Encuentro ${enc.id} sin opciones suficientes`);
        for (const o of dlg.opciones) {
          assert.ok(!o.texto.includes("{"), `Placeholder sin interpolar en opción: ${o.texto}`);
        }
        lineas.push(dlg.clave);
      }
    }
    assert.equal(new Set(lineas).size, lineas.length, "Se repitió una clave de diálogo en el mismo fin de semana");
  });

  it("momentoDe mapea correctamente el estado del fin de semana", () => {
    assert.equal(momentoDe(null), "jueves");
    assert.equal(momentoDe({ next: 0, sprint: false, results: {} } as any, { prensaJuevesHecha: false } as any), "jueves");
    assert.equal(momentoDe({ next: 0, sprint: false, results: {} } as any, { prensaJuevesHecha: true } as any), "antes_libres");
    assert.equal(momentoDe({ next: 3, sprint: false, results: {} } as any), "antes_clasi");
    assert.equal(momentoDe({ next: 4, sprint: false, results: {} } as any), "antes_carrera");
    assert.equal(momentoDe({ next: 5, sprint: false, results: { RACE: [] } } as any), "despues_carrera");
  });

  describe("textos de los diálogos (profundidad y variedad)", () => {
    const todasLasCadenas = (): string[] => {
      const out: string[] = [];
      const lin = (l: T.Linea) => {
        if (typeof l === "string") out.push(l);
        else {
          out.push(l.t);
          out.push(...Object.values(l.o ?? {}));
        }
      };
      for (const b of Object.values(T.LINEAS_TEMA)) b.forEach(lin);
      for (const b of Object.values(T.LINEAS_CARACTER)) for (const xs of Object.values(b)) (xs as string[]).forEach((x) => out.push(x));
      for (const b of Object.values(T.OPCIONES)) out.push(...b);
      for (const b of Object.values(T.REPLICAS)) out.push(...b);
      for (const b of Object.values(T.REPLICAS_CARACTER)) out.push(...Object.values(b));
      for (const b of Object.values(T.REPLICAS_IGNORAR)) out.push(...b);
      for (const b of Object.values(T.CODAS_MOMENTO)) out.push(...b);
      for (const b of Object.values(T.CODAS_CLASI)) out.push(...b);
      for (const v of Object.values(VOCES)) {
        for (const k of Object.keys(TEMA_VOZ)) out.push(...v[TEMA_VOZ[k]]);
        out.push(...Object.values(v.r));
      }
      for (const v of Object.values(VOCES_GALA)) {
        for (const k of Object.keys(TEMA_VOZ_GALA)) out.push(v[TEMA_VOZ_GALA[k]]);
        out.push(...Object.values(v.r));
      }
      for (const v of Object.values(VOCES_JEFES)) {
        for (const k of Object.keys(TEMA_VOZ_JEFE)) {
          for (const l of v[TEMA_VOZ_JEFE[k]]) lin(l);
        }
        out.push(...Object.values(v.r));
      }
      for (const v of Object.values(VOCES_PERIODISTAS)) {
        for (const campo of Object.values(TEMA_VOZ_PERIODISTA)) v[campo].forEach(lin);
        out.push(...Object.values(v.r));
      }
      return out;
    };

    it("solo usa marcadores que el intérprete sabe resolver", () => {
      const validos = new Set(["quien", "equipo", "piloto", "companero", "rival", "pieza", "lapieza", "pos", "circuito"]);
      for (const t of todasLasCadenas()) {
        for (const m of t.matchAll(/\{(\w+)\}/g)) assert.ok(validos.has(m[1]), `Marcador desconocido {${m[1]}} en: ${t}`);
      }
    });

    it("toda opción de todo encuentro tiene respuesta y réplica propias, y ninguna cae en «Responder»", () => {
      const claves = new Set<string>();
      for (let ronda = 1; ronda <= 12; ronda++) {
        const s = temporadaBase({ round: ronda });
        for (const m of MOMENTOS) {
          for (const enc of encuentrosDe(s, m, 11, EQUIPOS)) {
            const d = resolverDialogo(enc, new Set());
            d.opciones.forEach((o, i) => {
              assert.notEqual(o.texto, "Responder", `Opción sin texto en ${enc.tema}/${enc.opciones[i].claveTexto}`);
              assert.ok(replicaDe(enc, i), `Sin réplica para ${enc.tema}/${enc.opciones[i].claveTexto}`);
              claves.add(enc.opciones[i].claveTexto);
            });
            assert.ok(replicaDe(enc, -1), `Sin reacción al ignorar un encuentro de tipo ${enc.tipo}`);
          }
        }
      }
      assert.ok(claves.size >= 15, `Se esperaba cubrir muchas opciones distintas, hubo ${claves.size}`);
    });

    it("las respuestas escritas a medida de una línea encajan con las opciones de su tema", () => {
      const clavesPorTema: Record<string, Set<string>> = {};
      for (let ronda = 1; ronda <= 12; ronda++) {
        const s = temporadaBase({ round: ronda });
        for (const m of MOMENTOS) {
          for (const enc of encuentrosDe(s, m, 11, EQUIPOS)) {
            (clavesPorTema[enc.tema] ??= new Set()).add(enc.opciones.map((o) => o.claveTexto).sort().join("|"));
          }
        }
      }
      for (const [tema, banco] of Object.entries(T.LINEAS_TEMA)) {
        const reales = clavesPorTema[tema];
        if (!reales) continue;
        const [firma] = [...reales];
        const validas = new Set(firma.split("|"));
        for (const l of banco) {
          if (typeof l === "string" || !l.o) continue;
          for (const k of Object.keys(l.o)) assert.ok(validas.has(k), `${tema}: la respuesta a medida ${k} no existe en ese encuentro`);
        }
      }
    });

    it("una temporada entera no agota los bancos: muchas frases distintas y ninguna repetida en un mismo fin de semana", () => {
      const s = temporadaBase({ round: 1 });
      const distintas = new Set<string>();
      let total = 0;
      const ancladas = new Set<string>();
      let totalAncladas = 0;
      for (let ronda = 1; ronda <= 24; ronda++) {
        s.round = ronda;
        const pdk = asegurarEstadoPaddock(s);
        const usados = new Set<string>(pdk.dialogosUsados);
        const claveRonda = new Set<string>();
        for (const m of MOMENTOS) {
          const lista = encuentrosDe(s, m, 5, EQUIPOS);
          for (const enc of lista) {
            const d = resolverDialogo(enc, usados);
            assert.ok(!claveRonda.has(d.clave), `Frase repetida en la ronda ${ronda}: ${d.clave}`);
            claveRonda.add(d.clave);
            distintas.add(d.linea);
            total++;
            if (enc.ancla && enc.tipo !== "invitado_vip") {
              ancladas.add(d.linea);
              totalAncladas++;
            }
          }
          // (como en el paddock: al lanzar la sesión, las charlas que quedan se pierden)
          for (const enc of lista) if (!enc.obligatorio) aplicarEncuentro(s, enc, -1, 5);
        }
        pdk.dialogosUsados = [...usados];
      }
      // (fase 3: solo hay charla si hay de qué hablar; aquí, con los mismos cuatro hilos las 24 carreras)
      assert.ok(distintas.size >= 100, `Muy poca variedad en 24 carreras: ${distintas.size} frases distintas de ${total}`);
      assert.ok(ancladas.size >= totalAncladas * 0.6, `Las charlas con contexto se repiten: ${ancladas.size} distintas de ${totalAncladas}`);
    });

    it("cada piloto de la parrilla tiene voz propia completa y distinta de la de los demás", () => {
      const nombres = EQUIPOS.flatMap((t) => t.pilotos.map((p) => p.nombre));
      const vistas = new Set<string>();
      for (const n of nombres) {
        const v = VOCES[n];
        assert.ok(v, `Falta la voz de ${n}`);
        for (const campo of new Set(Object.values(TEMA_VOZ))) assert.ok(v[campo].length >= 1, `${n}: sin frases de ${campo}`);
        assert.ok(v.molesto.length >= 2, `${n}: pocas frases de enfado`);
        assert.equal(Object.keys(v.r).length, 5, `${n}: faltan réplicas`);
        for (const t of [...v.molesto, ...v.motivado, ...v.peticion, ...v.euforia, ...v.balance, ...v.pique, ...v.tanteo, ...Object.values(v.r)]) {
          assert.ok(!vistas.has(t), `Frase repetida entre pilotos: ${t}`);
          vistas.add(t);
        }
      }
    });

    it("cada piloto tiene también voz propia de gala, completa y sin repetirse con ninguna otra frase", () => {
      const vistas = new Set<string>();
      for (const v of Object.values(VOCES)) {
        for (const k of Object.keys(TEMA_VOZ)) v[TEMA_VOZ[k]].forEach((f) => vistas.add(f));
        Object.values(v.r).forEach((f) => vistas.add(f));
      }
      for (const n of EQUIPOS.flatMap((t) => t.pilotos.map((p) => p.nombre))) {
        const g = VOCES_GALA[n];
        assert.ok(g, `Falta la voz de gala de ${n}`);
        assert.equal(Object.keys(g.r).length, 5, `${n}: faltan réplicas de gala`);
        for (const f of [g.molesto, g.euforia, g.balance, g.pique, g.mercado, ...Object.values(g.r)]) {
          assert.ok(f.length > 10, `${n}: frase de gala vacía`);
          assert.ok(!vistas.has(f), `Frase de gala repetida: ${f}`);
          vistas.add(f);
          assert.ok(!/McLaren|Ferrari|Mercedes|Red Bull|Alpine|Williams|Audi|Haas|Cadillac|Aston/.test(f), `${n}: equipo fijo en «${f}»`);
        }
      }
    });

    it("cada jefe de equipo del mercado tiene voz propia completa, con respuestas a medida y sin repetirse", () => {
      const vistas = new Set<string>();
      for (const v of Object.values(VOCES)) {
        for (const k of Object.keys(TEMA_VOZ)) v[TEMA_VOZ[k]].forEach((f) => vistas.add(f));
        Object.values(v.r).forEach((f) => vistas.add(f));
      }
      const jefes = (mercadoJson as unknown as { jefes: { nombre: string }[] }).jefes;
      assert.ok(jefes.length >= 11);
      for (const { nombre } of jefes) {
        const v = VOCES_JEFES[claveJefe(nombre)];
        assert.ok(v, `Falta la voz del jefe ${nombre}`);
        assert.equal(Object.keys(v.r).length, 6, `${nombre}: faltan réplicas`);
        for (const campo of Object.values(TEMA_VOZ_JEFE)) {
          assert.ok(v[campo].length >= 1, `${nombre}: sin frases de ${campo}`);
          for (const l of v[campo]) {
            const textos = typeof l === "string" ? [l] : [l.t, ...Object.values(l.o ?? {})];
            if (typeof l !== "string" && !campo.startsWith("gala")) {
              assert.deepEqual(Object.keys(l.o ?? {}).sort(), ["jefe_alianza_si", "jefe_denunciar_fia", "jefe_desmarcarse"], `${nombre}/${campo}: respuestas a medida incompletas`);
            }
            for (const f of textos) {
              assert.ok(!vistas.has(f), `Frase de jefe repetida: ${f}`);
              vistas.add(f);
              assert.ok(!/McLaren|Ferrari|Mercedes|Red Bull|Alpine|Williams|Audi|Haas|Cadillac|Aston/.test(f), `${nombre}: equipo fijo en «${f}»`);
            }
          }
        }
        for (const f of Object.values(v.r)) {
          assert.ok(!vistas.has(f), `Réplica de jefe repetida: ${f}`);
          vistas.add(f);
        }
      }
    });

    it("cada periodista del paddock tiene voz completa, respuestas a medida coherentes y frases únicas", () => {
      const todas = todasLasCadenas();
      const cuenta = new Map<string, number>();
      for (const t of todas) cuenta.set(t, (cuenta.get(t) ?? 0) + 1);
      const esperadas: Record<string, string[]> = {
        expectativas: ["jueves_exp_ambicioso", "jueves_exp_esquivo", "jueves_exp_prudente"],
        duelo: ["jueves_duelo_igualdad", "jueves_duelo_pista", "jueves_duelo_respaldo"],
        rivales: ["jueves_riv_picante", "jueves_riv_respeto"],
        postCarrera: ["per_sin_comentarios", "per_templado", "per_titular"],
        clasi: ["per_sin_comentarios", "per_templado", "per_titular"],
        rumor: ["per_sin_comentarios", "per_templado", "per_titular"],
      };
      assert.deepEqual([...PERIODISTAS].sort(), Object.keys(VOCES_PERIODISTAS).sort(), "Periodistas sin voz (o voces sin periodista)");
      for (const nombre of PERIODISTAS) {
        const v = VOCES_PERIODISTAS[nombre];
        assert.equal(Object.keys(v.r).length, 3, `${nombre}: faltan réplicas`);
        for (const campo of Object.values(TEMA_VOZ_PERIODISTA)) {
          assert.ok(v[campo].length >= 1, `${nombre}: sin frases de ${campo}`);
          for (const l of v[campo]) {
            assert.ok(typeof l !== "string", `${nombre}/${campo}: sin respuestas a medida`);
            if (typeof l === "string") continue;
            assert.deepEqual(Object.keys(l.o ?? {}).sort(), esperadas[campo], `${nombre}/${campo}: respuestas a medida incorrectas`);
            for (const f of [l.t, ...Object.values(l.o ?? {})]) {
              assert.equal(cuenta.get(f), 1, `Frase de periodista repetida: ${f}`);
              assert.ok(!/McLaren|Ferrari|Mercedes|Red Bull|Alpine|Williams|Audi|Haas|Cadillac|Aston/.test(f), `${nombre}: equipo fijo en «${f}»`);
            }
          }
        }
        for (const f of Object.values(v.r)) assert.equal(cuenta.get(f), 1, `Réplica de periodista repetida: ${f}`);
      }
    });

    it("el periodista de turno suena a sí mismo al preguntar y al replicar", () => {
      const s = temporadaBase({ playerTeam: "mclaren" });
      let propias = 0;
      let replicas = 0;
      const vistos = new Set<string>();
      for (let ronda = 1; ronda <= 24; ronda++) {
        s.round = ronda;
        for (const m of MOMENTOS) {
          for (const enc of encuentrosDe(s, m, 21, EQUIPOS)) {
            const campo = TEMA_VOZ_PERIODISTA[enc.tema];
            const v = VOCES_PERIODISTAS[enc.quien];
            if ((enc.tipo !== "periodista" && enc.tipo !== "prensa_jueves") || !campo || !v) continue;
            vistos.add(enc.quien);
            const d = resolverDialogo(enc, new Set());
            if (v[campo].some((l) => d.linea.startsWith((typeof l === "string" ? l : l.t).slice(0, 25)))) propias++;
            enc.opciones.forEach((o, i) => {
              if (Object.values(v.r).includes(replicaDe(enc, i) ?? "")) replicas++;
            });
          }
        }
      }
      assert.ok(propias > 5, `Casi nunca suena la voz del periodista (${propias})`);
      assert.ok(replicas > 5, `Casi nunca replica con su voz (${replicas})`);
      assert.ok(vistos.size >= 3, `Salen pocos periodistas distintos (${vistos.size})`);
    });

    it("tras la clasificación tu piloto habla de dónde ha quedado de verdad (no dice «había más» tras una pole)", () => {
      const ids = EQUIPOS.flatMap((t, _i, todos) =>
        t.pilotos.map((_p, j) => ({ team: t.id, id: todos.slice(0, todos.indexOf(t)).reduce((a, x) => a + x.pilotos.length, 0) + j })),
      );
      const n = ids.length;
      const mios = ids.filter((x) => x.team === "mclaren").map((x) => x.id);
      // tabla con tus coches delante (pos 1 y 2) o detrás (últimos puestos)
      const tabla = (delante: boolean) => {
        const orden = [...mios.slice().sort((a, b) => a - b), ...ids.map((x) => x.id).filter((id) => !mios.includes(id))];
        const fin = delante ? orden : [...orden.slice(mios.length), ...orden.slice(0, mios.length)];
        return { results: { SQ: fin.map((id, k) => ({ id, pos: k + 1 })) } } as any;
      };
      const s = temporadaBase({ playerTeam: "mclaren" });
      const nivelDe = (pos: number) => (pos === 1 ? "pole" : pos <= 3 ? "podio" : pos <= 10 ? "medio" : "atras") as keyof typeof T.CODAS_CLASI;
      let vistos = 0;
      let poles = 0;
      for (const delante of [true, false]) {
        for (let semilla = 1; semilla <= 60; semilla++) {
          for (const enc of encuentrosDe(s, "despues_clasi", semilla, EQUIPOS, tabla(delante))) {
            if (enc.tipo !== "mi_piloto") continue;
            const pos = enc.contexto.posicionClasi;
            assert.ok(pos !== undefined && pos <= n, "Falta la posición de clasificación en el contexto");
            const nivel = nivelDe(pos);
            const linea = resolverDialogo(enc, new Set()).linea;
            assert.ok(T.CODAS_CLASI[nivel].some((c) => linea.endsWith(c)), `P${pos}: la coda no corresponde a «${nivel}»: ${linea}`);
            for (const otro of Object.keys(T.CODAS_CLASI) as (keyof typeof T.CODAS_CLASI)[]) {
              if (otro !== nivel) assert.ok(!T.CODAS_CLASI[otro].some((c) => linea.includes(c)), `P${pos}: coda de «${otro}» en: ${linea}`);
            }
            if (nivel === "pole") poles++;
            vistos++;
          }
        }
      }
      assert.ok(vistos > 10 && poles > 0, `Casi no salen encuentros de tu piloto tras la clasi (${vistos}, ${poles} poles)`);
      // sin resultado de clasificación, solo frases neutras (nunca «había más»)
      for (let semilla = 1; semilla <= 30; semilla++) {
        for (const enc of encuentrosDe(s, "despues_clasi", semilla, EQUIPOS)) {
          if (enc.tipo === "mi_piloto") assert.ok(!resolverDialogo(enc, new Set()).linea.includes("había más"));
        }
      }
    });

    it("«Fred» y «Frédéric» Vasseur son el mismo jefe, y el jefe rival suena a sí mismo al hablarte y al replicarte", () => {
      assert.equal(claveJefe("Fred Vasseur"), claveJefe("Frédéric Vasseur"));
      assert.equal(claveJefe("Günther Steiner"), "steiner");
      const s = temporadaBase({ playerTeam: "mclaren" });
      let propias = 0;
      let replicas = 0;
      for (let ronda = 1; ronda <= 24; ronda++) {
        s.round = ronda;
        s.cronica!.mundo!.ronda = ronda - 1; // (un rival trae mejoras en cada gran premio: su jefe viene a presumir)
        for (const m of MOMENTOS) {
          for (const enc of encuentrosDe(s, m, 17, EQUIPOS)) {
            const campo = TEMA_VOZ_JEFE[enc.tema];
            const v = VOCES_JEFES[claveJefe(enc.quien)];
            if (enc.tipo !== "jefe_rival" || !campo || !v) continue;
            const d = resolverDialogo(enc, new Set());
            // (delante va la apertura con el dato concreto: fase 3)
            if (v[campo].some((l) => d.linea.includes((typeof l === "string" ? l : l.t).slice(0, 25)))) propias++;
            enc.opciones.forEach((o, i) => {
              const r = (v.r as Record<string, string>)[o.claveTexto];
              if (r && replicaDe(enc, i) === r) replicas++;
            });
          }
        }
      }
      assert.ok(propias > 5, `Casi nunca suena la voz del jefe (${propias})`);
      assert.ok(replicas > 5, `Casi nunca replica con su voz (${replicas})`);
    });

    it("un piloto con voz propia suena a sí mismo (frases y réplica) y los equipos no fijan nombres de equipo", () => {
      const s = temporadaBase({ playerTeam: "mclaren" });
      let propias = 0;
      let replicas = 0;
      for (let ronda = 1; ronda <= 12; ronda++) {
        s.round = ronda;
        for (const m of MOMENTOS) {
          for (const enc of encuentrosDe(s, m, 3, EQUIPOS)) {
            if (enc.tipo !== "mi_piloto" && enc.tipo !== "piloto_rival") continue;
            const campo = TEMA_VOZ[enc.tema];
            const v = VOCES[enc.quien];
            if (!campo || !v) continue;
            const d = resolverDialogo(enc, new Set());
            if (v[campo].some((f) => d.linea.startsWith(f.replace(/\{piloto\}/g, "").slice(0, 12)) || d.linea.includes(f.slice(0, 20)))) propias++;
            enc.opciones.forEach((o, i) => {
              const r = (v.r as Record<string, string>)[o.claveTexto];
              if (r && replicaDe(enc, i)?.includes(r.slice(0, 15))) replicas++;
            });
          }
        }
      }
      assert.ok(propias > 5, `Casi nunca suena la voz propia (${propias})`);
      assert.ok(replicas > 5, `Casi nunca replica con su voz (${replicas})`);
      for (const [n, v] of Object.entries(VOCES)) {
        for (const f of [...v.molesto, ...v.pique, ...v.tanteo]) {
          assert.ok(!/McLaren|Ferrari|Mercedes|Red Bull|Alpine|Williams|Audi|Haas|Cadillac|Aston/.test(f), `${n}: nombre de equipo fijo en «${f}»`);
        }
      }
    });

    it("tras contestar, el NPC replica con su propia voz y la réplica es determinista", () => {
      const s = temporadaBase();
      const enc = encuentrosDe(s, "jueves", 99, EQUIPOS).find((e) => e.tipo === "aviso_tecnico" || e.tipo === "mi_piloto")!;
      assert.ok(enc);
      const res = aplicarEncuentro(s, enc, 0, 99);
      const txt = textoResultadoDialogo(enc, res);
      assert.ok(txt.includes("«"), "El resultado debería incluir la réplica entrecomillada");
      assert.equal(textoResultadoDialogo(enc, res), txt);
    });
  });

  describe("efectos mecánicos reales, promesas, alianzas y pistas honestas", () => {
    it("avisos técnicos afectan al rendimiento o al setup del fin de semana sin romper temporadas sin paddock", () => {
      // Sin estado de paddock, aplicarEfectosPaddockAEquipos es no-op
      const sVacio = temporadaBase();
      assert.strictEqual(aplicarEfectosPaddockAEquipos(sVacio, EQUIPOS, 2), EQUIPOS);

      // Arriesgar sube agarre (+1.2) y multiplica fiabilidad (*1.15); conservar hace lo contrario
      const sArr = temporadaBase({
        dev: {
          budget: 40,
          parts: [{ id: 1, area: "aero", size: 2, cost: 8, ordered: 0, ready: 2, expect: 0.2, real: 0.2 }],
        },
      });
      const encTec = encuentrosDe(sArr, "jueves", 7, EQUIPOS).find((e) => e.tipo === "aviso_tecnico")!;
      assert.ok(encTec);
      const dlgTec = resolverDialogo(encTec, new Set());
      assert.ok(dlgTec.opciones[0].pista.includes("ritmo ↑"));
      assert.ok(dlgTec.opciones[1].pista.includes("reglaje"));
      assert.ok(dlgTec.opciones[2].pista.includes("fiabilidad ↑"));

      const baseFerrari = EQUIPOS.find((t) => t.id === "ferrari")!;
      aplicarEncuentro(sArr, encTec, 0, 7);
      const trasArriesgar = aplicarEfectosPaddockAEquipos(sArr, EQUIPOS, 2).find((t) => t.id === "ferrari")!;
      assert.ok(trasArriesgar.agarre > baseFerrari.agarre);
      assert.ok(trasArriesgar.fiabilidad > baseFerrari.fiabilidad);

      // Validar suma vueltas de setup cuando el parque cerrado está abierto
      const sVal = temporadaBase({
        dev: {
          budget: 40,
          parts: [{ id: 1, area: "aero", size: 2, cost: 8, ordered: 0, ready: 2, expect: 0.2, real: 0.2 }],
        },
      });
      const encVal = encuentrosDe(sVal, "jueves", 7, EQUIPOS).find((e) => e.tipo === "aviso_tecnico")!;
      aplicarEncuentro(sVal, encVal, 1, 7);
      const stMock = {
        setup: { opt: { a: 0, r: 0 }, teams: { ferrari: { za: 1, zr: 1, laps: 2 } }, cars: {} },
      } as any;
      assert.equal(aplicarSetupTecnicoPaddock(sVal, stMock), true);
      assert.equal(stMock.setup.teams.ferrari.laps, 6);
      assert.equal(aplicarSetupTecnicoPaddock(sVal, stMock), false, "No debe sumarse dos veces en la misma ronda");
    });

    it("repPrensa mejora el interés de mercado y aumenta la eficacia de las denuncias FIA (que frenan al rival)", () => {
      const ferrari = EQUIPOS.find((t) => t.id === "ferrari")!;
      const mclaren = EQUIPOS.find((t) => t.id === "mclaren")!;
      const sBaja = temporadaBase();
      asegurarEstadoPaddock(sBaja).repPrensa = 10;
      const sAlta = temporadaBase();
      asegurarEstadoPaddock(sAlta).repPrensa = 95;
      assert.ok(
        interesBaseReunion(sAlta, ferrari, mclaren, mclaren.pilotos[0].nombre) >
          interesBaseReunion(sBaja, ferrari, mclaren, mclaren.pilotos[0].nombre),
      );

      // Con prensa alta + alianzas activas salen más directivas/advertencias FIA que con prensa baja
      let exitosBaja = 0;
      let exitosAlta = 0;
      for (let sem = 1; sem <= 60; sem++) {
        const a = temporadaBase();
        asegurarEstadoPaddock(a).repPrensa = 5;
        const b = temporadaBase();
        const pb = asegurarEstadoPaddock(b);
        pb.repPrensa = 95;
        pb.alianzas = [{ equipoId: "haas", hastaRonda: 6 }];
        const encA = encuentrosDe(a, "despues_libres", sem, EQUIPOS).find((e) => e.tipo === "jefe_rival");
        const encB = encuentrosDe(b, "despues_libres", sem, EQUIPOS).find((e) => e.tipo === "jefe_rival");
        if (!encA || !encB) continue;
        const idxA = encA.opciones.findIndex((o) => o.accionEspecial === "denuncia_fia");
        const idxB = encB.opciones.findIndex((o) => o.accionEspecial === "denuncia_fia");
        const rA = aplicarEncuentro(a, encA, idxA, sem);
        const rB = aplicarEncuentro(b, encB, idxB, sem);
        if (rA.denuncia && rA.denuncia.resultado !== "desestimada") exitosBaja++;
        if (rB.denuncia && rB.denuncia.resultado !== "desestimada") exitosAlta++;
      }
      assert.ok(exitosAlta > exitosBaja, `Se esperaba más éxito FIA con prensa alta (${exitosAlta} vs ${exitosBaja})`);

      // Una directiva FIA activa penaliza el agarre del equipo rival y caduca tras hastaRonda
      const sDir = temporadaBase();
      asegurarEstadoPaddock(sDir).directivasFia = [
        { equipoId: "mclaren", equipoNombre: "McLaren", pieza: "fondo plano", hastaRonda: 3, penalizacion: 0.2 },
      ];
      const baseMc = mclaren.agarre;
      const enRonda2 = aplicarEfectosPaddockAEquipos(sDir, EQUIPOS, 2).find((t) => t.id === "mclaren")!;
      const enRonda4 = aplicarEfectosPaddockAEquipos(sDir, EQUIPOS, 4).find((t) => t.id === "mclaren")!;
      assert.equal(enRonda2.agarre, Math.round((baseMc - 0.2) * 100) / 100);
      assert.equal(enRonda4.agarre, baseMc);
    });

    it("alianzas y trade-offs de pilotos se reflejan en pistas honestas y evaluación de promesas", () => {
      const s = temporadaBase();
      const jueves = encuentrosDe(s, "jueves", 42, EQUIPOS);
      const expEnc = jueves.find((e) => e.tema === "jueves_expectativas")!;
      const dueloEnc = jueves.find((e) => e.tema === "jueves_duelo_interno");
      const dlgExp = resolverDialogo(expEnc, new Set());
      assert.ok(dlgExp.opciones[0].pista.includes("promesa:"));
      if (dueloEnc) {
        const dlgDuelo = resolverDialogo(dueloEnc, new Set());
        const resOp = dlgDuelo.opciones.find((o) => o.id === "respaldo_a")!;
        assert.ok(resOp.pista.includes("↑") && resOp.pista.includes("↓"), `Se esperaba trade-off explícito: ${resOp.pista}`);
      }

      // Promesa incumplida golpea fuerte la moral y activa reproche en la siguiente ronda
      aplicarEncuentro(s, expEnc, 0, 42);
      assert.ok(s.paddock!.promesas!.some((p) => p.estado === "pendiente"));
      const ferrariIds = [2, 3]; // Leclerc (2) y Hamilton (3) en equipos-2026
      const rowsMal = Array.from({ length: 22 }, (_, id) => ({ id, status: "fin" as const }))
        .filter((r) => !ferrariIds.includes(r.id))
        .concat(ferrariIds.map((id) => ({ id, status: "fin" as const })));
      const myCars = [
        { id: 2, nombre: "Charles Leclerc" },
        { id: 3, nombre: "Lewis Hamilton" },
      ];
      const evalMal = evaluarPromesasTrasCarrera(s, rowsMal as any, myCars);
      assert.equal(evalMal.incumplidas.length, 1);
      assert.ok(evalMal.moralDelta["Charles Leclerc"] <= -6);
      assert.ok(s.paddock!.ultimaPromesaRota);

      // En la ronda siguiente, tu piloto saca el tema de promesa rota
      s.round = 3;
      asegurarEstadoPaddock(s);
      const encSig = encuentrosDe(s, "jueves", 42, EQUIPOS).find((e) => e.tipo === "mi_piloto")!;
      assert.equal(encSig.tema, "mi_piloto_promesa_rota");
      const dlgSig = resolverDialogo(encSig, new Set());
      assert.ok(!dlgSig.linea.includes("{"), `Placeholder sin interpolar: ${dlgSig.linea}`);
    });
  });
});
