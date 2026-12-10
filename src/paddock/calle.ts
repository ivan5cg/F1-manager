// PLAN-PADDOCK-REVISION M1 · Vida en la calle del paddock: maletas de transporte, carros de equipo, cables y
// mangueras, conos, vallas, palés, scooters y marcas en el asfalto (goma, aceite y parches).
//
// `planificarCalle` es pura y determinista (misma semilla, mismo paddock): decide qué va dónde sin pisar
// edificios, puertas, carritos ni los corrillos de charla. `montarCalle` (calle3d.ts) lo pinta con un InstancedMesh por
// tipo (7 draw calls) y 3 más para las marcas del suelo, cuya cantidad depende de la calidad.
import paddockJson from "../../data/paddock.json";
import type { Caja3D, PlanoRecinto } from "./mundo";
import type { Punto2D } from "./navegacion";

export type TipoObjetoCalle = "maleta" | "carro" | "valla" | "cono" | "palet" | "scooter" | "cable";
export type TipoMarcaSuelo = "goma" | "mancha" | "parche";

export interface ObjetoCalle {
  tipo: TipoObjetoCalle;
  x: number;
  z: number;
  /** Altura de la base (maletas apiladas). */
  y: number;
  rotY: number;
  /** Color de equipo (maletas y carros frente a su garaje); si no, neutro. */
  color?: string;
  /** Escala a lo largo (cables). */
  largo?: number;
}

export interface MarcaSuelo {
  tipo: TipoMarcaSuelo;
  x: number;
  z: number;
  rotY: number;
  ancho: number;
  fondo: number;
}

export interface PlanCalle {
  objetos: ObjetoCalle[];
  marcas: MarcaSuelo[];
}

/** Huella de cada tipo en su espacio local, para la rejilla A* y para no solapar. null = no bloquea. */
export const CAJAS_CALLE: Record<TipoObjetoCalle, Caja3D | null> = {
  maleta: [[-0.52, 0, -0.34], [0.52, 0.74, 0.34]],
  carro: [[-0.72, 0, -0.38], [0.72, 1.05, 0.38]],
  valla: [[-1.2, 0, -0.32], [1.2, 1.1, 0.32]],
  cono: [[-0.2, 0, -0.2], [0.2, 0.72, 0.2]],
  palet: [[-0.62, 0, -0.52], [0.62, 1.05, 0.52]],
  scooter: [[-0.9, 0, -0.3], [0.9, 1.15, 0.3]],
  cable: null,
};

/** Fracción de marcas de suelo que se pintan en cada calidad (q0, q1, q2). */
export const FRACCION_MARCAS = [0.35, 0.7, 1] as const;

export function rngDe(semilla: number): () => number {
  let s = (semilla >>> 0) || 1;
  return () => {
    let t = (s = (s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ocupación del recinto en celdas de 0,5 m para no solapar objetos entre sí ni con edificios. */
class Ocupacion {
  private readonly celdas: Uint8Array;
  private readonly nx: number;
  private readonly nz: number;
  constructor(
    private readonly ancho: number,
    private readonly fondo: number,
    private readonly paso = 0.5,
  ) {
    this.nx = Math.ceil(ancho / paso);
    this.nz = Math.ceil(fondo / paso);
    this.celdas = new Uint8Array(this.nx * this.nz);
  }
  private rango(minX: number, minZ: number, maxX: number, maxZ: number) {
    const ix0 = Math.max(0, Math.floor((minX + this.ancho / 2) / this.paso));
    const ix1 = Math.min(this.nx - 1, Math.floor((maxX + this.ancho / 2) / this.paso));
    const iz0 = Math.max(0, Math.floor((minZ + this.fondo / 2) / this.paso));
    const iz1 = Math.min(this.nz - 1, Math.floor((maxZ + this.fondo / 2) / this.paso));
    return { ix0, ix1, iz0, iz1 };
  }
  marcar(minX: number, minZ: number, maxX: number, maxZ: number) {
    const { ix0, ix1, iz0, iz1 } = this.rango(minX, minZ, maxX, maxZ);
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) this.celdas[iz * this.nx + ix] = 1;
  }
  libre(minX: number, minZ: number, maxX: number, maxZ: number): boolean {
    if (minX < -this.ancho / 2 + 3 || maxX > this.ancho / 2 - 3 || minZ < -this.fondo / 2 + 3 || maxZ > this.fondo / 2 - 3) {
      return false;
    }
    const { ix0, ix1, iz0, iz1 } = this.rango(minX, minZ, maxX, maxZ);
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) if (this.celdas[iz * this.nx + ix]) return false;
    return true;
  }
  marcarCirculo(p: Punto2D, r: number) {
    this.marcar(p.x - r, p.z - r, p.x + r, p.z + r);
  }
}

/** Caja alineada con los ejes de una caja local girada `rotY` y colocada en (x, z). */
export function aabbGirada(x: number, z: number, caja: Caja3D, rotY: number) {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const lx of [caja[0][0], caja[1][0]]) {
    for (const lz of [caja[0][2], caja[1][2]]) {
      const wx = x + lx * c + lz * s;
      const wz = z - lx * s + lz * c;
      minX = Math.min(minX, wx);
      maxX = Math.max(maxX, wx);
      minZ = Math.min(minZ, wz);
      maxZ = Math.max(maxZ, wz);
    }
  }
  return { minX, maxX, minZ, maxZ };
}

/** Objetos fijos que no salen en el plano (los pone `construirDetallesPlaza` y los carritos de servicio). */
const FIJOS_FUERA_DEL_PLANO: { x: number; z: number; r: number }[] = [
  { x: -15, z: -3.2, r: 0.9 },
  { x: 15, z: -3.2, r: 0.9 },
  { x: -50, z: -12, r: 0.9 },
  { x: 50, z: -12, r: 0.9 },
  ...[-44.2, -34.2, -24.2, -14.2, -4.2, 14.2, 24.2, 44.2].map((x) => ({ x, z: -24.3, r: 0.8 })),
  { x: -26, z: -4.5, r: 1.6 },
  { x: 15.2, z: -5.2, r: 1.6 },
  { x: 48, z: -17.5, r: 1.6 },
  { x: -48, z: -17.5, r: 1.6 },
];

/**
 * Decide la vida de la calle del paddock. Pura y determinista: misma semilla y mismo plano, mismo resultado.
 * Los objetos que bloquean quedan lejos de las puertas, los corrillos y el punto de aparición.
 */
export function planificarCalle(plano: PlanoRecinto, semilla: number): PlanCalle {
  const rnd = rngDe((semilla ^ 0x5ca1ab1e) >>> 0);
  const U = (a: number, b: number) => a + (b - a) * rnd();
  const occ = new Ocupacion(plano.ancho, plano.fondo);
  const edificios = new Ocupacion(plano.ancho, plano.fondo);

  for (const item of plano.colocaciones) {
    const b = aabbGirada(item.x, item.z, item.cajaFallback, item.rotY);
    occ.marcar(b.minX - 0.5, b.minZ - 0.5, b.maxX + 0.5, b.maxZ + 0.5);
    edificios.marcar(b.minX, b.minZ, b.maxX, b.maxZ);
  }
  for (const f of FIJOS_FUERA_DEL_PLANO) occ.marcarCirculo(f, f.r + 0.4);
  // Paso libre delante de cada puerta y en los sitios donde se para la gente.
  for (const p of plano.puertas) {
    // Garajes: el ancho del portón hasta 2 m por delante del umbral. Resto de puertas: un círculo.
    if (p.id.startsWith("garaje_")) {
      // hacia donde abre el portón (sur o norte, según el giro de la fila de garajes)
      const s = Math.sign(p.umbral.z - p.pos.z) || 1;
      const zFin = p.umbral.z + s * 2.2;
      occ.marcar(p.umbral.x - 1.9, Math.min(p.pos.z, zFin), p.umbral.x + 1.9, Math.max(p.pos.z, zFin));
    }
    else occ.marcarCirculo(p.umbral, 2.4);
  }
  for (const p of plano.puntosCharla) occ.marcarCirculo(p, 2.2);
  for (const p of plano.puntosInteres) occ.marcarCirculo(p, p.radio);
  occ.marcarCirculo(plano.avatarInicio, 3);

  const objetos: ObjetoCalle[] = [];
  /** Prueba hasta `n` posiciones que da `gen` y se queda con la primera libre. */
  const probar = (n: number, gen: () => ObjetoCalle, margen?: number): ObjetoCalle | null => {
    for (let i = 0; i < n; i++) {
      const o = gen();
      if (intentar(o, margen)) return o;
    }
    return null;
  };
  const intentar = (o: ObjetoCalle, margen = 0.45): boolean => {
    const caja = CAJAS_CALLE[o.tipo];
    if (!caja) {
      objetos.push(o);
      return true;
    }
    const b = aabbGirada(o.x, o.z, caja, o.rotY);
    if (!occ.libre(b.minX, b.minZ, b.maxX, b.maxZ)) return false;
    occ.marcar(b.minX - margen, b.minZ - margen, b.maxX + margen, b.maxZ + margen);
    objetos.push(o);
    return true;
  };

  // 1. Delante de cada garaje: maletas de transporte del equipo, un carro, cables y mangueras.
  const gCfg = paddockJson.garajes;
  // R1: el portón mira al sur (paseo) o al norte (pit lane) según el giro; «hacia fuera» es +dz
  const dz = Math.cos(gCfg.rotY) >= 0 ? 1 : -1;
  const frente = gCfg.z + dz * gCfg.cajaModulo[1][2];
  const fuera = (a: number, b: number) => frente + dz * U(a, b);
  for (const item of plano.colocaciones) {
    if (!item.id.startsWith("garaje_") || item.id.startsWith("garaje_extremo")) continue;
    const cx = item.x + Math.cos(item.rotY) * (gCfg.anchoModulo / 2);
    const puerta = plano.puertas.find((p) => p.id === item.id);
    const color = puerta?.color;
    const lado = rnd() < 0.5 ? -1 : 1;
    // Pila de 1 a 3 maletas a un lado de la puerta.
    const alto = 1 + Math.floor(rnd() * 3);
    const base = probar(5, () => ({
      tipo: "maleta", x: cx + lado * U(2.35, 2.5), z: fuera(1.3, 3.2), y: 0, rotY: Math.PI / 2 + U(-0.12, 0.12), color,
    }));
    if (base) {
      for (let k = 1; k < alto; k++) {
        objetos.push({ tipo: "maleta", x: base.x + U(-0.05, 0.05), z: base.z + U(-0.04, 0.04), y: k * 0.74, rotY: base.rotY + U(-0.12, 0.12), color });
      }
    }
    if (rnd() < 0.7) {
      probar(6, () => ({ tipo: "carro", x: cx - lado * U(2.4, 2.5), z: fuera(1.4, 3.4), y: 0, rotY: Math.PI / 2 + U(-0.1, 0.1), color }));
    }
    // Cables y mangueras que salen del garaje y cruzan el asfalto.
    const nCables = 1 + Math.floor(rnd() * 2);
    for (let k = 0; k < nCables; k++) {
      objetos.push({ tipo: "cable", x: cx + U(-2.6, 2.6), z: frente + dz * 0.05, y: 0, rotY: U(-0.5, 0.5) + (dz < 0 ? Math.PI : 0), largo: U(2.8, 5.2) });
    }
    if (rnd() < 0.35) {
      const conoX = cx + lado * U(3.6, 4.2);
      intentar({ tipo: "cono", x: conoX, z: fuera(3.2, 4), y: 0, rotY: 0 }, 0.2);
      intentar({ tipo: "cono", x: conoX + U(-0.9, 0.9), z: fuera(4.4, 5.2), y: 0, rotY: 0 }, 0.2);
    }
  }

  // 2. Zona de camiones: palés con cajas y carros junto a la trasera de cada camión.
  for (const c of [...paddockJson.camiones, paddockJson.camionJugador]) {
    for (let k = 0; k < 2; k++) {
      const tipo: TipoObjetoCalle = k === 0 ? "palet" : rnd() < 0.5 ? "carro" : "maleta";
      for (let i = 0; i < 6; i++) {
        if (intentar({ tipo, x: c.x + U(-9.5, 9.5), z: c.z + U(-4.2, -2.6) * (rnd() < 0.5 ? 1 : -1), y: 0, rotY: U(-0.4, 0.4) })) break;
      }
    }
  }

  // 3. Scooters y palés sueltos por el paseo, fuera de la plaza.
  const paseo = paddockJson.zonas.find((z) => z.id === "paseo")!.caja;
  const plaza = paddockJson.zonas.find((z) => z.id === "plaza")!.caja;
  const fueraPlaza = (x: number, z: number) => !(x > plaza[0] - 2 && x < plaza[2] + 2 && z > plaza[1] - 2 && z < plaza[3] + 2);
  let puestos = 0;
  for (let i = 0; i < 80 && puestos < 10; i++) {
    const x = U(paseo[0] + 4, paseo[2] - 4);
    const z = U(-4.2, -1.8);
    if (!fueraPlaza(x, z)) continue;
    const tipo: TipoObjetoCalle = rnd() < 0.65 ? "scooter" : "palet";
    if (intentar({ tipo, x, z, y: 0, rotY: tipo === "scooter" ? U(1.2, 1.9) : U(-0.3, 0.3) })) puestos++;
  }

  // 4. Vallas de control de público: al fondo del paseo y guiando hacia los torniquetes.
  for (const lado of [-1, 1]) {
    for (let k = 0; k < 4; k++) intentar({ tipo: "valla", x: lado * (paseo[2] - 3.5), z: -20 + k * 2.6, y: 0, rotY: Math.PI / 2 }, 0.1);
    for (let k = 0; k < 3; k++) intentar({ tipo: "valla", x: lado * 6.5, z: 46 + k * 2.6, y: 0, rotY: Math.PI / 2 }, 0.1);
  }

  // 5. Marcas en el asfalto: goma de ruedas, manchas de aceite junto a los garajes y parches.
  const marcas: MarcaSuelo[] = [];
  const libreSuelo = (x: number, z: number, r: number) => edificios.libre(x - r, z - r, x + r, z + r);
  for (let i = 0; i < 400 && marcas.length < 90; i++) {
    const r = rnd();
    const tipo: TipoMarcaSuelo = r < 0.45 ? "goma" : r < 0.85 ? "mancha" : "parche";
    // Las manchas, sobre todo delante de los garajes y en la zona de camiones; el resto, por todo el paseo.
    const z = tipo === "mancha" && rnd() < 0.6 ? fuera(0.4, 6) : rnd() < 0.75 ? U(paseo[1] + 0.5, paseo[3] - 1) : U(17, 35);
    const x = U(-100, 100);
    const ancho = tipo === "goma" ? U(0.45, 0.6) : tipo === "mancha" ? U(0.6, 1.5) : U(1.4, 3.2);
    const fondo = tipo === "goma" ? U(2.5, 6) : tipo === "mancha" ? ancho * U(0.7, 1.2) : U(1.2, 2.6);
    if (!libreSuelo(x, z, Math.max(ancho, fondo) / 2)) continue;
    marcas.push({ tipo, x, z, rotY: tipo === "goma" ? U(-0.35, 0.35) + (rnd() < 0.5 ? Math.PI / 2 : 0) : U(0, Math.PI), ancho, fondo });
  }

  return { objetos, marcas };
}
