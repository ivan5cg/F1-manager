// Bloque 8a del paddock: la gala de fin de temporada en 3D (src/paddock/gala.ts y data/escenas.json).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  centroMesaGala,
  encuentrosGala,
  MAX_ENCUENTROS_GALA,
  mesasGala,
  ordenSillasGala,
  pasosGala,
  puntoJuntoSillaGala,
  sillaGala,
  MESAS_GALA,
  ORDEN_MESAS,
  type EquipoGala,
} from "../src/paddock/gala";
import { resolverDialogo } from "../src/paddock/dialogos";
import { LIMITES_EFECTO, type EfectoEncuentro } from "../src/sim/encuentros";
import { configInterior, rolYAnimacionDeSitio } from "../src/paddock/interiores";
import { crearRejillaDesdeNav, buscarCamino, celdaTransitableCercana, type Triangulo2D } from "../src/paddock/navegacion";

const ROOT = process.cwd();
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, "public", "assets", "paddock", "manifest.json"), "utf8"));

const equipos = (n: number): EquipoGala[] => Array.from({ length: n }, (_, i) => ({ id: `e${i}`, nombre: `Equipo ${i}`, color: "#ffffff" }));

describe("gala 3D: mesas por equipo", () => {
  it("el campeón de constructores se sienta en el centro de la primera fila y hay una mesa por equipo", () => {
    const m = mesasGala(equipos(10), "e5");
    assert.equal(m.length, MESAS_GALA);
    assert.equal(m[2]?.id, "e0");
    assert.equal(new Set(m.map((e) => e?.id)).size, 10);
  });
  it("tu equipo siempre tiene mesa aunque haya más equipos que mesas", () => {
    const m = mesasGala(equipos(11), "e10");
    assert.ok(m.some((e) => e?.id === "e10"));
    assert.ok(!m.some((e) => e?.id === "e9"), "se queda fuera el último de los demás");
    const ok = mesasGala(equipos(11), "e3");
    assert.ok(ok.some((e) => e?.id === "e3") && !ok.some((e) => e?.id === "e10"));
  });
  it("con menos equipos que mesas sobran mesas vacías, empezando por las del fondo", () => {
    const m = mesasGala(equipos(4), "e0");
    assert.deepEqual(ORDEN_MESAS.slice(0, 4).map((k) => m[k]?.id), ["e0", "e1", "e2", "e3"]);
    assert.equal(m.filter((e) => e === null).length, 6);
  });
  it("las sillas se ocupan primero una por mesa (la del protagonista) y salen las 60", () => {
    const o = ordenSillasGala();
    assert.equal(o.length, 60);
    assert.equal(new Set(o).size, 60);
    assert.deepEqual(o.slice(0, 10), ORDEN_MESAS.map((k) => sillaGala(k, 0)));
    assert.equal(sillaGala(9, 5), "SITIO_sentado_60");
  });
});

describe("gala 3D: ceremonia", () => {
  const premios = [
    { icon: "👑", title: "Piloto del año", who: "A", detail: "campeón", equipoId: "e0" },
    { icon: "🚀", title: "Remontada del año", who: "B", detail: "de 18.º a 4.º", equipoId: "e3" },
    { icon: "⭐", title: "El mejor de tu equipo", who: "C", detail: "9.º", equipoId: "e3" },
  ];
  it("abre el campeón de constructores, cierra el piloto del año y marca los de tu equipo", () => {
    const p = pasosGala(premios, "e3", { equipo: { id: "e0", nombre: "Equipo 0", color: "#fff" }, puntos: 600 });
    assert.deepEqual(p.map((x) => x.titulo), ["Campeón de constructores", "Remontada del año", "El mejor de tu equipo", "Piloto del año"]);
    assert.deepEqual(p.map((x) => x.esTuyo), [false, true, true, false]);
    assert.ok(p.every((x) => x.frase.length > 0));
    assert.match(p[p.length - 1].frase, /para terminar/);
  });
  it("sin premios ni constructores no hay ceremonia", () => {
    assert.equal(pasosGala([], "e0").length, 0);
  });
});

describe("gala 3D: escena escenas/gala", () => {
  const cfg = configInterior("gala");
  const e = MANIFEST.piezas[cfg.clave];
  it("la configuración apunta a la pieza buena y a anclas que existen", () => {
    assert.ok(e, "falta escenas/gala en el manifiesto");
    assert.ok(!e.provisional);
    for (const a of [...Object.keys(cfg.usos), ...Object.keys(cfg.puertas), "SITIO_presentador_1", "SITIO_premiado_1", sillaGala(9, 5)]) {
      assert.ok(e.anclas.includes(a), `falta ${a}`);
    }
    assert.equal(cfg.puertas.PUERTA_salida.destino, "salida");
  });
  it("el presentador habla y el premiado celebra", () => {
    assert.deepEqual(rolYAnimacionDeSitio("SITIO_presentador_1", "gala", 0), { rol: "fia", animacion: "hablar" });
    assert.equal(rolYAnimacionDeSitio("SITIO_premiado_1", "gala", 0).animacion, "celebrar");
  });
  it("desde la puerta se llega andando a cada mesa y al pie de las dos escaleras del escenario", () => {
    // los rectángulos del NAV de scripts/blender/escenas.py
    const rects: [number, number, number, number][] = [[-14.8, -5.2, 14.8, 9.8], [-14.8, -9.8, -6.0, -5.2], [6.0, -9.8, 14.8, -5.2], [-6.0, -5.2, 6.0, -5.0]];
    const tris: Triangulo2D[] = rects.flatMap(([x0, z0, x1, z1]) => [[x0, z0, x1, z0, x1, z1], [x0, z0, x1, z1, x0, z1]] as Triangulo2D[]);
    const r = crearRejillaDesdeNav(tris, 0.5, cfg.obstaculos, 0.2, [{ x: cfg.umbralEntrada[0], z: cfg.umbralEntrada[1] }]);
    const ini = { x: cfg.umbralEntrada[0], z: cfg.umbralEntrada[1] };
    assert.ok(celdaTransitableCercana(r, ini.x, ini.z, 1), "la entrada no es transitable");
    for (const pie of [{ x: -4.5, z: -4.2 }, { x: 4.5, z: -4.2 }]) {
      assert.ok(buscarCamino(r, ini, pie).length > 0, `no se llega a ${pie.x}, ${pie.z}`);
    }
    for (let k = 0; k < MESAS_GALA; k++) {
      const x = -10 + (k % 5) * 5, z = -1 + Math.floor(k / 5) * 5.5;
      // la silla 0 de cada mesa está en el lado de +x, a 1,4 m del centro: el premiado sale de ahí
      assert.ok(buscarCamino(r, { x: x + 1.9, z }, { x: -4.5, z: -4.2 }).length > 0, `mesa ${k} sin salida`);
      const junto = puntoJuntoSillaGala(k, { x: x + 1.4, z });
      assert.ok(celdaTransitableCercana(r, junto.x, junto.z, 0.5), `punto junto a silla de mesa ${k} no transitable`);
    }
  });
});

function comprobarLimites(ef: EfectoEncuentro) {
  if (ef.moral) {
    for (const v of Object.values(ef.moral)) {
      assert.ok(v >= LIMITES_EFECTO.moralMin && v <= LIMITES_EFECTO.moralMax, `moral fuera de límites: ${v}`);
    }
  }
  if (ef.repPrensa !== undefined) {
    assert.ok(ef.repPrensa >= LIMITES_EFECTO.repPrensaMin && ef.repPrensa <= LIMITES_EFECTO.repPrensaMax);
  }
  if (ef.repRival) {
    assert.ok(ef.repRival.delta >= LIMITES_EFECTO.repRivalMin && ef.repRival.delta <= LIMITES_EFECTO.repRivalMax);
  }
  if (ef.rival) {
    assert.ok(ef.rival.k >= LIMITES_EFECTO.rivalidadMin && ef.rival.k <= LIMITES_EFECTO.rivalidadMax);
  }
  if (ef.rumor) {
    assert.ok(
      ef.rumor.deltaInteres >= LIMITES_EFECTO.interesMercadoMin &&
        ef.rumor.deltaInteres <= LIMITES_EFECTO.interesMercadoMax,
    );
  }
}

describe("gala 3D: encuentros sueltos en las mesas", () => {
  const equiposConGente = (n: number): EquipoGala[] =>
    Array.from({ length: n }, (_, i) => ({
      id: `e${i}`,
      nombre: `Escudería ${i}`,
      color: "#ffffff",
      jefe: `Jefe ${i}`,
      pilotos: [
        { nombre: `Piloto Uno${i}`, abrev: `P${i}A` },
        { nombre: `Piloto Dos${i}`, abrev: `P${i}B` },
      ],
    }));

  it("no sale ningún encuentro si no hay asistentes en las mesas", () => {
    assert.deepEqual(encuentrosGala({ mesas: new Array(MESAS_GALA).fill(null), equipoJugador: "e0", semilla: 2026 }), []);
    // Equipos sin pilotos ni jefe
    const sinGente = mesasGala(equipos(5), "e0");
    assert.deepEqual(encuentrosGala({ mesas: sinGente, equipoJugador: "e0", semilla: 2026 }), []);
  });

  it("es determinista con la misma semilla y respeta el máximo de 2 o 3 encuentros en mesas distintas", () => {
    const mesas = mesasGala(equiposConGente(10), "e3");
    const a = encuentrosGala({ mesas, equipoJugador: "e3", semilla: 2026 });
    const b = encuentrosGala({ mesas, equipoJugador: "e3", semilla: 2026 });
    assert.deepEqual(a, b);
    assert.ok(a.length >= 2 && a.length <= MAX_ENCUENTROS_GALA, `esperado 2..3 encuentros, salieron ${a.length}`);
    assert.equal(new Set(a.map((x) => x.mesa)).size, a.length, "no puede haber dos encuentros en la misma mesa");
    for (const eg of a) {
      assert.ok(eg.encuentro.opciones.length >= 2 && eg.encuentro.opciones.length <= 3);
      for (const op of eg.encuentro.opciones) comprobarLimites(op.efecto);
      comprobarLimites(eg.encuentro.alIgnorar);
    }
  });

  it("elige temas según rivalidad, moral extrema y tensión con jefes rivales", () => {
    const mesas = mesasGala(equiposConGente(6), "e2");
    const lista = encuentrosGala({
      mesas,
      equipoJugador: "e2",
      semilla: 42,
      moralDe: (n) => (n === "Piloto Uno2" ? 30 : 60),
      rivalidadDe: (a, b) => (a === "Piloto Uno2" && b === "Piloto Uno0" ? 0.75 : 0),
      repRivalDe: () => 25,
    });
    assert.equal(lista.length, MAX_ENCUENTROS_GALA);
    const temas = new Set(lista.map((x) => x.encuentro.tema));
    assert.ok(temas.has("gala_mi_piloto_molesto"));
    assert.ok(temas.has("gala_rival_pique"));
    assert.ok(temas.has("gala_jefe_tension"));

    // Todos los diálogos resuelven texto en español sin repetir frases
    const usados = new Set<string>();
    for (const eg of lista) {
      const dlg = resolverDialogo(eg.encuentro, usados);
      assert.ok(dlg.linea.length > 15);
      assert.equal(dlg.opciones.length, eg.encuentro.opciones.length);
      for (const o of dlg.opciones) assert.ok(o.texto.length > 10 && o.texto !== "Responder");
    }
  });

  it("centroMesaGala coincide con las 10 posiciones de escenas/gala", () => {
    assert.deepEqual(centroMesaGala(0), { x: -10, z: -1 });
    assert.deepEqual(centroMesaGala(2), { x: 0, z: -1 });
    assert.deepEqual(centroMesaGala(9), { x: 10, z: 4.5 });
  });
});
