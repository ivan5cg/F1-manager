// @ts-nocheck (Three.js sin declaraciones en este proyecto)
import * as T from "three";
import { cabezaPaddock, materialCabeza, type FichaCabeza } from "./cabezaPaddock3d";
import { cabezaPiloto, materialRetrato, primerosPlanos, type Retrato } from "./primerosPlanos3d";
import { rostrosPilotos } from "./rostrosPilotos";
import { rostrosJefes } from "./rostrosJefes";
import { rostrosPrensa } from "./rostrosPrensa";

export const rostrosPaddock = new Map(
  [...rostrosPilotos, ...rostrosJefes, ...rostrosPrensa].map(ficha => [`${ficha.rol}|${ficha.nombre}`, ficha]),
);

export type ModeloRostro = { id: string; ficha?: FichaCabeza };

export function modeloRostro(rol: string, nombre?: string): ModeloRostro | undefined {
  const normalizado = nombre?.trim();
  const ficha = rostrosPaddock.get(`${rol}|${normalizado}`);
  if (ficha) return { id: ficha.id, ficha };
  const id = rol === "piloto" && primerosPlanos.get(normalizado);
  if (id) return { id };
}

export function geometriaRostro(modelo: ModeloRostro, cerca: boolean) {
  return modelo.ficha ? cabezaPaddock(modelo.ficha, cerca) : cabezaPiloto(modelo.id as Retrato, cerca);
}

export function rutaRostro(modelo: ModeloRostro, cerca: boolean) {
  if (!cerca) return `/assets/paddock/rostros/${modelo.id}-distancia.webp`;
  return `/assets/paddock/${modelo.ficha ? "rostros/" : ""}${modelo.id}.webp`;
}

/** Dirección para descargarla: la web publicada cuelga de una carpeta y desde la raíz no se encontraría. */
export function urlTextura(modelo: ModeloRostro, cerca: boolean) {
  return `${import.meta.env?.BASE_URL ?? "/"}${rutaRostro(modelo, cerca).slice(1)}`;
}

export const ROSTROS_CERCANOS = 6;
export const cercaDelRostro = (distancia: number, previo: boolean) => distancia < (previo ? 6 : 5);

interface RecursosRostro {
  modelo: ModeloRostro;
  material: T.MeshStandardMaterial;
  lejos: T.BufferGeometry;
  provisional: T.DataTexture;
  baja?: T.Texture;
  alta?: T.Texture;
  cerca?: T.BufferGeometry;
  solicitandoBaja?: boolean;
  solicitandoAlta?: boolean;
  reintentarBaja?: number;
  reintentarAlta?: number;
}

export interface RostroVisible {
  recurso: RecursosRostro;
  malla: T.Mesh;
  distancia: number;
}

export class CacheRostrosPaddock {
  private readonly recursos = new Map<string, RecursosRostro>();
  private readonly cargador = new T.TextureLoader();
  private pendientesAlta = 0;
  private cerrada = false;

  crear(modelo: ModeloRostro): Omit<RostroVisible, "distancia"> {
    let recurso = this.recursos.get(modelo.id);
    if (!recurso) {
      const rgb = new T.Color(modelo.ficha?.tono ?? "#ae785c").getHex();
      const provisional = new T.DataTexture(new Uint8Array([rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255]), 1, 1);
      provisional.colorSpace = T.SRGBColorSpace;
      provisional.needsUpdate = true;
      const material = modelo.ficha ? materialCabeza(modelo.ficha, provisional) : materialRetrato(provisional);
      recurso = { modelo, material, provisional, lejos: geometriaRostro(modelo, false) };
      this.recursos.set(modelo.id, recurso);
    }
    const malla = new T.Mesh(recurso.lejos, recurso.material);
    malla.name = "rostro";
    malla.receiveShadow = true;
    return { recurso, malla };
  }

  actualizar(visibles: RostroVisible[]) {
    visibles.sort((a, b) => a.distancia - b.distancia);
    const cercanos = new Set<RecursosRostro>();
    for (const { distancia, recurso } of visibles) {
      if (distancia === Infinity || cercanos.size >= ROSTROS_CERCANOS) break;
      cercanos.add(recurso);
    }
    for (const recurso of this.recursos.values()) {
      if (recurso.cerca && !cercanos.has(recurso)) this.liberarAlta(recurso);
    }
    for (const { malla, recurso } of visibles) {
      this.cargarBaja(recurso);
      const cerca = cercanos.has(recurso);
      if (cerca) {
        recurso.cerca ??= geometriaRostro(recurso.modelo, true);
        this.cargarAlta(recurso);
      }
      malla.geometry = cerca ? recurso.cerca : recurso.lejos;
    }
  }

  private cargarBaja(recurso: RecursosRostro) {
    if (recurso.baja || recurso.solicitandoBaja || Date.now() < (recurso.reintentarBaja ?? 0)) return;
    recurso.solicitandoBaja = true;
    this.cargador.loadAsync(urlTextura(recurso.modelo, false)).then(mapa => {
      if (this.cerrada) return mapa.dispose();
      mapa.colorSpace = T.SRGBColorSpace;
      recurso.baja = mapa;
      if (!recurso.alta) recurso.material.map = mapa;
    }, () => { recurso.reintentarBaja = Date.now() + 5000; })
      .finally(() => { recurso.solicitandoBaja = false; });
  }

  private cargarAlta(recurso: RecursosRostro) {
    if (recurso.alta || recurso.solicitandoAlta || this.pendientesAlta >= ROSTROS_CERCANOS
      || Date.now() < (recurso.reintentarAlta ?? 0)) return;
    recurso.solicitandoAlta = true;
    this.pendientesAlta++;
    this.cargador.loadAsync(urlTextura(recurso.modelo, true)).then(mapa => {
      if (this.cerrada || !recurso.cerca) return mapa.dispose();
      mapa.colorSpace = T.SRGBColorSpace;
      recurso.alta = mapa;
      recurso.material.map = mapa;
    }, () => {
      recurso.reintentarAlta = Date.now() + 5000;
    }).finally(() => {
      recurso.solicitandoAlta = false;
      this.pendientesAlta--;
    });
  }

  private liberarAlta(recurso: RecursosRostro) {
    recurso.alta?.dispose();
    recurso.alta = undefined;
    recurso.cerca?.dispose();
    recurso.cerca = undefined;
    recurso.material.map = recurso.baja ?? recurso.provisional;
  }

  dispose() {
    this.cerrada = true;
    for (const recurso of this.recursos.values()) {
      this.liberarAlta(recurso);
      recurso.lejos.dispose();
      recurso.baja?.dispose();
      recurso.provisional.dispose();
      recurso.material.dispose();
    }
    this.recursos.clear();
  }
}
