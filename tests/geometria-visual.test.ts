import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildTrack } from "../src/sim/track";
import { cotaPeralte, escalaMonoplaza, espacioLateral, fraccionBoxes, perfilPiano, suavizarMuro, esGradaOsmValida, progresoBoxesReal, alturaMuroPitSintetico } from "../src/ui/geometriaVisual";
import { TRACK_VISUALS } from "../src/ui/trackVisuals";

test("la escala de cerca conserva el tamaño del coche en pistas anchas y estrechas", () => {
  for (const w of [4.6, 6, 8.5]) {
    assert.equal(escalaMonoplaza(w, w, 25), 1);
    assert.equal(escalaMonoplaza(25, w, 25), 25 / 2.3);
    assert.ok(escalaMonoplaza(w + .01, w, 25) < 1.01);
  }
});

test("peralte del 24 % a ambos lados y cota constante tras el arcén", () => {
  const b = TRACK_VISUALS.madrid.bankings![0].angle;
  const altura = (d: number) => cotaPeralte(d, 6, b);
  assert.ok(Math.abs(altura(-6) - altura(6) - 2.88) < 1e-6);
  assert.equal(altura(9), altura(30));
  assert.equal(altura(-9), altura(-30));
});

test("el piano enlaza con la pintura, culmina a su altura y termina tras el césped", () => {
  for (const tipo of [0, 1, 2]) {
    const perfil = perfilPiano(tipo, 1.3, .075, 1.4);
    assert.equal(perfil[0][1], .031);
    assert.equal(Math.max(...perfil.map(p => p[1])), .031 + .075);
    assert.equal(perfil.at(-1)![0], 1.3 + 1.4);
    assert.ok(perfil.every(([d], i) => !i || d >= perfil[i - 1][0]));
    assert.ok(perfilPiano(tipo, 0, 0, 0).every(([d]) => d === 0));
  }
});

test("la proyección del pit lane interpola al cruzar meta y evita ramas alejadas", () => {
  const s = Float32Array.of(998, 1, 4, 998, 1);
  const d = Float32Array.of(11, 12, 13, 60, 60);
  assert.equal(fraccionBoxes(0, 1000, s, d), 1/6);
  assert.equal(fraccionBoxes(2.5, 1000, s, d), 1.5/4);
  assert.equal(fraccionBoxes(1000, 1000, s, d), fraccionBoxes(0, 1000, s, d));
});

test("el muro respeta el radio interior de una curva y el exterior queda libre", () => {
  const n = 120;
  const x = Float32Array.from({ length: n }, (_, i) => Math.cos(i * 2 * Math.PI / n) * 25);
  const z = Float32Array.from(x, (_, i) => Math.sin(i * 2 * Math.PI / n) * 25);
  const r = espacioLateral(x, z, 50 * Math.PI / n);
  assert.ok(r.der.every(d => Math.abs(d - 25) < .01));
  assert.ok(r.izq.every(d => d === 100));
});

test("un puente permite solapar tramos a distinta altura", () => {
  const x = Float32Array.of(-10, 0, 10, 10, 0, -10);
  const z = Float32Array.of(0, 0, 0, 6, 6, 6);
  assert.equal(espacioLateral(x, z, 50).der[1], 3);
  assert.ok(espacioLateral(x, z, 50, { sOver: 50, sUnder: 200 }).der[1] > 3);
});

test("el suavizado respeta los topes de espacio también junto a meta", () => {
  const limites = Float32Array.of(1, 40, 45, 50, 20, 42, 42, 40);
  const muro = limites.slice();
  suavizarMuro(muro, 3);
  assert.ok(muro.every((v, i) => v <= limites[i] && Math.abs(v - muro[(i + 1) % muro.length]) <= .72 * 3 + 1e-5));
});

test("todas las pistas generan límites laterales finitos y positivos a ambos lados", () => {
  for (const [id, perfil] of Object.entries(TRACK_VISUALS)) {
    const pista = buildTrack(JSON.parse(readFileSync(`data/circuitos/${id}.json`, "utf8")));
    const x = Float32Array.from(pista.xs), z = Float32Array.from(pista.ys, y => -y);
    const r = espacioLateral(x, z, pista.ds, perfil.overpass);
    for (const lado of [r.izq, r.der]) {
      assert.equal(lado.length, x.length);
      assert.ok(lado.every(d => Number.isFinite(d) && d > 0 && d <= 100), id);
    }
  }
});

test("ningún circuito tiene gradas OSM invadiendo pista, pit-lane o estadios ajenos", () => {
  for (const [id, perfil] of Object.entries(TRACK_VISUALS)) {
    const def = JSON.parse(readFileSync(`data/circuitos/${id}.json`, "utf8"));
    const env = JSON.parse(readFileSync(`public/assets/env-tracks/${id}.json`, "utf8"));
    const pista = buildTrack(def);
    const street = def.urbano !== undefined ? def.urbano === true : env.tipo === "urbano";
    const gradas: [number, number, number, number, number, string][] = env.gradas ?? [];
    if (street || perfil.ignoreOsmGradas || gradas.length < 2) continue;
    const PS = def.boxes.lado === "izquierda" ? -1 : 1;
    const n = pista.xs.length;
    const pit: [number, number][] = env.pit ?? [];
    const proj = (gx: number, gy: number) => {
      let bi = 0, bd2 = Infinity;
      for (let i = 0; i < n; i++) {
        const d2 = (pista.xs[i] - gx) ** 2 + (pista.ys[i] - gy) ** 2;
        if (d2 < bd2) { bd2 = d2; bi = i; }
      }
      const i1 = (bi + 1) % n;
      const tx = pista.xs[i1] - pista.xs[bi], ty = pista.ys[i1] - pista.ys[bi];
      const tl = Math.hypot(tx, ty) || 1;
      const lat = (gx - pista.xs[bi]) * (ty / tl) + (gy - pista.ys[bi]) * (-tx / tl);
      return { bi, lat, d: Math.sqrt(bd2), tx: tx / tl, ty: ty / tl };
    };
    gradas.forEach(([gx, gy, glen, gdep, ang, gname], idx) => {
      const p0 = proj(gx, gy);
      let ux = Math.cos(ang), uy = Math.sin(ang);
      let vx = -Math.sin(ang), vy = Math.cos(ang);
      if (vx * (pista.xs[p0.bi] - gx) + vy * (pista.ys[p0.bi] - gy) < 0) {
        vx = -vx; vy = -vy; ux = -ux; uy = -uy;
      }
      const angGr = Math.acos(Math.min(1, Math.abs(ux * p0.tx + uy * p0.ty))) * (180 / Math.PI);
      if (!esGradaOsmValida(p0.d, angGr, gname)) return;
      const D = (gname || "").toLowerCase().includes("mitte") ? Math.min(gdep, 17) : Math.max(12, Math.min(30, gdep));
      // Comprobar distancia mínima de la huella (con el mismo retranqueo máximo de map3d) al asfalto y al pit-lane
      const bxv = -vx, byv = -vy;
      let fx0 = gx - bxv * (D * 0.5), fy0 = gy - byv * (D * 0.5);
      let push = 0;
      for (const fl of [-0.48, -0.24, 0, 0.24, 0.48]) {
        for (const fd of [0, D]) {
          const px = fx0 + ux * (fl * glen) + bxv * fd, py = fy0 + uy * (fl * glen) + byv * fd;
          const pt = proj(px, py);
          const req = pista.wReal * pista.wr[pt.bi] + 3.5;
          if (pt.d < req) push = Math.max(push, Math.min(36, req - pt.d + 1.5));
          if (pit.length >= 6) {
            const dp = Math.min(...pit.map(([qx, qy]) => Math.hypot(px - qx, py - qy)));
            if (dp < 13) push = Math.max(push, Math.min(36, 13 - dp + 1.5));
          }
        }
      }
      fx0 += bxv * push; fy0 += byv * push;
      for (const fl of [-0.45, 0, 0.45]) {
        for (const fd of [0, D * 0.5]) {
          const px = fx0 + ux * (fl * glen) + bxv * fd, py = fy0 + uy * (fl * glen) + byv * fd;
          const pt = proj(px, py);
          assert.ok(pt.d >= pista.wReal * pista.wr[pt.bi] + 2.0, `${id} grada #${idx} pisa asfalto (${pt.d.toFixed(1)}m, side=${Math.sign(pt.lat * PS)})`);
          if (pit.length >= 6) {
            const dp = Math.min(...pit.map(([qx, qy]) => Math.hypot(px - qx, py - qy)));
            assert.ok(dp >= 10.0, `${id} grada #${idx} pisa pit-lane (${dp.toFixed(1)}m)`);
          }
        }
      }
    });
  }
});

test("todas las polilíneas OSM de boxes arrancan cerca de pista, no cruzan al otro lado y no tienen desvíos", () => {
  for (const [id, perfil] of Object.entries(TRACK_VISUALS)) {
    const def = JSON.parse(readFileSync(`data/circuitos/${id}.json`, "utf8"));
    const env = JSON.parse(readFileSync(`public/assets/env-tracks/${id}.json`, "utf8"));
    const pit: [number, number][] = env.pit ?? [];
    if (pit.length < 6) continue;
    const pista = buildTrack(def);
    const PS = def.boxes.lado === "izquierda" ? -1 : 1;
    const n = pista.xs.length;
    const proj = (gx: number, gy: number) => {
      let bi = 0, bd2 = Infinity;
      for (let i = 0; i < n; i++) {
        const d2 = (pista.xs[i] - gx) ** 2 + (pista.ys[i] - gy) ** 2;
        if (d2 < bd2) { bd2 = d2; bi = i; }
      }
      const i1 = (bi + 1) % n;
      const tx = pista.xs[i1] - pista.xs[bi], ty = pista.ys[i1] - pista.ys[bi];
      const tl = Math.hypot(tx, ty) || 1;
      const lat = (gx - pista.xs[bi]) * (ty / tl) + (gy - pista.ys[bi]) * (-tx / tl);
      return { s: bi * pista.ds, lat, d: Math.sqrt(bd2) };
    };
    const pStart = proj(pit[0][0], pit[0][1]), pEnd = proj(pit.at(-1)![0], pit.at(-1)![1]);
    assert.ok(pStart.d <= 5.0, `${id} entrada pit OSM a ${pStart.d.toFixed(1)}m`);
    assert.ok(pEnd.d <= 5.0, `${id} salida pit OSM a ${pEnd.d.toFixed(1)}m`);
    pit.forEach(([px, py], k) => {
      const pr = proj(px, py);
      assert.ok(pr.lat * PS >= -1.5, `${id} pit[${k}] cruza al lado contrario (${(pr.lat * PS).toFixed(1)}m)`);
    });
    if (id === "fuji") {
      // Comprobar que el tramo de garajes no se desvía > 22 m del eje
      const midPts = pit.slice(5, 16);
      assert.ok(midPts.every(([px, py]) => proj(px, py).d < 22), "Fuji recta de boxes alineada");
    }
    assert.ok(perfil.biome.length > 0);
  }
});

test("progresoBoxesReal mantiene continuidad sin saltos en los tres regímenes", () => {
  // 1. Entrada temprana (sEntry < simEntry) y salida tardía (sExit > simExit)
  const cfg1 = { L: 5000, sEntry: 4400, sExit: 500, simEntry: 4600, simExit: 300, uSimEntry: 0.18, uSimExit: 0.82, uGar: 0.5 };
  const appEnd = progresoBoxesReal({ ...cfg1, s: 4599, phase: "entry_approach" });
  const pitStart = progresoBoxesReal({ ...cfg1, s: 4600, phase: "pit", f: 0, fq: 0.35, A: 0.35, B: 0.65, uQ: 0.5 });
  assert.ok(appEnd.activo && pitStart.usarReal);
  assert.ok(Math.abs(pitStart.u - cfg1.uSimEntry) < 0.01);

  const pitEnd = progresoBoxesReal({ ...cfg1, s: 300, phase: "pit", f: 1, fq: 0.35, A: 0.35, B: 0.65, uQ: 0.5 });
  const mergeStart = progresoBoxesReal({ ...cfg1, s: 301, phase: "exit_merge" });
  assert.ok(mergeStart.activo && Math.abs(pitEnd.u - cfg1.uSimExit) < 0.01);
  assert.equal(progresoBoxesReal({ ...cfg1, s: 510, phase: "exit_merge" }).activo, false);
  assert.equal(progresoBoxesReal({ ...cfg1, s: cfg1.simExit - 3, phase: "exit_merge" }).activo, true);
  const medio = progresoBoxesReal({ ...cfg1, s: (cfg1.simExit + cfg1.sExit) / 2, phase: "exit_merge" });
  assert.ok(Math.abs(medio.u - (cfg1.uSimExit + 1) / 2) < 1e-6);

  // 2. Entrada tardía (sEntry > simEntry)
  const cfg2 = { L: 5000, sEntry: 4700, sExit: 300, simEntry: 4600, simExit: 300, uSimEntry: 0, uSimExit: 1, uGar: 0.5, laneLen: 700 };
  const early = progresoBoxesReal({ ...cfg2, s: 4650, phase: "pit", f: 0.04, fq: 0.35, A: 0.35, B: 0.65, uQ: 0.5, g: 0.05 });
  assert.equal(early.usarReal, false);
  const entered = progresoBoxesReal({ ...cfg2, s: 4720, phase: "pit", f: 0.15, fq: 0.35, A: 0.35, B: 0.65, uQ: 0.5, g: 0.16 });
  assert.equal(entered.usarReal, true);
  assert.ok(entered.u >= 0 && entered.u < 0.12);

  // La frenada dura hasta el cajón: ni llega antes de tiempo ni acelera al entrar en el carril real.
  const uEn = (f: number) => {
    const g = 0.4 * (1 - (1 - f / 0.35) ** 2);
    return progresoBoxesReal({ ...cfg2, s: 0, phase: "pit", f, fq: 0.35, A: 0.35, B: 0.65, uQ: 0.5, g, gq: 0.4 });
  };
  assert.ok(uEn(0.2).u < 0.45 && uEn(0.349).u > 0.49);
  let paso = Infinity, previo: number | null = null;
  for (let f = 0; f < 0.35; f += 0.01) {
    const q = uEn(f);
    if (!q.usarReal) continue;
    if (previo !== null) { assert.ok(q.u - previo <= paso + 1e-6, "acelera dentro del carril"); paso = q.u - previo; }
    previo = q.u;
  }
});

test("alturaMuroPitSintetico solo levanta el muro cuando el carril de asfalto ya queda por fuera", () => {
  const PIT_OFF = 2.15;
  const o = 1.0 + (PIT_OFF - 0.55 - 1.0) * 0.5; // 1.30
  for (let r = 0; r <= 1.0; r += 0.02) {
    const h = alturaMuroPitSintetico(r, PIT_OFF, 6.0, false);
    if (h > 0) {
      assert.ok(r * PIT_OFF - 0.55 > o + 0.18 / 6.0, `muro invade asfalto en r=${r.toFixed(2)}`);
    }
  }
  assert.equal(alturaMuroPitSintetico(1.0, PIT_OFF, 6.0, true), 0);
});
