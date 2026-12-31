// Carteles de la calle de boxes (src/ui/trackKit.ts): se ven, pero fuera de la calle con todo su ancho.
import test from "node:test";
import assert from "node:assert/strict";
import { MEDIO_CARTEL, cartelLibre, latCartel } from "../src/ui/trackKit";

/** Calle recta a x = eje metros del centro de la pista; ocupa como huecoCalle.cerca de map3d.ts. */
const calle = (eje: number) => (x: number, _z: number, r: number) => Math.abs(x - eje) < 0.95 + r;
/** El cartel va de través: su ancho corre en x. */
const libre = (eje: number) => (l: number) => cartelLibre(calle(eje), l, 0, 1, 0);
const igual = (l: number) => l, nunca = () => false;

test("el tablero entero deja libre la calle, no solo su centro", () => {
  // Mugello, 239 m: el centro quedaba a 2,1 m del eje y el borde a 1,4.
  const eje = 13.9;
  assert.equal(libre(eje)(16), false);
  const lat = latCartel(8.5, 1, igual, libre(eje), nunca)!;
  assert.ok(Math.abs(lat - eje) - MEDIO_CARTEL >= 2.2, "borde a " + (Math.abs(lat - eje) - MEDIO_CARTEL));
});

test("a la izquierda también, y si no estorba no se mueve", () => {
  assert.ok(latCartel(-8.5, -1, igual, libre(-9), nunca)! <= -9 - MEDIO_CARTEL - 2.2);
  assert.equal(latCartel(8.5, 1, igual, libre(0), () => false), 8.5);
});

test("tampoco vale el sitio de siempre si ahí atraviesa una defensa", () => {
  const corta = (l: number) => Math.abs(l - 8.5) < MEDIO_CARTEL;
  assert.equal(latCartel(8.5, 1, igual, libre(0), corta), 9.5);
  assert.equal(latCartel(8.5, 1, igual, libre(0), () => true), 8.5); // sin alternativa, se queda
});

test("el cartel desplazado no se queda a caballo de una defensa", () => {
  const corta = (l: number) => Math.abs(l - 17) < MEDIO_CARTEL;
  const lat = latCartel(8.5, 1, igual, libre(13.9), corta)!;
  assert.ok(libre(13.9)(lat) && !corta(lat));
});

test("antes que perder el cartel, se queda en el primer sitio libre; busca hasta 20 m", () => {
  assert.equal(latCartel(8.5, 1, igual, libre(8.5), () => true), 11.5);
  assert.equal(latCartel(-5.2, -1, igual, (l) => l <= -17.6, nunca), -17.7); // Yeda: hay que irse a más de 12 m
  assert.equal(latCartel(8.5, 1, igual, () => false, nunca), null);
});
