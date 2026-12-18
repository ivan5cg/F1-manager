// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto)
// V2 · Suelo del recinto en dos capas:
//  - Macro (una sola textura para los 250 × 120 m, sin repeticiones): zonas de `data/paddock.json` con su propio
//    acabado (asfalto nuevo del pit lane, losas de hormigón delante de los garajes, adoquín en la plaza y el acceso,
//    hormigón con plazas pintadas en la zona de camiones), parches de reparación con el borde sellado, grietas,
//    rodadas de los vehículos de servicio, rejillas de desagüe y la suciedad que se junta contra los muros.
//  - Detalle (se repite cada 4 m): el árido del asfalto en relieve (bumpMap), que da el brillo a ras de suelo.
// Determinista: la misma semilla pinta siempre el mismo suelo.
import * as THREE from "three";
import paddockJson from "../../data/paddock.json";
import { rngDe } from "./calle";

type Caja = [number, number, number, number];

const zona = (id: string): Caja | null => {
  const z = paddockJson.zonas.find((q) => q.id === id);
  return z ? (z.caja as Caja) : null;
};

const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
const mezcla = (a: number, b: number, t: number) => {
  const ca = new THREE.Color(a);
  ca.lerp(new THREE.Color(b), t);
  return ca.getHex();
};

export interface TexturasSuelo {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  rough: THREE.CanvasTexture;
  dispose(): void;
}

const sueloCanvasCache = new Map<string, { cv: HTMLCanvasElement; cvB: HTMLCanvasElement; cvR: HTMLCanvasElement }>();

/**
 * Pinta las texturas del suelo. `asfalto` es el color base del circuito; `seco` añade polvo claro (desierto).
 * `detalle` reduce la resolución de la capa macro en calidad baja.
 */
export function crearTexturasSuelo(opts: {
  asfalto: number;
  seco: boolean;
  ancho: number;
  fondo: number;
  semilla: number;
  baja?: boolean;
  /** Equipos en la fila de garajes (para alinear las marcas de cada box). */
  nEquipos?: number;
}): TexturasSuelo {
  const { ancho, fondo } = opts;
  const sig = `${opts.asfalto}|${opts.seco ? 1 : 0}|${ancho}|${fondo}|${opts.semilla}|${opts.baja ? 1 : 0}|${opts.nEquipos ?? ""}`;
  const hit = sueloCanvasCache.get(sig);
  if (hit) {
    const map = new THREE.CanvasTexture(hit.cv);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    map.generateMipmaps = true;
    const bump = new THREE.CanvasTexture(hit.cvB);
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(ancho / 4, fondo / 4);
    bump.anisotropy = 4;
    const rough = new THREE.CanvasTexture(hit.cvR);
    rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
    rough.repeat.set(ancho / 4, fondo / 4);
    return { map, bump, rough, dispose() { map.dispose(); bump.dispose(); rough.dispose(); } };
  }
  const W = opts.baja ? 1024 : 2048;
  const H = W / 2;
  const sx = W / ancho;
  const sz = H / fondo;
  // Mundo → lienzo: x de -ancho/2 a +ancho/2; z de -fondo/2 (arriba) a +fondo/2 (abajo)
  const px = (x: number) => (x + ancho / 2) * sx;
  const pz = (z: number) => (z + fondo / 2) * sz;
  const r = rngDe(opts.semilla * 31 + 7);

  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const g = cv.getContext("2d")!;

  const base = mezcla(opts.asfalto, 0x15181e, 0.5);
  const viejo = mezcla(base, 0x6d7177, 0.16);
  const nuevo = mezcla(base, 0x0c0e12, 0.32);
  const hormigon = mezcla(0x9a9b98, opts.asfalto, 0.18);
  const adoquin = opts.seco ? 0x8d8070 : 0x6f6c68;

  const rect = (c: Caja, color: string) => {
    g.fillStyle = color;
    g.fillRect(px(c[0]), pz(c[1]), (c[2] - c[0]) * sx, (c[3] - c[1]) * sz);
  };

  // 1. Base: asfalto viejo en todo el recinto, con manchas grandes y suaves de distinto envejecimiento
  g.fillStyle = hex(viejo);
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) {
    const x = r() * W;
    const y = r() * H;
    const rad = (6 + r() * 22) * sx;
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    const claro = r() < 0.5;
    grad.addColorStop(0, claro ? "rgba(255,255,255,0.045)" : "rgba(0,0,0,0.07)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // 2. Pit lane: asfalto nuevo, más oscuro, con la línea del carril rápido y las marcas de cada box
  const pit = zona("pit_lane");
  if (pit) {
    rect(pit, hex(nuevo));
    g.fillStyle = "rgba(255,255,255,0.75)";
    for (let x = pit[0] + 4; x < pit[2] - 4; x += 6) g.fillRect(px(x), pz(-56.2), 3 * sx, 0.18 * sz);
    // Mismo reparto que la fila de garajes de mundo.ts (con los pasillos entre equipos)
    const gar = paddockJson.garajes;
    const nMod = Math.min(gar.maxEquipos, opts.nEquipos ?? gar.maxEquipos);
    const pasillo = (gar as { pasillo?: number }).pasillo ?? 0;
    const inicio = -(gar.anchoExtremo * 2 + nMod * gar.anchoModulo + Math.max(0, nMod - 1) * pasillo) / 2 + gar.anchoExtremo;
    for (let i = 0; i < nMod; i++) {
      const cx = inicio + i * (gar.anchoModulo + pasillo) + gar.anchoModulo / 2;
      // Recuadro del box: líneas laterales amarillas y la de parada blanca
      g.fillStyle = "rgba(230,184,44,0.85)";
      g.fillRect(px(cx - 3.2), pz(-51.5), 0.14 * sx, 6 * sz);
      g.fillRect(px(cx + 3.06), pz(-51.5), 0.14 * sx, 6 * sz);
      g.fillStyle = "rgba(240,240,240,0.8)";
      g.fillRect(px(cx - 3.2), pz(-51.5), 6.4 * sx, 0.16 * sz);
      // Goma de las paradas en el box
      for (const dx of [-0.8, 0.8]) {
        const grad = g.createLinearGradient(0, pz(-51), 0, pz(-46));
        grad.addColorStop(0, "rgba(0,0,0,0)");
        grad.addColorStop(0.5, "rgba(0,0,0,0.28)");
        grad.addColorStop(1, "rgba(0,0,0,0.05)");
        g.fillStyle = grad;
        g.fillRect(px(cx + dx - 0.18), pz(-51), 0.36 * sx, 5 * sz);
      }
    }
  }

  // 3. Delante de los garajes: losas de hormigón de 2 × 2 m con juntas. R1: también en los pasillos entre equipos,
  // que cruzan el edificio hasta el pit lane (bajo los garajes no se ve).
  const garajes = zona("garajes");
  if (garajes) {
    rect([garajes[0], garajes[1], garajes[2], garajes[3]], hex(mezcla(hormigon, base, 0.15)));
    const losa: Caja = [garajes[0], garajes[3], garajes[2], -21.2];
    rect(losa, hex(hormigon));
    for (let x = losa[0]; x <= losa[2]; x += 2) {
      for (let z = losa[1]; z < losa[3]; z += 2) {
        const v = (r() - 0.5) * 0.07;
        g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
        g.fillRect(px(x), pz(z), 2 * sx, 2 * sz);
      }
    }
    g.strokeStyle = "rgba(0,0,0,0.32)";
    g.lineWidth = Math.max(1, 0.05 * sx);
    g.beginPath();
    for (let x = losa[0]; x <= losa[2]; x += 2) { g.moveTo(px(x), pz(losa[1])); g.lineTo(px(x), pz(losa[3])); }
    for (let z = losa[1]; z <= losa[3]; z += 2) { g.moveTo(px(losa[0]), pz(z)); g.lineTo(px(losa[2]), pz(z)); }
    g.stroke();
    // Rejilla corrida de desagüe en el borde de las losas
    g.fillStyle = "rgba(20,22,26,0.9)";
    g.fillRect(px(losa[0]), pz(-21.55), (losa[2] - losa[0]) * sx, 0.3 * sz);
    g.fillStyle = "rgba(120,124,130,0.55)";
    for (let x = losa[0]; x < losa[2]; x += 0.25) g.fillRect(px(x), pz(-21.55), Math.max(1, 0.06 * sx), 0.3 * sz);
  }

  // 4. Losas de piedra en la plaza central y el acceso (1,2 × 0,6 m a matajuntas), con tonos sueltos
  const adoquinar = (c: Caja) => {
    rect(c, hex(adoquin));
    const filaH = 0.6;
    const largo = 1.2;
    let fila = 0;
    // Las juntas de milímetros se dibujan en el material, fuera del mapa de baja resolución.
    for (let z = c[1]; z < c[3]; z += filaH, fila++) {
      const off = fila % 2 ? largo / 2 : 0;
      for (let x = c[0] - off; x < c[2]; x += largo) {
        const v = (r() - 0.5) * 0.1;
        g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
        const x0 = Math.max(c[0], x);
        const x1 = Math.min(c[2], x + largo);
        const h = Math.min(filaH, c[3] - z);
        g.fillRect(px(x0), pz(z), (x1 - x0) * sx, h * sz);

      }
    }
    // Bordillo
    g.strokeStyle = "rgba(225,225,220,0.55)";
    g.lineWidth = Math.max(1, 0.2 * sx);
    g.strokeRect(px(c[0]), pz(c[1]), (c[2] - c[0]) * sx, (c[3] - c[1]) * sz);
  };
  const plaza = zona("plaza");
  if (plaza) adoquinar(plaza);
  const acceso = zona("acceso");
  if (acceso) adoquinar(acceso);

  // 5. Paseo: rodadas de los vehículos de servicio, parches de reparación, grietas y tapas de registro
  const paseo = zona("paseo");
  if (paseo) {
    for (const zr of [-15.4, -13.6, -9.9, -8.1]) {
      const grad = g.createLinearGradient(0, pz(zr - 0.5), 0, pz(zr + 0.5));
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(0.5, "rgba(0,0,0,0.16)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grad;
      for (const tramo of [[paseo[0], plaza ? plaza[0] : 0], [plaza ? plaza[2] : 0, paseo[2]]]) {
        g.fillRect(px(tramo[0]), pz(zr - 0.5), (tramo[1] - tramo[0]) * sx, 1 * sz);
      }
    }
    const fuera = (x: number, z: number) => plaza && x > plaza[0] - 1 && x < plaza[2] + 1 && z > plaza[1] - 1 && z < plaza[3] + 1;
    for (let i = 0; i < 18; i++) {
      const w = 1.5 + r() * 5;
      const h = 1 + r() * 3;
      const x = paseo[0] + r() * (paseo[2] - paseo[0] - w);
      const z = -20.5 + r() * (17.5 - h);
      if (fuera(x + w / 2, z + h / 2)) continue;
      g.fillStyle = hex(r() < 0.6 ? mezcla(viejo, nuevo, 0.55) : mezcla(viejo, 0x000000, 0.08));
      g.fillRect(px(x), pz(z), w * sx, h * sz);
      g.strokeStyle = "rgba(10,10,12,0.45)";
      g.lineWidth = Math.max(1, 0.07 * sx);
      g.strokeRect(px(x), pz(z), w * sx, h * sz);
    }
    for (let i = 0; i < 40; i++) {
      let x = paseo[0] + r() * (paseo[2] - paseo[0]);
      let z = -20.5 + r() * 17;
      if (fuera(x, z)) continue;
      g.strokeStyle = `rgba(8,8,10,${0.35 + r() * 0.3})`;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(px(x), pz(z));
      const n = 3 + Math.floor(r() * 5);
      let ang = r() * Math.PI * 2;
      for (let k = 0; k < n; k++) {
        ang += (r() - 0.5) * 1.4;
        x += Math.cos(ang) * (0.3 + r() * 0.8);
        z += Math.sin(ang) * (0.3 + r() * 0.8);
        g.lineTo(px(x), pz(z));
      }
      g.stroke();
    }
    for (let x = paseo[0] + 10; x < paseo[2]; x += 24) {
      if (fuera(x, -6)) continue;
      const cx = px(x);
      const cz = pz(-6.2);
      g.fillStyle = "rgba(35,37,41,0.95)";
      g.beginPath();
      g.arc(cx, cz, 0.42 * sx, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "rgba(140,140,140,0.5)";
      g.lineWidth = 1;
      for (let k = -2; k <= 2; k++) {
        g.beginPath();
        g.moveTo(cx - 0.35 * sx, cz + k * 0.14 * sz);
        g.lineTo(cx + 0.35 * sx, cz + k * 0.14 * sz);
        g.stroke();
      }
    }
  }

  // 6. Zona de camiones: hormigón con una plaza pintada bajo cada camión y manchas de aceite
  const ofi = zona("oficinas");
  if (ofi) {
    rect([ofi[0], ofi[1] + 4, ofi[2], ofi[3]], hex(mezcla(hormigon, base, 0.35)));
    g.strokeStyle = "rgba(0,0,0,0.25)";
    g.lineWidth = 1;
    g.beginPath();
    for (let x = ofi[0]; x <= ofi[2]; x += 5) { g.moveTo(px(x), pz(ofi[1] + 4)); g.lineTo(px(x), pz(ofi[3])); }
    for (let z = ofi[1] + 4; z <= ofi[3]; z += 5) { g.moveTo(px(ofi[0]), pz(z)); g.lineTo(px(ofi[2]), pz(z)); }
    g.stroke();
    for (const c of paddockJson.camiones) {
      g.strokeStyle = "rgba(235,235,235,0.8)";
      g.lineWidth = Math.max(1, 0.14 * sx);
      g.strokeRect(px(c.x - 10), pz(c.z - 2.6), 20 * sx, 4.4 * sz);
      for (let k = 0; k < 4; k++) {
        const x = px(c.x - 7 + r() * 14);
        const y = pz(c.z - 1 + r() * 2.6);
        const rad = (0.4 + r() * 1.1) * sx;
        const grad = g.createRadialGradient(x, y, 0, x, y, rad);
        grad.addColorStop(0, "rgba(10,10,14,0.5)");
        grad.addColorStop(1, "rgba(10,10,14,0)");
        g.fillStyle = grad;
        g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    }
  }

  // 7. Hospitalities: acera de hormigón claro alrededor de cada edificio
  for (const h of paddockJson.hospitalities) {
    const c = h.caja;
    rect([h.x + c[0][0] - 1.2, h.z - c[1][2] - 1.2, h.x + c[1][0] + 1.2, h.z - c[0][2] + 1.2], hex(mezcla(hormigon, 0xffffff, 0.08)));
  }

  // 8. Suciedad contra los muros y polvo claro en circuitos secos
  const borde = 3.5 * sx;
  const sucio = (x0: number, y0: number, x1: number, y1: number) => {
    const grad = g.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, "rgba(0,0,0,0.3)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) || W, Math.abs(y1 - y0) || H);
  };
  sucio(0, 0, 0, borde);
  sucio(0, H, 0, H - borde);
  sucio(0, 0, borde, 0);
  sucio(W, 0, W - borde, 0);
  if (opts.seco) {
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(214,190,146,${0.03 + r() * 0.05})`;
      const rad = (0.5 + r() * 3) * sx;
      g.beginPath();
      g.arc(r() * W, r() * H, rad, 0, Math.PI * 2);
      g.fill();
    }
  }

  // Sombra difusa junto a las fachadas. Dejar los pasillos claros hasta el pit lane.
  const gar = paddockJson.garajes;
  const n = Math.min(gar.maxEquipos, opts.nEquipos ?? gar.maxEquipos);
  const paso = gar.anchoModulo + gar.pasillo;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * paso;
    const z = gar.z + 10;
    const grad = g.createLinearGradient(0, pz(z), 0, pz(z + 2.4));
    grad.addColorStop(0, "rgba(7,11,18,.66)");
    grad.addColorStop(.21, "rgba(7,11,18,.32)");
    grad.addColorStop(1, "rgba(7,11,18,0)");
    g.fillStyle = grad;
    g.fillRect(px(x - 5), pz(z), sx * 10, sz * 2.4);
  }
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.generateMipmaps = true;

  // Capa de detalle: árido del asfalto (relieve) y rugosidad, repetidas cada 4 m (ImageData evita miles de fillStyle/fillRect)
  const D = 256;
  const cvB = document.createElement("canvas");
  cvB.width = D;
  cvB.height = D;
  const gb = cvB.getContext("2d")!;
  const imgB = gb.createImageData(D, D);
  const dB = imgB.data;
  for (let i = 0; i < dB.length; i += 4) { dB[i] = dB[i + 1] = dB[i + 2] = 128; dB[i + 3] = 255; }
  const rb = rngDe(opts.semilla * 13 + 3);
  const pintaCuadro = (arr: Uint8ClampedArray, x0: number, y0: number, s: number, v: number) => {
    for (let dy = 0; dy < s; dy++) {
      const yy = y0 + dy;
      if (yy >= D) break;
      for (let dx = 0; dx < s; dx++) {
        const xx = x0 + dx;
        if (xx >= D) break;
        const o = (yy * D + xx) * 4;
        arr[o] = arr[o + 1] = arr[o + 2] = v;
      }
    }
  };
  for (let i = 0; i < 5200; i++) {
    const v = Math.floor(70 + rb() * 120);
    const s = rb() < 0.15 ? 2 : 1;
    pintaCuadro(dB, Math.floor(rb() * D), Math.floor(rb() * D), s, v);
  }
  gb.putImageData(imgB, 0, 0);
  const bump = new THREE.CanvasTexture(cvB);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(ancho / 4, fondo / 4);
  bump.anisotropy = 4;

  const cvR = document.createElement("canvas");
  cvR.width = D;
  cvR.height = D;
  const gr = cvR.getContext("2d")!;
  const imgR = gr.createImageData(D, D);
  const dR = imgR.data;
  for (let i = 0; i < dR.length; i += 4) { dR[i] = dR[i + 1] = dR[i + 2] = 224; dR[i + 3] = 255; }
  for (let i = 0; i < 2600; i++) {
    const v = Math.floor(170 + rb() * 85);
    pintaCuadro(dR, Math.floor(rb() * D), Math.floor(rb() * D), 2, v);
  }
  gr.putImageData(imgR, 0, 0);
  const rough = new THREE.CanvasTexture(cvR);
  rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
  rough.repeat.set(ancho / 4, fondo / 4);

  if (sueloCanvasCache.size >= 3) sueloCanvasCache.clear();
  sueloCanvasCache.set(sig, { cv, cvB, cvR });

  return {
    map,
    bump,
    rough,
    dispose() {
      map.dispose();
      bump.dispose();
      rough.dispose();
    },
  };
}

/** Relieve de juntas a escala métrica. No depende de la resolución de la textura general. */
export function acabadoSuelo(mat: THREE.MeshStandardMaterial) {
  const rectangulo = (id: string) => {
    const [x0, z0, x1, z1] = zona(id)!;
    return `(m.x > ${x0}.0 && m.x < ${x1}.0 && m.y > ${z0}.0 && m.y < ${z1}.0)`;
  };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.recinto = { value: new THREE.Vector2(...paddockJson.dimensiones) };
    sh.fragmentShader = "uniform vec2 recinto;\n" + sh.fragmentShader
      .replace("#include <map_fragment>", `#include <map_fragment>
        vec2 m = (vMapUv - .5) * vec2(recinto.x, -recinto.y);
        float huella = max(.0001, length(fwidth(m)));
        float junta = 0.;
        if (${rectangulo("plaza")} || ${rectangulo("acceso")}) {
          vec2 uvPiedra = m / vec2(1.2,.6);
          uvPiedra.x += .5 * mod(floor(uvPiedra.y), 2.);
          vec2 borde = (.5 - abs(fract(uvPiedra) - .5)) * vec2(1.2,.6);
          float d = min(borde.x,borde.y);
          junta = (1. - smoothstep(.003,.008 + huella * .4,d)) * min(1.,.026/huella);
          float tono = fract(sin(dot(floor(uvPiedra),vec2(53.8,29.3))) * 1853.61);
          diffuseColor.rgb *= (1. - .58 * junta) * (.93 + .14 * tono);
        }
        float grano = texture2D(bumpMap,vBumpMapUv).r - .5;
        diffuseColor.rgb *= 1. + .65 * grano;`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        float agua = 1. - smoothstep(.36,.88,roughness);
        float charco = smoothstep(.4,.83,.5 + .21*sin(m.x*1.7 + sin(m.y)) + .2*cos(m.y*2.7 + sin(m.x*3.)) + grano*.3);
        roughnessFactor = mix(roughnessFactor, .075, agua * charco * (1.-junta));
        diffuseColor.rgb *= 1. - .23 * agua * charco;`);
  };
}
