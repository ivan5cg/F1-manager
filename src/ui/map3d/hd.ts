// @ts-nocheck
// Capa HD experimental (prefs.hd3d): se carga aparte, solo en los circuitos de HD_CIRCUITOS y encima de la escena de siempre.
// Lee dónde está todo y no mueve nada: usa su propio azar y deja libres la pista, las escapatorias, los boxes, los accesos,
// el agua y lo ya construido. Si no está claro que un sitio esté libre, no pone nada.
import * as THREE from "three";
import { Ocupacion, alturas, azar } from "./hd/base";
import { fotografia, luzDeFotos, ramasBaratas, releva, siembra, uAerea } from "./hd/bosque";
import { ajardina, engalana } from "./hd/ciudad";
import { puebla } from "./hd/gente";

/** El árbol de hoja del juego es muy oscuro: en masa, el bosque quedaba casi negro. */
const BRILLO: Record<string, number> = { leaf: 3.4 };

/** Suelo ocupado por el decorado: piezas de pista, gradas, casas, vallas y muros de los tramos. */
function ocupado(c) {
  const oc = new Ocupacion(), g = c.props.geometry.attributes, P = g.position, A = g.aAnc, S = g.aSd, L = g.aLw;
  const p = (i) => { const l = c.W_REAL * L.getX(i); return [A.getX(i) + S.getX(i) * l + P.getX(i), 0, A.getZ(i) + S.getZ(i) * l + P.getZ(i)]; };
  for (let i = 0; i < P.count; i += 3) oc.triangulo(p(i), p(i + 1), p(i + 2));
  const caja = new THREE.Box3(), m = new THREE.Matrix4(), marca = (b) => {
    const w = b.max.x - b.min.x, d = b.max.z - b.min.z; if (w > 70 || d > 70 || b.isEmpty()) return;
    for (let x = b.min.x; x <= b.max.x + 1; x += 1.4) for (let z = b.min.z; z <= b.max.z + 1; z += 1.4) oc.marca(x, z);
  };
  c.kit?.updateMatrixWorld(true);
  c.kit?.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); marca(caja.copy(o.geometry.boundingBox).applyMatrix4(m).applyMatrix4(o.matrixWorld)); }
    else marca(caja.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
  });
  return oc;
}

export async function montaHd(c) {
  const pausa = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))), t0 = performance.now(), datos = {};
  const oc = ocupado(c), local = alturas(c.celdasLocales.map((o) => o.geometry));
  c.rnd = azar("hd-" + c.id);
  c.suelo = (x, z) => local(x, z) ?? c.terrH(x, z);
  c.ocupa = (x, z, r) => oc.marca(x, z, r);
  // La consulta de defensas, escapatorias y accesos es cara: se guarda por casillas, y todas las que toca el círculo deben valer.
  const CAS = 2.5, vistas = new Map();
  const casilla = (a, b) => { const k = (a + 16384) * 32768 + (b + 16384); let v = vistas.get(k); if (v === undefined) vistas.set(k, (v = c.sitioLibre((a + 0.5) * CAS, (b + 0.5) * CAS))); return v; };
  c.libre = (x, z, r) => {
    if (!oc.libre(x, z, r)) return false;
    for (let a = Math.floor((x - r) / CAS); a <= Math.floor((x + r) / CAS); a++) for (let b = Math.floor((z - r) / CAS); b <= Math.floor((z + r) / CAS); b++) if (!casilla(a, b)) return false;
    return true;
  };
  // Lejos de la pista basta la distancia por casillas de 40 m.
  const lejania = new Map(), exacta = c.trackDist;
  c.lejos = (x, z) => {
    const a = Math.floor(x / 40), b = Math.floor(z / 40), k = (a + 16384) * 32768 + (b + 16384); let d = lejania.get(k);
    if (d === undefined) lejania.set(k, (d = exacta((a + 0.5) * 40, (b + 0.5) * 40)));
    return d > 330 ? d : exacta(x, z);
  };
  // Se monta a ratos entre fotogramas, para que la carrera no se pare.
  let turno = performance.now();
  c.respira = async () => { if (performance.now() - turno < 9) return c.viva(); await pausa(); turno = performance.now(); return c.viva(); };
  // Ningún árbol entre una cámara de televisión y el trozo de pista que enseña.
  const visual = new Ocupacion(3), paso = Math.max(1, Math.round(8 / c.T.ds)), alcance = c.T.L / Math.max(1, c.camaras.length) * 0.75;
  for (const [x, z, s] of c.camaras) for (let i = 0; i < c.T.n; i += paso) {
    const ds = Math.abs(i * c.T.ds - s); if (Math.min(ds, c.T.L - ds) > alcance) continue;
    const dx = c.T.X[i] - x, dz = c.T.Z[i] - z, l = Math.hypot(dx, dz);
    for (let d = 0; d < l; d += 3) visual.marca(x + dx / l * d, z + dz / l * d, 5);
  }
  c.tapa = (x, z) => !visual.libre(x, z, 2);
  const partes = [];
  await pausa(); if (!c.viva()) return null;
  let ciudad = null;
  if (c.manzanas.length) { ciudad = await engalana(c); if (!ciudad) return null; partes.push(ciudad); datos.ciudad = ciudad.datos; }
  const gente = await puebla(c); if (!gente) return null;
  partes.push(gente); datos.gente = gente.datos; datos.msGente = Math.round(performance.now() - t0);
  await pausa(); if (!c.viva()) return null;
  const arboles = await c.arbolesListos;
  if (!c.viva()) return null;
  const plantillas = (c.bio.species ?? []).filter(([k]) => arboles?.byKey.has(k)).slice(0, 4).map(([clave, peso]) => ({ clave, peso: c.ajuste.arboles?.[clave] ?? peso, hi: arboles.byKey.get(clave).hi, escala: c.escalaEspecie[clave] ?? 0.88 }));
  let foto = null, luz = null, turnoLuz = 0;
  const t1 = performance.now();
  if (plantillas.length) {
    // antes de fotografiarlos, para que de lejos tengan el mismo tono
    const ramas = [];
    for (const p of plantillas) { p.hi = ramasBaratas(p.hi, BRILLO[p.clave]); ramas.push(...p.hi.map((x) => x.mat)); }
    partes.push({ mallas: [], sectores: [], usar: ramas });
    foto = fotografia(c.renderer, plantillas.map((p) => ({ partes: p.hi, peso: p.peso })));
    luz = luzDeFotos(c.renderer, c.escena, c.sol);
    c.escala = plantillas.map((p) => p.escala);
    // Los árboles de siempre siguen en su sitio; de lejos pasan a ser fotos.
    const viejos = c.sectores.filter((s) => s.sec.nombre === "arboles");
    for (const v of viejos) { c.sectores.splice(c.sectores.indexOf(v), 1); for (const m of v.sec.mallas) c.quita(m); }
    partes.push(releva(c, arboles.base, foto, plantillas));
    if (ciudad) partes.push(ajardina(c, foto, plantillas));
    if (c.T.env?.hasForest) { const b = await siembra(c, foto, plantillas.map((p) => p.hi)); if (!b) { foto.dispose(); return null; }
      partes.push(b); datos.bosque = partes.at(-1).datos; }
  }
  datos.msBosque = Math.round(performance.now() - t1);
  for (const p of partes) {
    for (const m of p.mallas) c.add(m);
    for (const s of p.sectores) { for (const m of s.sec.mallas) c.add(m); c.sectores.push(s); }
  }
  c.texturaContacto.needsUpdate = true;
  datos.ms = Math.round(performance.now() - t0);
  return { datos, /** Antes de cada fotograma. La luz del cielo cambia despacio: basta con repasarla de vez en cuando. */
    fotograma(v) { uAerea.value = v.aerea ? 1 : 0; if (luz && turnoLuz-- <= 0) { luz.pon(); turnoLuz = 20; } }, 
    /** Tras recuperar el contexto WebGL: las fotos de los árboles se habían perdido. */
    renueva() { foto?.renueva(); turnoLuz = 0; }, dispose() { foto?.dispose(); luz?.dispose(); for (const p of partes) for (const u of p.usar) u.dispose(); } };
}
