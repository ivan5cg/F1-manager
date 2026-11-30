import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { USO_A_SALA } from "../src/ui/salas/comun";
import {
  TODOS_LOS_INTERIORES,
  configInterior,
  interiorDesdePuerta,
  rolYAnimacionDeSitio,
  type InteriorId,
} from "../src/paddock/interiores";
import {
  crearRejillaDesdeNav,
  buscarCamino,
  esTransitable,
  celdaTransitableCercana,
  aMundo,
  type Triangulo2D,
} from "../src/paddock/navegacion";
import { construirPlanoRecinto } from "../src/paddock/mundo";

const ROOT = process.cwd();
const MANIFEST = JSON.parse(
  fs.readFileSync(path.join(ROOT, "public", "assets", "paddock", "manifest.json"), "utf8"),
);

/** Convierte una lista de rectángulos [x0, z0, x1, z1] (como el NAV de interiores.py) en triángulos 2D. */
function rectsATriangulos(rects: readonly [number, number, number, number][]): Triangulo2D[] {
  const out: Triangulo2D[] = [];
  for (const [x0, z0, x1, z1] of rects) {
    out.push([x0, z0, x1, z0, x1, z1]);
    out.push([x0, z0, x1, z1, x0, z1]);
  }
  return out;
}

/** Rectángulos reales del NAV de cada interior (mismos que scripts/blender/interiores.py). */
const NAV_RECTS: Record<InteriorId, [number, number, number, number][]> = {
  garaje: [[-9.6, -7.3, 9.6, 7.5], [-1.2, -7.6, 1.2, -7.3]],
  hospitality_baja: [
    [-8.8, -5.8, 3.5, 5.8],
    [3.5, -0.9, 8.8, 5.8],
    [3.7, -5.8, 7.4, -1.1],
    [6.0, -1.2, 7.4, -0.9],
  ],
  hospitality_terraza: [
    [-8.9, 0.4, 8.9, 5.8],
    [-8.9, -5.9, 8.9, -0.6],
    [-1.2, -0.6, 1.2, 0.4],
  ],
  oficina_tecnica: [
    [-6.8, -3.8, 6.8, 0.0],
    [-6.8, 0.0, 3.9, 3.8],
    [4.1, 0.0, 6.8, 1.2],
  ],
  sala_prensa: [
    [-7.8, -3.3, 7.8, 5.8],
    [-4.0, -5.8, 4.0, -3.3],
  ],
  direccion_carrera: [
    [-5.8, -0.5, 5.8, 4.8],
    [-5.8, -4.8, -2.4, -0.5],
    [2.4, -4.8, 5.8, -0.5],
  ],
};

describe("Bloque 4 · Interiores completos, navegación NAV y equipo2", () => {
  it("los 6 interiores existen en manifest.json como piezas definitivas con NAV y anclas coherentes", () => {
    for (const id of TODOS_LOS_INTERIORES) {
      const cfg = configInterior(id);
      const ent = MANIFEST.piezas[cfg.clave];
      assert.ok(ent, `Falta '${cfg.clave}' en manifest.json`);
      assert.equal(ent.tipo, "interior");
      assert.equal(ent.nav, true);
      assert.ok(!ent.provisional, `'${cfg.clave}' debería ser pieza definitiva (no provisional)`);

      // Todas las anclas USO_ del manifiesto deben estar mapeadas en data/interiores.json y USO_A_SALA
      const usosMan = (ent.anclas as string[]).filter((a) => a.startsWith("USO_"));
      for (const u of usosMan) {
        assert.ok(cfg.usos[u], `Falta mapear '${u}' en data/interiores.json para '${id}'`);
        assert.ok(USO_A_SALA[u], `Falta '${u}' en USO_A_SALA`);
        assert.equal(cfg.usos[u].sala, USO_A_SALA[u].sala);
        assert.equal(cfg.usos[u].seccion, USO_A_SALA[u].seccion);
      }

      // Todas las anclas PUERTA_ del manifiesto deben estar mapeadas en data/interiores.json
      const puertasMan = (ent.anclas as string[]).filter((a) => a.startsWith("PUERTA_"));
      for (const p of puertasMan) {
        assert.ok(cfg.puertas[p], `Falta mapear '${p}' en data/interiores.json para '${id}'`);
      }
    }
  });

  it("el grafo de puertas conecta el paddock con los 6 interiores y las dos plantas del hospitality", () => {
    assert.equal(interiorDesdePuerta("PUERTA_garaje"), "garaje");
    assert.equal(interiorDesdePuerta("PUERTA_hospitality_baja"), "hospitality_baja");
    assert.equal(interiorDesdePuerta("PUERTA_hospitality_terraza"), "hospitality_terraza");
    assert.equal(interiorDesdePuerta("PUERTA_oficina_tecnica"), "oficina_tecnica");
    assert.equal(interiorDesdePuerta("PUERTA_sala_prensa"), "sala_prensa");
    assert.equal(interiorDesdePuerta("PUERTA_direccion_carrera"), "direccion_carrera");
    assert.equal(interiorDesdePuerta("USO_tablon"), null);
    assert.equal(interiorDesdePuerta(undefined), null);

    // Hospitality planta baja <-> terraza
    assert.equal(configInterior("hospitality_baja").puertas.PUERTA_hospitality_terraza.destino, "hospitality_terraza");
    assert.equal(configInterior("hospitality_terraza").puertas.PUERTA_hospitality_baja.destino, "hospitality_baja");
    assert.equal(configInterior("hospitality_baja").puertas.PUERTA_paddock.destino, "paddock");
  });

  it("crearRejillaDesdeNav descuenta muebles fijos y mantiene caminos A* dentro de cada interior", () => {
    for (const id of TODOS_LOS_INTERIORES) {
      const cfg = configInterior(id);
      const inicio = { x: cfg.umbralEntrada[0], z: cfg.umbralEntrada[1] };
      const rejilla = crearRejillaDesdeNav(
        rectsATriangulos(NAV_RECTS[id]),
        0.5,
        cfg.obstaculos,
        0.2,
        [inicio],
      );

      assert.ok(esTransitable(rejilla, inicio.x, inicio.z), `El umbral de entrada de '${id}' debe ser transitable`);

      // Comprobar que el centro del primer mueble/coche está efectivamente bloqueado
      if (cfg.obstaculos.length > 0) {
        const [ox0, oz0, ox1, oz1] = cfg.obstaculos[0];
        assert.equal(
          esTransitable(rejilla, (ox0 + ox1) / 2, (oz0 + oz1) / 2),
          false,
          `El primer obstáculo de '${id}' debería quedar bloqueado en la rejilla`,
        );
      }

      // Comprobar que el centro despejado o el lado opuesto de la sala es alcanzable por A*
      const celCentro = celdaTransitableCercana(rejilla, 0, 0, 12);
      assert.ok(celCentro, `No hay celda transitable cerca del centro en '${id}'`);
      const camino = buscarCamino(rejilla, inicio, aMundo(rejilla, celCentro[0], celCentro[1]));
      assert.ok(camino.length > 0, `No hay camino A* desde la entrada al centro en '${id}'`);
    }
  });

  it("rolYAnimacionDeSitio asigna roles y animaciones coherentes a cada ancla SITIO_", () => {
    assert.equal(rolYAnimacionDeSitio("SITIO_mecanico_1", "garaje", 0).rol, "mecanico");
    assert.equal(rolYAnimacionDeSitio("SITIO_mecanico_1", "garaje", 0).animacion, "mecanico");
    assert.equal(rolYAnimacionDeSitio("SITIO_ingeniero_1", "garaje", 0).rol, "ingeniero");
    assert.equal(rolYAnimacionDeSitio("SITIO_director_tecnico_1", "oficina_tecnica", 0).rol, "ingeniero");
    assert.equal(rolYAnimacionDeSitio("SITIO_comisario_1", "direccion_carrera", 0).rol, "fia");
    assert.equal(rolYAnimacionDeSitio("SITIO_periodista_1", "sala_prensa", 0).rol, "periodista");
    assert.equal(rolYAnimacionDeSitio("SITIO_ponente_1", "sala_prensa", 1).rol, "piloto");
    assert.equal(rolYAnimacionDeSitio("SITIO_sentado_1", "hospitality_baja", 0).rol, "piloto");
  });

  it("mundo.ts deja color2 sin definir cuando el equipo no tiene segundo color (para usar equipo2())", () => {
    const plano = construirPlanoRecinto(
      [
        { id: "ferrari", nombre: "Ferrari", color: "#e3261c" },
        { id: "mercedes", nombre: "Mercedes", color: "#00d7b6", color2: "#16181c" },
      ],
      "ferrari",
    );
    const garFer = plano.colocaciones.find((c) => c.id === "garaje_ferrari");
    const garMer = plano.colocaciones.find((c) => c.id === "garaje_mercedes");
    assert.ok(garFer && garMer);
    assert.equal(garFer.color2, undefined);
    assert.equal(garMer.color2, "#16181c");
  });
});
