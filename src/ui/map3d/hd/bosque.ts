// @ts-nocheck
// Bosque HD. Los árboles .glb del juego se fotografían al arrancar (dos giros y cuatro alturas de cámara) en un atlas, y
// cada árbol lejano es un rectángulo de 2 triángulos con su color y su relieve. No descarga nada nuevo.
import * as THREE from "three";
import { Sectores } from "../sectores";
import { pon } from "./base";

/** 1 en la vista general: copas más bajas, para que no tapen la pista. */
export const uAerea = { value: 0 };
const COLS = 4, FILAS = 4, LADO = 256;
const ELEV = [2, 24, 48, 80].map((g) => g * Math.PI / 180);

/** especies: [{ partes: [{ geo, mat, tintable }] }]. Devuelve las texturas y, por especie, altura del centro y medio lado. */
export function fotografia(renderer, especies) {
  const nuevo = () => {
    const rt = new THREE.WebGLRenderTarget(COLS * LADO, FILAS * LADO, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
    return rt;
  };
  const hornea = (salida: string, rt) => {
    const antes = { rt: renderer.getRenderTarget(), auto: renderer.autoClear, color: renderer.getClearColor(new THREE.Color()), alfa: renderer.getClearAlpha() };
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.autoClear = false;
    const escena = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100), mats = [];
    rt.scissorTest = true;
    for (let c = 0; c < COLS; c++) {
      const e = especies[c % especies.length], giro = Math.floor(c / especies.length) * 2.1;
      escena.clear();
      const grupo = new THREE.Group(); grupo.rotation.y = giro; escena.add(grupo);
      for (const p of e.partes) {
        const m = new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          uniforms: { uMapa: { value: p.mat.map ?? null }, uCon: { value: p.mat.map ? 1 : 0 }, uCol: { value: p.mat.color ?? new THREE.Color(1, 1, 1) }, uCorte: { value: p.mat.map ? 0.35 : 0 }, uAlto: { value: new THREE.Vector2(e.cy - e.h, e.r) } },
          vertexShader: `varying vec2 vUv; varying vec3 vN; varying float vDentro; uniform vec2 uAlto;
            void main(){ vUv = uv; vN = normalize(normalMatrix * normal);
              vDentro = clamp(0.34 + 0.44 * length(position.xz) / uAlto.y + 0.30 * (position.y - uAlto.x) / (2.0 * uAlto.y), 0.0, 1.0);
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `uniform sampler2D uMapa; uniform float uCon, uCorte; uniform vec3 uCol; varying vec2 vUv; varying vec3 vN; varying float vDentro;
            void main(){ vec4 t = uCon > 0.5 ? texture2D(uMapa, vUv) : vec4(1.0); if (t.a < uCorte) discard;
              ${salida === "color" ? "gl_FragColor = vec4(sqrt(t.rgb * uCol * vDentro), 1.0);" : "gl_FragColor = vec4(normalize(gl_FrontFacing ? vN : -vN) * 0.5 + 0.5, 1.0);"} }`,
        });
        mats.push(m);
        grupo.add(new THREE.Mesh(p.geo, m));
      }
      for (let f = 0; f < FILAS; f++) {
        const a = ELEV[f], d = e.h * 4;
        cam.left = cam.bottom = -e.h; cam.right = cam.top = e.h; cam.near = 0.01; cam.far = d * 2; cam.updateProjectionMatrix();
        cam.position.set(0, e.cy + Math.sin(a) * d, Math.cos(a) * d); cam.lookAt(0, e.cy, 0);
        rt.viewport.set(c * LADO, f * LADO, LADO, LADO); rt.scissor.set(c * LADO + 2, f * LADO + 2, LADO - 4, LADO - 4);
        renderer.setRenderTarget(rt); renderer.render(escena, cam);
      }
    }
    rt.scissorTest = false; rt.viewport.set(0, 0, COLS * LADO, FILAS * LADO);
    renderer.setRenderTarget(antes.rt); renderer.autoClear = antes.auto; renderer.setClearColor(antes.color, antes.alfa);
    for (const m of mats) m.dispose();
  };
  for (const e of especies) {
    const b = new THREE.Box3();
    for (const p of e.partes) { p.geo.computeBoundingBox(); b.union(p.geo.boundingBox); }
    e.r = Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z);
    e.alto = b.max.y - b.min.y; e.cy = (b.max.y + b.min.y) / 2; e.h = Math.hypot((b.max.y - b.min.y) / 2, e.r) * 1.01;
    // Un abeto acaba en punta: arriba el recorte puede ser más estrecho que abajo, sin cortar ninguna rama.
    e.punta = 0;
    for (const p of e.partes) { const q = p.geo.attributes.position; for (let i = 0; i < q.count; i++) {
      const t = (q.getY(i) - b.min.y) / e.alto; if (t < 0.02) continue;
      e.punta = Math.max(e.punta, (Math.hypot(q.getX(i), q.getZ(i)) / e.r - (1 - t)) / t);
    } }
    e.punta = Math.min(1, e.punta + 0.06);
  }
  const color = nuevo(), relieve = nuevo(), renueva = () => { hornea("color", color); hornea("relieve", relieve); };
  renueva();
  return { color, relieve, especies, renueva, dispose() { color.dispose(); relieve.dispose(); } };
}

/** Luz de las fotos, compartida por todas: el sol y lo que llega del cielo por cada lado (uCielo: arriba, abajo y los cuatro lados). */
const LUZ = { uSolCol: { value: new THREE.Color() }, uSolDir: { value: new THREE.Vector3(0, 1, 0) }, uCielo: { value: null } };

/**
 * La luz del entorno es lo más caro de calcular por píxel. Aquí se calcula para seis direcciones en una textura de 6 × 1,
 * con el material de siempre, y cada foto la lee en sus vértices. pon() hay que llamarlo cuando cambie la luz.
 */
export function luzDeFotos(renderer, escena, sol) {
  const rt = new THREE.WebGLRenderTarget(6, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  const geo = new THREE.BufferGeometry(), P = [], N = [], I = [];
  [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]].forEach((n, k) => {
    for (const [x, y] of [[0, -1], [1, -1], [1, 1], [0, 1]]) { P.push((k + x) / 3 - 1, y, 0); N.push(...n); }
    I.push(...[0, 1, 2, 0, 2, 3].map((v) => k * 4 + v));
  });
  geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); geo.setIndex(I);
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide, fog: false });
  // la normal manda, mire hacia donde mire la cara
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;"); };
  const mini = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2); cam.position.z = 1;
  const malla = new THREE.Mesh(geo, mat); malla.frustumCulled = false; mini.add(malla);
  LUZ.uCielo.value = rt.texture;
  return {
    pon() {
      LUZ.uSolCol.value.copy(sol.color).multiplyScalar(sol.visible ? sol.intensity / Math.PI : 0);
      LUZ.uSolDir.value.copy(sol.position).sub(sol.target.position).normalize();
      mini.environment = escena.environment; mini.environmentIntensity = escena.environmentIntensity; mini.environmentRotation.copy(escena.environmentRotation);
      const antes = renderer.getRenderTarget(), auto = renderer.autoClear, sombras = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false; renderer.autoClear = true;
      renderer.setRenderTarget(rt); renderer.render(mini, cam); renderer.setRenderTarget(antes);
      renderer.autoClear = auto; renderer.shadowMap.autoUpdate = sombras;
    },
    dispose() { rt.dispose(); geo.dispose(); mat.dispose(); },
  };
}

/**
 * Material de los árboles de 2 triángulos. especie: columna fija con InstancedMesh; sin ella, sale de cada dato (aPie, aTono).
 * En el móvil lo que cuesta es pintar unas capas sobre otras, así que la luz va casi toda por vértice, el rectángulo se
 * ciñe al árbol y, a ras de suelo, se dejan de dibujar los árboles lejanos que otros tapan (ralea: solo en masas de bosque).
 */
export function materialFoto(foto, especie: number | null, ralea = especie === null) {
  const ns = foto.especies.length, m = new THREE.MeshBasicMaterial({ alphaTest: 0.42 });
  const caja = Array.from({ length: 4 }, (_, i) => { const e = foto.especies[i % ns]; return new THREE.Vector4(e.cy, e.h, e.r, e.alto / 2); });
  if (especie === null) m.defines = { ...m.defines, HD_SUELTO: 1 };
  if (ralea) m.defines = { ...m.defines, HD_RALEA: 1 };
  const punta = Array.from({ length: 4 }, (_, i) => foto.especies[i % ns].punta);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, LUZ, { uFoto: { value: foto.color.texture }, uRelieve: { value: foto.relieve.texture }, uCaja: { value: caja }, uPunta: { value: punta }, uAerea });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
      uniform vec4 uCaja[4]; uniform float uAerea, uPunta[4]; uniform sampler2D uCielo; varying float vCerca; uniform vec3 uSolDir;
      varying vec2 vF; varying vec3 vTono, vSol, vArriba, vLado;
      #ifdef HD_SUELTO
      attribute vec4 aPie; attribute vec4 aTono;
      #endif`)
      .replace("#include <begin_vertex>", `
      #ifdef HD_SUELTO
        vec3 pie = aPie.xyz; float esc = aPie.w; vTono = aTono.rgb; float esp = floor(aTono.a * 255.0 + 0.5);
      #else
        vec3 pie = instanceMatrix[3].xyz; float esc = length(instanceMatrix[1].xyz); vTono = vec3(1.0); float esp = ${(especie ?? 0).toFixed(1)};
      #endif
      esc *= mix(1.0, 0.6, uAerea);
      float sem = fract(sin(dot(pie.xz, vec2(12.9898, 78.233))) * 43758.5453);
      float gir = step(0.5, fract(sem * 17.0)) * ${Math.floor(COLS / ns) > 1 ? ns.toFixed(1) : "0.0"};
      vec4 cj = uCaja[int(esp)];
      vec3 cen = pie + vec3(0.0, cj.x * esc, 0.0), hacia = cameraPosition - cen; float lejos = length(hacia); vec3 D = hacia / lejos;
      vCerca = 1.0 - smoothstep(150.0, 190.0, lejos);
      #ifdef HD_RALEA
        // a ras de suelo, de lejos solo se ven las primeras filas y las puntas: quedan menos árboles, algo más anchos
        float quedan = max(mix(1.0, 0.45, smoothstep(55.0, 150.0, lejos)) * mix(1.0, 0.36, smoothstep(150.0, 600.0, lejos)), max(uAerea, smoothstep(0.10, 0.40, D.y)));
        float sigue = smoothstep(0.0, 0.06, quedan - fract(sem * 53.0) * 0.94);
        esc *= sigue; float ancho = mix(1.35, 1.0, quedan);
      #else
        const float ancho = 1.0;
      #endif
      vec3 R = normalize(vec3(D.z, 0.0, -D.x) + vec3(1e-4, 0.0, 0.0)), Up = cross(D, R);
      float el = degrees(asin(clamp(D.y, 0.0, 1.0))) + (sem - 0.5) * 9.0;
      float fila = el < 13.0 ? 0.0 : el < 36.0 ? 1.0 : el < 64.0 ? 2.0 : 3.0;
      float ef = fila < 0.5 ? ${ELEV[0].toFixed(4)} : fila < 1.5 ? ${ELEV[1].toFixed(4)} : fila < 2.5 ? ${ELEV[2].toFixed(4)} : ${ELEV[3].toFixed(4)};
      vec2 cine = min(vec2(cj.z, cj.w * cos(ef) + cj.z * sin(ef)) * 1.03 / cj.y, vec2(1.0)); // lo que ocupa el árbol en su foto
      vec2 q = position.xy * cine; if (position.y > 0.0) q.x *= fila < 0.5 ? uPunta[int(esp)] : 1.0;
      float esp2 = fract(sem * 7.0) < 0.5 ? -1.0 : 1.0; // la mitad, en espejo
      vF = (vec2(esp + gir, fila) + vec2(q.x * esp2 + 0.5, q.y + 0.5) * 0.984 + 0.008) / 4.0;
      vec3 Rm = R * esp2;
      vSol = vec3(dot(Rm, uSolDir), dot(Up, uSolDir), dot(D, uSolDir));
      vec3 lados = max(vec3(D.x, 0.0, D.z), 0.0), menos = max(vec3(-D.x, 0.0, -D.z), 0.0); float suma = lados.x + lados.z + menos.x + menos.z + 1e-4;
      vArriba = texture2D(uCielo, vec2(0.5 / 6.0, 0.5)).rgb;
      vLado = (texture2D(uCielo, vec2(2.5 / 6.0, 0.5)).rgb * lados.x + texture2D(uCielo, vec2(3.5 / 6.0, 0.5)).rgb * menos.x
        + texture2D(uCielo, vec2(4.5 / 6.0, 0.5)).rgb * lados.z + texture2D(uCielo, vec2(5.5 / 6.0, 0.5)).rgb * menos.z) / suma;
      vec3 transformed = cen + (R * q.x * ancho + Up * q.y) * 2.0 * cj.y * esc;`)
      .replace("#include <project_vertex>", "vec4 mvPosition = viewMatrix * vec4(transformed, 1.0); gl_Position = projectionMatrix * mvPosition;")
      .replace("#include <worldpos_vertex>", "");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uFoto, uRelieve; uniform vec3 uSolCol; varying float vCerca; varying vec2 vF; varying vec3 vTono, vSol, vArriba, vLado;")
      .replace("#include <map_fragment>", `vec4 foto = texture2D(uFoto, vF);
        vec2 gx = dFdx(vF), gy = dFdy(vF);
        float nivel = max(0.0, log2(max(length(gx), length(gy)) * ${(COLS * LADO).toFixed(1)}));
        diffuseColor.a = foto.a * (1.0 + 0.26 * nivel);
        if (diffuseColor.a < 0.42) discard;
        vec3 fc = foto.rgb / max(foto.a, 0.05); vec3 rn = vec3(0.0, 0.12, 0.42); // corta: la media de muchas hojas que miran a todas partes
        if (vCerca > 0.0) { // de lejos el relieve no se distingue: basta una normal media
          vec4 rl = textureGrad(uRelieve, vF, gx, gy); vec3 r1 = rl.rgb / max(rl.a, 0.05) * 2.0 - 1.0; rn = mix(rn, normalize(r1), vCerca);
        }
        vec3 cielo = mix(vLado * 0.8, vArriba, clamp(rn.y, 0.0, 1.0));
        diffuseColor.rgb = fc * fc * vTono * (uSolCol * max(0.0, dot(rn, vSol)) + cielo) + 0.03 * cielo; // lo último, el brillo mate de las hojas`);
  };
  m.customProgramCacheKey = () => "hd-foto" + (especie ?? "x") + ns + ralea;
  return m;
}
/**
 * Los árboles enteros del juego, con la misma luz barata que las fotos: de cerca ocupan media pantalla y sus hojas se
 * pintan en varias capas. Pierden la sombra que reciben, que entre ramas apenas se nota. Conservan color y brisa.
 */
export function ramasBaratas(partes, brillo = 1) {
  return partes.map((p) => {
    const o = p.mat, m = new THREE.MeshBasicMaterial({ map: o.map, color: o.color.clone().multiplyScalar(p.tintable ? brillo : 1), alphaTest: o.alphaTest, side: o.side });
    m.onBeforeCompile = (sh, r) => {
      o.onBeforeCompile?.(sh, r); // la brisa
      Object.assign(sh.uniforms, LUZ);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform sampler2D uCielo; uniform vec3 uSolDir; varying vec2 vCara; varying vec3 vArriba, vAbajo, vLado;")
        .replace("#include <project_vertex>", `#include <project_vertex>
          vec3 nm = normalize(mat3(instanceMatrix) * normal); vCara = vec2(dot(nm, uSolDir), nm.y);
          vArriba = texture2D(uCielo, vec2(0.5 / 6.0, 0.5)).rgb; vAbajo = texture2D(uCielo, vec2(1.5 / 6.0, 0.5)).rgb;
          vLado = 0.25 * (texture2D(uCielo, vec2(2.5 / 6.0, 0.5)).rgb + texture2D(uCielo, vec2(3.5 / 6.0, 0.5)).rgb + texture2D(uCielo, vec2(4.5 / 6.0, 0.5)).rgb + texture2D(uCielo, vec2(5.5 / 6.0, 0.5)).rgb);`);
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uSolCol; varying vec2 vCara; varying vec3 vArriba, vAbajo, vLado;")
        .replace("#include <alphatest_fragment>", `#include <alphatest_fragment>
          vec2 cara = gl_FrontFacing ? vCara : -vCara;
          vec3 cielo = cara.y > 0.0 ? mix(vLado, vArriba, cara.y) : mix(vLado, vAbajo, -cara.y);
          diffuseColor.rgb = diffuseColor.rgb * (uSolCol * max(0.0, cara.x) + cielo) + 0.03 * cielo;`);
    };
    m.customProgramCacheKey = () => "hd-ramas" + o.customProgramCacheKey();
    return { ...p, mat: m };
  });
}
export const PLANO = () => new THREE.PlaneGeometry(1, 1);

/** Los árboles del juego, con la foto como malla lejana y sin los que tapaban una cámara de televisión. */
export function releva(c, base, foto, plantillas) {
  const plano = PLANO(), usar = [plano], sectores = [];
  for (const { especie, plantados } of base) {
    const i = plantillas.findIndex((p) => p.clave === especie); if (i < 0) continue;
    const mat = materialFoto(foto, i); usar.push(mat);
    sectores.push({ sec: new Sectores("arboles", plantados.filter((a) => !c.tapa(a.x, a.z)), plantillas[i].hi, [{ geo: plano, mat, tintable: true, sinSombra: true }], 110, { lado: 80, aRatos: 8 }), arbol: true });
  }
  return { sectores, mallas: [], usar };
}

/** Tono de un árbol: por rodales, como los que ya hay, y algo distinto en cada uno. */
function tonos(bio, vnoise) {
  const A = new THREE.Color(bio.tintA), B = new THREE.Color(bio.tintB), c = new THREE.Color();
  return (x, z, r) => {
    const t = 0.55 * vnoise(x / 65, z / 65) + 0.45 * r;
    c.copy(A).lerp(B, t);
    return c.setRGB(c.r * (0.39 + 0.54 * t), c.g * (0.57 + 0.38 * t), c.b * (1.45 - 0.34 * t));
  };
}

/** Siembra los bosques del mapa: cerca de la pista árboles .glb que pasan a foto al alejarse, y el resto, fotos por celdas. */
export async function siembra(c, foto, piezas) {
  const { T, E, bio, rnd, vnoise } = c, tono = tonos(bio, vnoise), ns = foto.especies.length;
  const ORILLA = 42, CERCA = 95, aerea = T.SH * T.Wov + 34, dentro = Math.max(CERCA, aerea + 6), S = T.Wov * 1.05;
  const peso = foto.especies.map((e) => e.peso), suma = peso.reduce((a, b) => a + b, 0);
  // Las coníferas y las hojas anchas forman rodales, no una mezcla uniforme.
  const especie = (x, z) => { let r = (0.6 * sstep(0.28, 0.72, vnoise(x / 130 + 3, z / 130 + 8)) + 0.4 * rnd()) * suma; for (let i = 0; i < ns; i++) { r -= peso[i]; if (r <= 0) return i; } return ns - 1; };
  const masa = (x, z) => {
    let f = T.env.forest(x, z);
    if (f === 0.5) f = sstep(0.42, 0.56, vnoise(x / 420 + 31, z / 420 + 17)); // fuera del mapa de bosques sigue hasta el horizonte
    // orillas irregulares: la máscara va por casillas de más de 50 m
    return f + (vnoise(x / 24 + 5, z / 24 + 2) - 0.5) * 0.55 + (vnoise(x / 9, z / 9) - 0.5) * 0.2;
  };
  const cerca = Array.from({ length: ns }, () => []), fondo = Array.from({ length: ns }, () => []), celdas = new Map(), matas = [];
  let sueltos = 0;
  const pone = (x, z, sz, fuera) => {
    const i = especie(x, z), s = S * c.escala[i] * sz, y = c.suelo(x, z) - 1.0, col = tono(x, z, rnd()), d = c.lejos(x, z);
    if (d < dentro && !fuera) {
      (d < ORILLA ? cerca : fondo)[i].push({ matriz: pon(x, y, z, rnd() * 6.283, s), x, y, z, radio: Math.max(8, s * 0.9), alto: s * 1.6, tam: s * 1.1, color: col.clone(), aerea: d > aerea + s * 0.4 });
      return;
    }
    const L = d < 700 ? 420 : 1300, k = `${L}:${Math.floor(x / L)},${Math.floor(z / L)}`;
    let g = celdas.get(k); if (!g) celdas.set(k, (g = []));
    g.push([x, y, z, s, col.r, col.g, col.b, i, d]); sueltos++;
  };
  // Corona cercana, densa, y corona lejana, con menos árboles y más grandes.
  const R1 = E * 0.62 + 700, R2 = Math.min(E * 2.2, 4600), P1 = 8.6, P2 = 17;
  for (const [paso, R, r0] of [[P1, R1, 0], [P2, R2, 1]]) for (let a = -R; a < R; a += paso) { if (!await c.respira()) return null; for (let b = -R; b < R; b += paso) {
    const x = a + (rnd() - 0.5) * paso * 0.95, z = b + (rnd() - 0.5) * paso * 0.95, u = rnd(), sz = 0.62 + 0.62 * rnd() + 0.25 * vnoise(x / 40, z / 40);
    const m = masa(x, z);
    if (m < 0.34) { if (!r0 && m > 0.2 && u < 0.35) matas.push([x, z, u]); continue; }
    const d = c.lejos(x, z), lejos = d > 640;
    if (lejos !== !!r0) continue;
    if (m < 0.5 && u > (m - 0.24) * 3.8) { if (!r0) matas.push([x, z, u]); continue; }
    if (T.env.wet(x, z)) continue;
    if (lejos) { pone(x, z, sz * 1.35, true); continue; }
    if (d < 420 && !(d < 60 ? c.libre(x, z, 5.5) && !c.tapa(x, z) : c.libre(x, z, d < 170 ? 3 : 0))) continue;
    pone(x, z, sz * (d < 48 ? 0.78 : 1), false);
  } }
  // Sotobosque: matas en la orilla del bosque.
  const listaMatas = [];
  for (const [x0, z0, u] of matas) for (let k = 0; k < 2; k++) {
    const x = x0 + (rnd() - 0.5) * 7, z = z0 + (rnd() - 0.5) * 7, d = c.trackDist(x, z);
    if (d > 260 || !c.libre(x, z, 1.6)) continue;
    const s = 1.6 + 2.2 * rnd() * (0.5 + u), y = c.suelo(x, z) - s * 0.32;
    listaMatas.push({ matriz: pon(x, y, z, 0, s), x, y, z, radio: s, alto: s * 1.5, tam: s, color: tono(x, z, rnd()).clone(), aerea: d > aerea });
  }
  const sectores = [], mallas = [], plano = PLANO(), usar = [plano];
  // Las hojas recortadas se pintan unas sobre otras y es lo que más cuesta en el móvil: con todas sus ramas solo van la
  // primera fila de la orilla y lo que un teleobjetivo enseña muy grande. Lo de detrás, tapado por ella, son fotos.
  for (const [listas, px] of [[cerca, 210], [fondo, 480]]) listas.forEach((lista, i) => {
    if (!lista.length) return;
    const mat = materialFoto(foto, i, listas === fondo); usar.push(mat); // la primera fila, siempre completa: si no, se la vería crecer
    sectores.push({ sec: new Sectores("bosque-hd", lista, piezas[i], [{ geo: plano, mat, tintable: true, sinSombra: true }], px, { lado: 50, aRatos: 8 }), arbol: true });
  });
  if (listaMatas.length) {
    const mat = materialFoto(foto, 0); usar.push(mat);
    sectores.push({ sec: new Sectores("matas-hd", listaMatas, [{ geo: plano, mat, tintable: true, sinSombra: true }], null, 0, { lado: 90, minPx: 13, soloVista: true, aRatos: 10 }), arbol: true });
  }
  const mat = materialFoto(foto, null); usar.push(mat);
  for (const g of celdas.values()) {
    g.sort((p, q) => p[8] - q[8]); // primero los más próximos a la pista: tapan a los de detrás y esos ya no se pintan
    const geo = new THREE.InstancedBufferGeometry(); geo.index = plano.index; geo.setAttribute("position", plano.attributes.position); geo.setAttribute("normal", plano.attributes.normal); geo.setAttribute("uv", plano.attributes.uv);
    const pie = new Float32Array(g.length * 4), ton = new Uint8Array(g.length * 4), caja = new THREE.Box3(), v = new THREE.Vector3();
    g.forEach((t, k) => {
      pie.set(t.slice(0, 4), k * 4); ton.set([t[4] * 255, t[5] * 255, t[6] * 255, t[7]].map((n) => Math.min(255, Math.round(n))), k * 4);
      caja.expandByPoint(v.set(t[0] - t[3], t[1], t[2] - t[3])).expandByPoint(v.set(t[0] + t[3], t[1] + t[3] * 1.4, t[2] + t[3]));
    });
    geo.setAttribute("aPie", new THREE.InstancedBufferAttribute(pie, 4)); geo.setAttribute("aTono", new THREE.InstancedBufferAttribute(ton, 4, true));
    geo.instanceCount = g.length; geo.boundingSphere = caja.getBoundingSphere(new THREE.Sphere()); geo.boundingBox = caja;
    const malla = new THREE.Mesh(geo, mat); malla.name = "bosque-hd-lejos"; malla.renderOrder = 0.2; // detrás de lo macizo, que tapa mucho malla.userData.sharedMat = true;
    mallas.push(malla);
  }
  if (!await oscurece(c, masa)) return null;
  return { sectores, mallas, usar, datos: { cerca: cerca.map((l) => l.length), fondo: fondo.map((l) => l.length), lejos: sueltos, matas: listaMatas.length } };
}
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** El suelo bajo las copas se ve oscuro: por la máscara de contacto donde llega y por el color del terreno más allá. */
async function oscurece(c, masa) {
  const { contacto, texturaContacto, terreno } = c, n = contacto.lado, media = 0.5 / contacto.escalaUV;
  for (let j = 1; j < n - 1; j++) { if (!await c.respira()) return false; for (let i = 1; i < n - 1; i++) {
    const x = ((i + 0.5) / n - 0.5) / contacto.escalaUV, z = ((j + 0.5) / n - 0.5) / contacto.escalaUV;
    const d = c.lejos(x, z), f = sstep(0.3, 0.6, masa(x, z)) * sstep(20, 42, d);
    if (f > 0) { const k = j * n + i; contacto.datos[k] = Math.max(contacto.datos[k], Math.round(255 * 0.5 * f)); }
  } }
  texturaContacto.needsUpdate = true;
  const p = terreno.geometry.attributes.position, col = terreno.geometry.attributes.color;
  for (let v = 0; v < p.count; v++) {
    const x = p.getX(v), z = p.getZ(v);
    if (Math.max(Math.abs(x), Math.abs(z)) < media * 0.98) continue;
    const k = 1 - 0.62 * sstep(0.3, 0.6, masa(x, z));
    col.setXYZ(v, col.getX(v) * k, col.getY(v) * k, col.getZ(v) * k);
  }
  col.needsUpdate = true;
  return true;
}
