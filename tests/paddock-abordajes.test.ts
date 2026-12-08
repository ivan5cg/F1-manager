import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ABORDAJE,
  abordajeActivo,
  abordarYa,
  ahoraNo,
  crearDirector,
  faseDe,
  huecoEntreAbordajes,
  marcarAtendido,
  pasoDirector,
  pendientes,
  type DirectorAbordajes,
  type EventoAbordaje,
} from "../src/paddock/abordajes";

/** Avanza el director `seg` segundos en pasos de 0,25 s con una distancia fija para todos. */
function avanzar(dir: DirectorAbordajes, seg: number, dist: number | null, pausado = false): EventoAbordaje[] {
  const ev: EventoAbordaje[] = [];
  for (let t = 0; t < seg - 1e-9; t += 0.25) ev.push(...pasoDirector(dir, 0.25, { distancia: () => dist, pausado }));
  return ev;
}

describe("Paddock · J1 · abordajes", () => {
  it("el primero sale tras la espera inicial y solo hay uno en marcha", () => {
    const dir = crearDirector(["a", "b"], 7);
    assert.deepEqual(avanzar(dir, ABORDAJE.esperaPrimero - 0.5, 50), []);
    const ev = avanzar(dir, 1, 50);
    assert.deepEqual(ev, [{ tipo: "sale", id: "a" }]);
    assert.equal(abordajeActivo(dir), "a");
    assert.equal(faseDe(dir, "b"), "cola");
    avanzar(dir, 60, 50);
    assert.equal(faseDe(dir, "b"), "cola", "mientras «a» te busca, «b» espera");
  });

  it("te llama a 8 m, te para a 2 m y espera tu respuesta", () => {
    const dir = crearDirector(["a"], 1);
    avanzar(dir, 4, 30);
    assert.deepEqual(avanzar(dir, 0.25, 7), [{ tipo: "llama", id: "a" }]);
    assert.deepEqual(avanzar(dir, 0.25, 2), [{ tipo: "aborda", id: "a" }]);
    assert.deepEqual(avanzar(dir, 100, 2), [], "con el diálogo abierto no pasa nada");
    marcarAtendido(dir, "a");
    assert.equal(faseDe(dir, "a"), "atendido");
    assert.equal(pendientes(dir), 0);
  });

  it("si te alejas después de que te llame, se pierde a los 10 s", () => {
    const dir = crearDirector(["a"], 1);
    avanzar(dir, 4, 30);
    avanzar(dir, 0.25, 7);
    const ev = avanzar(dir, ABORDAJE.tInsistir + 0.5, 20);
    assert.deepEqual(ev, [{ tipo: "perdido", id: "a" }]);
    assert.equal(faseDe(dir, "a"), "perdido");
  });

  it("«Ahora no» le hace insistir; la segunda vez se va", () => {
    const dir = crearDirector(["a"], 1);
    avanzar(dir, 4, 30);
    avanzar(dir, 0.5, 2);
    assert.equal(faseDe(dir, "a"), "aborda");
    assert.equal(ahoraNo(dir, "a"), false);
    assert.equal(faseDe(dir, "a"), "insiste");
    // Sigue cerca: a los 10 s vuelve a pararte.
    const ev = avanzar(dir, ABORDAJE.tInsistir + 0.25, 3);
    assert.deepEqual(ev, [{ tipo: "aborda", id: "a" }]);
    assert.equal(ahoraNo(dir, "a"), true, "segundo «Ahora no»: se va");
    assert.equal(faseDe(dir, "a"), "perdido");
  });

  it("si insiste y te has ido lejos, se pierde", () => {
    const dir = crearDirector(["a"], 1);
    avanzar(dir, 4, 30);
    avanzar(dir, 0.5, 2);
    ahoraNo(dir, "a");
    assert.deepEqual(avanzar(dir, ABORDAJE.tInsistir + 0.25, 15), [{ tipo: "perdido", id: "a" }]);
  });

  it("en pausa (menú abierto, interior) no avanza nada", () => {
    const dir = crearDirector(["a"], 1);
    assert.deepEqual(avanzar(dir, 120, 1, true), []);
    assert.equal(faseDe(dir, "a"), "cola");
  });

  it("tras uno, el siguiente sale después del hueco determinista", () => {
    const dir = crearDirector(["a", "b"], 42);
    avanzar(dir, 4, 2);
    marcarAtendido(dir, "a");
    const hueco = huecoEntreAbordajes(42, 0);
    assert.ok(hueco >= ABORDAJE.huecoMin && hueco <= ABORDAJE.huecoMax);
    assert.equal(hueco, huecoEntreAbordajes(42, 0), "misma semilla, mismo hueco");
    assert.deepEqual(avanzar(dir, hueco - 0.5, 50), []);
    assert.deepEqual(avanzar(dir, 1, 50), [{ tipo: "sale", id: "b" }]);
  });

  it("abrirlo a mano adelanta a uno de la cola y devuelve el activo a la cola", () => {
    const dir = crearDirector(["a", "b"], 3);
    avanzar(dir, 4, 30);
    assert.equal(abordajeActivo(dir), "a");
    assert.equal(abordarYa(dir, "b"), true);
    assert.equal(faseDe(dir, "b"), "aborda");
    assert.equal(faseDe(dir, "a"), "cola");
    marcarAtendido(dir, "b");
    assert.equal(abordarYa(dir, "b"), false, "uno atendido no se vuelve a abrir");
  });
});
