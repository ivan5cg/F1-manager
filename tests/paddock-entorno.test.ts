// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto)
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  calcularLuzSolar,
  perfilBiomaPaddock,
  derivarTiempoPaddock,
  posicionesCharcos,
  posicionesVegetacion,
  aplicarMaterialesNoche,
} from "../src/paddock/entorno";
import {
  mensajesAltavozPaddock,
  densidadAmbientePorMomento,
  hayMotoresLejanos,
} from "../src/paddock/sonido";
import { createDayWeather, type Climate } from "../src/sim/weather";
import { Rng } from "../src/sim/rng";
import { LANDMARKS } from "../src/ui/landmarks";
import type { MomentoFinDeSemana } from "../src/paddock/agenda";

const CLIMA_PRUEBA: Climate = {
  latitud: 50.4,
  maxima: 21,
  minima: 12,
  dispersion: 3,
  sol: 15,
  viento: 16,
  pequenas: 0.4,
  pesos: { seco: 0.5, chubascos: 0.25, frente: 0.15, llovizna: 0.1 },
  tardeConvectiva: 0.5,
};

test("calcularLuzSolar: día, atardecer, noche y focos según hora local y nubosidad", () => {
  const dia = calcularLuzSolar(13 * 60 + 30, 0.1, false);
  assert.equal(dia.fase, "dia");
  assert.equal(dia.esNoche, false);
  assert.equal(dia.intensidadFocos, 0);
  assert.ok(dia.solPos[1] > 50, "el sol al mediodía debe estar alto");

  const nublado = calcularLuzSolar(13 * 60 + 30, 0.9, false);
  assert.ok(nublado.solIntensidad < dia.solIntensidad * 0.7, "las nubes deben atenuar el sol");

  const tardeSinFocos = calcularLuzSolar(17 * 60 + 30, 0.1, false);
  const tardeConFocos = calcularLuzSolar(17 * 60 + 30, 0.1, true);
  assert.equal(tardeSinFocos.fase, "tarde");
  assert.ok(tardeConFocos.intensidadFocos > tardeSinFocos.intensidadFocos, "los circuitos con focos los encienden antes al atardecer");

  const noche = calcularLuzSolar(20 * 60 + 30, 0.2, true);
  assert.equal(noche.fase, "noche");
  assert.equal(noche.esNoche, true);
  assert.equal(noche.intensidadFocos, 1);
});

test("perfilBiomaPaddock: lee trackVisuals.ts correctamente para desierto, mediterráneo, alpino y tropical", () => {
  const bahrein = perfilBiomaPaddock("bahrein");
  assert.equal(bahrein.bioma, "desierto");
  assert.equal(bahrein.conFocos, true);
  assert.equal(bahrein.especies[0][0], "palm");

  const singapur = perfilBiomaPaddock("singapur");
  assert.equal(singapur.bioma, "tropical");
  assert.equal(singapur.conFocos, true);
  assert.equal(singapur.conMar, true);

  const monaco = perfilBiomaPaddock("monaco");
  assert.equal(monaco.bioma, "mediterraneo");
  assert.equal(monaco.conMar, true);

  const spa = perfilBiomaPaddock("spa");
  assert.equal(spa.bioma, "alpino");
  assert.equal(spa.especies[0][0], "pine");

  // Todos los circuitos con monumentos en landmarks.ts resuelven sin error
  for (const id of Object.keys(LANDMARKS)) {
    const p = perfilBiomaPaddock(id);
    assert.ok(p.especies.length > 0, `${id} debe tener al menos una especie vegetal`);
  }
});

test("derivarTiempoPaddock: coherente con WeatherState de weather.ts", () => {
  const wSeco = createDayWeather(new Rng(42), CLIMA_PRUEBA, "seco", 0, 14 * 60);
  const tSeco = derivarTiempoPaddock({ weather: wSeco, aguaPista: 0 });
  assert.equal(tSeco.llueve, false);
  assert.ok(tSeco.humedadSuelo < 0.35);

  const wLlovizna = createDayWeather(new Rng(99), CLIMA_PRUEBA, "llovizna", 0, 14 * 60);
  wLlovizna.drizzle = 0.8;
  const tMojado = derivarTiempoPaddock({ weather: wLlovizna, aguaPista: 1.1 });
  assert.equal(tMojado.llueve, true);
  assert.ok(tMojado.humedadSuelo >= 0.55);
  assert.ok(tMojado.lluviaIntensidad >= 0.25);
});

test("posicionesCharcos y posicionesVegetacion: deterministas y respetan límites y corredor de monumentos", () => {
  const c1 = posicionesCharcos(2026, 20);
  const c2 = posicionesCharcos(2026, 20);
  assert.deepEqual(c1, c2);
  assert.equal(c1.length, 20);
  for (const c of c1) {
    assert.ok(Math.abs(c.x) <= 90 && c.z >= -26 && c.z <= 20, "charcos dentro de zonas abiertas del recinto");
  }

  const perfil = perfilBiomaPaddock("spa");
  const v1 = posicionesVegetacion(2026, 60, perfil.especies);
  const v2 = posicionesVegetacion(2026, 60, perfil.especies);
  assert.deepEqual(v1, v2);
  for (const a of v1) {
    const fuera = Math.abs(a.x) >= 128 || a.z <= -66 || a.z >= 64;
    assert.ok(fuera, `árbol (${a.x}, ${a.z}) debe quedar fuera de los muros del paddock`);
    assert.ok(!(Math.abs(a.x) < 58 && a.z < -82), "el corredor visual hacia los monumentos del norte queda despejado");
  }
});

test("aplicarMaterialesNoche: enciende LUZ y CRISTAL de noche y los apaga de día sin tocar otros materiales", () => {
  const grp = new THREE.Group();
  const matLuz = new THREE.MeshStandardMaterial({ name: "LUZ", color: 0xffffff });
  const matCristal = new THREE.MeshStandardMaterial({ name: "CRISTAL", color: 0x88aacc });
  const matBlanco = new THREE.MeshStandardMaterial({ name: "BLANCO", color: 0xffffff });
  const geo = new THREE.BoxGeometry(1, 1, 1);
  grp.add(new THREE.Mesh(geo, matLuz), new THREE.Mesh(geo, matCristal), new THREE.Mesh(geo, matBlanco));

  aplicarMaterialesNoche(grp, 1);
  assert.ok(matLuz.emissiveIntensity > 2, "LUZ debe brillar de noche");
  assert.ok(matCristal.emissiveIntensity > 0.3, "CRISTAL debe iluminarse suavemente por dentro de noche");
  assert.equal(matBlanco.emissiveIntensity, 1); // valor por defecto, emissive sigue negro
  assert.equal(matBlanco.emissive.getHex(), 0x000000);

  aplicarMaterialesNoche(grp, 0);
  assert.equal(matLuz.emissiveIntensity, 0, "LUZ se apaga de día");
  assert.equal(matCristal.emissiveIntensity, 0, "CRISTAL se apaga de día");
  geo.dispose();
  matLuz.dispose();
  matCristal.dispose();
  matBlanco.dispose();
});

test("sonido del paddock: megafonía por momento, lluvia/noche y motores lejanos", () => {
  const momentos: MomentoFinDeSemana[] = [
    "jueves", "antes_libres", "despues_libres", "antes_clasi", "despues_clasi", "antes_carrera", "despues_carrera",
  ];
  for (const m of momentos) {
    const msgs = mensajesAltavozPaddock({
      momento: m,
      circuitoNombre: "GP de Singapur",
      sesionSiguiente: "Carrera",
      lluviaIntensidad: 0,
      vientoKmh: 12,
      esNoche: false,
    });
    assert.ok(msgs.length >= 2, `debe haber avisos de megafonía para ${m}`);
    const dens = densidadAmbientePorMomento(m);
    assert.ok(dens > 0 && dens <= 1);
  }

  const msgsLluviaNoche = mensajesAltavozPaddock({
    momento: "antes_carrera",
    circuitoNombre: "GP de Singapur",
    sesionSiguiente: "Carrera",
    lluviaIntensidad: 0.7,
    vientoKmh: 24,
    esNoche: true,
  });
  assert.ok(msgsLluviaNoche.some((t) => /mojado|precipitaciones/i.test(t)), "debe anunciar lluvia");
  assert.ok(msgsLluviaNoche.some((t) => /nocturna/i.test(t)), "debe anunciar iluminación nocturna");

  assert.equal(hayMotoresLejanos("jueves"), false);
  assert.equal(hayMotoresLejanos("antes_libres"), true);
  assert.equal(hayMotoresLejanos("antes_carrera"), true);
  assert.equal(hayMotoresLejanos("despues_carrera"), false);
});
