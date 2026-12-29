import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { estiloPeloMPFB2, HITOS_MPFB2, listarRostrosV2 } from "../src/paddock/rostroMPFB2";
import { CLIPS_ACCESORIOS_V2, CLIPS_V2 } from "../src/paddock/animacionesV2";
import { elegirLodPersonajeV2, trajeParaRolV2 } from "../src/paddock/personajesV2";
import {
  aplicarExpresionMPFB2,
  calcularEstadoFacialV2,
  parpadeoNatural,
  SHAPE_KEYS_V2,
  textoAVisemas,
} from "../src/paddock/expresionesV2";
import { TODOS_LOS_ROLES } from "../src/paddock/personajes";

describe("Personajes v2 · Base humana MPFB2 y 2 LODs (PLAN-PERSONAJES-V2.md, fase 1)", () => {
  const dir = path.resolve("public/assets/paddock/personajes/v2");
  const catPath = path.join(dir, "catalogo.json");

  it("genera hombre y mujer distintos en HI (~10-12k tris) y LO (~2,5-3k tris) con 53 huesos", () => {
    assert.ok(fs.existsSync(catPath), "Falta public/assets/paddock/personajes/v2/catalogo.json");
    const cat = JSON.parse(fs.readFileSync(catPath, "utf8"));
    const h = cat.sexos.hombre;
    const m = cat.sexos.mujer;
    assert.ok(h && m, "Faltan entradas de hombre y mujer en catalogo.json");
    assert.notEqual(h.hi.hash, m.hi.hash, "Hombre y mujer deben tener proporciones distintas");
    assert.equal(h.huesos, 53);
    assert.equal(m.huesos, 53);

    for (const [nombre, sx] of [["hombre", h], ["mujer", m]] as const) {
      assert.ok(sx.hi.tris_ejemplo >= 8000 && sx.hi.tris_ejemplo <= 16000, `${nombre} HI tris fuera de rango: ${sx.hi.tris_ejemplo}`);
      assert.ok(sx.lo.tris_ejemplo >= 1800 && sx.lo.tris_ejemplo <= 7000 && sx.lo.tris_ejemplo < sx.hi.tris_ejemplo * 0.6, `${nombre} LO tris fuera de rango: ${sx.lo.tris_ejemplo}`);
      assert.ok(fs.existsSync(path.join(dir, sx.hi.glb)), `Falta ${sx.hi.glb}`);
      assert.ok(fs.existsSync(path.join(dir, sx.lo.glb)), `Falta ${sx.lo.glb}`);
    }
    const totalKb = h.hi.kb + h.lo.kb + m.hi.kb + m.lo.kb;
    assert.ok(totalKb <= 3500, `Peso total de mallas demasiado alto: ${totalKb} KB`);
  });

  it("incluye la licencia CC0 de MPFB2/MakeHuman", () => {
    const lic = path.resolve("public/assets/LICENCIA-MPFB2.txt");
    assert.ok(fs.existsSync(lic), "Falta public/assets/LICENCIA-MPFB2.txt");
    assert.ok(fs.readFileSync(lic, "utf8").includes("CC0"));
  });

  it("expone todos los rostros reconocibles (pilotos, jefes y prensa) y hitos MPFB2 ordenados (fase 2)", () => {
    const rostros = listarRostrosV2();
    const porRol = { piloto: 0, jefe: 0, periodista: 0 };
    for (const r of rostros) {
      if (r.ficha.rol in porRol) porRol[r.ficha.rol as keyof typeof porRol]++;
      assert.ok(r.clave.includes(":"), `Clave inválida: ${r.clave}`);
    }
    assert.ok(porRol.piloto >= 22, `Se esperaban los 22 pilotos, hay ${porRol.piloto}`);
    assert.ok(rostros.some((r) => r.ficha.id === "alonso"), "Falta Fernando Alonso");
    assert.ok(rostros.some((r) => r.ficha.id === "hamilton"), "Falta Lewis Hamilton");
    assert.ok(rostros.some((r) => r.ficha.id === "max"), "Falta Max Verstappen");
    assert.ok(porRol.jefe >= 8, `Se esperaban >= 8 jefes, hay ${porRol.jefe}`);
    assert.ok(porRol.periodista >= 4, `Se esperaban >= 4 periodistas, hay ${porRol.periodista}`);
    assert.ok(
      HITOS_MPFB2.frente < HITOS_MPFB2.ojos &&
      HITOS_MPFB2.ojos < HITOS_MPFB2.nariz &&
      HITOS_MPFB2.nariz < HITOS_MPFB2.labios &&
      HITOS_MPFB2.labios < HITOS_MPFB2.menton,
      "Los hitos faciales MPFB2 deben ir ordenados de coronilla a mentón",
    );

    const lobato = rostros.find((r) => r.ficha.id === "antonio-lobato")!;
    const newey = rostros.find((r) => r.ficha.id === "adrian-newey")!;
    const leclerc = rostros.find((r) => r.ficha.id === "charles-leclerc")!;
    assert.equal(estiloPeloMPFB2(lobato.ficha).malla, "Pelo_calvo");
    assert.equal(estiloPeloMPFB2(lobato.ficha).mostrarCasquete, false);
    assert.equal(estiloPeloMPFB2(newey.ficha).malla, "Pelo_calvo");
    assert.notEqual(estiloPeloMPFB2(leclerc.ficha).malla, "Pelo_calvo");
  });

  it("incluye animaciones.glb con los 21 clips (11 mocap + 10 accesorios IK) y licencia CMU (fases 3-4)", () => {
    const animGlb = path.join(dir, "animaciones.glb");
    const animJson = path.join(dir, "animaciones.json");
    const licCmu = path.resolve("public/assets/LICENCIA-CMU-MOCAP.txt");
    assert.ok(fs.existsSync(animGlb), "Falta animaciones.glb");
    assert.ok(fs.existsSync(animJson), "Falta animaciones.json");
    assert.ok(fs.existsSync(licCmu), "Falta LICENCIA-CMU-MOCAP.txt");
    assert.ok(fs.readFileSync(licCmu, "utf8").includes("mocap.cs.cmu.edu"));

    const meta = JSON.parse(fs.readFileSync(animJson, "utf8"));
    assert.equal(meta.fps, 24);
    assert.ok(meta.kb > 50 && meta.kb <= 1400, `Peso de animaciones.glb fuera de rango: ${meta.kb} KB`);
    assert.equal(CLIPS_ACCESORIOS_V2.length, 10);
    for (const nombre of CLIPS_V2) {
      const c = meta.clips[nombre];
      assert.ok(c, `Falta el clip ${nombre} en animaciones.json`);
      assert.ok(c.frames >= 20 && c.duracion_s >= 0.8, `Clip ${nombre} demasiado corto`);
    }
  });

  it("conmuta LOD HI/LO con histéresis en 10 m, calidad baja móvil y resuelve ropa para todos los roles (fase 5)", () => {
    assert.equal(elegirLodPersonajeV2(4, false, false), "hi");
    assert.equal(elegirLodPersonajeV2(14, false, false), "lo");
    // Histéresis entre 9.5 y 11.5 m: conserva el LOD previo para evitar parpadeos
    assert.equal(elegirLodPersonajeV2(10.5, false, false, "hi"), "hi");
    assert.equal(elegirLodPersonajeV2(10.5, false, false, "lo"), "lo");
    assert.equal(elegirLodPersonajeV2(12.0, false, false, "hi"), "lo");
    assert.equal(elegirLodPersonajeV2(8.5, false, false, "lo"), "hi");
    // Escenas fijas en HI salvo calidad baja móvil
    assert.equal(elegirLodPersonajeV2(25, true, false), "hi");
    assert.equal(elegirLodPersonajeV2(3, true, true), "lo");

    for (const rol of TODOS_LOS_ROLES) {
      for (const sexo of ["hombre", "mujer"] as const) {
        const cfg = trajeParaRolV2(rol, sexo);
        assert.ok(cfg.traje.startsWith("Traje_"), `Traje inválido para ${rol}/${sexo}`);
        assert.ok(cfg.calzado.startsWith("Calzado_"), `Calzado inválido para ${rol}/${sexo}`);
        assert.ok(cfg.cinturaY >= 0.65 && cfg.cinturaY <= 1.1, `Cintura fuera de rango para ${rol}/${sexo}`);
      }
    }
  });

  it("exporta los 8 shape keys faciales en HI (0 en LO) y calcula parpadeo, visemas y emociones (fase 6)", () => {
    const leerJsonGlb = (ruta: string) => {
      const buf = fs.readFileSync(ruta);
      const len = buf.readUInt32LE(12);
      return JSON.parse(buf.subarray(20, 20 + len).toString("utf8"));
    };

    for (const sexo of ["hombre", "mujer"] as const) {
      const gltfHi = leerJsonGlb(path.join(dir, `${sexo}_hi.glb`));
      const mallaCab = gltfHi.meshes.find((m: any) => Array.isArray(m.extras?.targetNames) && m.extras.targetNames.includes("parpadeo"));
      assert.ok(mallaCab, `Falta malla con shape keys faciales en ${sexo}_hi.glb`);
      for (const clave of SHAPE_KEYS_V2) {
        assert.ok(mallaCab.extras.targetNames.includes(clave), `Falta shape key ${clave} en ${sexo}_hi.glb`);
      }

      const gltfLo = leerJsonGlb(path.join(dir, `${sexo}_lo.glb`));
      const conMorphLo = gltfLo.meshes.some((m: any) => Array.isArray(m.extras?.targetNames) && m.extras.targetNames.length > 0);
      assert.equal(conMorphLo, false, `${sexo}_lo.glb no debe incluir morph targets`);
    }

    const vis = textoAVisemas("¡Vamos, ritmo fuerte en Boxes!");
    assert.ok(vis.includes("A") && vis.includes("O") && vis.includes("E") && vis.includes("M") && vis.includes("F"));
    assert.ok(vis.includes(null), "Debe incluir pausas entre palabras");

    // Parpadeo natural: en un tramo de 6 s debe producir al menos un pico > 0.7 y volver a 0
    let maxParp = 0;
    let minParp = 1;
    for (let t = 0; t < 6; t += 0.02) {
      const p = parpadeoNatural(t, 12);
      if (p > maxParp) maxParp = p;
      if (p < minParp) minParp = p;
    }
    assert.ok(maxParp > 0.7 && minParp === 0, `Parpadeo fuera de rango: min=${minParp}, max=${maxParp}`);

    const eSonrisa = calcularEstadoFacialV2({ tiempo: 1.0, semilla: 5, habla: false, emocion: "sonrisa" });
    assert.ok(eSonrisa.sonrisa > 0.7 && eSonrisa.enfado === 0);

    const eEnfado = calcularEstadoFacialV2({ tiempo: 1.0, semilla: 5, habla: false, emocion: "enfado" });
    assert.ok(eEnfado.enfado > 0.7 && eEnfado.sonrisa === 0);

    const eHabla = calcularEstadoFacialV2({ tiempo: 0.1, semilla: 5, habla: true, apertura: 1, texto: "aaa" });
    assert.ok(eHabla.visema_A > 0.7);

    const dict = Object.fromEntries(SHAPE_KEYS_V2.map((k, i) => [k, i]));
    const inf = new Array(SHAPE_KEYS_V2.length).fill(0);
    aplicarExpresionMPFB2({ morphTargetDictionary: dict, morphTargetInfluences: inf }, eSonrisa, 1);
    assert.equal(inf[dict.sonrisa], eSonrisa.sonrisa);
  });
});

it("los ciclos de marcha, conversación y taller vuelven a la postura inicial sin saltos", async () => {
  // @ts-expect-error Three no distribuye tipos para este cargador en la versión del juego.
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const { prepararClipsV2 } = await import("../src/paddock/animacionesV2");
  const archivo = fs.readFileSync("public/assets/paddock/personajes/v2/animaciones.glb");
  const modelo = await new GLTFLoader().parseAsync(Uint8Array.from(archivo).buffer, "");
  const fuentes = new Map<string, any>();
  for (const clip of modelo.animations) fuentes.set(clip.name, clip);
  fuentes.set("andar_formal", fuentes.get("andar"));
  const clips = prepararClipsV2(fuentes, modelo.scene);
  for (const nombre of ["andar", "andar_formal", "hablar_explica", "hablar_enfatico", "mecanico", "agachado"]) {
    const clip = clips.get(nombre);
    assert.ok(clip);
    for (const pista of clip.tracks) {
      const v = pista.values, n = pista.getValueSize();
      assert.ok(v.every(Number.isFinite), nombre + " " + pista.name);
      for (let i = 0; i < n; i++) {
        assert.ok(Math.abs(v[i] - v[v.length - n + i]) < 1e-5, nombre + " " + pista.name);
      }
    }
  }
});

it("clips.bin guarda los mismos clips que salen de ajustar la captura", async () => {
  const { clipsRecienAjustados, RUTA_CLIPS } = await import("../scripts/clips-paddock");
  const { leeClips } = await import("../src/paddock/clipsListosV2");
  const guardados = leeClips(Uint8Array.from(fs.readFileSync(RUTA_CLIPS)).buffer) as any, nuevos = await clipsRecienAjustados() as any;
  const igual = (a: ArrayLike<number>, b: ArrayLike<number>, que: string) => {
    assert.equal(a.length, b.length, que);
    for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] - b[i]) < 1e-3, `${que}: repetir npx tsx scripts/clips-paddock.ts`);
  };
  for (const sexo of ["hombre", "mujer"]) {
    assert.deepEqual([...guardados.clips[sexo].keys()], [...nuevos.clips[sexo].keys()]);
    for (const [nombre, clip] of nuevos.clips[sexo]) {
      const g = guardados.clips[sexo].get(nombre);
      igual([g.duration], [clip.duration], nombre);
      assert.deepEqual(g.tracks.map((t: any) => t.name), clip.tracks.map((t: any) => t.name));
      clip.tracks.forEach((t: any, i: number) => {
        igual(g.tracks[i].times, t.times, `${nombre} ${t.name}`);
        igual(g.tracks[i].values, t.values, `${nombre} ${t.name}`);
      });
    }
    assert.deepEqual([...guardados.accesorios[sexo].keys()], [...nuevos.accesorios[sexo].keys()]);
    for (const [n, a] of nuevos.accesorios[sexo]) {
      assert.equal(guardados.accesorios[sexo].get(n).hueso, a.hueso);
      igual(guardados.accesorios[sexo].get(n).matriz.elements, a.matriz.elements, n);
    }
  }
});
