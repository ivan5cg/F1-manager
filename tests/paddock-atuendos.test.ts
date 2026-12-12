// Tests de P4 de PLAN-PERSONAJES.md: ropa por oficio con las piezas modulares de Quaternius (ropa.json).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PARTES_ROPA, atuendoDelDia, prendaExterior, atuendoPara, coloresPaleta, type CasillaPaleta } from "../src/paddock/atuendos";
import { TODOS_LOS_ROLES, type GeneroPersonaje } from "../src/paddock/personajes";

interface RopaJson {
  anchoPaleta: number;
  hombre: { paleta: CasillaPaleta[]; piezas: { nombre: string; parte: string; colores: string[] }[] };
  mujer: RopaJson["hombre"];
}
const ropa: RopaJson = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "public/assets/paddock/personajes/ropa.json"), "utf-8"),
);
const SEXOS: GeneroPersonaje[] = ["hombre", "mujer"];
const CON_CASCO = /^(Worker|Swat|Farmer|Punk)_Head$/;

describe("ropa por oficio (atuendos.ts)", () => {
  it("cada rol y sexo usa piezas que existen, en orden cabeza-torso-piernas-pies y sin casco", () => {
    for (const rol of TODOS_LOS_ROLES)
      for (const genero of SEXOS)
        for (let semilla = 0; semilla < 25; semilla++) {
          const a = atuendoPara({ rol, genero, color: "#e3261c", color2: "#ffffff", semilla });
          assert.equal(a.sexo, genero);
          const piezas = new Map(ropa[genero].piezas.map((p) => [p.nombre, p]));
          a.piezas.forEach((nombre, i) => {
            const p = piezas.get(nombre);
            assert.ok(p, `${rol}/${genero}: no existe la pieza ${nombre}`);
            assert.equal(p.parte, PARTES_ROPA[i], `${rol}/${genero}: ${nombre} no es ${PARTES_ROPA[i]}`);
          });
          assert.ok(!CON_CASCO.test(a.piezas[0]), `${rol}/${genero}: cabeza con casco o gorro (${a.piezas[0]})`);
        }
  });

  it("cada color de prenda apunta a un material que esa prenda tiene (sin erratas)", () => {
    for (const rol of TODOS_LOS_ROLES)
      for (const genero of SEXOS)
        for (let semilla = 0; semilla < 25; semilla++) {
          const a = atuendoPara({ rol, genero, color: "#e3261c", color2: "#ffffff", semilla, ropaJefe: (["chaqueta", "polo", "chaleco", "camisa"] as const)[semilla % 4] });
          const piezas = new Map(ropa[genero].piezas.map((p) => [p.nombre, p]));
          for (const [clave, color] of Object.entries(a.colores)) {
            assert.match(color, /^#[0-9a-f]{6}$/i, `${rol}: color no válido ${clave}=${color}`);
            const [parte, material] = clave.includes(":") ? clave.split(":") : [null, clave];
            if (!parte || parte === "Head") continue; // piel, cejas y pelo son genéricos
            const pieza = piezas.get(a.piezas[PARTES_ROPA.indexOf(parte as never)])!;
            assert.ok(pieza.colores.includes(material), `${rol}/${genero}: ${pieza.nombre} no tiene ${material}`);
          }
        }
  });

  it("es determinista y varía con la semilla", () => {
    const o = { rol: "periodista" as const, color: "#00a19c", semilla: 7 };
    assert.deepEqual(atuendoPara(o), atuendoPara(o));
    const distintos = new Set(
      Array.from({ length: 30 }, (_, i) => JSON.stringify(atuendoPara({ ...o, genero: "hombre", semilla: i }))),
    );
    assert.ok(distintos.size > 15, `poca variedad en periodistas: ${distintos.size}`);
  });

  it("los dos esqueletos traen los 13 clips del juego (P5)", () => {
    const juego = ["parado", "andar", "andar_formal", "trotar", "hablar", "sentado", "sentado_hablar", "sentarse",
      "levantarse", "mecanico", "agachado", "interactuar", "celebrar"];
    for (const genero of SEXOS) {
      const clips = (ropa[genero] as unknown as { clips: string[] }).clips;
      assert.deepEqual([...clips].sort(), [...juego].sort(), `${genero}: clips ${clips}`);
    }
  });

  it("el piloto viste el color de su equipo y la paleta sale completa", () => {
    for (const genero of SEXOS) {
      const a = atuendoPara({ rol: "piloto", genero, color: "#00a19c", color2: "#ffffff", semilla: 1 });
      const cols = coloresPaleta(ropa[genero].paleta, a);
      assert.equal(cols.length, ropa[genero].paleta.length);
      assert.ok(ropa[genero].paleta.length <= ropa.anchoPaleta);
      const delTorso = ropa[genero].paleta.map((c, i) => (c.pieza === a.piezas[1] ? cols[i] : null)).filter(Boolean);
      assert.ok(delTorso.includes("#00a19c"), `${genero}: el mono no lleva el color del equipo`);
    }
  });

  it("el aficionado lleva la camiseta del color de su equipo", () => {
    for (const genero of SEXOS) {
      for (let semilla = 0; semilla < 6; semilla++) {
        const a = atuendoPara({ rol: "aficionado", genero, color: "#ff8000", color2: "#1e3a5f", semilla });
        const cols = coloresPaleta(ropa[genero].paleta, a);
        const delTorso = ropa[genero].paleta.map((c, i) => (c.pieza === a.piezas[1] ? cols[i] : null)).filter(Boolean);
        assert.ok(delTorso.includes("#ff8000"), `${genero}/${semilla}: la camiseta no lleva el color del equipo`);
      }
    }
  });
});

describe("Uniformes del paddock según el tiempo", () => {
  it("prioriza lluvia, considera viento y resuelve los límites térmicos", () => {
    const elegir = (aire: number, vientoKmh = 3, llueve = false) => prendaExterior({ aire, vientoKmh, llueve });
    assert.equal(elegir(22), "camiseta");
    assert.equal(elegir(21.9), "sudadera");
    assert.equal(elegir(14), "sudadera");
    assert.equal(elegir(13.9), "chaqueta");
    assert.equal(elegir(17, 40), "chaqueta");
    assert.equal(elegir(32, 0, true), "chaqueta");
    assert.equal(elegir(NaN), "sudadera");
  });

  it("conserva la identidad y solo usa materiales y piezas del GLB de cada sexo", () => {
    for (const rol of TODOS_LOS_ROLES) for (const genero of SEXOS) {
      const o = { rol, genero, color: "#0f654a", color2: "#ffe813", semilla: 27 };
      const base = atuendoPara(o);
      assert.deepEqual(atuendoDelDia(o), base);
      for (const prenda of ["camiseta", "sudadera", "chaqueta"] as const) {
        const a = atuendoDelDia(o, prenda);
        if (!["jefe", "ingeniero", "piloto", "mecanico"].includes(rol)) {
          assert.deepEqual(a, base);
          continue;
        }
        assert.equal(a.piezas[0], base.piezas[0]);
        assert.equal(a.colores.Skin, base.colores.Skin);
        assert.deepEqual(a.piezas.slice(2), base.piezas.slice(2));
        const cuerpo = ropa[genero].piezas.find(p => p.nombre === a.piezas[1]);
        assert.ok(cuerpo);
        const torso = Object.entries(a.colores).filter(([k]) => k.startsWith("Body:"));
        assert.ok(torso.some(([, color]) => color === o.color));
        for (const [k] of torso) assert.ok(cuerpo.colores.includes(k.slice(5)), k);
      }
    }
  });
});
