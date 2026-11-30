// Bloque 8a del paddock: la gala de fin de temporada en 3D (src/paddock/gala.ts y data/escenas.json).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mesasGala, ordenSillasGala, pasosGala, sillaGala, MESAS_GALA, ORDEN_MESAS, type EquipoGala } from "../src/paddock/gala";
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
    }
  });
});
