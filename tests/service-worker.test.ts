// Caché del service worker (PLAN-MAPAS-3D.md, fase 2, punto 1): el shell se estrena con cada versión,
// los assets pesados sobreviven a las publicaciones con el hash en la clave y los circuitos se expulsan por LRU.
// Se ejecuta public/sw.js en un contexto aislado con Cache Storage y fetch simulados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { anadeCargadores, generaManifiestoPesados, grupoDe } from "../scripts/pesados";
import { conReintentos, jsonConReintentos } from "../src/ui/reintentos";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";

const ORIGEN = "https://muro.test/juego/";
const SW = readFileSync(join(process.cwd(), "public", "sw.js"), "utf8");

const sinBusqueda = (u: string) => u.replace(/[?#].*$/, "");

class CacheFalsa {
  datos = new Map<string, { cuerpo: string; status: number }>();
  private url(k: any) { return new URL(typeof k === "string" ? k : k.url, ORIGEN).href; }
  async match(k: any, o: { ignoreSearch?: boolean } = {}) {
    const u = this.url(k);
    for (const [clave, v] of this.datos) {
      if (clave === u || (o.ignoreSearch && sinBusqueda(clave) === sinBusqueda(u))) return new Response(v.cuerpo, { status: v.status });
    }
    return undefined;
  }
  async put(k: any, r: Response) { this.datos.set(this.url(k), { cuerpo: await r.text(), status: r.status }); }
  async addAll(ks: string[]) { for (const k of ks) this.datos.set(this.url(k), { cuerpo: "shell", status: 200 }); }
  async delete(k: any) { return this.datos.delete(this.url(k)); }
  async keys(k?: any, o: { ignoreSearch?: boolean } = {}) {
    const u = k === undefined ? null : this.url(k);
    return [...this.datos.keys()]
      .filter((c) => u === null || c === u || (o.ignoreSearch && sinBusqueda(c) === sinBusqueda(u)))
      .map((c) => new Request(c));
  }
}

class AlmacenFalso {
  cachés = new Map<string, CacheFalsa>();
  async open(n: string) {
    if (!this.cachés.has(n)) this.cachés.set(n, new CacheFalsa());
    return this.cachés.get(n)!;
  }
  async keys() { return [...this.cachés.keys()]; }
  async delete(n: string) { return this.cachés.delete(n); }
}

/** Servidor simulado: ruta relativa → contenido. Cuenta las descargas. */
function servidor(ficheros: Record<string, string>) {
  const bajadas: string[] = [];
  const srv = { ficheros, bajadas, red: true, fetchFalso: async (_: any): Promise<Response> => new Response() };
  srv.fetchFalso = async (req: any) => {
    if (!srv.red) throw new TypeError("sin red");
    const u = new URL(typeof req === "string" ? req : req.url, ORIGEN).href;
    const ruta = sinBusqueda(u).slice(ORIGEN.length);
    bajadas.push(ruta);
    if (!(ruta in srv.ficheros)) return new Response("no", { status: 404 });
    return new Response(srv.ficheros[ruta], { status: 200 });
  };
  return srv;
}

let mbPorFichero = 60;
const hashDe = (s: string) => String(s.length) + s.charCodeAt(0);
function manifiestoDe(ficheros: Record<string, string>) {
  const m: any = { version: 1, ficheros: {} };
  for (const [ruta, c] of Object.entries(ficheros)) {
    if (ruta.startsWith("assets/")) m.ficheros[ruta] = { h: hashDe(c), b: 1024 * 1024 * mbPorFichero, g: grupoDe(ruta) };
  }
  return m;
}

/** Arranca una versión del service worker sobre el almacén dado (instalar + activar). */
async function arranca(version: string, almacen: AlmacenFalso, srv: ReturnType<typeof servidor>) {
  srv.ficheros["pesados.json"] = JSON.stringify(manifiestoDe(srv.ficheros));
  const oyentes: Record<string, (e: any) => void> = {};
  const self: any = {
    location: { href: `${ORIGEN}sw.js?v=${version}`, origin: new URL(ORIGEN).origin },
    addEventListener: (t: string, f: any) => { oyentes[t] = f; },
    skipWaiting: () => {},
    clients: { claim: async () => {} },
  };
  vm.runInNewContext(SW, { self, caches: almacen, fetch: (r: any, o?: any) => srv.fetchFalso(r), URL, Response, Request, Promise, JSON, Date, Object, String });
  const espera = async (t: string) => {
    let p: Promise<any> = Promise.resolve();
    oyentes[t]({ waitUntil: (x: Promise<any>) => { p = x; } });
    await p;
  };
  await espera("install");
  await espera("activate");
  const pide = async (ruta: string) => {
    let p: Promise<Response> | undefined;
    oyentes.fetch({ request: new Request(ORIGEN + ruta), respondWith: (x: Promise<Response>) => { p = x; } });
    assert.ok(p, `sin respuesta para ${ruta}`);
    const r = await p!;
    await new Promise((ok) => setTimeout(ok, 5)); // deja terminar las escrituras en cola
    return r;
  };
  return { pide };
}

const base = () => ({
  "index.html": "<html>",
  "assets/kit/manifest.json": "{}",
  "assets/kit/grada.glb": "grada-v1",
  "assets/env-tracks/spa.json": "spa-v1",
  "assets/env-tracks/monza.json": "monza-v1",
});

test("grupo de expulsión: circuito o «comun»", () => {
  assert.equal(grupoDe("assets/env-tracks/spa.json"), "spa");
  assert.equal(grupoDe("assets/landmarks/monaco/casino.glb"), "monaco");
  assert.equal(grupoDe("assets/circuitos/monza/circuito.glb"), "monza");
  assert.equal(grupoDe("assets/circuitos/monza/meta.json"), "monza");
  assert.equal(grupoDe("assets/landmarks/manifest.json"), "comun");
  assert.equal(grupoDe("assets/kit/grada.glb"), "comun");
});

test("manifiesto de public/assets: hash, peso y grupo, sin licencias", () => {
  const man = generaManifiestoPesados(join(process.cwd(), "public"));
  const rutas = Object.keys(man.ficheros);
  assert.ok(rutas.length > 0);
  for (const [ruta, e] of Object.entries(man.ficheros)) {
    assert.match(ruta, /^assets\//);
    assert.doesNotMatch(ruta, /LICENCIA/);
    assert.match(e.h, /^[0-9a-f]{12}$/);
    assert.ok(e.b >= 0);
    assert.equal(e.g, grupoDe(ruta));
  }
});

test("los pesados sobreviven a una nueva versión y solo se re-descarga lo que cambia", async () => {
  const almacen = new AlmacenFalso();
  const srv = servidor(base());
  const v1 = await arranca("v1", almacen, srv);
  assert.equal(await (await v1.pide("assets/kit/grada.glb")).text(), "grada-v1");
  assert.equal(await (await v1.pide("assets/env-tracks/spa.json")).text(), "spa-v1");
  srv.bajadas.length = 0;
  assert.equal(await (await v1.pide("assets/env-tracks/spa.json")).text(), "spa-v1");
  assert.deepEqual(srv.bajadas, [], "segunda petición sin red");

  // publicación nueva: cambia Spa, la grada sigue igual
  srv.ficheros["assets/env-tracks/spa.json"] = "spa-v2-mas-largo";
  srv.bajadas.length = 0;
  const v2 = await arranca("v2", almacen, srv);
  assert.ok(!almacen.cachés.has("muro-v1"), "el shell viejo se borra");
  assert.ok(almacen.cachés.has("muro-pesados"), "la caché pesada sigue");
  srv.bajadas.length = 0;
  assert.equal(await (await v2.pide("assets/kit/grada.glb")).text(), "grada-v1");
  assert.equal(await (await v2.pide("assets/env-tracks/spa.json")).text(), "spa-v2-mas-largo");
  assert.deepEqual(srv.bajadas, ["assets/env-tracks/spa.json"]);
  const claves = [...almacen.cachés.get("muro-pesados")!.datos.keys()].filter((k) => k.includes("spa.json"));
  assert.equal(claves.length, 1, "la versión vieja de Spa no se queda");
  assert.match(claves[0], /\?h=/);
});

test("sin red sirve la versión anterior del fichero si la tiene", async () => {
  const almacen = new AlmacenFalso();
  const srv = servidor(base());
  const v1 = await arranca("v1", almacen, srv);
  assert.equal(await (await v1.pide("assets/env-tracks/monza.json")).text(), "monza-v1");
  srv.ficheros["assets/env-tracks/monza.json"] = "monza-v2-otro";
  const v2 = await arranca("v2", almacen, srv);
  srv.red = false;
  assert.equal(await (await v2.pide("assets/env-tracks/monza.json")).text(), "monza-v1");
  srv.red = true;
  assert.equal(await (await v2.pide("assets/env-tracks/monza.json")).text(), "monza-v2-otro");
  const claves = [...almacen.cachés.get("muro-pesados")!.datos.keys()].filter((k) => k.includes("monza.json"));
  assert.equal(claves.length, 1, "al bajar la nueva, la vieja se va");
});

test("un fichero que desaparece del manifiesto se purga al activar", async () => {
  const almacen = new AlmacenFalso();
  const srv = servidor(base());
  const v1 = await arranca("v1", almacen, srv);
  await v1.pide("assets/env-tracks/monza.json");
  delete srv.ficheros["assets/env-tracks/monza.json"];
  await arranca("v2", almacen, srv);
  const claves = [...almacen.cachés.get("muro-pesados")!.datos.keys()].filter((k) => k.includes("monza.json"));
  assert.deepEqual(claves, []);
});

test("expulsión LRU: como mucho MAX_CIRCUITOS/MB de circuitos, nunca el actual, los comunes se quedan", async () => {
  const circuitos = ["spa", "monza", "monaco", "baku", "suzuka", "interlagos"];
  const fich: Record<string, string> = { "assets/kit/grada.glb": "grada" };
  for (const c of circuitos) fich[`assets/env-tracks/${c}.json`] = `${c}-datos`;
  const almacen = new AlmacenFalso();
  const srv = servidor(fich);
  const sw = await arranca("v1", almacen, srv);
  await sw.pide("assets/kit/grada.glb");
  for (const c of circuitos) {
    await sw.pide(`assets/env-tracks/${c}.json`);
    await new Promise((ok) => setTimeout(ok, 2));
  }
  // 60 MB por fichero en el manifiesto de prueba y tope de 200 MB: caben 3 circuitos
  const guardados = [...almacen.cachés.get("muro-pesados")!.datos.keys()]
    .filter((k) => k.includes("env-tracks"))
    .map((k) => /env-tracks\/([a-z]+)\.json/.exec(k)![1]);
  assert.deepEqual(guardados.sort(), ["baku", "interlagos", "suzuka"].sort());
  assert.ok([...almacen.cachés.get("muro-pesados")!.datos.keys()].some((k) => k.includes("grada.glb")));
});

test("expulsión LRU por número: como mucho 6 circuitos, el recién usado sube al principio", async () => {
  mbPorFichero = 1;
  try {
    const circuitos = ["spa", "monza", "monaco", "baku", "suzuka", "interlagos", "zandvoort", "imola"];
    const fich: Record<string, string> = {};
    for (const c of circuitos) fich[`assets/env-tracks/${c}.json`] = `${c}-datos`;
    const almacen = new AlmacenFalso();
    const sw = await arranca("v1", almacen, servidor(fich));
    for (const c of circuitos.slice(0, 6)) { await sw.pide(`assets/env-tracks/${c}.json`); await new Promise((ok) => setTimeout(ok, 2)); }
    await sw.pide("assets/env-tracks/spa.json"); // Spa vuelve a ser el más reciente (el LRU solo se graba si pasa 1 min,
    // pero en memoria se actualiza siempre)
    for (const c of circuitos.slice(6)) { await sw.pide(`assets/env-tracks/${c}.json`); await new Promise((ok) => setTimeout(ok, 2)); }
    const guardados = [...almacen.cachés.get("muro-pesados")!.datos.keys()]
      .filter((k) => k.includes("env-tracks"))
      .map((k) => /env-tracks\/([a-z]+)\.json/.exec(k)![1]);
    assert.deepEqual(guardados.sort(), ["spa", "baku", "suzuka", "interlagos", "zandvoort", "imola"].sort());
  } finally {
    mbPorFichero = 60;
  }
});

test("peticiones con ?v=<hash> (kit3d y personajes) entran en muro-pesados y sobreviven a publicaciones", async () => {
  const almacen = new AlmacenFalso();
  const fich = {
    ...base(),
    "assets/paddock/personajes/hombre.glb": "hombre-v1",
  };
  const srv = servidor(fich);
  const v1 = await arranca("v1", almacen, srv);

  assert.equal(await (await v1.pide("assets/kit/grada.glb?v=hash1")).text(), "grada-v1");
  assert.equal(await (await v1.pide("assets/paddock/personajes/hombre.glb?v=hash1")).text(), "hombre-v1");

  // Entraron en muro-pesados (con clave ?h=...) y NO en muro-v1
  const shellKeys = [...almacen.cachés.get("muro-v1")!.datos.keys()];
  assert.ok(!shellKeys.some((k) => k.includes("grada.glb") || k.includes("hombre.glb")));
  const pesadosKeys = [...almacen.cachés.get("muro-pesados")!.datos.keys()];
  assert.ok(pesadosKeys.some((k) => k.includes("assets/kit/grada.glb?h=")));
  assert.ok(pesadosKeys.some((k) => k.includes("assets/paddock/personajes/hombre.glb?h=")));

  // Segunda versión: el shell se borra, grada.glb no cambia y no se re-descarga; hombre.glb cambia y sí se actualiza
  srv.ficheros["assets/paddock/personajes/hombre.glb"] = "hombre-v2-nuevo";
  const v2 = await arranca("v2", almacen, srv);
  assert.ok(!almacen.cachés.has("muro-v1"));
  srv.bajadas.length = 0;

  assert.equal(await (await v2.pide("assets/kit/grada.glb?v=hash1")).text(), "grada-v1");
  assert.equal(await (await v2.pide("assets/paddock/personajes/hombre.glb?v=hash2")).text(), "hombre-v2-nuevo");
  assert.deepEqual(srv.bajadas, ["assets/paddock/personajes/hombre.glb"]);
});

test("los cargadores del 3D van a la caché que sobrevive a las publicaciones; el código del juego, no", () => {
  const dir = mkdtempSync(join(tmpdir(), "muro-"));
  try {
    mkdirSync(join(dir, "assets"));
    for (const f of ["draco_decoder-aa.wasm", "draco_wasm_wrapper-bb.js", "GLTFLoader-cc.js", "three.core-dd.js", "main-ee.js", "map3d-ff.js"]) writeFileSync(join(dir, "assets", f), f);
    const man = { version: 1 as const, ficheros: {} as Record<string, { h: string; b: number; g: string }> };
    anadeCargadores(dir, man);
    assert.deepEqual(Object.keys(man.ficheros).sort(), ["assets/GLTFLoader-cc.js", "assets/draco_decoder-aa.wasm", "assets/draco_wasm_wrapper-bb.js", "assets/three.core-dd.js"]);
    assert.ok(Object.values(man.ficheros).every((e) => e.g === "comun" && e.h.length === 12));
  } finally { rmSync(dir, { recursive: true }); }
});

test("una descarga que falla se repite; una que no existe, no", async () => {
  let n = 0;
  assert.equal(await conReintentos(async () => { if (++n < 3) throw new TypeError("Failed to fetch"); return "bien"; }, [1, 1, 1]), "bien");
  assert.equal(n, 3);
  n = 0;
  await assert.rejects(conReintentos(async () => { n++; throw new TypeError("sin red"); }, [1, 1]));
  assert.equal(n, 3, "se rinde tras los reintentos");
  const antes = globalThis.fetch;
  n = 0;
  globalThis.fetch = (async () => { n++; return new Response("no", { status: 404 }); }) as typeof fetch;
  try { assert.equal(await jsonConReintentos("x.json"), null); assert.equal(n, 1); } finally { globalThis.fetch = antes; }
});
