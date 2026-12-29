// Encuentros con contexto (PLAN-PADDOCK-GP.md, fase 3): cada charla del paddock sale de un hecho o de un hilo de la
// crónica, con sus datos reales; no se repite nada en el mismo fin de semana; misma semilla, mismos encuentros; los
// hilos avanzan con lo que respondes y te lo recuerdan en carreras siguientes.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import equiposJson from "../data/equipos-2026.json";
import type { SeasonState } from "../src/sim/season";
import type { SessionKind, TeamDef } from "../src/sim/session";
import type { WeekendState } from "../src/sim/weekend";
import { buildTrack } from "../src/sim/track";
import { Weekend, newWeekend } from "../src/sim/weekend";
import type { Hecho } from "../src/sim/cronica";
import { actualizarCronica } from "../src/sim/cronica";
import { MARCADORES_ANCLA, causaAbandono, distancia } from "../src/sim/anclas";
import {
  aplicarEncuentro,
  asegurarEstadoPaddock,
  encuentrosDe,
  type Encuentro,
  type MomentoPaddock,
} from "../src/sim/encuentros";
import { nombreCircuito, replicaDe, resolverDialogo } from "../src/paddock/dialogos";
import { APERTURAS, LINEAS_CONTEXTO, RECUERDOS } from "../src/paddock/dialogosContexto";
import { LINEAS_TEMA } from "../src/paddock/dialogosTextos";
import { LINEAS_RUEDA } from "../src/paddock/dialogosRueda";

const EQUIPOS = (equiposJson as unknown as { equipos: TeamDef[] }).equipos;
const SEATS = EQUIPOS.flatMap((t) => t.pilotos.map((p) => ({ t, p })));
const EQUIPO = "ferrari";
const FER = EQUIPOS.find((t) => t.id === EQUIPO)!;
const [A, B] = FER.pilotos.map((p) => p.nombre);
const MCL = EQUIPOS.find((t) => t.id === "mclaren")!;
const RBR = EQUIPOS.find((t) => t.id === "redbull")!;
const RIVAL = MCL.pilotos[0].nombre;
const POLEMAN = RBR.pilotos[0].nombre;
const apellido = (n: string) => n.split(" ").slice(1).join(" ") || n;
const DEF = JSON.parse(readFileSync("data/circuitos/silverstone.json", "utf8"));

/** Temporada a mitad de año: un contrato que vence, un pique con un rival y lo destacado del GP anterior (Monza). */
function temporada(): SeasonState {
  return {
    v: 1, playerTeam: EQUIPO, seed: 7, round: 3, weekend: null, rounds: [], grid: EQUIPOS, year: 2026,
    rivals: [{ a: B, b: RIVAL, k: 0.45 }],
    cronica: {
      hilos: [
        { id: `contrato:${A}:2026`, tipo: "contrato", desde: 1, pilotos: [A], intensidad: 0.5, datos: { hasta: 2026 }, ultimo: "" },
        { id: `pique_rival:${B}|${RIVAL}`, tipo: "pique_rival", desde: 1, pilotos: [B, RIVAL], intensidad: 0.6, datos: { k: 0.45 }, ultimo: "" },
      ],
      rondas: [{ ronda: 2, circuitoId: "monza", hechos: [
        { tipo: "abandono", sesion: "RACE", piloto: B, n: 21, causa: "avería (motor)", mio: true, peso: 0.9, texto: "" },
        { tipo: "ganador_rival", sesion: "RACE", piloto: POLEMAN, mio: false, peso: 0.5, texto: "" },
      ] }],
      mundo: { ronda: 2, noticias: [{ texto: "", tipo: "mejora", equipoId: "mercedes", equipo: "Mercedes", peso: 0.6 }] },
    },
  } as SeasonState;
}

const H = (h: Partial<Hecho> & Pick<Hecho, "tipo" | "sesion">): Hecho => ({ mio: true, peso: 0.6, texto: "", ...h });
const HECHOS: Partial<Record<SessionKind, Hecho[]>> = {
  FP2: [H({ tipo: "tanda_larga", sesion: "FP2", piloto: A, n: 0.092, ref: 0.071, c: "M", vueltas: 12, peso: 0.6 })],
  Q: [
    H({ tipo: "molestado", sesion: "Q", piloto: B, otro: RIVAL }),
    H({ tipo: "companero", sesion: "Q", piloto: A, otro: B, n: 0.342, peso: 0.6 }), // (más de 3 décimas: noticia)
    H({ tipo: "pole_rival", sesion: "Q", piloto: POLEMAN, mio: false, peso: 0.5 }),
  ],
  RACE: [
    H({ tipo: "podio", sesion: "RACE", piloto: A, n: 3, peso: 0.85 }),
    H({ tipo: "abandono", sesion: "RACE", piloto: B, n: 34, causa: "avería (hidráulica)", peso: 0.9 }),
    H({ tipo: "ganador_rival", sesion: "RACE", piloto: POLEMAN, mio: false, peso: 0.5 }),
  ],
};
const ORDEN: SessionKind[] = ["FP1", "FP2", "FP3", "Q", "RACE"];
/** El fin de semana con las sesiones cerradas hasta `hasta` (incluida); `null`, ninguna. */
function finde(hasta: SessionKind | null): WeekendState {
  const n = hasta ? ORDEN.indexOf(hasta) + 1 : 0;
  const results: WeekendState["results"] = {};
  const hechos: WeekendState["hechos"] = {};
  for (const k of ORDEN.slice(0, n)) {
    results[k] = SEATS.map((_x, i) => ({ id: i, pos: i + 1 }) as any);
    if (HECHOS[k]) hechos[k] = HECHOS[k];
  }
  return { circuitId: "silverstone", sprint: false, seed: 11, next: n, results, hechos } as unknown as WeekendState;
}
const MOMENTOS: [MomentoPaddock, SessionKind | null][] = [
  ["jueves", null], ["antes_libres", null], ["despues_libres", "FP1"], ["despues_libres", "FP2"], ["antes_clasi", "FP3"],
  ["despues_clasi", "Q"], ["antes_carrera", "Q"], ["despues_carrera", "RACE"],
];

/** Lo que dice la charla y los datos de su ancla que deberían aparecer (alguno). */
function datosDe(e: Encuentro): string[] {
  const a = e.ancla!;
  const out = Object.entries(a.datos).filter(([k]) => !["cuando", "donde", "lado"].includes(k)).map(([, v]) => String(v));
  const donde = nombreCircuito(a.datos.donde ? String(a.datos.donde) : undefined);
  if (donde) out.push(donde);
  for (const n of [a.piloto, a.otro]) if (n) out.push(apellido(n));
  if (e.contexto.pieza) out.push(e.contexto.pieza);
  return out;
}

/** Recorre el fin de semana entero: en cada momento, los encuentros, su diálogo y una respuesta (o ignorarlo). */
function recorrer(s: SeasonState, responder: (e: Encuentro, i: number) => number, cb?: (e: Encuentro, linea: string, m: MomentoPaddock) => void) {
  const pdk = asegurarEstadoPaddock(s);
  const usados = new Set<string>(pdk.dialogosUsados);
  let i = 0;
  for (const [m, hasta] of MOMENTOS) {
    for (const e of encuentrosDe(s, m, 11, EQUIPOS, finde(hasta), { def: DEF })) {
      if (e.resuelto !== undefined) continue;
      const d = resolverDialogo(e, usados);
      cb?.(e, d.linea, m);
      aplicarEncuentro(s, e, e.obligatorio ? 0 : responder(e, i++), 11);
    }
  }
  pdk.dialogosUsados = [...usados];
}

describe("Fase 3 · Encuentros con contexto", () => {
  it("ningún encuentro sin dato concreto: todos salen de un ancla y su línea lleva sus datos", () => {
    const s = temporada();
    const vistos = new Map<string, number>();
    recorrer(s, () => 0, (e, linea) => {
      vistos.set(e.tipo, (vistos.get(e.tipo) ?? 0) + 1);
      assert.ok(!linea.includes("{") && !/undefined|NaN|null/.test(linea), `Hueco sin rellenar en «${linea}»`);
      if (e.obligatorio) return; // (la rueda de prensa del jueves es la de siempre hasta la fase 4)
      assert.ok(e.ancla, `${e.id} sin ancla`);
      if (e.tipo === "invitado_vip") return; // (el invitado lo trae el gran premio)
      const datos = datosDe(e);
      assert.ok(datos.some((d) => linea.includes(d)), `${e.id} (${e.ancla!.tema}) no cuenta ningún dato (${datos.join(", ")}): «${linea}»`);
    });
    for (const t of ["aviso_tecnico", "mi_piloto", "piloto_rival", "jefe_rival", "periodista"]) assert.ok(vistos.get(t), `No sale ningún encuentro de tipo ${t}`);
  });

  it("sin nada de lo que hablar, no hay charla (y una partida antigua, sin crónica, carga sin errores)", () => {
    const s = { v: 1, playerTeam: EQUIPO, seed: 7, round: 0, weekend: null, rounds: [], grid: EQUIPOS } as SeasonState;
    for (const [m, hasta] of MOMENTOS.slice(0, 2)) {
      const lista = encuentrosDe(s, m, 3, EQUIPOS, finde(hasta));
      assert.ok(lista.every((e) => e.obligatorio || e.tipo === "invitado_vip"), `En «${m}» sale ${lista.map((e) => e.id).join(", ")}`);
    }
  });

  it("ningún texto repetido en el mismo fin de semana", () => {
    const s = temporada();
    const lineas: string[] = [];
    const temas: string[] = [];
    recorrer(s, (e, i) => i % e.opciones.length, (e, linea) => {
      lineas.push(linea);
      if (e.ancla && e.tipo !== "invitado_vip") temas.push(e.ancla.id);
    });
    assert.equal(new Set(lineas).size, lineas.length, "Se repite una línea");
    assert.equal(new Set(temas).size, temas.length, `Se habla dos veces de lo mismo: ${temas.join(" · ")}`);
    assert.ok(lineas.length >= 12, `Muy pocas charlas en un fin de semana con tanto que contar: ${lineas.length}`);
  });

  it("misma semilla, mismos encuentros; y volver a mirar un momento ya resuelto da lo mismo", () => {
    for (const [m, hasta] of MOMENTOS) {
      const a = encuentrosDe(temporada(), m, 99, EQUIPOS, finde(hasta), { def: DEF });
      const b = encuentrosDe(temporada(), m, 99, EQUIPOS, finde(hasta), { def: DEF });
      assert.deepStrictEqual(a, b, `Distintos en «${m}»`);
    }
    const s = temporada();
    const [m, hasta] = MOMENTOS[5];
    const antes = encuentrosDe(s, m, 5, EQUIPOS, finde(hasta), { def: DEF });
    for (const e of antes) aplicarEncuentro(s, e, 0, 5);
    const despues = encuentrosDe(s, m, 5, EQUIPOS, finde(hasta), { def: DEF });
    assert.deepStrictEqual(despues.map((e) => [e.id, e.ancla?.id, e.resuelto]), antes.map((e) => [e.id, e.ancla?.id, 0]));
  });

  it("cada momento habla de lo suyo: el ingeniero de la tanda larga, el piloto molestado tras la clasificación, el abandono tras la carrera", () => {
    const s = temporada();
    const libres = encuentrosDe(s, "antes_clasi", 1, EQUIPOS, finde("FP3"));
    assert.equal(libres.find((e) => e.tipo === "aviso_tecnico")?.ancla?.tema, "ctx_tanda_gasta");
    const linea = resolverDialogo(libres.find((e) => e.tipo === "aviso_tecnico")!, new Set()).linea;
    assert.ok(linea.includes("0,092 s") && linea.includes("medio"), linea);

    const temasClasi = new Set<string>();
    const temasCarrera = new Set<string>();
    for (let sem = 1; sem <= 40; sem++) {
      for (const e of encuentrosDe(temporada(), "despues_clasi", sem, EQUIPOS, finde("Q"))) if (e.ancla) temasClasi.add(e.ancla.tema);
      for (const e of encuentrosDe(temporada(), "despues_carrera", sem, EQUIPOS, finde("RACE"))) if (e.ancla) temasCarrera.add(e.ancla.tema);
    }
    for (const t of ["ctx_molestado", "ctx_rival_molestado"]) assert.ok(temasClasi.has(t), `Tras la clasificación no sale ${t}: ${[...temasClasi]}`);
    assert.ok(temasClasi.has("ctx_bate_companero") || temasClasi.has("ctx_batido_companero"), "El duelo entre compañeros");
    for (const t of ["ctx_abandono", "ctx_podio"]) assert.ok(temasCarrera.has(t), `Tras la carrera no sale ${t}: ${[...temasCarrera]}`);
    assert.ok(![...temasCarrera].some((t) => t === "ctx_molestado" || t === "ctx_tanda_gasta"), "Tras la carrera se habla de la carrera");
    const ab = encuentrosDe(temporada(), "despues_carrera", 3, EQUIPOS, finde("RACE")).find((e) => e.ancla?.tema === "ctx_abandono" || e.ancla?.tema === "ctx_per_abandono");
    if (ab) assert.ok(resolverDialogo(ab, new Set()).linea.includes("34"), "La vuelta del abandono");
  });

  it("antes de rodar se habla del gran premio anterior («en Monza…») y del circuito", () => {
    const temas = new Set<string>();
    let monza = 0;
    for (let sem = 1; sem <= 30; sem++) {
      for (const [m, hasta] of MOMENTOS.slice(0, 2)) {
        for (const e of encuentrosDe(temporada(), m, sem, EQUIPOS, finde(hasta), { def: DEF })) {
          if (!e.ancla) continue;
          temas.add(`${e.ancla.fuente}:${e.ancla.tema}`);
          if (e.ancla.fuente === "pasado" && resolverDialogo(e, new Set()).linea.includes("Monza")) monza++;
        }
      }
    }
    assert.ok(temas.has("circuito:ctx_circuito_tec"), `El ingeniero cuenta el circuito: ${[...temas]}`);
    assert.ok([...temas].some((t) => t.startsWith("pasado:")), "Se recuerda la carrera anterior");
    assert.ok(monza > 0, "Y se dice dónde fue");
  });

  it("los hilos avanzan con lo que respondes y te lo recuerdan en la carrera siguiente", () => {
    const s = temporada();
    const id = `pique_rival:${B}|${RIVAL}`;
    // responder siempre con la opción agresiva aviva el pique
    recorrer(s, (e) => Math.max(0, e.opciones.findIndex((o) => o.tono === "agresivo")));
    const hilo = s.cronica!.hilos.find((h) => h.id === id)!;
    assert.ok(hilo.respuestas?.length, "El hilo guarda lo que respondiste");
    assert.ok((hilo.ajuste ?? 0) > 0, `Responder con dureza aviva el hilo (${hilo.ajuste})`);
    const recuerdos = s.paddock!.recuerdos ?? [];
    assert.ok(recuerdos.some((r) => r.hiloId === id), "Se recuerda lo que dijiste sobre el hilo");

    // tras la carrera, la intensidad del hilo sube con el ajuste
    s.rounds.push({ round: 4, circuitId: "silverstone", race: SEATS.map((_x, i) => ({ id: i, pos: i + 1, status: "fin" })) } as any);
    s.round = 4;
    const ctx = { at: (_r: number, seat: number) => ({ nombre: SEATS[seat].p.nombre, equipo: SEATS[seat].t.nombre, mine: SEATS[seat].t.id === EQUIPO, debut: 0 }), bandera: () => "", esperado: 5 } as any;
    actualizarCronica(s, [], ctx);
    const tras = s.cronica!.hilos.find((h) => h.id === id && h.hasta === undefined)!;
    assert.ok(tras.intensidad > 0.45, `El pique sigue vivo y más fuerte (${tras.intensidad})`);

    // en el gran premio siguiente, alguien te recuerda lo que dijiste en Silverstone
    let recordado = 0;
    recorrer(s, () => 1, (e, linea) => { if (e.contexto.recuerdo && linea.startsWith("En Silverstone")) recordado++; });
    assert.ok(recordado > 0, "Nadie te recuerda lo que dijiste en la carrera anterior");
  });

  it("un hilo largo no sale cada carrera con la misma persona", () => {
    const s = temporada();
    const porRonda: string[][] = [];
    for (let r = 3; r < 9; r++) {
      s.round = r;
      const ids: string[] = [];
      recorrer(s, () => 0, (e) => { if (e.ancla?.fuente === "hilo") ids.push(e.ancla.id); });
      porRonda.push(ids);
    }
    for (let i = 1; i < porRonda.length; i++) {
      for (const id of porRonda[i]) assert.ok(!porRonda[i - 1].includes(id), `«${id}» sale dos carreras seguidas`);
    }
  });

  it("los datos se escriben bien: décimas, milésimas y causas", () => {
    assert.equal(distancia(0.047), "47 milésimas");
    assert.equal(distancia(0.214), "2,1 décimas");
    assert.equal(distancia(1.32), "1,3 segundos");
    assert.equal(causaAbandono("avería (motor), se retira en boxes"), "una avería (motor)");
    assert.equal(causaAbandono("accidente"), "un accidente");
    assert.equal(causaAbandono("daños tras el toque"), "los daños del toque");
    assert.equal(causaAbandono(undefined), "un problema en el coche");
  });

  describe("textos", () => {
    const BASE = ["quien", "equipo", "piloto", "companero", "rival", "pieza", "lapieza", "pos", "circuito"];
    const validos = new Set([...BASE, ...MARCADORES_ANCLA].flatMap((k) => [k, k[0].toUpperCase() + k.slice(1)]));
    const todas = (): string[] => [
      ...Object.values(APERTURAS).flatMap((b) => Object.values(b).flat() as string[]),
      ...Object.values(LINEAS_CONTEXTO).flat().flatMap((l) => (typeof l === "string" ? [l] : [l.t, ...Object.values(l.o ?? {})])),
      ...Object.values(RECUERDOS).flat(),
    ];

    it("solo usan huecos que se saben rellenar, y ningún nombre de equipo fijo", () => {
      for (const t of todas()) {
        for (const m of t.matchAll(/\{(\w+)\}/g)) assert.ok(validos.has(m[1]), `Hueco desconocido {${m[1]}} en: ${t}`);
        assert.ok(!/McLaren|Ferrari|Mercedes|Red Bull|Alpine|Williams|Audi|Haas|Cadillac|Aston/.test(t), `Equipo fijo en «${t}»`);
      }
      assert.equal(new Set(todas()).size, todas().length, "Hay frases repetidas entre bancos");
    });

    it("cada tema que puede salir tiene su banco, con al menos dos frases, y las respuestas a medida encajan", () => {
      const temas = new Map<string, string>();
      for (let sem = 1; sem <= 25; sem++) {
        const s = temporada();
        s.paddock = { ...asegurarEstadoPaddock(s), ultimaPromesaRota: { ronda: 2, tipo: "podio", piloto: A }, rumores: [{ ronda: 2, piloto: RIVAL, equipoOrigen: MCL.nombre, interes: 60, estado: "tanteado" }] };
        s.rounds = [{ round: 2, circuitId: "monza" } as any];
        for (const [m, hasta] of MOMENTOS) for (const e of encuentrosDe(s, m, sem, EQUIPOS, finde(hasta), { def: DEF })) if (e.ancla) temas.set(e.ancla.tema, e.tipo);
      }
      assert.ok(temas.size >= 15, `Pocos temas distintos: ${[...temas.keys()]}`);
      for (const [tema, b] of Object.entries(APERTURAS)) assert.ok(b._.length >= 2, `${tema}: menos de dos aperturas`);
      for (const [tema, b] of Object.entries(LINEAS_CONTEXTO)) assert.ok(b.length >= 2, `${tema}: menos de dos líneas`);
      for (const [tema, tipo] of temas) {
        const banco = APERTURAS[tema]?._ ?? LINEAS_CONTEXTO[tema] ?? LINEAS_TEMA[tema] ?? LINEAS_RUEDA[tema];
        assert.ok(banco && banco.length >= 2, `${tema} (${tipo}) sin banco de al menos dos frases`);
      }
      // (las respuestas a la prensa son las decisiones de cada tema: dialogosDecisiones.ts)
      const claves: Record<string, string[]> = { tec: ["tec_arriesgar", "tec_conservador", "tec_validar"], per: [] };
      for (const [tema, banco] of Object.entries(LINEAS_CONTEXTO)) {
        const esperadas = tema.startsWith("ctx_per_") || tema.startsWith("zm_") ? claves.per : claves.tec;
        for (const l of banco) assert.deepEqual(Object.keys(typeof l === "string" ? {} : l.o ?? {}).sort(), esperadas, `${tema}: respuestas a medida incompletas`);
      }
    });

    it("toda respuesta de una charla con contexto tiene réplica y se puede recordar", () => {
      const s = temporada();
      recorrer(s, () => 0, (e) => {
        if (!e.ancla) return;
        e.opciones.forEach((o, i) => {
          assert.ok(replicaDe(e, i), `Sin réplica para ${e.tema}/${o.claveTexto}`);
          if (e.tipo !== "invitado_vip") assert.ok(RECUERDOS[o.claveTexto]?.length, `Sin recuerdo para ${o.claveTexto}`);
        });
      });
    });
  });

  it("con un fin de semana de verdad (clasificación y carrera simuladas), las charlas llevan datos reales", () => {
    const track = buildTrack(DEF);
    const st = newWeekend(DEF.ronda, DEF, EQUIPOS, 5);
    const wk = new Weekend(st, track, EQUIPOS, EQUIPO);
    st.next = wk.sessions().indexOf("Q");
    const s = temporada();
    s.round = 0;
    s.cronica = undefined;
    const usados = new Set<string>();
    let n = 0;
    for (const k of ["Q", "RACE"] as const) {
      const ses = wk.build(k);
      ses.autoPlayers = true;
      while (!ses.finished && ses.wall < 4 * 3600) ses.step();
      wk.finish(ses);
      for (const m of (k === "Q" ? ["despues_clasi", "antes_carrera"] : ["despues_carrera"]) as MomentoPaddock[]) {
        for (const e of encuentrosDe(s, m, st.seed, EQUIPOS, st, { def: DEF })) {
          const linea = resolverDialogo(e, usados).linea;
          assert.ok(!linea.includes("{") && !/undefined|NaN|null/.test(linea), `Hueco sin rellenar: «${linea}»`);
          if (e.tipo !== "invitado_vip") assert.ok(datosDe(e).some((d) => linea.includes(d)), `${e.ancla?.tema}: «${linea}»`);
          aplicarEncuentro(s, e, 0, st.seed);
          n++;
        }
      }
    }
    assert.ok(n >= 3, `Muy pocas charlas tras una clasificación y una carrera: ${n}`);
  });
});
