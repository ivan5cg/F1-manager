import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { construirPlanoRecinto } from "../src/paddock/mundo";
import { PlanificadorAgenda, type MomentoFinDeSemana } from "../src/paddock/agenda";
import type { RolPersonaje } from "../src/paddock/personajes";

const EQUIPOS_DEMO = [
  { id: "mercedes", nombre: "Mercedes", color: "#00d7b6" },
  { id: "ferrari", nombre: "Ferrari", color: "#e3261c" },
  { id: "redbull", nombre: "Red Bull", color: "#2246a8" },
  { id: "mclaren", nombre: "McLaren", color: "#ff8000" },
  { id: "astonmartin", nombre: "Aston Martin", color: "#006f62" },
  { id: "alpine", nombre: "Alpine", color: "#0090ff" },
];

const PLANO = construirPlanoRecinto(EQUIPOS_DEMO, "ferrari");

const NPCS_DEMO: { id: number; rol: RolPersonaje; equipoId?: string }[] = [
  { id: 1, rol: "piloto", equipoId: "ferrari" },
  { id: 2, rol: "piloto", equipoId: "mercedes" },
  { id: 3, rol: "mecanico", equipoId: "ferrari" },
  { id: 4, rol: "ingeniero", equipoId: "ferrari" },
  { id: 5, rol: "periodista" },
  { id: 6, rol: "fotografo" },
  { id: 7, rol: "jefe", equipoId: "mercedes" },
  { id: 8, rol: "vip", equipoId: "ferrari" },
  { id: 9, rol: "comisario" },
  { id: 10, rol: "jefe", equipoId: "redbull" },
  { id: 11, rol: "vip", equipoId: "mclaren" },
  { id: 12, rol: "periodista" },
];

describe("Bloque 6 · Vida del paddock (rutinas por momento, lluvia, corrillos y saludos)", () => {
  it("es determinista: misma semilla y momento producen los mismos corrillos y destinos", () => {
    const momentos: MomentoFinDeSemana[] = ["jueves", "antes_libres", "despues_libres", "antes_clasi", "despues_carrera"];
    for (const momento of momentos) {
      const a = new PlanificadorAgenda({ momento, semilla: 42, lluvia: false, equipoGanador: "ferrari", plano: PLANO });
      const b = new PlanificadorAgenda({ momento, semilla: 42, lluvia: false, equipoGanador: "ferrari", plano: PLANO });
      assert.deepStrictEqual(a.prepararCorrillos(NPCS_DEMO), b.prepararCorrillos(NPCS_DEMO));
      for (const npc of NPCS_DEMO) {
        assert.deepStrictEqual(
          a.siguienteDestino(npc.id, npc.rol, npc.equipoId),
          b.siguienteDestino(npc.id, npc.rol, npc.equipoId),
        );
      }
    }
  });

  it("antes de una sesión los pilotos van a su propio garaje", () => {
    for (const momento of ["antes_libres", "antes_clasi", "antes_carrera"] as MomentoFinDeSemana[]) {
      const ag = new PlanificadorAgenda({ momento, semilla: 100, lluvia: false, plano: PLANO });
      ag.prepararCorrillos(NPCS_DEMO);
      const destFerrari = ag.siguienteDestino(1, "piloto", "ferrari");
      const destMercedes = ag.siguienteDestino(2, "piloto", "mercedes");
      assert.equal(destFerrari.zona, "garaje_ferrari");
      assert.equal(destMercedes.zona, "garaje_mercedes");
      const garajeF = ag.zonas.garajePorEquipo.get("ferrari")!;
      assert.ok(Math.hypot(destFerrari.pos.x - garajeF.x, destFerrari.pos.z - garajeF.z) <= 2.0);
    }
  });

  it("después de la carrera la prensa rodea al ganador y su equipo celebra en el hospitality", () => {
    const ag = new PlanificadorAgenda({
      momento: "despues_carrera",
      semilla: 55,
      lluvia: false,
      equipoGanador: "ferrari",
      plano: PLANO,
    });
    ag.prepararCorrillos(NPCS_DEMO);

    const prensa = ag.siguienteDestino(5, "periodista");
    const foto = ag.siguienteDestino(6, "fotografo");
    assert.equal(prensa.zona, "prensa_ganador");
    assert.equal(foto.zona, "prensa_ganador");
    assert.ok(prensa.mirarA, "La prensa debe mirar hacia la posición del ganador");

    const pilotoGanador = ag.siguienteDestino(1, "piloto", "ferrari");
    const vipGanador = ag.siguienteDestino(8, "vip", "ferrari");
    assert.equal(pilotoGanador.zona, "celebracion_hospitality");
    assert.equal(pilotoGanador.animacion, "celebrar");
    assert.equal(vipGanador.zona, "celebracion_hospitality");
    assert.equal(vipGanador.animacion, "celebrar");
  });

  it("cuando llueve aparecen paraguas, la gente se refugia bajo los toldos y no hay corrillos al descubierto", () => {
    const ag = new PlanificadorAgenda({
      momento: "jueves",
      semilla: 77,
      lluvia: true,
      plano: PLANO,
    });
    const corrillos = ag.prepararCorrillos(NPCS_DEMO);
    assert.equal(corrillos.length, 0, "Con lluvia no debería formar corrillos al descubierto");

    const destJefe = ag.siguienteDestino(7, "jefe", "mercedes");
    const destPer = ag.siguienteDestino(5, "periodista");
    assert.equal(destJefe.llevaParaguas, true);
    assert.equal(destJefe.zona, "refugio_toldo");
    assert.equal(destPer.llevaParaguas, true);
    assert.equal(destPer.zona, "refugio_toldo");
  });

  it("en seco forma corrillos de 2 o 3 personas en la plaza mirando al centro", () => {
    const ag = new PlanificadorAgenda({
      momento: "jueves",
      semilla: 123,
      lluvia: false,
      plano: PLANO,
    });
    const corrillos = ag.prepararCorrillos(NPCS_DEMO);
    assert.ok(corrillos.length >= 1, "Debería formar al menos un corrillo en la plaza");
    for (const c of corrillos) {
      assert.ok(c.miembros.length === 2 || c.miembros.length === 3, `Tamaño de corrillo inesperado: ${c.miembros.length}`);
      for (const m of c.miembros) {
        assert.deepStrictEqual(m.mirarA, c.centro);
      }
    }
  });

  it("detectarSaludos para a dos NPCs que se cruzan y respeta enfriamiento para no atascarse", () => {
    const ag = new PlanificadorAgenda({ momento: "jueves", semilla: 9, lluvia: false, plano: PLANO });
    const npcs = [
      { id: 1, rol: "piloto" as RolPersonaje, pos: { x: 0, z: 0 }, estado: "ir_a" as const, enCamino: true, enSaludo: false },
      { id: 2, rol: "jefe" as RolPersonaje, pos: { x: 1.1, z: 0.2 }, estado: "ir_a" as const, enCamino: true, enSaludo: false },
      { id: 3, rol: "vip" as RolPersonaje, pos: { x: 20, z: 20 }, estado: "ir_a" as const, enCamino: true, enSaludo: false },
    ];
    const p1 = ag.detectarSaludos(npcs, 10);
    assert.equal(p1.length, 1);
    assert.equal(p1[0].a, 1);
    assert.equal(p1[0].b, 2);

    // En el siguiente segundo no vuelven a saludarse por enfriamiento
    const p2 = ag.detectarSaludos(npcs, 12);
    assert.equal(p2.length, 0);

    // Pasado el enfriamiento pueden volver a saludarse
    const p3 = ag.detectarSaludos(npcs, 35);
    assert.equal(p3.length, 1);
  });
});
