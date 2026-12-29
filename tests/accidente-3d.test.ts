import test from "node:test";
import assert from "node:assert/strict";
import { calculaAccidente, danoAccidente, inerciaPercance, piezasAccidente, type DatosAccidente } from "../src/ui/map3d/accidente";
import { carGeometry, piezaCoche } from "../src/ui/car3d";
import { RelojVisual } from "../src/ui/map3d/relojVisual";

const recta = (m: number): number[][] => [[-50, m, 900, m], [-50, -m, 900, -m]];
const datos = (o: Partial<DatosAccidente> & { m?: number; g?: number }): DatosAccidente => ({
  x: 0, z: 0, rumbo: 0, v: 50, lado: 1, h: 0.5, h2: 0.5, muros: recta(o.m ?? 20),
  suelo: (_x, z) => (Math.abs(z) > 6 ? o.g ?? 0.3 : 0), ...o,
});
const esquinas = (e: { x: number; z: number; rumbo: number }) => [[2.7, 0.95], [2.7, -0.95], [-2.7, 0.95], [-2.7, -0.95]]
  .map(([a, b]) => ({ x: e.x + a * Math.cos(e.rumbo) - b * Math.sin(e.rumbo), z: e.z + a * Math.sin(e.rumbo) + b * Math.cos(e.rumbo) }));

test("todo accidente llega a la barrera, no la cruza, no da tirones y acaba parado junto a ella", () => {
  for (const v of [15, 30, 50, 75, 97]) for (const m of [7.5, 12, 25, 45]) for (const g of [0.3, 0.5, 1])
    for (const h of [0.1, 0.35, 0.55, 0.9]) for (const lado of [1, -1]) {
      const a = calculaAccidente(datos({ v, m, g, h, h2: h, lado })), que = JSON.stringify({ v, m, g, h, lado });
      // muy despacio y con 45 m de escapatoria se queda clavado antes, como uno de verdad
      if (v === 15 && m === 45 && !a.golpes.length) { assert.ok(a.estados[a.estados.length - 1].v < 0.15, `no se para ${que}`); continue; }
      assert.ok(a.golpes.length >= 1, `no golpea ${que}`);
      assert.ok(Math.abs(Math.abs(a.golpes[0].z) - m) < 0.3 && Math.sign(a.golpes[0].z) === lado, `golpea en el aire ${que}`);
      let antes = a.estados[0];
      for (const e of a.estados) {
        for (const q of esquinas(e)) assert.ok(Math.abs(q.z) <= m + 0.05, `cruza el muro ${que}`);
        assert.ok(Math.hypot(e.x - antes.x, e.z - antes.z) <= v / 60 + 0.35, `tirón ${que}`);
        assert.ok(Math.abs(e.rumbo - antes.rumbo) < 0.1, `giro imposible ${que}`);
        antes = e;
      }
      assert.ok(antes.v < 0.15 || a.dura > 8.9, `no se para ${que}`);
      assert.ok(m - lado * antes.z < 7, `queda lejos de la barrera ${que}`);
    }
});

test("una barrera en diagonal o que sobresale tampoco se cruza", () => {
  const muros = [[-50, 14, 40, 14], [40, 14, 40, 8], [40, 8, 90, 16], [90, 16, 700, 16]];
  for (const v of [30, 60, 97]) for (const h of [0.1, 0.55, 0.9]) for (const h2 of [0, 0.5, 1]) {
    const a = calculaAccidente(datos({ v, h, h2, muros }));
    const techo = (x: number) => (x < 40 ? 14 : x < 90 ? 8 + ((x - 40) * 8) / 50 : 16);
    for (const e of a.estados) assert.ok(e.z <= techo(e.x) + 0.05, `centro al otro lado ${JSON.stringify({ v, h, h2 })}`);
  }
});

test("cuanto más deprisa va, más lejos llega y más fuerte golpea", () => {
  const [a, b] = [30, 75].map((v) => calculaAccidente(datos({ v, m: 14 })));
  assert.ok(b.golpes[0].fuerza > a.golpes[0].fuerza);
  assert.ok(b.estados[b.estados.length - 1].x > a.estados[a.estados.length - 1].x + 20);
});

test("sin barrera se queda parado en la escapatoria", () => {
  const a = calculaAccidente(datos({ muros: [], g: 1 }));
  assert.equal(a.golpes.length, 0);
  assert.ok(a.estados[a.estados.length - 1].v < 0.15);
});

test("el mismo golpe da siempre la misma trayectoria", () => {
  assert.deepEqual(calculaAccidente(datos({})), calculaAccidente(datos({})));
});

const golpe = (a: number, b: number, fuerza: number) => ({ t: 1, x: 0, z: 0, fuerza, a, b, vx: 30, vz: 10, nx: 0, nz: -1 });

test("se rompe lo que pega: el lado del golpe y según la fuerza", () => {
  const del = danoAccidente([golpe(2.7, 0.95, 0.5)]);
  assert.equal(del.morro?.grado, 2);
  assert.deepEqual(del.ruedas.map((r) => r?.grado ?? 0), [2, 0, 0, 0]);
  assert.equal(del.alaTrasera, null);
  const tras = danoAccidente([golpe(-2.7, -0.95, 0.5)]);
  assert.equal(tras.morro, null);
  assert.equal(tras.alaTrasera?.grado, 2);
  assert.deepEqual(tras.ruedas.map((r) => r?.grado ?? 0), [0, 0, 0, 2]);
  const roce = danoAccidente([golpe(2.7, -0.95, 0.1)]);
  assert.deepEqual([roce.morro?.grado, roce.morro?.lado, roce.ruedas.every((r) => !r)], [1, -1, true]);
  // un segundo golpe más fuerte arranca lo que ya estaba doblado
  assert.equal(danoAccidente([golpe(2.7, 0.95, 0.2), { ...golpe(2.7, 0.95, 0.6), t: 2 }]).ruedas[0]?.t, 2);
});

test("las piezas arrancadas no cruzan la barrera, no se hunden y acaban quietas", () => {
  let piezas = 0;
  for (const v of [30, 60, 97]) for (const m of [7.5, 14, 25]) for (const h of [0.1, 0.35, 0.55, 0.9]) for (const lado of [1, -1]) {
    const d = datos({ v, m, h, h2: h, lado }), a = calculaAccidente(d);
    for (const p of piezasAccidente(a, danoAccidente(a.golpes), d.muros, h)) {
      piezas++;
      for (const e of p.estados) assert.ok(Math.abs(e.z) <= m + 0.05 && e.y > 0.05, `${p.tipo} fuera de sitio`);
      const [x, y] = p.estados.slice(-2);
      assert.ok(Math.hypot(x.x - y.x, x.z - y.z) < 0.03, `${p.tipo} sigue rodando`);
    }
  }
  assert.ok(piezas > 40, `solo ${piezas} piezas`);
});

test("los alerones sueltos salen de la malla del coche", () => {
  for (const cual of ["morro", "ala"]) {
    const g = piezaCoche(carGeometry(false), cual), n = g.attributes.position.count;
    assert.ok(n > 60 && n % 3 === 0, `${cual}: ${n}`);
  }
});

test("la inercia de un trompo empieza y acaba en su sitio", () => {
  assert.equal(inerciaPercance(60, 0), 0);
  assert.ok(inerciaPercance(80, 0.45) < 6.5 && inerciaPercance(80, 4) < 0.05);
});

test("con bandera roja el reloj del dibujo sigue y conserva la hora de los sucesos", () => {
  const r = new RelojVisual(), s = { t: 100, wall: 110, flag: "green", redWall: 0 };
  assert.equal(r.ahora(s), 100);
  s.flag = "red"; s.redWall = 110;
  const golpe = 100;
  s.wall = 113;
  assert.equal(r.ahora(s) - r.de(golpe), 3);
  s.wall = 710; r.sincroniza(s);
  s.flag = "green"; s.t = 105; s.wall = 715;
  assert.equal(r.ahora(s), 705);
  assert.equal(r.de(golpe), 100);
  assert.equal(r.de(104), 704);
  s.flag = "red"; s.redWall = 715; s.wall = 720;
  assert.equal(r.ahora(s), 710);
  assert.equal(r.ahora(s) - r.de(105), 5);
});
