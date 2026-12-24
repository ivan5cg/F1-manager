// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto)
// Escudos y patrocinadores de la ropa de los personajes v2. Se dibujan en un lienzo por equipo (solo el canal alfa
// importa: el color lo pone el shader de aplicarTinteEquipoPBR) y se proyectan sobre el cuerpo en pose de reposo, así
// que siguen los pliegues sin mallas nuevas. Mitad de arriba: pecho. Mitad de abajo: espalda.
import * as THREE from "three";
import { BRANDS, FONT } from "../ui/livery";
import { hashNombre } from "./jefes";

const cache = new Map<string, THREE.CanvasTexture>();

/** Textura de marcas de un equipo: `mono` añade patrocinadores (los inventados de las libreas). Se comparte y no se libera. */
export function marcasEquipo(nombre: string, mono: boolean): THREE.Texture | null {
  if (typeof document === "undefined" || !nombre) return null;
  const clave = `${mono ? "m" : "p"}|${nombre}`;
  const hit = cache.get(clave);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = 512; c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
  const texto = nombre.replace(/[_-]/g, " ").trim().toUpperCase();
  const rotulo = (t: string, x: number, y: number, tam: number, ancho: number) => {
    g.font = `italic 900 ${tam}px ${FONT}`;
    g.fillText(t, x, y, ancho);
  };
  const marca = (k: number) => BRANDS[(hashNombre(nombre) + k * 5) % BRANDS.length][0];
  const dibuja = () => {
    g.clearRect(0, 0, 512, 512);
    // pecho: nombre del equipo a un lado y tres barras inclinadas al otro
    rotulo(texto, 372, 60, 34, 170);
    g.save(); g.translate(96, 40); g.transform(1, 0, -0.4, 1, 0, 0);
    for (let i = 0; i < 3; i++) g.fillRect(i * 24, 0, 16, 40);
    g.restore();
    if (mono) {
      rotulo(marca(0), 130, 118, 30, 150);
      rotulo(marca(1), 382, 118, 30, 150);
      rotulo(marca(2), 256, 200, 66, 330);
    }
    // espalda: el equipo en grande
    rotulo(texto, 256, 330, 78, 440);
    if (mono) rotulo(marca(2), 256, 420, 58, 330);
    else rotulo("F O R M U L A   1", 256, 392, 24, 300);
  };
  dibuja();
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  // la primera vez la letra de la web puede no haber llegado todavía
  void document.fonts?.load(`italic 900 40px ${FONT}`).then(() => { dibuja(); tex.needsUpdate = true; }).catch(() => {});
  cache.set(clave, tex);
  return tex;
}
