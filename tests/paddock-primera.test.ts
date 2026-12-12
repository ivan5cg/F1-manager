import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ANGULO_MIRADA,
  OJOS_ALTURA,
  PITCH_MAX,
  PITCH_MIN,
  adelanteDe,
  calcularCamaraPrimeraPersona,
  calcularDireccionMundo,
  calcularEncuadreEncuentro,
  elegirObjetivoMirada,
  fovEncuentro,
  yawDeAzimut,
} from "../src/paddock/modoApie";

const cerca = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) < eps;

describe("Paddock · J2 · primera persona", () => {
  it("el joystick hacia delante mueve hacia donde mira la cámara", () => {
    for (const az of [0, 0.7, Math.PI, -2.1]) {
      const f = adelanteDe(az);
      const d = calcularDireccionMundo({ x: 0, y: 1, magnitud: 1 }, az);
      assert.ok(cerca(d.vx, f.x) && cerca(d.vz, f.z), `azimut ${az}`);
    }
  });

  it("el cuerpo mira hacia donde mira la cámara", () => {
    for (const az of [0, 1.2, Math.PI, -0.4]) {
      const yaw = yawDeAzimut(az);
      const f = adelanteDe(az);
      assert.ok(cerca(Math.sin(yaw), f.x) && cerca(Math.cos(yaw), f.z));
    }
  });

  it("los ojos van a su altura, algo por delante del cuerpo, y el cabeceo tiene límites", () => {
    const av = { x: 3, z: -2 };
    const c = calcularCamaraPrimeraPersona(av, 0, 0);
    assert.equal(c.pos[1], OJOS_ALTURA);
    assert.ok(c.pos[2] < av.z, "con azimut 0 se mira hacia -Z: los ojos quedan por delante");
    assert.ok(cerca(c.mira[1], OJOS_ALTURA), "sin cabeceo, mira a la altura de los ojos");
    const abajo = calcularCamaraPrimeraPersona(av, 0, -5);
    const arriba = calcularCamaraPrimeraPersona(av, 0, 5);
    assert.ok(cerca(abajo.mira[1], OJOS_ALTURA + Math.sin(PITCH_MIN) * 4));
    assert.ok(cerca(arriba.mira[1], OJOS_ALTURA + Math.sin(PITCH_MAX) * 4));
  });

  it("elige lo que tienes delante, no lo que tienes al lado o detrás", () => {
    const origen = { x: 0, z: 0 };
    const adelante = adelanteDe(0); // hacia -Z
    const cands = [
      { pos: { x: 0, z: 3 }, alcance: 4 }, // detrás
      { pos: { x: 3, z: 0 }, alcance: 4 }, // al lado
      { pos: { x: 0.3, z: -3 }, alcance: 4 }, // delante
    ];
    assert.equal(elegirObjetivoMirada(cands, origen, adelante), 2);
    // En tercera persona (sin dirección) gana el más cercano, esté donde esté.
    const cands2 = [{ pos: { x: 0, z: 1.5 }, alcance: 4 }, { pos: { x: 0, z: -3 }, alcance: 4 }];
    assert.equal(elegirObjetivoMirada(cands2, origen), 0);
  });

  it("fuera de alcance o del cono no elige nada; muy cerca vale aunque no lo mires", () => {
    const origen = { x: 0, z: 0 };
    const adelante = adelanteDe(0);
    assert.equal(elegirObjetivoMirada([{ pos: { x: 0, z: -5 }, alcance: 4 }], origen, adelante), -1);
    const lado = Math.tan(ANGULO_MIRADA + 0.1) * 3;
    assert.equal(elegirObjetivoMirada([{ pos: { x: lado, z: -3 }, alcance: 6 }], origen, adelante), -1);
    assert.equal(elegirObjetivoMirada([{ pos: { x: 0, z: 1 }, alcance: 4 }], origen, adelante), 0);
  });

  it("calcularEncuadreEncuentro: plano medio 3/4 sesgado hacia el interlocutor y estable si coinciden", () => {
    const enc = calcularEncuadreEncuentro({ x: 0, z: 0 }, { x: 0, z: -2 });
    // Con NPC al norte (-Z), fx = 0, fz = -1 -> rx = 1, rz = 0; mx = 0, mz = -1.36
    assert.ok(cerca(enc.mira[0], 0) && cerca(enc.mira[1], 1.04) && cerca(enc.mira[2], -1.36));
    assert.ok(enc.pos[0] > 0.5, "cámara desplazada lateralmente en 3/4");
    assert.ok(enc.pos[2] > enc.mira[2], "cámara detrás del plano medio respecto al NPC");
    assert.ok(cerca(enc.pos[1], 1.58));

    // M7: en un móvil vertical la cámara se aleja y sube para que quepan los dos.
    const vertical = calcularEncuadreEncuentro({ x: 0, z: 0 }, { x: 0, z: -2 }, 412 / 880);
    assert.ok(vertical.pos[2] - vertical.mira[2] > enc.pos[2] - enc.mira[2], "más lejos en vertical");
    assert.ok(Math.abs(vertical.pos[0]) < Math.abs(enc.pos[0]), "menos desplazada de lado en vertical");

    const coinciden = calcularEncuadreEncuentro({ x: 4, z: -3 }, { x: 4, z: -3 });
    assert.ok(Number.isFinite(coinciden.pos[0]) && Number.isFinite(coinciden.pos[2]));
    assert.ok(cerca(coinciden.mira[0], 4) && cerca(coinciden.mira[2], -3));
  });

  it("fovEncuentro: 40° en pantallas anchas y más abierto si el panel deja una franja estrecha", () => {
    assert.equal(fovEncuentro(720, 720, 720), 40);
    const movil = fovEncuentro(412, 390, 880 + 490);
    assert.ok(movil > 80 && movil <= 100, `fov ${movil}`);
    // La zona libre abarca al menos 36° de ancho.
    const focal = 1370 / 2 / Math.tan(((movil / 2) * Math.PI) / 180);
    assert.ok(2 * Math.atan(206 / focal) >= ((36 - 0.01) * Math.PI) / 180);
  });
});

describe("J2 · plano subjetivo de una charla en primera persona", () => {
  it("mira a la cara del interlocutor desde los ojos, algo inclinado hacia él", async () => {
    const { encuadreSubjetivo, ACERCA_SUBJETIVO, ALTURA_CARA, OJOS_ADELANTO, adelanteDe } = await import("../src/paddock/modoApie");
    const av = { x: 2, z: -3 };
    const npc = { x: 3.2, z: -4.6 };
    const e = encuadreSubjetivo(av, npc);
    const d = Math.hypot(npc.x - av.x, npc.z - av.z);
    // Mira al centro de su cara
    assert.deepEqual(e.mira, [npc.x, ALTURA_CARA, npc.z]);
    // Los ojos avanzan hacia él (más que en la vista normal), en línea recta
    const avance = Math.hypot(e.pos[0] - av.x, e.pos[2] - av.z);
    assert.ok(Math.abs(avance - (OJOS_ADELANTO + ACERCA_SUBJETIVO)) < 1e-9);
    const f = adelanteDe(e.azimut);
    assert.ok(Math.abs(f.x - (npc.x - av.x) / d) < 1e-9 && Math.abs(f.z - (npc.z - av.z) / d) < 1e-9);
    // La cara queda algo más baja que los ojos: mira un poco hacia abajo
    assert.ok(e.pitch < 0 && e.pitch > -0.2, String(e.pitch));
  });

  it("de muy cerca no se le echa encima", async () => {
    const { encuadreSubjetivo } = await import("../src/paddock/modoApie");
    const e = encuadreSubjetivo({ x: 0, z: 0 }, { x: 0, z: 1.2 });
    assert.ok(1.2 - e.pos[2] >= 0.95 - 1e-9, String(e.pos[2]));
    const mismo = encuadreSubjetivo({ x: 1, z: 1 }, { x: 1, z: 1 });
    assert.ok(mismo.pos.every(Number.isFinite) && Number.isFinite(mismo.pitch));
  });
});
