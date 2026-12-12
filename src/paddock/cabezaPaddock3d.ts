// @ts-nocheck (Three.js sin declaraciones en este proyecto)
import * as T from "three";
import { seccion } from "./primerosPlanos3d";
import { bajaMandibula } from "./gestos";
import { retratoDe } from "./retratos";

type PuntoUV = [x: number, y: number];

export interface FichaCabeza {
  id: string;
  nombre: string;
  rol: "piloto" | "jefe" | "periodista";
  // Píxeles medidos sobre el WebP de 768 px, desde la esquina superior izquierda.
  eje: number;
  iris: PuntoUV;
  nariz: number;
  labios: number;
  menton: number;
  frente: number;
  oreja: PuntoUV;
  piel: PuntoUV;
  pelo: PuntoUV;
  tono: string;
  // Altura de la línea central, volumen, entradas, caída en la nuca, dirección del peinado.
  corte: [linea: number, volumen: number, entradas: number, nuca: number, direccion: number];
  // Punta de la nariz, altura del mentón, profundidad del cráneo, separación de orejas.
  relieve: [nariz: number, menton: number, nuca: number, orejas: number];
  gafas?: "finas" | "redondas" | "gruesas" | "sol";
  cascos?: boolean;
}

type Hitos = [eje: number, xIris: number, yIris: number, nariz: number, labios: number, menton: number, frente: number];

export function fichasDelRol(rol: FichaCabeza["rol"]) {
  return (id: string, nombre: string, hitos: Hitos, oreja: PuntoUV, piel: PuntoUV, pelo: PuntoUV,
    tono: string, corte: FichaCabeza["corte"], relieve: FichaCabeza["relieve"],
    accesorios: Pick<FichaCabeza, "gafas" | "cascos"> = {}): FichaCabeza => {
    const [eje, xIris, yIris, nariz, labios, menton, frente] = hitos;
    return { id, nombre, rol, eje, iris: [xIris, yIris], nariz, labios, menton, frente, oreja, piel, pelo, tono, corte, relieve, ...accesorios };
  };
}

const suave = T.MathUtils.smoothstep;
const lerp = T.MathUtils.lerp;
const campana = (x: number) => Math.exp(-x * x);

export function cabezaPaddock(ficha: FichaCabeza, cerca: boolean) {
  const cara = retratoDe(ficha.rol, ficha.nombre)!;
  const { corte, relieve } = ficha;
  const [linea, volumen, entradas, nuca, direccion] = corte;
  const oscuro = new T.Color("#2b2b2c");
  const pos: number[] = [], uv: number[] = [], lateral: number[] = [], color: number[] = [];
  const indices: number[] = [], parpadeo: number[] = [], gesto: number[] = [], boca: number[] = [];
  const costuras: [number, number][] = [];
  const ojoY = 111, narizY = 77, labioY = 49;
  const ojoX = cara.ojos - 2;
  const orejaX = 75 * cara.ancho + relieve[3];
  const anchoFoto = (ficha.iris[0] - ficha.eje) / ojoX;
  const hitos = [[0, ficha.menton], [labioY, ficha.labios], [narizY, ficha.nariz],
    [ojoY, ficha.iris[1]], [linea, ficha.frente], [216, Math.max(12, ficha.frente - 77)]];

  function vertical(y: number) {
    let i = 1;
    while (i < hitos.length - 1 && y > hitos[i][0]) i++;
    const [y0, v0] = hitos[i - 1], [y1, v1] = hitos[i];
    return lerp(v0, v1, T.MathUtils.clamp((y - y0) / (y1 - y0), 0, 1));
  }

  function punto(x, y, z, u, v, mezcla = 0, luz = 1, cierre = 0, sonrisa = 0, tinte = null, vello = 0) {
    pos.push(x * .001, y * .001, z * .001);
    uv.push(T.MathUtils.clamp(u, 1, 766) / 768, 1 - T.MathUtils.clamp(v, 1, 766) / 768);
    lateral.push(mezcla, vello);
    color.push(luz * (tinte?.r ?? 1), luz * (tinte?.g ?? 1), luz * (tinte?.b ?? 1));
    parpadeo.push(0, cierre * .001, 0);
    gesto.push(Math.sign(x) * sonrisa * .0004, sonrisa * .001, -sonrisa * .00045);
    boca.push(...bajaMandibula(x, y, z, labioY));
  }

  function superficie(columnas: number, filas: number, crear, periodica = true) {
    const base = pos.length / 3;
    for (let j = 0; j <= filas; j++) for (let i = 0; i <= columnas; i++) {
      crear(i / columnas, j / filas);
      if (!i || !j) continue;
      const k = base + j * (columnas + 1) + i;
      indices.push(k - columnas - 2, k - columnas - 1, k - 1, k - 1, k - columnas - 1, k);
    }
    if (periodica) for (let j = 0; j <= filas; j++) {
      const inicio = base + j * (columnas + 1);
      costuras.push([inicio, inicio + columnas]);
    }
  }

  function craneo(y: number, a: number, extra = 0) {
    const [, semiancho, frente, occipital] = seccion(y);
    const f = Math.cos(a);
    const mandibula = 1 - suave(y, 22, 100);
    const w = Math.max(.02, semiancho * cara.ancho * lerp(1, cara.mandibula, mandibula) + extra);
    const fondo = occipital + relieve[2] * suave(y, 40, 165);
    const centro = (frente + fondo) / 2;
    return [w * Math.sin(a), centro + ((frente - fondo) / 2 + extra) * (f > 0 ? f ** .76 : f)];
  }

  superficie(cerca ? 98 : ficha.cascos ? 30 : 34, cerca ? 64 : 21, (s, t) => {
    const q = 2 * s - 1;
    const a = Math.PI * (.39 * q + .61 * q ** 3);
    const f = Math.cos(a);
    const y = t < .75 ? -4 + 192 * t : 140 + (t - .75) * 304;
    const [x, base] = craneo(y, a);
    const d = Math.abs(x);
    const relieveLocal = (cx, cy, ancho, alto) => campana((d - cx) / ancho) * campana((y - cy) / alto);
    const frontal = suave(f, 0, .6);
    const z = base + frontal * (
      6 * relieveLocal(44, 94, 19, 17) - 6 * relieveLocal(ojoX, ojoY, 17, 11)
      + 3 * relieveLocal(ojoX, ojoY, 13, cara.apertura * .63)
      + cara.ceja * relieveLocal(ojoX - 2, 124, 22, 6)
      + (cara.punta * .72 + relieve[0]) * relieveLocal(0, 94, cara.nariz * .62, 24)
      + cara.punta * .63 * relieveLocal(0, 82, cara.nariz * .76, 8)
      + 6 * relieveLocal(cara.nariz * .72, narizY, 5, 5) - 2.5 * relieveLocal(10, 74, 4, 2.5)
      + 3 * relieveLocal(6, 53, cara.boca * .67, 4) + 4 * relieveLocal(0, 44, cara.boca * .68, 5)
      - 2 * relieveLocal(0, labioY, cara.boca, 1.65) - 3 * relieveLocal(cara.boca, labioY, 5, 6)
      + (cara.menton - 15) * .44 * relieveLocal(0, 15, 25, 10));
    const referenciaX = (ojoX + 8) * anchoFoto;
    const limite = Math.max(referenciaX + 10, (ficha.oreja[0] - ficha.eje - 24) * (.78 + .22 * suave(y, 10, 87)));
    const margen = limite - referenciaX;
    const uLineal = d * anchoFoto;
    const du = uLineal < referenciaX ? uLineal : referenciaX + margen * (1 - Math.exp(-(uLineal - referenciaX) / margen));
    // Impide que el borde oscuro de la órbita se estire hacia la oreja.
    const orbita = campana((y - ojoY) / 22);
    const mezcla = suave(Math.abs(a), lerp(.76, .64, orbita), lerp(1.87, 1.29, orbita));
    const bordeBarba = 19 + 26 * campana((Math.abs(a) - 1.14) / .64);
    const barba = cara.vello === "barba" ? .49 : cara.vello === "sombra" ? .16 : cara.vello === "perilla" ? .15 : 0;
    const vello = barba * (1 - suave(y, bordeBarba - 12, bordeBarba + 8)) * (1 - suave(Math.abs(a), 1.49, 1.79));
    const cierre = frontal * (ojoY - y - 2) * (1 - suave(Math.abs(y - ojoY), 5, 13))
      * (1 - suave(Math.abs(d - ojoX), 11, 18));
    punto(x, y + relieve[1] * (1 - suave(y, 0, 58)), z, ficha.eje + Math.sign(x) * du,
      vertical(y), mezcla, .87 + .09 * frontal, cierre, frontal * 2.6 * relieveLocal(cara.boca - 3, labioY, 11, 12), null, vello);
  });

  superficie(cerca ? 28 : 18, 5, (s, t) => {
    const a = s * 2 * Math.PI, r = (44 + 12 * (1 - t) ** 3 - 10 * t ** 5) * cara.ancho;
    const [u, v] = ficha.piel;
    const f = Math.cos(a), tendon = .035 * Math.cos(2 * a + t * 1.7) * Math.sin(t * Math.PI);
    punto(r * Math.sin(a), -110 + (169 - 26 * f) * t, -15 + 19 * t + (r + 3) * (f + tendon),
      u + 14 * Math.sin(a), v + 18 * t, .36, .72 + .08 * t);
  });

  for (const lado of [-1, 1]) {
    superficie(cerca ? 24 : 12, cerca ? 16 : 9, (s, t) => {
      const a = -lado * s * 2 * Math.PI, b = Math.PI * (t - .5);
      const h = Math.sin(b), l = Math.sin(a) * Math.cos(b);
      const pabellon = 4 * campana((Math.hypot(l, h) - .77) / .12);
      const concha = 2.5 * campana((l + .15) / .37) * campana((h + .16) / .37);
      const x = orejaX + Math.cos(a) * Math.cos(b) * (7.5 + pabellon - concha) + 3 * h;
      const du = ficha.oreja[0] - ficha.eje;
      punto(lado * x, 88 + (27 + relieve[3] * .6) * h, 5 - 8 * h + 15 * l,
        ficha.eje + lado * (du + 14 * l), ficha.oreja[1] - 33 * h, .12, .81 + .08 * Math.cos(a) - .03 * concha);
    });
  }

  function nacimiento(a: number) {
    const f = Math.cos(a);
    return (linea + nuca) / 2 + (linea - nuca) / 2 * f + entradas * campana((Math.abs(a) - .76) / .31)
      + 1.7 * Math.sin(13 * a) + .55 * Math.sin(23 * a);
  }

  if (volumen > 0) {
    const calvicie = volumen < 2.5;
    const rizos = cara.peinado === "rizos";
    superficie(cerca ? 64 : 26, cerca ? 18 : 8, (s, t) => {
      const a = calvicie ? lerp(1, 2 * Math.PI - 1, s) : (2 * s - 1) * Math.PI;
      const f = Math.cos(a), base = nacimiento(a);
      const alto = calvicie ? base + 34 * Math.sin(Math.PI * s) ** .58 : 216;
      const y = lerp(base, alto, t);
      const veta = Math.sin((rizos ? 19 : 23) * a + t * (7 + 4 * direccion)) + .45 * Math.sin(31 * a - 9 * t);
      const coronilla = 1 - t ** 6;
      const volumenLocal = volumen * lerp(.35, 1, suave(f, -.65, .89)) * Math.sin(t * Math.PI);
      const extra = calvicie ? .7 : (.70 + (volumenLocal + (rizos ? 1.3 : .43) * veta) * suave(t, 0, .20)) * coronilla;
      const [x, z] = craneo(y, a, extra);
      const [u, v] = ficha.pelo;
      const foto = calvicie ? 0 : suave(f, .28, .85);
      const fotoU = ficha.eje + x * 1.63;
      const fotoV = lerp(ficha.frente - 18, Math.max(45, v - 50), t);
      const escala = calvicie ? .36 : volumen < 9 ? .70 : 1;
      const lateralU = u + escala * (19 * Math.sin(4 * a + 5.2 * t) + 10 * Math.sin(9 * a - 3.2 * t));
      const lateralV = v + escala * (11 * Math.sin(7 * a + 4.7 * t) + 7 * Math.sin(13 * a - 4.2 * t));
      const mezcla = calvicie ? 1 - .63 * Math.sin(t * Math.PI) ** .6 * Math.sin(s * Math.PI) ** .5 : 0;
      punto(x + direccion * t * 3, y + (calvicie ? 0 : volumen * t * (.39 + .27 * f * (1 - t))), z,
        lerp(lateralU, fotoU, foto), lerp(lateralV, fotoV, foto), mezcla, .86 + .07 * f + .065 * veta);
    }, !calvicie);
    const mechones = cerca && volumen > 7 ? (ficha.gafas ? 11 : rizos ? 17 : 14) : 0;
    for (let i = 0; i < mechones; i++) {
      const a0 = -1.02 + 2.04 * (i / (mechones - 1));
      superficie(7, 9, (s, t) => {
        const radio = Math.max(.015, Math.sin(Math.PI * t) ** .68);
        const a = a0 + t * direccion * .42 + (rizos ? .08 : .035) * Math.sin(9 * t + i);
        const y = Math.min(215, nacimiento(a) + 8 + (35 + 8 * Math.sin(3 * i)) * t);
        const arco = s * 2 * Math.PI;
        const [x, z] = craneo(y, a, volumen * Math.sin(t * 2.6) * 1.1 + (rizos ? 3.7 : 2.35) * radio * Math.cos(arco));
        punto(x + (rizos ? 5.2 : 3.4) * radio * Math.sin(arco), y + volumen * .22 * t, z,
          ficha.eje + x * 1.55, lerp(ficha.frente - 30, ficha.pelo[1] - 22, t), 0, .90 + .07 * Math.cos(arco));
      });
    }
    if (nuca < 55 && !calvicie) {
      const cantidad = cerca ? 7 : 3;
      for (let i = 0; i < cantidad; i++) superficie(cerca ? 6 : 4, cerca ? 6 : 3, (s, t) => {
        const giro = s * Math.PI * 2;
        const radio = Math.max(.02, Math.sin(Math.PI * t) ** .65);
        const a = lerp(1.49, 4.78, (i + .5) / cantidad) + direccion * (t - .5) * .35 + .075 * Math.sin(6 * t + i);
        const y = lerp(nuca - 6 - 4 * Math.cos(i * 3), 135, t);
        const [x, z] = craneo(y, a + .09 * radio * Math.sin(giro), radio * (7 + 5 * Math.cos(giro)));
        punto(x, y, z, ficha.pelo[0] + 10 * Math.cos(giro + i), ficha.pelo[1] + 10 * Math.sin(i + 7 * t), 0,
          .69 + .21 * t + .09 * Math.cos(giro));
      });
    }
  }

  function tubo(curva, grosor: number, pasos: number) {
    superficie(cerca ? 8 : 5, pasos, (s, t) => {
      const a = s * Math.PI * 2;
      const [x, y, z, dx, dy] = curva(t);
      punto(x + grosor * dx * Math.cos(a), y + grosor * dy * Math.cos(a), z + grosor * Math.sin(a),
        ...ficha.piel, 0, 1, 0, 0, oscuro, -1);
    });
  }

  if (ficha.gafas) {
    const redonda = ficha.gafas === "redondas", gruesa = ficha.gafas === "gruesas";
    const grosor = gruesa ? 2 : 1.22;
    const altura = redonda ? 15 : 12;
    const forma = v => Math.sign(v) * Math.abs(v) ** (redonda ? 1 : .53);
    for (const lado of [-1, 1]) {
      tubo(t => {
        const a = lado * t * 2 * Math.PI;
        const dx = Math.cos(a), dy = Math.sin(a);
        return [lado * (ojoX + 21 * forma(dx)), ojoY + altura * forma(dy), 103 - 16 * dx, lado * dx, dy];
      }, grosor, cerca ? 28 : 10);
      tubo(t => [lado * lerp(ojoX + 22, orejaX + 6, t), ojoY + 5 - 5 * t,
        lerp(87, 1, t), lado, 0], grosor, 3);
      if (ficha.gafas === "sol") {
        const cristal = new T.Color("#4d3832");
        superficie(cerca ? 20 : 10, 2, (s, t) => {
          const a = -lado * s * Math.PI * 2;
          const dx = Math.cos(a), dy = Math.sin(a), r = .02 + .98 * t;
          punto(lado * (ojoX + r * 21 * forma(dx)), ojoY + r * altura * forma(dy), 104 - 16 * dx * r,
            ...ficha.piel, 0, .8 + .2 * t, 0, 0, cristal, -1);
        });
      }
    }
    tubo(t => [21 * (t - .5), ojoY + 6 + 4 * Math.sin(t * Math.PI), 119, 0, 1], grosor, 8);
  }
  if (ficha.cascos) {
    tubo(t => {
      const a = t * Math.PI;
      return [88 * Math.cos(a), 105 + 128 * Math.sin(a), -5, Math.cos(a), Math.sin(a)];
    }, 3.2, cerca ? 20 : 10);
    for (const lado of [-1, 1]) superficie(cerca ? 16 : 8, cerca ? 10 : 4, (s, t) => {
      const a = lado * s * 2 * Math.PI, b = Math.PI * (t - .5);
      const r = Math.max(.02, Math.cos(b) ** .42);
      punto(lado * (orejaX + 7 + 12 * Math.sin(b)), 90 + r * 23 * Math.cos(a), 2 + r * 19 * Math.sin(a),
        ...ficha.piel, 0, .87 + .13 * Math.sin(b), 0, 0, oscuro, -1);
    });
    tubo(t => [lerp(orejaX + 9, 41, t * t), 70 - 14 * t, 15 + 81 * t,
      0, 1], 2.15, cerca ? 12 : 5);
  }

  const g = new T.BufferGeometry();
  const atributo = (array, n = 3) => new T.Float32BufferAttribute(array, n);
  g.setAttribute("position", atributo(pos));
  g.setAttribute("uv", atributo(uv, 2));
  g.setAttribute("lateral", atributo(lateral, 2));
  g.setAttribute("color", atributo(color));
  g.morphTargetsRelative = true;
  g.morphAttributes.position = [atributo(parpadeo), atributo(gesto), atributo(boca)];
  g.setIndex(indices);
  g.computeVertexNormals();
  const normales = g.getAttribute("normal");
  const n = new T.Vector3(), otra = new T.Vector3();
  for (const [primero, ultimo] of costuras) {
    n.fromBufferAttribute(g.attributes.position, primero);
    otra.fromBufferAttribute(g.attributes.position, ultimo);
    if (n.distanceToSquared(otra) > 1e-10) continue;
    n.fromBufferAttribute(normales, primero).add(otra.fromBufferAttribute(normales, ultimo)).normalize();
    normales.setXYZ(primero, n.x, n.y, n.z);
    normales.setXYZ(ultimo, n.x, n.y, n.z);
  }
  return g;
}

export function materialCabeza(ficha: FichaCabeza, mapa: T.Texture) {
  const material = new T.MeshStandardMaterial({
    map: mapa, vertexColors: true, roughness: 1, emissive: 0xfff4ef, emissiveIntensity: .09,
  });
  material.onBeforeCompile = shader => {
    shader.uniforms.pielLateral = { value: new T.Vector2(ficha.piel[0] / 768, 1 - ficha.piel[1] / 768) };
    shader.vertexShader = "attribute vec2 lateral; varying vec2 vLateral;\n" + shader.vertexShader
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLateral = lateral;");
    shader.fragmentShader = "varying vec2 vLateral; uniform vec2 pielLateral;\n" + shader.fragmentShader
      .replace("#include <map_fragment>", `
        #include <map_fragment>
        vec3 piel = texture2D(map, pielLateral).rgb * (1. - max(0., vLateral.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, piel, vLateral.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), step(.5, -vLateral.y));
        totalEmissiveRadiance *= diffuseColor.rgb;
      `);
  };
  return material;
}
