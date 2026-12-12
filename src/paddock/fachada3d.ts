// @ts-nocheck (Three.js sin declaraciones en el proyecto)
// Cara de servicio del garaje. Todo se mide desde la trasera del módulo de Blender
// (x=0..10, z=-10). El vuelo de la marquesina deja libre el umbral de navegación.
import * as THREE from "three";
import type { ModuloGaraje } from "./garajesDetalle3d";

export function montarFachadas(modulos: ModuloGaraje[]) {
  const grupo = new THREE.Group();
  grupo.name = "accesos_garajes";
  const metal = new THREE.MeshStandardMaterial({ roughness: 0.43, metalness: 0.42 });
  const vidrio = new THREE.MeshStandardMaterial({
    color: 0x254058, roughness: 0.16, metalness: 0.54, envMapIntensity: 1.65,
  });
  // Segunda piel detrás de los cristales. El desplazamiento aparente de las
  // luminarias y las persianas depende de la dirección de la mirada.
  vidrio.onBeforeCompile = (sh) => {
    sh.vertexShader = "varying vec3 vSala;\n" + sh.vertexShader.replace("#include <project_vertex>", `
      #include <project_vertex>
      vSala = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;`);
    sh.fragmentShader = "varying vec3 vSala;\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>", `
      #include <emissivemap_fragment>
      vec3 ojo = normalize(cameraPosition - vSala);
      vec2 fondo = vSala.xy - 1.25 * ojo.xy / max(0.25, abs(ojo.z));
      float vano = fract(fondo.x * 0.42);
      float tubo = smoothstep(.12, .15, vano) * (1. - smoothstep(.85, .88, vano))
                 * (1. - smoothstep(.018, .05, abs(fondo.y - 4.12)));
      float lama = smoothstep(.3, .7, sin(fondo.y * 53.0)) * (1. - smoothstep(.04, .12, fwidth(fondo.y)));
      float luz = .25 + .75 * fract(sin(floor(fondo.x * .42) * 13.41) * 135.7);
      totalEmissiveRadiance += vec3(1.,.84,.61) * luz * (.045 + .06 * lama + 1.6 * tubo)
                             * smoothstep(.1,.65,abs(ojo.z));`);
  };
  const luz = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.25, 2.02) });
  const geo = new THREE.BoxGeometry();
  const lotes = new Map<THREE.Material, Array<[THREE.Matrix4, THREE.Color]>>();
  const gris = 0x293139, plata = 0xa2abb1, goma = 0x13181c;
  for (const mod of modulos) {
    const pieza = (x, y, vuelo, ancho, alto, fondo, color, mat = metal) => {
      const local = new THREE.Matrix4().makeScale(ancho, alto, fondo).setPosition(x, y, -10 - vuelo);
      if (!lotes.has(mat)) lotes.set(mat, []);
      lotes.get(mat).push([local.premultiply(mod.matriz), new THREE.Color(color)]);
    };
    // Coronación de aluminio, paño de ventanas, montantes y vierteaguas.
    pieza(5, 6.03, 0, 10.1, .16, .46, gris);
    pieza(5, 5.85, .03, 9.96, .07, .16, mod.color);
    pieza(5, 3.75, .035, 9.7, 1.48, .08, 0xffffff, vidrio);
    for (let i = 0; i <= 8; i++) pieza(.16 + 1.21 * i, 3.75, .105, .08, 1.53, .13, gris);
    for (const y of [3, 4.5]) pieza(5, y, .115, 9.94, .09, .27, plata);
    for (const x of [.12, 9.88]) pieza(x, 2.95, .09, .21, 5.85, .22, gris);
    // Marquesina, escuadras, focos, puerta doble con cristal, tiradores y lector.
    pieza(5, 2.81, .7, 5.8, .14, 1.55, gris);
    pieza(5, 2.83, 1.49, 5.84, .09, .04, mod.color);
    pieza(5, 2.735, 1.22, 4.98, .035, .077, 0xffffff, luz);
    for (const x of [2.4, 7.6]) pieza(x, 2.7, .52, .11, .13, 1.12, plata);
    pieza(5, 1.29, .045, 2.18, 2.58, .12, goma);
    for (const lado of [-1, 1]) {
      const x = 5 + lado * .503;
      pieza(x, 1.32, .118, .956, 2.29, .035, 0xb9cbd8, vidrio);
      pieza(x, 1.42, .143, .95, .066, .018, plata);
      pieza(5 + lado * .13, 1.07, .188, .04, .55, .082, plata);
      pieza(x, .18, .155, .97, .22, .04, gris);
      pieza(5 + lado * 3.1, .16, .051, 3.79, .29, .12, gris);
      // Juntas de la chapa, armarios de instalaciones y rejillas de retorno.
      for (let i = 1; i <= 3; i++) pieza(5 + lado * (1.13 + i * .93), 1.45, .035, .027, 2.46, .06, gris);
      const xTec = 5 + lado * 3.64;
      pieza(xTec, 1.36, .088, 1.22, 1.85, .176, gris);
      pieza(xTec, 1.36, .19, 1.1, 1.74, .04, goma);
      for (let i = 0; i < 13; i++) pieza(xTec, .56 + i * .13, .23, 1.08, .045, .082, 0x626e76);
    }
    pieza(3.64, 1.32, .12, .18, .32, .12, goma);
    pieza(3.64, 1.41, .188, .12, .035, .02, 0x47ffba, luz);
    // Equipos de climatización retrasados sobre cubierta, con lamas y barandilla.
    for (const x of [2.3, 7.7]) {
      pieza(x, 6.56, -2.83, 2.56, 1.12, 2, 0x939da2);
      pieza(x, 6.57, -1.81, 2.28, .8, .08, gris);
      for (let i = 0; i < 5; i++) pieza(x, 6.23 + i * .16, -1.74, 2.3, .04, .12, plata);
    }
    for (const y of [6.57, 7.03]) pieza(5, y, -.4, 9.8, .05, .05, plata);
    for (let i = 0; i <= 5; i++) pieza(.15 + i * 1.94, 6.52, -.4, .054, 1.06, .054, gris);
  }
  for (const [mat, piezas] of lotes) {
    const m = new THREE.InstancedMesh(geo, mat, piezas.length);
    piezas.forEach(([tr, c], i) => { m.setMatrixAt(i, tr); m.setColorAt(i, c); });
    m.receiveShadow = true;
    grupo.add(m);
  }
  return { grupo, dispose() {
    for (const m of grupo.children) m.dispose();
    for (const mat of lotes.keys()) mat.dispose();
    geo.dispose();
  } };
}
