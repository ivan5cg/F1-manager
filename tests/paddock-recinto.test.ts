import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import paddockJson from "../data/paddock.json";
import { construirPlanoRecinto, bloquearRecintoEnRejilla } from "../src/paddock/mundo";
import { crearRejilla, esTransitable, buscarCamino } from "../src/paddock/navegacion";
import type { SalaId } from "../src/ui/salas/comun";

const ROOT = process.cwd();

const EQUIPOS_DEMO = [
  { id: "mercedes", nombre: "Mercedes", color: "#00d7b6" },
  { id: "ferrari", nombre: "Ferrari", color: "#e3261c" },
  { id: "redbull", nombre: "Red Bull", color: "#2246a8" },
  { id: "mclaren", nombre: "McLaren", color: "#ff8000" },
  { id: "astonmartin", nombre: "Aston Martin", color: "#006f62" },
  { id: "alpine", nombre: "Alpine", color: "#0090ff" },
  { id: "williams", nombre: "Williams", color: "#005aff" },
  { id: "haas", nombre: "Haas", color: "#b6babd" },
  { id: "audi", nombre: "Audi", color: "#c4c8cc" },
  { id: "racingbulls", nombre: "Racing Bulls", color: "#4a6cd4" },
  { id: "cadillac", nombre: "Cadillac", color: "#d4af37" },
];

describe("Bloque 3 · Recinto del paddock, instancing y puertas a las salas", () => {
  it("todas las claves de piezas de data/paddock.json existen en public/assets/paddock/manifest.json", () => {
    const man = JSON.parse(
      fs.readFileSync(path.join(ROOT, "public", "assets", "paddock", "manifest.json"), "utf8"),
    );
    const claves = new Set<string>([
      paddockJson.garajes.extremoIzq,
      paddockJson.garajes.modulo,
      paddockJson.garajes.extremoDer,
      paddockJson.camionPlantilla.clave,
      ...paddockJson.hospitalities.map((h) => h.clave),
      ...paddockJson.edificios.map((e) => e.clave),
      ...paddockJson.mobiliario.map((m) => m.clave),
    ]);
    for (const c of claves) {
      assert.ok(man.piezas[c], `La pieza '${c}' de data/paddock.json no está en manifest.json`);
    }
  });

  it("pone tu garaje en el centro y los rivales a los lados en orden de constructores", () => {
    const orden = ["mclaren", "ferrari", "redbull", "mercedes", "williams", "alpine", "astonmartin", "haas", "audi", "racingbulls", "cadillac"];
    const plano = construirPlanoRecinto(EQUIPOS_DEMO, "williams", orden);

    const garajes = plano.colocaciones.filter((c) => c.esGaraje);
    assert.equal(garajes.length, 11);
    assert.deepEqual(
      garajes.map((g) => g.equipoId),
      ["cadillac", "audi", "astonmartin", "mercedes", "ferrari", "williams", "mclaren", "redbull", "alpine", "haas", "racingbulls"],
    );
    assert.equal(garajes[5].esJugador, true);
    assert.equal(garajes[5].sala, "garaje");

    // Los garajes rivales no abren la sala garaje del jugador
    const garajeRival = plano.puertas.find((p) => p.id === "garaje_ferrari");
    assert.ok(garajeRival);
    assert.equal(garajeRival.esRival, true);
    assert.equal(garajeRival.sala, undefined);
  });

  it("expone puertas interactivas para las 7 salas del bloque 0 incluso si el jugador va último", () => {
    const plano = construirPlanoRecinto(EQUIPOS_DEMO, "cadillac");
    const salasCubiertas = new Set(plano.puertas.map((p) => p.sala).filter(Boolean));
    const esperadas: SalaId[] = ["garaje", "oficina", "hospitality", "prensa", "tablon", "direccion", "salida"];
    for (const s of esperadas) {
      assert.ok(salasCubiertas.has(s), `Falta una puerta para la sala '${s}'`);
    }
  });

  it("los umbrales de todas las puertas de sala son transitables y alcanzables por A* desde el inicio del avatar", () => {
    const plano = construirPlanoRecinto(EQUIPOS_DEMO, "ferrari");
    const rejilla = crearRejilla(plano.ancho, plano.fondo, 1);
    bloquearRecintoEnRejilla(rejilla, plano);

    assert.ok(esTransitable(rejilla, plano.avatarInicio.x, plano.avatarInicio.z), "El punto inicial del avatar está bloqueado");
    for (const puerta of plano.puertas) {
      if (!puerta.sala) continue;
      const camino = buscarCamino(rejilla, plano.avatarInicio, puerta.umbral);
      assert.ok(camino.length > 0, `No hay camino A* desde el inicio hasta la puerta '${puerta.id}' (${puerta.umbral.x}, ${puerta.umbral.z})`);
    }
  });

  it("J4 · lo importante queda cerca de la plaza: garaje, hospitality, oficina técnica, prensa y dirección", () => {
    for (const jugador of ["mclaren", "cadillac", "williams"]) {
      const plano = construirPlanoRecinto(EQUIPOS_DEMO, jugador);
      const rejilla = crearRejilla(plano.ancho, plano.fondo, 1);
      bloquearRecintoEnRejilla(rejilla, plano);
      const plaza = { x: 0, z: -2 };
      for (const sala of ["garaje", "hospitality", "oficina", "prensa", "direccion"] as SalaId[]) {
        const puerta = plano.puertas.find((p) => p.sala === sala);
        assert.ok(puerta, `Falta la puerta de '${sala}'`);
        const camino = buscarCamino(rejilla, plaza, puerta.umbral);
        assert.ok(camino.length > 0, `Sin camino a '${sala}'`);
        let largo = 0;
        let prev = plaza;
        for (const q of camino) {
          largo += Math.hypot(q.x - prev.x, q.z - prev.z);
          prev = q;
        }
        // R1: al garaje se entra por el pit lane, cruzando el pasillo que hay junto a él (algo más lejos)
        const maximo = sala === "garaje" ? 55 : 45;
        assert.ok(largo <= maximo, `'${sala}' queda a ${largo.toFixed(1)} m de la plaza con ${jugador} (máximo ${maximo})`);
      }
      // Tu hospitality es la del hueco central y tu camión está a su lado
      const hosp = plano.colocaciones.find((c) => c.esJugador && c.sala === "hospitality");
      assert.equal(hosp?.x, 0);
      const camion = plano.colocaciones.find((c) => c.esJugador && c.sala === "oficina");
      assert.ok(camion && Math.abs(camion.x - hosp!.x) < 25 && Math.abs(camion.z - hosp!.z) < 2);
    }
  });

  it("agrupa las piezas repetidas para instancing (garajes, camiones, bancos, farolas, maceteros, banderolas)", () => {
    const plano = construirPlanoRecinto(EQUIPOS_DEMO, "ferrari");
    const conteo = new Map<string, number>();
    for (const c of plano.colocaciones) {
      conteo.set(c.clave, (conteo.get(c.clave) ?? 0) + 1);
    }
    const clavesInstanciadas = [...conteo.entries()].filter(([, n]) => n >= 2).map(([k]) => k);
    for (const k of ["exterior/garaje_modulo", "exterior/camion_equipo", "exterior/banco", "exterior/farola", "exterior/macetero", "exterior/banderola"]) {
      assert.ok(clavesInstanciadas.includes(k), `Se esperaba instanciar '${k}'`);
    }
  });
});
