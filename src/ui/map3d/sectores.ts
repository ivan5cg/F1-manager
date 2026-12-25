// @ts-nocheck (three no trae tipos en este proyecto; las interfaces de abajo sí valen para quien importe)
// Decorado repetido (árboles, yates) por celdas del terreno: se dibuja solo lo que entra en la vista o en la caja de
// sombras, con la malla fina o la ligera según su tamaño en pantalla. Solo cambia el dibujo: el sitio, el giro y el
// color de cada pieza son los mismos. Las matrices se vuelven a juntar solo cuando una celda cambia de estado.
import * as THREE from "three";

export interface Pieza { geo: THREE.BufferGeometry; mat: THREE.Material; tintable?: boolean; sinSombra?: boolean }
/** lado: metros de cada celda. minPx: por debajo de este tamaño la celda no se dibuja. soloVista: no da sombra.
 * aRatos: se rehace como mucho cada tantos fotogramas (salvo corte o giro de cámara) y dibuja las celdas de cerca a lejos. Con
 * muchas piezas pequeñas evita mandar las matrices a la gráfica casi en cada fotograma, y que las hojas se pinten unas sobre otras. */
export interface Opciones { lado?: number; minPx?: number; soloVista?: boolean; aRatos?: number }
export interface Instancia {
  matriz: THREE.Matrix4;
  x: number; y: number; z: number;
  /** Radio en planta y altura, en metros de la escena, para la caja de la celda. */
  radio: number; alto: number;
  /** Tamaño a la vista (altura del árbol, eslora del yate), para elegir la malla. */
  tam: number;
  color?: THREE.Color;
  /** false: no se dibuja en la vista general, porque pisaría la pista ensanchada. */
  aerea?: boolean;
}
export interface Vista {
  camara: THREE.Frustum;
  /** Cajas de sombra de las luces que las dan. Vacío: este decorado no da sombra. */
  sombras: THREE.Frustum[];
  posicion: THREE.Vector3;
  /** Píxeles CSS que ocupa un metro a un metro de distancia. */
  pxPorMetro: number;
  aerea: boolean;
  /** Dibuja como antes de agrupar por celdas, para comparar en banco.html. */
  clasico?: boolean;
  /** Con clasico: ni siquiera se recortaba por cuadrantes. */
  entero?: boolean;
}

const HOLGURA = 14; // con aRatos, metros de más alrededor de cada celda para lo que se avanza entre dos repasos
let turnos = 0;
const LADO = 220; // metros de cada celda
const MARGEN = 0.12; // entrar y salir de un nivel a tamaños distintos evita que parpadee en el límite

/** Nivel de detalle con dos umbrales: el que ya tiene se conserva mientras el tamaño esté cerca del límite. */
export function lejosDe(px: number, umbral: number, estaba: boolean | null) {
  if (estaba === null) return px < umbral;
  return estaba ? px < umbral * (1 + MARGEN) : px < umbral * (1 - MARGEN);
}

interface Celda { ini: number; aereas: number; fin: number; tam: number; caja: THREE.Box3; cuadrante: number; estado: number; lejos: boolean | null; lejania: number }
// Qué ve cada juego de mallas. «sombra» va en la capa 1, que solo mira la cámara de sombras.
const PASADAS = ["vista", "ambas", "sombra"] as const;

export class Sectores {
  readonly mallas: THREE.InstancedMesh[] = [];
  private celdas: Celda[] = [];
  private cuadrantes = [0, 1, 2, 3].map(() => new THREE.Box3());
  private juegos: { lejos: boolean; pasada: number; mallas: { m: THREE.InstancedMesh; color: boolean }[] }[] = [];
  private matrices: Float32Array;
  private colores: Float32Array;
  private aerea: boolean | null = null;
  private espera = 0;
  private desde = new THREE.Vector3(Infinity, 0, 0);
  private hacia = new THREE.Vector3();
  private ancha = new THREE.Box3();

  /** umbral: tamaño en píxeles por debajo del cual se usa la malla ligera. */
  constructor(readonly nombre: string, lista: Instancia[], cerca: Pieza[], lejos: Pieza[] | null, private umbral: number, private op: Opciones = {}) {
    const lado = op.lado ?? LADO;
    const grupos = new Map<string, Instancia[]>();
    for (const o of lista) {
      const k = `${Math.floor(o.x / lado)},${Math.floor(o.z / lado)}`;
      const g = grupos.get(k);
      if (g) g.push(o); else grupos.set(k, [o]);
    }
    this.matrices = new Float32Array(lista.length * 16);
    this.colores = new Float32Array(lista.length * 3).fill(1);
    let i = 0;
    const v = new THREE.Vector3();
    for (const g of grupos.values()) {
      g.sort((a, b) => Number(b.aerea ?? true) - Number(a.aerea ?? true));
      const caja = new THREE.Box3(), ini = i;
      let tam = 0;
      for (const o of g) {
        o.matriz.toArray(this.matrices, i * 16);
        o.color?.toArray(this.colores, i * 3);
        caja.expandByPoint(v.set(o.x - o.radio, o.y - 4, o.z - o.radio)).expandByPoint(v.set(o.x + o.radio, o.y + o.alto, o.z + o.radio));
        tam = Math.max(tam, o.tam);
        i++;
      }
      const cuadrante = (g[0].x >= 0 ? 1 : 0) + (g[0].z >= 0 ? 2 : 0);
      this.cuadrantes[cuadrante].union(caja);
      this.celdas.push({ ini, aereas: ini + g.filter((o) => o.aerea ?? true).length, fin: i, tam, caja, cuadrante, estado: -1, lejos: null, lejania: 0 });
    }
    for (const [piezas, esLejos] of [[cerca, false], [lejos, true]] as const) {
      if (!piezas) continue;
      PASADAS.forEach((_, pasada) => {
        if (op.soloVista && pasada) return;
        this.juegos.push({ lejos: esLejos, pasada, mallas: piezas.map((p) => {
          const m = new THREE.InstancedMesh(p.geo, p.mat, lista.length);
          m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          // desde el principio, porque tener color por pieza cambia el shader
          if (p.tintable) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(lista.length * 3), 3).setUsage(THREE.DynamicDrawUsage);
          m.name = nombre; m.userData = { sharedGeo: true, sharedMat: true };
          m.count = 0; m.visible = false; m.frustumCulled = false;
          m.castShadow = pasada > 0 && !p.sinSombra; m.receiveShadow = true;
          if (pasada === 2) m.layers.set(1);
          this.mallas.push(m);
          return { m, color: !!p.tintable };
        }) });
      });
    }
  }

  private get conLejos() { return this.juegos.some((j) => j.lejos); }

  /** Antes de cada fotograma. Devuelve true si ha habido que rehacer las mallas. */
  actualiza(v: Vista): boolean {
    if (this.op.aRatos) {
      const n = v.camara.planes[5].normal; // hacia dónde mira la cámara
      const corte = this.aerea !== v.aerea || this.desde.distanceToSquared(v.posicion) > HOLGURA ** 2 || this.hacia.dot(n) < 0.9976; // unos 4°
      if (!corte && --this.espera > 0) return false;
      // cada grupo repasa en un fotograma distinto
      this.espera = corte ? 1 + (turnos++ % this.op.aRatos) : this.op.aRatos;
      this.desde.copy(v.posicion); this.hacia.copy(n);
    }
    let cambia = this.aerea !== v.aerea;
    this.aerea = v.aerea;
    const conLejos = this.conLejos;
    for (const c of this.celdas) {
      const caja = v.clasico ? this.cuadrantes[c.cuadrante] : this.op.aRatos ? this.ancha.copy(c.caja).expandByScalar(HOLGURA) : c.caja;
      const todo = !!(v.clasico && v.entero);
      const px = c.tam * v.pxPorMetro / Math.max(1, c.caja.distanceToPoint(v.posicion));
      const cabe = !this.op.minPx || !lejosDe(px, this.op.minPx, c.estado > 0 ? false : c.estado < 0 ? null : true);
      const enVista = cabe && (todo || v.camara.intersectsBox(caja)), enSombra = !cabe || this.op.soloVista ? false : todo ? v.sombras.length > 0 : v.sombras.some((f) => f.intersectsBox(caja));
      let estado = 0;
      if (enVista || enSombra) {
        if (!conLejos) c.lejos = false;
        else if (v.clasico) c.lejos = v.aerea && !v.entero;
        else if (v.aerea) c.lejos = true;
        else c.lejos = lejosDe(px, this.umbral, c.lejos);
        const pasada = enVista && enSombra ? 1 : enVista ? 0 : 2;
        estado = 1 + (c.lejos ? 3 : 0) + pasada;
      } else c.lejos = null;
      if (estado !== c.estado) { c.estado = estado; cambia = true; }
    }
    if (cambia) {
      if (this.op.aRatos) for (const c of this.celdas) c.lejania = c.caja.distanceToPoint(v.posicion);
      this.junta();
    }
    return cambia;
  }

  private junta() {
    const orden = this.op.aRatos ? this.celdas.filter((c) => c.estado > 0).sort((a, b) => a.lejania - b.lejania) : this.celdas;
    for (const j of this.juegos) {
      const codigo = 1 + (j.lejos ? 3 : 0) + j.pasada;
      let n = 0;
      for (const c of orden) {
        if (c.estado !== codigo) continue;
        const fin = this.aerea ? c.aereas : c.fin;
        if (fin <= c.ini) continue;
        for (const { m, color } of j.mallas) {
          (m.instanceMatrix.array as Float32Array).set(this.matrices.subarray(c.ini * 16, fin * 16), n * 16);
          if (color) (m.instanceColor!.array as Float32Array).set(this.colores.subarray(c.ini * 3, fin * 3), n * 3);
        }
        n += fin - c.ini;
      }
      for (const { m, color } of j.mallas) {
        m.count = n; m.visible = n > 0;
        if (!n) continue;
        for (const [a, t] of [[m.instanceMatrix, 16], ...(color ? [[m.instanceColor!, 3]] : [])] as [THREE.InstancedBufferAttribute, number][]) {
          a.clearUpdateRanges(); a.addUpdateRange(0, n * t); a.needsUpdate = true;
        }
      }
    }
  }
}
