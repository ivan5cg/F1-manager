import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { setImmediate } from "node:timers/promises";
// @ts-expect-error Three.js se instala sin declaraciones de tipos.
import * as T from "three";
import siguiente from "../data/equipos-2027.json";
import parrilla from "../data/equipos-2026.json";
import { VOCES_PERIODISTAS } from "../src/paddock/dialogosPeriodistas";
import { jefesDeParrilla } from "../src/paddock/jefes";
import { animarRetrato } from "../src/paddock/primerosPlanos3d";
import {
  CacheRostrosPaddock, ROSTROS_CERCANOS, cercaDelRostro, geometriaRostro,
  modeloRostro, rutaRostro,
} from "../src/paddock/rostrosPaddock";

const reparto = {
  piloto: [...new Set([parrilla, siguiente].flatMap(a => a.equipos.flatMap(e => e.pilotos.map(p => p.nombre))))],
  jefe: [...jefesDeParrilla(parrilla.equipos).values()].map(jefe => jefe.nombre),
  periodista: Object.keys(VOCES_PERIODISTAS),
};
const sha256 = (bytes: NodeJS.ArrayBufferView) => createHash("sha256").update(bytes).digest("hex");

function dimensionesWebP(datos: Buffer, ruta: string): [number, number] {
  assert.equal(datos.toString("ascii", 0, 4), "RIFF", ruta);
  assert.equal(datos.toString("ascii", 8, 12), "WEBP", ruta);
  assert.equal(datos.readUInt32LE(4) + 8, datos.length, ruta);
  for (let cursor = 12; cursor + 8 <= datos.length;) {
    const tipo = datos.toString("ascii", cursor, cursor + 4);
    const tamano = datos.readUInt32LE(cursor + 4);
    const inicio = cursor + 8;
    assert.ok(inicio + tamano <= datos.length, `${ruta}: bloque ${tipo} incompleto`);
    if (tipo === "VP8 ") {
      assert.ok(tamano > 10, ruta);
      assert.equal(datos.readUIntLE(inicio + 3, 3), 0x2a019d, ruta);
      return [datos.readUInt16LE(inicio + 6) & 0x3fff, datos.readUInt16LE(inicio + 8) & 0x3fff];
    }
    if (tipo === "VP8L") {
      assert.ok(tamano > 5, ruta);
      assert.equal(datos[inicio], 0x2f, ruta);
      const campos = datos.readUInt32LE(inicio + 1);
      return [(campos & 0x3fff) + 1, ((campos >>> 14) & 0x3fff) + 1];
    }
    cursor = inicio + tamano + (tamano % 2);
  }
  assert.fail(`${ruta}: falta el bloque de imagen`);
}

test("los 40 personajes del paddock resuelven un modelo y dos WebP propios", () => {
  assert.equal(reparto.piloto.length, 23);
  assert.equal(reparto.jefe.length, 11);
  assert.equal(reparto.periodista.length, 6);
  const nombres = new Set<string>();
  const ids = new Set<string>();
  const texturas = new Set<string>();
  for (const [rol, titulares] of Object.entries(reparto)) {
    for (const nombre of titulares) {
      const modelo = modeloRostro(rol, nombre);
      assert.ok(modelo, `${rol} sin rostro propio: ${nombre}`);
      assert.deepEqual(modeloRostro(rol, ` ${nombre} `), modelo);
      assert.ok(!nombres.has(nombre), `Nombre repetido: ${nombre}`);
      assert.ok(!ids.has(modelo.id), `Modelo compartido: ${modelo.id}`);
      nombres.add(nombre);
      ids.add(modelo.id);
      for (const [cerca, lado] of [[true, 768], [false, 192]] as const) {
        const ruta = rutaRostro(modelo, cerca);
        const datos = readFileSync(join(process.cwd(), "public", ruta));
        assert.deepEqual(dimensionesWebP(datos, ruta), [lado, lado], ruta);
        const huella = sha256(datos);
        assert.ok(!texturas.has(huella), `Textura repetida: ${ruta}`);
        texturas.add(huella);
      }
    }
  }
  assert.equal(ids.size, 40);
  assert.equal(texturas.size, 80);
  assert.equal(modeloRostro("piloto", "Nombre sin retrato"), undefined);
  assert.equal(modeloRostro("periodista", reparto.piloto[0]), undefined);
});

test("las 80 mallas tienen anatomía y UV propias, dos expresiones y una llamada por cabeza", () => {
  const posiciones = new Set<string>();
  const proyecciones = new Set<string>();
  for (const [rol, titulares] of Object.entries(reparto)) {
    for (const nombre of titulares) {
      const modelo = modeloRostro(rol, nombre);
      assert.ok(modelo, `${rol} sin rostro propio: ${nombre}`);
      const alta = geometriaRostro(modelo, true);
      const baja = geometriaRostro(modelo, false);
      assert.ok(baja.index.count < alta.index.count, nombre);
      const malla = new T.Mesh(baja);
      for (const [geometria, maxTriangulos] of [[alta, 20_000], [baja, 3_000]] as const) {
        const etiqueta = `${nombre} · ${maxTriangulos === 20_000 ? "cerca" : "lejos"}`;
        const { position, uv } = geometria.attributes;
        const indices = geometria.index.array;
        const morfos = geometria.morphAttributes.position;
        assert.equal(geometria.groups.length, 0, etiqueta);
        assert.ok(position.count > 0, etiqueta);
        assert.equal(position.itemSize, 3, etiqueta);
        assert.equal(uv.itemSize, 2, etiqueta);
        assert.ok(indices.length > 0 && indices.length <= 3 * maxTriangulos, etiqueta);
        assert.equal(indices.length % 3, 0, etiqueta);
        assert.ok(indices.every((i: number) => Number.isInteger(i) && i >= 0 && i < position.count), etiqueta);
        assert.ok(uv.array.every((valor: number) => valor >= 0 && valor <= 1), etiqueta);
        assert.ok(geometria.morphTargetsRelative, etiqueta);
        assert.equal(morfos.length, 3, etiqueta);
        for (const atributo of [...Object.values(geometria.attributes), ...morfos]) {
          assert.equal(atributo.count, position.count, etiqueta);
          assert.ok(atributo.array.every(Number.isFinite), etiqueta);
        }
        for (const morfo of morfos) assert.ok(morfo.array.some((valor: number) => valor !== 0), etiqueta);
        geometria.computeBoundingBox();
        const { min, max } = geometria.boundingBox;
        assert.ok(min.y < -.09 && max.y > .18 && max.y < .28, etiqueta);
        assert.ok(min.x < 0 && max.x > 0 && min.z < 0 && max.z > 0, etiqueta);
        for (const [atributo, huellas] of [[position, posiciones], [uv, proyecciones]] as const) {
          const huella = sha256(atributo.array);
          assert.ok(!huellas.has(huella), `${etiqueta}: atributo duplicado`);
          huellas.add(huella);
        }
        malla.geometry = geometria;
        animarRetrato(malla, 2.73, true);
        assert.equal(malla.morphTargetInfluences[0], 1, etiqueta);
        assert.ok(malla.morphTargetInfluences[1] > .3, etiqueta);
        animarRetrato(malla, 0, false);
        assert.equal(malla.morphTargetInfluences[0], 0, etiqueta);
        geometria.dispose();
      }
      malla.material.dispose();
    }
  }
});

test("el LOD conserva el estado entre los 5 y los 6 metros", () => {
  let cerca = false;
  for (const [distancia, esperado] of [[7, false], [5, false], [4.9, true], [5.5, true],
    [5.9, true], [6, false], [5.5, false], [4.9, true]] as const) {
    cerca = cercaDelRostro(distancia, cerca);
    assert.equal(cerca, esperado, `${distancia} m`);
  }
});

test("la caché carga al entrar en cámara, prioriza seis rostros y libera los que salen", async t => {
  const peticiones = new Map<string, number>();
  const mapas = new Map<string, { textura: T.Texture; liberaciones: number }>();
  t.mock.method(T.TextureLoader.prototype, "loadAsync", async (ruta: string) => {
    const textura = new T.Texture();
    const recurso = { textura, liberaciones: 0 };
    textura.addEventListener("dispose", () => recurso.liberaciones++);
    peticiones.set(ruta, (peticiones.get(ruta) ?? 0) + 1);
    mapas.set(ruta, recurso);
    return textura;
  });
  const cache = new CacheRostrosPaddock();
  t.after(() => cache.dispose());
  const modelos = reparto.piloto.slice(0, 8).map(nombre => {
    const modelo = modeloRostro("piloto", nombre);
    assert.ok(modelo, nombre);
    return modelo;
  });
  const visibles = modelos.map((modelo, i) => ({ ...cache.crear(modelo), distancia: i < 7 ? i + .5 : Infinity }));
  const lejos = visibles.map(rostro => rostro.malla.geometry);
  const alta = modelos.map(modelo => rutaRostro(modelo, true));
  const baja = modelos.map(modelo => rutaRostro(modelo, false));
  assert.equal(peticiones.size, 0);
  assert.equal(ROSTROS_CERCANOS, 6);
  cache.actualizar([...visibles].reverse());
  cache.actualizar([...visibles]);
  await setImmediate();
  for (const [i, rostro] of visibles.entries()) {
    const cerca = i < 6;
    assert.equal(peticiones.get(baja[i]), 1);
    assert.equal(peticiones.get(alta[i]), cerca ? 1 : undefined);
    assert.equal(rostro.malla.geometry === lejos[i], !cerca);
    assert.equal(rostro.malla.material.map, mapas.get(cerca ? alta[i] : baja[i])?.textura);
  }

  const primero = visibles[0];
  const geometriaAlta = primero.malla.geometry;
  let geometriaLiberada = false;
  geometriaAlta.addEventListener("dispose", () => geometriaLiberada = true);
  primero.distancia = Infinity;
  cache.actualizar([...visibles]);
  await setImmediate();
  assert.equal(mapas.get(alta[0])?.liberaciones, 1);
  assert.ok(geometriaLiberada);
  assert.equal(primero.malla.geometry, lejos[0]);
  assert.equal(primero.malla.material.map, mapas.get(baja[0])?.textura);
  assert.equal(peticiones.get(alta[6]), 1);
  assert.equal(peticiones.get(alta[7]), undefined);

  cache.dispose();
  for (const [ruta, mapa] of mapas) assert.equal(mapa.liberaciones, 1, ruta);
});

test("una textura tardía se libera si el rostro ya se alejó o se cerró la escena", async t => {
  const pendientes = new Map<string, (textura: T.Texture) => void>();
  t.mock.method(T.TextureLoader.prototype, "loadAsync", (ruta: string) =>
    new Promise<T.Texture>(resolver => pendientes.set(ruta, resolver)));
  const cache = new CacheRostrosPaddock();
  t.after(() => cache.dispose());
  const modelo = modeloRostro("piloto", reparto.piloto[0]);
  assert.ok(modelo);
  const rostro = { ...cache.crear(modelo), distancia: 3 };
  const provisional = rostro.malla.material.map;
  const baja = rostro.malla.geometry;

  cache.actualizar([rostro]);
  assert.equal(pendientes.size, 2);
  rostro.distancia = Infinity;
  cache.actualizar([rostro]);
  assert.equal(rostro.malla.geometry, baja);

  const altaLlegadaTarde = new T.Texture();
  let altaLiberada = false;
  altaLlegadaTarde.addEventListener("dispose", () => altaLiberada = true);
  pendientes.get(rutaRostro(modelo, true))!(altaLlegadaTarde);
  await setImmediate();
  assert.ok(altaLiberada);
  assert.equal(rostro.malla.material.map, provisional);

  cache.dispose();
  const bajaLlegadaTarde = new T.Texture();
  let bajaLiberada = false;
  bajaLlegadaTarde.addEventListener("dispose", () => bajaLiberada = true);
  pendientes.get(rutaRostro(modelo, false))!(bajaLlegadaTarde);
  await setImmediate();
  assert.ok(bajaLiberada);
});
