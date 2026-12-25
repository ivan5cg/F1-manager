// @ts-nocheck (three no trae tipos en este proyecto, igual que map3d.ts y car3d.ts; las interfaces de abajo sí valen para quien importe)
// Cargador común de las piezas 3D hechas con Blender (PLAN-BLENDER.md · CONTRATO-RECURSOS.md).
//
// Sirve para los dos grupos de piezas:
//   "kit"     → public/assets/kit/      (circuitos: gradas, boxes, ciudad, objetos de pista)
//   "paddock" → public/assets/paddock/  (exterior, muebles, interiores y escenas del paddock)
//
// Uso:
//   const p = await cargaPieza("paddock", "interiores/garaje");
//   if (p) { const obj = clonaPieza(p); pintaEquipo(obj, 0x00d7b6); scene.add(obj); anclas(obj, "SITIO_mecanico") ... }
//   (sin segundo color, EQUIPO_2 lleva el tono oscuro del equipo: equipo2())
//
// Las piezas solo se cargan si figuran en el manifiesto; si no, se devuelve null y quien llama usa lo de siempre.
// El suelo transitable NAV llega oculto (visible = false): sirve para la navegación, no se dibuja.
import * as THREE from "three";
import { getSharedDracoGltfLoader } from "./draco";
import { base, cargaManifiesto, descargarPaquete } from "./precarga3d";
import { renovarPlantas } from "../paddock/plantasEdificios";

export type GrupoPiezas = "kit" | "paddock";
export type TipoPieza = "modulo" | "edificio" | "interior" | "escena" | "mueble";

/** Una pieza del manifiesto (lo escribe scripts/blender/construye.py). Coordenadas del juego, en metros. */
export interface EntradaPieza {
  glb: string;
  intervalo?: [number, number];
  lo?: string;
  tipo: TipoPieza;
  /** ancho (x), alto (y), fondo (z) */
  tam: [number, number, number];
  /** caja [[xmin, ymin, zmin], [xmax, ymax, zmax]] respecto al origen de la pieza */
  caja: [[number, number, number], [number, number, number]];
  tris: number;
  tris_lo?: number;
  kb: number;
  /** nombres de las anclas: SIG, PUERTA_x, USO_x, SITIO_x_n, CAM_x, COCHE_n */
  anclas: string[];
  nav: boolean;
  materiales: string[];
  /** pieza provisional del bloque 0 (volúmenes con las medidas y anclas definitivas) */
  provisional?: boolean;
  /** metros que baja por debajo de y = 0 (zócalo enterrado) */
  enterrado?: number;
  /** "pie": el origen está en el pie de un mástil, no en el centro de la planta */
  origen?: string;
  nota?: string;
  version: number;
  hash: string;
}

export interface Manifiesto {
  paquete?: string;
  version: number;
  nota?: string;
  piezas: Record<string, EntradaPieza>;
}

/** Plantilla cargada de una pieza: se clona con clonaPieza para cada uso. */
export interface Pieza {
  clave: string;
  entrada: EntradaPieza;
  /** la escena del .glb (no añadir directamente: clonar) */
  plantilla: THREE.Group;
}

const piezaCache = new Map<string, Promise<Pieza | null>>();
export { cargaManifiesto };

/** Entrada del manifiesto de una pieza, o null si no está. */
export async function entradaPieza(grupo: GrupoPiezas, clave: string): Promise<EntradaPieza | null> {
  const man = await cargaManifiesto(grupo);
  return man?.piezas?.[clave] ?? null;
}

/** Carga (una vez) la plantilla de una pieza. Con lo = true usa la versión ligera si existe. */
export function cargaPieza(grupo: GrupoPiezas, clave: string, opt: { lo?: boolean } = {}): Promise<Pieza | null> {
  const key = `${grupo}/${clave}${opt.lo ? "#lo" : ""}`;
  let p = piezaCache.get(key);
  if (!p) {
    p = (async () => {
      try {
        const man = await cargaManifiesto(grupo);
        const e = man?.piezas[clave];
        if (!e) return null;
        const lote = e.intervalo && man.paquete && !(opt.lo && e.lo)
          ? descargarPaquete(base(grupo) + man.paquete) : null;
        const [loader, datos] = await Promise.all([getSharedDracoGltfLoader(), lote]);
        const file = opt.lo && e.lo ? e.lo : e.glb;
        // el hash en la URL evita que el service worker (caché primero) sirva una versión vieja
        let gltf;
        if (datos && e.intervalo && e.intervalo[1] <= datos.byteLength) {
          const parte = datos.slice(...e.intervalo);
          gltf = await loader.parseAsync(parte, base(grupo)).catch(() => null);
        }
        gltf ??= await loader.loadAsync(`${base(grupo)}${file}?v=${e.hash}`);
        const plantilla: THREE.Group = gltf.scene;
        plantilla.traverse((o: any) => {
          if (grupo === "paddock" && o.isMesh) renovarPlantas(o, clave);
          if (o.name === "NAV") o.visible = false;
          else if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
        });
        return { clave, entrada: e, plantilla };
      } catch (err) {
        console.warn("pieza .glb:", key, err);
        return null;
      }
    })();
    piezaCache.set(key, p);
    p.then(pieza => { if (!pieza) piezaCache.delete(key); });
  }
  return p;
}

/** Copia lista para añadir a la escena. Comparte geometría con la plantilla; los materiales se comparten
 *  hasta que pintaEquipo o pintaMaterial los cambien (entonces se clonan solo en esta copia). */
export function clonaPieza(p: Pieza): THREE.Group {
  const g = p.plantilla.clone(true) as THREE.Group;
  g.name = p.clave;
  g.userData.pieza = p.entrada;
  return g;
}

/** Cambia el color de un material del contrato (EQUIPO, EQUIPO_2, RÓTULO_1…) solo en esta copia. */
export function pintaMaterial(obj: THREE.Object3D, nombre: string, color: THREE.ColorRepresentation, cambia?: (m: THREE.MeshStandardMaterial) => void) {
  const hechos = new Map<THREE.Material, THREE.Material>();
  obj.traverse((o: any) => {
    if (!o.isMesh) return;
    const mats: THREE.Material[] = Array.isArray(o.material) ? o.material : [o.material];
    const nuevos = mats.map((m) => {
      if (m.name !== nombre) return m;
      let c = hechos.get(m);
      if (!c) {
        c = m.clone();
        (c as THREE.MeshStandardMaterial).color?.set(color);
        if (cambia) cambia(c as THREE.MeshStandardMaterial);
        hechos.set(m, c);
      }
      return c;
    });
    o.material = Array.isArray(o.material) ? nuevos : nuevos[0];
  });
}

/** Casi negro con el que se mezcla el tono oscuro del equipo (color lineal; en sRGB es #1d1e22). */
const CASI_NEGRO = new THREE.Color().setRGB(0.012, 0.013, 0.016, THREE.LinearSRGBColorSpace);

/** Tono oscuro de EQUIPO, para EQUIPO_2 cuando el equipo no tiene segundo color (CONTRATO-RECURSOS.md): el color del
 *  equipo por 0,18 y mezclado al 55 % con casi negro, en color lineal. Lo usan los circuitos (map3d.ts) y el paddock,
 *  para que un garaje o un camión se vea igual en los dos sitios. `out` evita crear un color nuevo en los bucles. */
export function equipo2(color: THREE.ColorRepresentation, out: THREE.Color = new THREE.Color()): THREE.Color {
  return out.set(color).multiplyScalar(0.18).lerp(CASI_NEGRO, 0.55);
}

/** Pinta los colores del equipo: EQUIPO y EQUIPO_2 (su segundo color o, si no se da, el tono oscuro de EQUIPO). */
export function pintaEquipo(obj: THREE.Object3D, color: THREE.ColorRepresentation, color2?: THREE.ColorRepresentation) {
  pintaMaterial(obj, "EQUIPO", color);
  pintaMaterial(obj, "EQUIPO_2", color2 ?? equipo2(color));
}

/** Anclas de una copia cuyo nombre empieza por el prefijo (p. ej. "SITIO_sentado", "USO_", "PUERTA_"), en orden. */
export function anclas(obj: THREE.Object3D, prefijo: string): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  obj.traverse((o) => { if (o.name.startsWith(prefijo)) out.push(o); });
  return out.sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true }));
}

/** Un ancla por su nombre exacto (p. ej. "SIG", "PUERTA_paddock", "COCHE_1"). */
export function ancla(obj: THREE.Object3D, nombre: string): THREE.Object3D | null {
  return obj.getObjectByName(nombre) ?? null;
}

/** Malla del suelo transitable (oculta) de una copia, o null. */
export function navDe(obj: THREE.Object3D): THREE.Mesh | null {
  const n = obj.getObjectByName("NAV") as THREE.Mesh | undefined;
  return n?.isMesh ? n : null;
}
