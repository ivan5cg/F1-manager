import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  IDS_EQUIPACIONES_REALES,
  PATRON_ID,
  PRENDA_ID,
  equipacionDe,
  etiquetaCinturon,
  idEquipoDe,
  luminanciaHex,
  tintaSobre,
} from "../src/paddock/equipaciones";
import { trajeParaRolV2 } from "../src/paddock/personajesV2";
import { TODOS_LOS_ROLES } from "../src/paddock/personajes";

const HEX = /^#[0-9a-f]{6}$/i;
/** Marcas reales con derechos que nunca deben aparecer en monos ni ropa de equipo. */
const MARCAS_PROHIBIDAS = [
  "FORMULA 1",
  "PETRONAS",
  "ORACLE",
  "ARAMCO",
  "PIRELLI",
  "SPARCO",
  "ALPINESTARS",
  "PUMA",
  "CASTORE",
  "ADIDAS",
  "SHELL",
  "MARLBORO",
  "BWT",
  "HP",
  "SANTANDER",
  "ROLEX",
];

describe("Equipaciones realistas de equipos y monos de piloto (sin derechos ©)", () => {
  it("cubre los 11 equipos reales de 2026/2027 con paletas válidas, cortes y 6 patrocinadores ficticios cada uno", () => {
    const equipos27 = JSON.parse(fs.readFileSync(path.resolve("data/equipos-2027.json"), "utf8")).equipos as {
      id: string;
      nombre: string;
      color: string;
    }[];
    assert.equal(IDS_EQUIPACIONES_REALES.length, 11);

    const patronesUsados = new Set<string>();
    for (const t of equipos27) {
      assert.equal(idEquipoDe(t.id), t.id, `Falta equipación para ${t.id}`);
      const eq = equipacionDe(t.id, t.color, undefined, t.nombre);
      assert.equal(eq.id, t.id);
      assert.equal(eq.marcas.length, 6);
      assert.ok(eq.proveedor.length >= 4);
      assert.ok(eq.mono.patron in PATRON_ID);
      assert.ok(eq.ropa.patron in PATRON_ID);
      assert.ok(["editorial", "geometrica", "escuderia", "tecnica"].includes(eq.tipografia), `Tipografía inválida en ${t.id}`);
      patronesUsados.add(eq.mono.patron);

      for (const hex of [
        eq.mono.base, eq.mono.panel, eq.mono.acento, eq.mono.cuello, eq.mono.cinturon, eq.mono.puno, eq.mono.bota, eq.mono.botaAcento,
        eq.ropa.base, eq.ropa.panel, eq.ropa.acento, eq.ropa.camisa, eq.ropa.pantalon, eq.ropa.gorra, eq.ropa.gorraAcento,
      ]) {
        assert.match(hex, HEX, `Color inválido en ${t.id}: ${hex}`);
      }
      for (const marca of [...eq.marcas, eq.proveedor]) {
        assert.ok(marca.trim().length >= 3);
        for (const prohibida of MARCAS_PROHIBIDAS) {
          assert.notEqual(marca.toUpperCase(), prohibida, `Marca protegida en ${t.id}: ${marca}`);
        }
      }
    }
    assert.equal(patronesUsados.size, Object.keys(PATRON_ID).length, "Todos los cortes de mono deben estar representados");
  });

  it("no incluye textos con derechos registrados en marcasV2.ts ni equipaciones.ts", () => {
    for (const rel of ["src/paddock/marcasV2.ts", "src/paddock/equipaciones.ts"]) {
      const src = fs.readFileSync(path.resolve(rel), "utf8").toUpperCase();
      assert.ok(!src.includes("F O R M U L A"), `${rel} no debe incluir FORMULA 1`);
      assert.ok(!src.includes("FORMULA 1"), `${rel} no debe incluir FORMULA 1`);
    }
  });

  it("deriva equipaciones coherentes y deterministas para equipos propios creados por el jugador", () => {
    const a = equipacionDe("propio", "#1f7a8c", "#f2c14e", "Escudería Norte");
    const b = equipacionDe("propio", "#1f7a8c", "#f2c14e", "Escudería Norte");
    assert.deepEqual(a, b);
    assert.equal(a.emblema, "propio");
    assert.equal(a.marcas.length, 6);
    assert.match(a.mono.base, HEX);
    assert.match(a.ropa.base, HEX);

    // Con colores principal y secundario idénticos, garantiza contraste automático
    const mismo = equipacionDe("propio", "#f5f5f5", "#f5f5f5", "Blanco Total");
    assert.notEqual(mismo.mono.base.toLowerCase(), mismo.mono.panel.toLowerCase());
    assert.equal(tintaSobre("#f5f5f5"), "#12161e");
    assert.equal(tintaSobre("#10141c"), "#f7f9fc");
    assert.ok(luminanciaHex("#ffffff") > luminanciaHex("#111111"));
  });

  it("extrae el apellido limpio para el bordado del cinturón del piloto", () => {
    assert.equal(etiquetaCinturon("Fernando Alonso"), "ALONSO");
    assert.equal(etiquetaCinturon("Nico Hülkenberg"), "HULKENBERG");
    assert.equal(etiquetaCinturon("Sergio Pérez"), "PEREZ");
    assert.equal(etiquetaCinturon("Rafael Câmara"), "CAMARA");
    assert.equal(etiquetaCinturon(""), "");
  });

  it("asigna la prenda v2 adecuada a cada rol, estilo de jefe y clima del paddock", () => {
    assert.equal(trajeParaRolV2("piloto", "hombre").prendaV2, "mono");
    assert.equal(trajeParaRolV2("jefe", "hombre", "camisa").prendaV2, "camisa");
    assert.equal(trajeParaRolV2("jefe", "hombre", "chaleco").prendaV2, "chaleco");
    assert.equal(trajeParaRolV2("jefe", "hombre", "chaqueta").prendaV2, "chaqueta");
    assert.equal(trajeParaRolV2("jefe", "hombre", "polo").prendaV2, "polo");
    assert.equal(trajeParaRolV2("jefe", "hombre", "polo", "chaqueta").prendaV2, "chaqueta");
    assert.equal(trajeParaRolV2("ingeniero", "hombre").prendaV2, "polo");
    assert.equal(trajeParaRolV2("ingeniero", "hombre", undefined, "chaqueta").prendaV2, "chaqueta");
    assert.equal(trajeParaRolV2("mecanico", "hombre").prendaV2, "mecanico");
    assert.equal(trajeParaRolV2("periodista", "hombre").prendaV2, "civil");
    assert.equal(trajeParaRolV2("vip", "mujer").prendaV2, "civil");

    for (const rol of TODOS_LOS_ROLES) {
      for (const sexo of ["hombre", "mujer"] as const) {
        const cfg = trajeParaRolV2(rol, sexo);
        assert.ok(cfg.prendaV2 in PRENDA_ID, `Prenda inválida para ${rol}/${sexo}`);
      }
    }
  });
});
