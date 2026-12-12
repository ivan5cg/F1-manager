// Tests del bloque 9 del paddock: ficha visual determinista de jefes, prioridad del JSON manual,
// cambio dinámico del avatar al cambiar de jefe (fichaje o interino) y modo a pie respetando la rejilla NAV/A*.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  fichaVisualCalculada,
  fichaVisualJefe,
  jefeDeEquipo,
  jefeDelJugador,
  jefesDeParrilla,
  catalogoJefes,
  ESCALA_COMPLEXION,
} from "../src/paddock/jefes";
import { GestorPersonajes, opcionesDeJefe, paletaParaRol } from "../src/paddock/personajes";
import { crearRejilla, bloquearCaja, esTransitable } from "../src/paddock/navegacion";
import { calcularDireccionMundo, calcularCamaraAPie } from "../src/paddock/modoApie";
import { PLAYER_TEAM_ID } from "../src/sim/market";

describe("Bloque 9 · Fichas visuales de jefes y avatar real", () => {
  it("la ficha de un jefe es siempre la misma para el mismo nombre (determinista)", () => {
    const nombres = [
      "Toto Wolff",
      "Fred Vasseur",
      "Christian Horner",
      "Günther Steiner",
      "Jefe Ficticio 2027",
      "  Andrea Stella  ",
    ];
    for (const nombre of nombres) {
      const a = fichaVisualCalculada(nombre);
      const b = fichaVisualCalculada(nombre);
      assert.deepEqual(a, b, `La ficha calculada debe ser idéntica para ${nombre}`);

      const c = fichaVisualJefe(nombre);
      const d = fichaVisualJefe(nombre);
      assert.deepEqual(c, d, `La ficha completa debe ser idéntica para ${nombre}`);
    }
    // Espacios exteriores o mayúsculas no cambian el resultado determinista
    const f1 = fichaVisualCalculada("Christian Horner");
    const f2 = fichaVisualCalculada("  christian horner ");
    assert.equal(f1.complexion, f2.complexion);
    assert.equal(f1.pelo, f2.pelo);
    assert.equal(f1.peloColor, f2.peloColor);
    assert.equal(f1.gafas, f2.gafas);
    assert.equal(f1.ropa, f2.ropa);
    assert.equal(f1.barba, f2.barba);
  });

  it("el JSON (data/jefes-aspecto.json y ajustes) manda siempre sobre lo calculado", () => {
    const jsonPath = path.join(process.cwd(), "data", "jefes-aspecto.json");
    assert.ok(fs.existsSync(jsonPath), "Falta data/jefes-aspecto.json");
    const raw = JSON.parse(fs.readFileSync(jsonPath, "utf8")) as {
      jefes: Record<string, Record<string, unknown>>;
    };
    assert.ok(Object.keys(raw.jefes).length >= 10, "Debe haber ajustes en data/jefes-aspecto.json");

    // 1. Comprobar que el archivo real data/jefes-aspecto.json impone sus campos sobre lo calculado
    for (const [nombre, ajuste] of Object.entries(raw.jefes)) {
      const ficha = fichaVisualJefe(nombre);
      if (ajuste.complexion) assert.equal(ficha.complexion, ajuste.complexion);
      if (ajuste.pelo) assert.equal(ficha.pelo, ajuste.pelo);
      if (ajuste.peloColor) assert.equal(ficha.peloColor, ajuste.peloColor);
      if (typeof ajuste.barba === "boolean") assert.equal(ficha.barba, ajuste.barba);
      if (ajuste.gafas) assert.equal(ficha.gafas, ajuste.gafas);
      if (ajuste.ropa) assert.equal(ficha.ropa, ajuste.ropa);
    }

    // 2. Comprobar que un ajuste parcial sobreescribe exactamente esos campos y conserva el resto calculado
    const base = fichaVisualCalculada("Christian Horner");
    const otraComplexion = base.complexion === "ancha" ? "delgada" : "ancha";
    const otrasGafas = base.gafas === "sol" ? "vista" : "sol";
    const otraRopa = base.ropa === "camisa" ? "chaleco" : "camisa";
    const conOverride = fichaVisualJefe("Christian Horner", {
      "Christian Horner": {
        complexion: otraComplexion,
        gafas: otrasGafas,
        ropa: otraRopa,
        barba: !base.barba,
      },
    });
    assert.equal(conOverride.complexion, otraComplexion);
    assert.equal(conOverride.gafas, otrasGafas);
    assert.equal(conOverride.ropa, otraRopa);
    assert.equal(conOverride.barba, !base.barba);
    // Los campos no sobreescritos siguen viniendo del cálculo determinista
    assert.equal(conOverride.pelo, base.pelo);
    assert.equal(conOverride.piel, base.piel);
  });

  it("los jefes de la parrilla 2026 se distinguen entre sí", () => {
    const nombres = catalogoJefes();
    assert.ok(nombres.length >= 11);
    const firmas = new Set(
      nombres.slice(0, 11).map((n) => {
        const f = fichaVisualJefe(n);
        return `${f.complexion}|${f.pelo}|${f.gafas}|${f.ropa}|${f.barba}`;
      }),
    );
    assert.equal(firmas.size, 11, "Los 11 jefes titulares deben distinguirse visualmente entre sí");
  });

  it("resuelve el jefe real del equipo, el fichado en «crear equipo» y los interinos", () => {
    // Equipo real: Ferrari -> Fred Vasseur
    const ferrari = jefeDelJugador({ playerTeam: "ferrari" });
    assert.equal(ferrari.nombre, "Fred Vasseur");
    assert.equal(ferrari.esInterino, false);

    // Equipo real: Mercedes -> Toto Wolff
    const mercedes = jefeDelJugador({ playerTeam: "mercedes" });
    assert.equal(mercedes.nombre, "Toto Wolff");
    assert.equal(mercedes.esInterino, false);

    // Modo «crear equipo»: eres el jefe que hayas fichado
    const propio = jefeDelJugador({
      playerTeam: PLAYER_TEAM_ID,
      equipo: { jefe: "Fred Vasseur" },
    });
    assert.equal(propio.nombre, "Fred Vasseur");
    assert.equal(propio.esInterino, false);

    // Si el jugador fichó a Fred Vasseur, Ferrari pasa a llevar un jefe interino
    const parrilla = jefesDeParrilla(
      [{ id: "ferrari" }, { id: "mercedes" }, { id: PLAYER_TEAM_ID }],
      { equipoPropio: { jefe: "Fred Vasseur" } },
    );
    assert.equal(parrilla.get(PLAYER_TEAM_ID)?.nombre, "Fred Vasseur");
    assert.equal(parrilla.get("ferrari")?.esInterino, true);
    assert.notEqual(parrilla.get("ferrari")?.nombre, "Fred Vasseur");
    assert.equal(parrilla.get("mercedes")?.nombre, "Toto Wolff");
    assert.equal(parrilla.get("mercedes")?.esInterino, false);

    // Cambio de jefe (p. ej. fichaje de un libre): cambia el jefe resuelto y su ficha
    const otroFichaje = jefeDeEquipo(PLAYER_TEAM_ID, {
      equipoPropio: { jefe: "Adrian Newey" },
    });
    assert.equal(otroFichaje.nombre, "Adrian Newey");
    assert.notDeepEqual(otroFichaje.ficha, propio.ficha);
  });

  it("el avatar 3D cambia de modelo, ficha y complexión cuando cambia el jefe", () => {
    const rejilla = crearRejilla(40, 40, 1);
    const jefe1 = jefeDeEquipo("mercedes"); // Toto Wolff (alta, camisa, sin gafas)
    const jefe2 = jefeDeEquipo("ferrari"); // Fred Vasseur (ancha, polo, gafas vista)

    const gestor = new GestorPersonajes(
      rejilla,
      opcionesDeJefe(jefe1.ficha, "#00d7b6", "#16181c", { esJugador: true, equipoId: "mercedes" }),
      [],
      42,
      { x: 2, z: 3 },
    );

    const modeloInicial = gestor.avatar.modelo;
    assert.equal(gestor.avatar.opciones.nombre, jefe1.nombre);
    assert.equal(gestor.avatar.opciones.complexion, jefe1.ficha.complexion);
    assert.equal(gestor.avatar.opciones.ropaJefe, jefe1.ficha.ropa);
    assert.equal(gestor.avatar.opciones.gafas, jefe1.ficha.gafas);
    const esc1 = ESCALA_COMPLEXION[jefe1.ficha.complexion];
    assert.ok(Math.abs(gestor.avatar.modelo.scale.x - esc1[0]) < 1e-6);
    assert.ok(Math.abs(gestor.avatar.modelo.scale.y - esc1[1]) < 1e-6);

    // Cambiamos de jefe (fichaje o interino): el avatar se reconstruye manteniendo su posición
    gestor.actualizarAvatar(
      opcionesDeJefe(jefe2.ficha, "#e8002d", "#ffd84a", { esJugador: true, equipoId: "ferrari" }),
    );

    assert.notEqual(gestor.avatar.modelo, modeloInicial, "Debe sustituir el modelo 3D del avatar");
    assert.equal(gestor.avatar.opciones.nombre, jefe2.nombre);
    assert.equal(gestor.avatar.opciones.complexion, jefe2.ficha.complexion);
    assert.equal(gestor.avatar.opciones.ropaJefe, jefe2.ficha.ropa);
    assert.equal(gestor.avatar.opciones.gafas, jefe2.ficha.gafas);
    const esc2 = ESCALA_COMPLEXION[jefe2.ficha.complexion];
    assert.ok(Math.abs(gestor.avatar.modelo.scale.x - esc2[0]) < 1e-6);
    assert.ok(Math.abs(gestor.avatar.modelo.scale.y - esc2[1]) < 1e-6);
    // Conserva la posición en el paddock
    assert.equal(gestor.avatar.pos.x, 2);
    assert.equal(gestor.avatar.pos.z, 3);

    // La paleta UV de ropa cambia entre camisa y polo
    const palCamisa = paletaParaRol(opcionesDeJefe(jefe1.ficha, "#00d7b6", "#16181c"));
    const palPolo = paletaParaRol(opcionesDeJefe(jefe2.ficha, "#e8002d", "#ffd84a"));
    assert.notEqual(palCamisa.equipo, palPolo.equipo);
    assert.equal(palPolo.mangaBaja, jefe2.ficha.piel);

    gestor.dispose();
  });

  it("acelera al correr y recupera el paso al aflojar el joystick", () => {
    const gestor = new GestorPersonajes(
      crearRejilla(30, 30, 1),
      { color: "#e8002d", rol: "jefe", esJugador: true },
      [],
      7,
      { x: 0, z: 0 },
    );
    const avanzar = (intensidad: number) => {
      gestor.moverAvatarDirecto(1, 0, 1 / 60, intensidad);
      return gestor.avatar.velActual ?? 0;
    };
    const inicial = avanzar(1);
    assert.ok(inicial > 0 && inicial < 1);
    for (let i = 0; i < 30; i++) avanzar(1);
    assert.ok(avanzar(1) > 4);
    for (let i = 0; i < 30; i++) avanzar(.5);
    const paso = avanzar(.5);
    assert.ok(paso > 1 && paso < 2);
    assert.equal(avanzar(0), 0);
    gestor.dispose();
  });

  it("el modo a pie respeta la rejilla navegable (NAV / A*) y proyecta cámara detrás del avatar", () => {
    const rejilla = crearRejilla(20, 20, 1);
    // Bloquear un muro al norte (z <= -1)
    bloquearCaja(rejilla, -10, -10, 10, -1, 0);

    const gestor = new GestorPersonajes(
      rejilla,
      { color: "#e8002d", rol: "jefe", esJugador: true },
      [],
      7,
      { x: 0, z: 0.5 },
    );

    // Dirección con cámara en azimut 0 (mirando hacia -Z): empujar arriba (y=1) da vz = -1
    const dirNorte = calcularDireccionMundo({ x: 0, y: 1, magnitud: 1 }, 0);
    assert.ok(Math.abs(dirNorte.vx) < 1e-6);
    assert.ok(dirNorte.vz < -0.99);

    // Intentar atravesar el muro en diagonal (norte + este): debe deslizarse en +X sin entrar en la zona bloqueada
    for (let i = 0; i < 20; i++) {
      gestor.moverAvatarDirecto(0.7, -0.7, 0.05, 1);
      assert.ok(
        esTransitable(rejilla, gestor.avatar.pos.x, gestor.avatar.pos.z),
        "El avatar nunca debe entrar en una celda bloqueada",
      );
    }
    assert.ok(gestor.avatar.pos.x > 0.5, "Debe deslizarse lateralmente a lo largo del muro");
    assert.ok(gestor.avatar.pos.z >= -1, "No debe atravesar el muro");

    // Cámara detrás del avatar: más compacta en interior que en exterior
    const camExt = calcularCamaraAPie({ x: 0, z: 0 }, 0, 0.25, false);
    const camInt = calcularCamaraAPie({ x: 0, z: 0 }, 0, 0.25, true);
    assert.ok(camExt.pos[2] > camInt.pos[2], "La cámara de exterior debe ir más lejos que la de interior");
    assert.ok(camInt.pos[2] > 0 && camInt.mira[2] < 0, "La cámara mira hacia adelante pasando por el avatar");

    gestor.dispose();
  });
});
