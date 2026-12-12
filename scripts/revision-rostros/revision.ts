// @ts-nocheck - herramienta de revisión visual de desarrollo, no forma parte del juego
// Herramienta de revisión en el servidor de desarrollo de Vite.
import * as T from "three";
import equiposJson from "../../data/equipos-2026.json";
import { cargarRecursosPersonajes, GestorPersonajes, opcionesDeJefe } from "../../src/paddock/personajes";
import { opcionesDePiloto } from "../../src/paddock/pilotos";
import { opcionesDePeriodista } from "../../src/paddock/periodistas";
import { jefeDeEquipo } from "../../src/paddock/jefes";
import { crearRejilla } from "../../src/paddock/navegacion";
import { crearEscenaPaddock } from "../../src/paddock/escena";
import { materialRetrato } from "../../src/paddock/primerosPlanos3d";
import { materialCabeza } from "../../src/paddock/cabezaPaddock3d";
import { geometriaRostro, modeloRostro, rutaRostro } from "../../src/paddock/rostrosPaddock";

const params = new URLSearchParams(location.search);
const equipos = equiposJson.equipos;
const periodistas = [
  "Albert Fábrega", "Antonio Lobato", "Carlos Miquel", "Marc Gené", "Pedro de la Rosa", "Ted Kravitz",
];
const nombresEquipo = new Map(equipos.map(e => [e.id, e.nombre]));
const protagonistas = equipos.flatMap(e => [
  ...e.pilotos.map(p => ({ grupo: e.id, opciones: opcionesDePiloto(p.nombre, e.color, e.color2, { equipoId: e.id }) })),
  { grupo: "jefes", opciones: opcionesDeJefe(jefeDeEquipo(e.id).ficha, e.color, e.color2, { equipoId: e.id }) },
]).concat(periodistas.map(nombre => ({
  grupo: "periodistas", opciones: opcionesDePeriodista(nombre),
})));

// Colores, intensidades, dirección y exposición base de la escena del juego.
const escena = new T.Scene();
escena.background = new T.Color("#465362");
escena.add(new T.HemisphereLight(0xddeeff, 0x3b3d42, 0.95));
const sol = new T.DirectionalLight(0xfff8ec, 1.75);
sol.position.set(55, 82, 48);
escena.add(sol);

const ancho = 234, alto = 282;
const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.setSize(ancho, alto, false);

const camera = new T.OrthographicCamera(-1, 1, 1, -1, .02, 40);
const frustum = new T.Frustum();
const proyeccion = new T.Matrix4();

function encuadrar(centro, altura, angulo, distancia) {
  const y = altura * .5, x = y * ancho / alto;
  Object.assign(camera, { left: -x, right: x, top: y, bottom: -y });
  camera.position.set(centro.x + Math.sin(angulo) * distancia, centro.y, centro.z + Math.cos(angulo) * distancia);
  camera.lookAt(centro);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  frustum.setFromProjectionMatrix(proyeccion.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
}

const vistas = [["Frente", 0], ["Tres cuartos", Math.PI / 4], ["Perfil", Math.PI / 2], ["Nuca", Math.PI]];
const altoTitulo = 36, altoEtiquetas = 24, anchoLam = ancho * (vistas.length + 1);
const estado = document.querySelector("#estado");
const main = document.querySelector("main");
const registros = [];
const loader = new T.TextureLoader();
const gl = renderer.getContext();
const gpuInfo = gl.getExtension("WEBGL_debug_renderer_info");
window.revisionRostrosEntorno = {
  gpu: gpuInfo ? gl.getParameter(gpuInfo.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
  navegador: navigator.userAgent,
  pantalla: [window.innerWidth, window.innerHeight, window.devicePixelRatio],
};
const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
async function esperar(comprobar, limiteMs = 1800) {
  const limite = performance.now() + limiteMs;
  while (!comprobar() && performance.now() < limite) await new Promise(resolve => setTimeout(resolve, 40));
}

function exportar(grupo = params.get("grupo") ?? params.get("id") ?? "todos", formato = "webp") {
  const todas = [...main.querySelectorAll("canvas[data-id]")];
  const grupoExacto = todas.filter(fila => fila.dataset.grupo === grupo);
  const filas = grupoExacto.length ? grupoExacto : todas;
  if (!filas.length || document.body.dataset.estado !== "listo") throw new Error("La lámina aún no está lista");
  const lamina = document.createElement("canvas");
  lamina.width = Math.max(...filas.map(fila => fila.width));
  lamina.height = filas.reduce((suma, fila) => suma + fila.height, 0);
  const ctx = lamina.getContext("2d");
  let y = 0;
  for (const fila of filas) {
    ctx.drawImage(fila, 0, y);
    y += fila.height;
  }
  const enlace = document.createElement("a");
  enlace.download = `paddock-rostros-${grupo}.${formato}`;
  enlace.href = lamina.toDataURL(`image/${formato}`, .92);
  enlace.click();
}
window.revisionRostrosExportar = exportar;

async function dibujar(registro) {
  const { grupo, opciones } = registro;
  const modelo = modeloRostro(opciones.rol, opciones.nombre);
  if (!modelo) return;

  const canvas = document.createElement("canvas");
  canvas.width = anchoLam;
  canvas.height = altoTitulo + alto + altoEtiquetas;
  canvas.dataset.id = modelo.id;
  canvas.dataset.grupo = grupo;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#263343";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#f5f7fb";
  ctx.font = "600 17px system-ui";
  ctx.fillText(opciones.nombre, 12, 24);
  ctx.textAlign = "right";
  ctx.font = "14px system-ui";
  ctx.fillText(nombresEquipo.get(grupo) ?? (grupo === "jefes" ? "Jefes de equipo" : "Periodistas"), canvas.width - 12, 24);
  ctx.textAlign = "center";
  const etiquetas = [...vistas.map(([etiqueta]) => etiqueta), "Cuerpo completo"];
  etiquetas.forEach((etiqueta, i) => ctx.fillText(etiqueta, i * ancho + ancho / 2, canvas.height - 7));
  main.append(canvas);

  const mapa = await loader.loadAsync(rutaRostro(modelo, true));
  mapa.colorSpace = T.SRGBColorSpace;
  const alta = geometriaRostro(modelo, true);
  const baja = geometriaRostro(modelo, false);
  const material = modelo.ficha ? materialCabeza(modelo.ficha, mapa) : materialRetrato(mapa);
  const cabeza = new T.Mesh(alta, material);
  escena.add(cabeza);
  const centroCabeza = new T.Vector3(0, .090, 0);
  const medicion = {
    id: modelo.id, nombre: opciones.nombre, grupo,
    alto: alta.index.count / 3, bajo: baja.index.count / 3,
    llamadasCabeza: 0, triangulosCuerpo: 0, llamadasCuerpo: 0, cuerpoIntegrado: false,
  };
  for (const [i, [, angulo]] of vistas.entries()) {
    encuadrar(centroCabeza, .34, angulo, 2);
    renderer.render(escena, camera);
    ctx.drawImage(renderer.domElement, i * ancho, altoTitulo);
    medicion.llamadasCabeza = renderer.info.render.calls;
  }
  escena.remove(cabeza);
  await dibujarCuerpo(opciones, alta, ctx, medicion);
  alta.dispose();
  baja.dispose();
  material.dispose();
  mapa.dispose();
  registros.push(medicion);
}

async function dibujarCuerpo(opciones, alta, ctx, medicion) {
  const gestor = new GestorPersonajes(crearRejilla(10, 10), { color: "#222222" }, [], 2026,
    { x: -30, z: -30 }, "camiseta", nombresEquipo);
  gestor.colocarEnSitios([{
    x: 0, y: 0, z: 0, yaw: 0, animacion: "parado",
    rol: opciones.rol, color: opciones.color, opciones,
  }]);
  const personaje = gestor.raiz.getObjectByName(`npc_1_${opciones.rol}`);
  gestor.avatar.grupo.visible = false;
  escena.add(gestor.raiz);
  encuadrar(new T.Vector3(0, .96, 0), 2.12, .24, 4);
  gestor.actualizar(1 / 60, camera, frustum, true);
  const rostro = personaje?.getObjectByName("rostro");
  medicion.cuerpoIntegrado = rostro?.geometry?.index?.count === alta.index.count
    || rostro?.geometry?.getAttribute("lateral") != null;
  if (medicion.cuerpoIntegrado) await esperar(() => rostro.material.map?.image?.width >= 768);
  medicion.resolucionCuerpo = rostro?.material?.map?.image?.width ?? 0;
  renderer.render(escena, camera);
  ctx.drawImage(renderer.domElement, ancho * vistas.length, altoTitulo);
  medicion.triangulosCuerpo = renderer.info.render.triangles;
  medicion.llamadasCuerpo = renderer.info.render.calls;
  if (medicion.cuerpoIntegrado) {
    medicion.lod = [];
    for (const distancia of [4.9, 5.5, 6.1, 5.5, 4.9]) {
      encuadrar(new T.Vector3(0, .96, 0), 2.12, .24, distancia);
      gestor.actualizar(1 / 60, camera, frustum, true);
      const cerca = rostro.geometry.index.count === alta.index.count;
      if (cerca) await esperar(() => rostro.material.map?.image?.width >= 768);
      else await esperar(() => (rostro.material.map?.image?.width ?? 0) > 1);
      medicion.lod.push([distancia, rostro.geometry.index.count / 3, rostro.material.map?.image?.width ?? 0]);
    }
  }
  escena.remove(gestor.raiz);
  gestor.dispose();
}

async function dibujarEnElJuego(disponibles, modo) {
  const opciones = disponibles[0].opciones;
  const contenedor = document.createElement("section");
  contenedor.className = "contexto";
  main.append(contenedor);
  const medidas = [];
  const control = crearEscenaPaddock({
    contenedor, equipos, equipoJugador: opciones.equipoId ?? "ferrari",
    calidadInicial: 1, cantidadInicial: modo === "encuentro" ? 6 : 1,
    circuitoId: "silverstone", circuitoNombre: "Gran Bretaña",
    horaMin: 870, lluvia: false, semilla: 2026,
    onMetricas: medida => medidas.push(medida),
  });
  control.fijarSilencioSonido(true);
  const juego = window.__pdkEscena;
  const original = juego.renderer.domElement;
  const captura = document.createElement("canvas");
  captura.dataset.id = modo;
  function copiarFotograma() {
    captura.width = original.width;
    captura.height = original.height;
    captura.getContext("2d").drawImage(original, 0, 0);
  }
  await esperar(() => medidas.some(m => m.piezasCargadas >= m.piezasTotal), 15000);
  if (modo === "encuentro") {
    const id = "revision-rostros";
    const rolNpc = opciones.rol;
    const tipo = rolNpc === "piloto" ? "mi_piloto" : rolNpc === "jefe" ? "jefe_rival" : "periodista";
    control.fijarEncuentros([{
      id, tipo, rolNpc, quien: opciones.nombre, equipoId: opciones.equipoId,
      prioridad: 2, obligatorio: false, icono: "●", tema: "Entrevista en el paddock",
      variante: 0, contexto: {}, opciones: [], alIgnorar: {},
    }]);
    await new Promise(resolve => {
      if (!control.viajarAEncuentro(id, resolve)) resolve();
    });
    control.abordarConEncuentro(id);
    control.enfocarEncuentro(id);
    for (let i = 0; i < 12; i++) await frame();
  } else if (modo !== "exterior") {
    await control.entrarInterior(modo);
    await esperar(() => control.interiorActual() === modo, 10000);
    await frame();
    await frame();
    if (params.get("plano") === "cercano") {
      const renderizar = juego.post.render.bind(juego.post);
      const idRostro = modeloRostro(opciones.rol, opciones.nombre).id;
      juego.post.render = (interior, camara) => {
        const raiz = interior.getObjectByName("paddock_personajes");
        const grupo = raiz?.children.find(npc => {
          const ruta = npc.getObjectByName("rostro")?.material?.map?.image?.src ?? "";
          return ruta.includes(`/${idRostro}.webp`) || ruta.includes(`/${idRostro}-distancia.webp`);
        });
        if (!grupo) return renderizar(interior, camara);
        const hueso = grupo.getObjectByName("rostro");
        const ojos = hueso.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, .1, 0));
        const angulo = grupo.rotation.y + .55;
        const detalle = camara.clone();
        detalle.position.copy(ojos).add(new T.Vector3(Math.sin(angulo) * 2.45, .05, Math.cos(angulo) * 2.45));
        detalle.lookAt(ojos.clone().add(new T.Vector3(0, -.34, 0)));
        detalle.updateMatrixWorld();
        renderizar(interior, detalle);
        copiarFotograma();
      };
      await esperar(() => captura.dataset.lista === "si" || captura.width === original.width, 5000);
      juego.post.render = renderizar;
    }
  } else {
    const origen = juego.personajes.avatar.pos;
    const x = origen.x, z = origen.z;
    const puestos = disponibles.slice(0, 3).map(({ opciones: o }, i) => ({
      x: x + i * 1.05, y: 0, z, yaw: .22 - i * .12, animacion: i % 2 ? "hablar" : "parado",
      rol: o.rol, color: o.color, opciones: o,
    }));
    juego.personajes.colocarEnSitios(puestos);
    juego.personajes.avatar.grupo.visible = false;
    const mira = new T.Vector3(x + (puestos.length - 1) * .525, 1, z);
    for (let i = 0; i < 12; i++) {
      await frame();
      juego.camera.position.set(mira.x + .05, 1.18, z + 4.24);
      juego.camera.lookAt(mira);
      juego.camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(proyeccion.multiplyMatrices(juego.camera.projectionMatrix, juego.camera.matrixWorldInverse));
      juego.personajes.actualizar(1 / 60, juego.camera, frustum, true);
    }
    juego.post.render(juego.scene, juego.camera);
  }

  if (captura.width !== original.width) copiarFotograma();
  control.dispose();
  contenedor.replaceWith(captura);
  window.revisionRostros = { medidas, escena: modo };
}

async function probarCarga(disponibles) {
  renderer.setSize(1280, 720, false);
  const gestor = new GestorPersonajes(crearRejilla(16, 16), { color: "#222222" }, [], 2026,
    { x: -30, z: -30 }, "camiseta", nombresEquipo);
  gestor.colocarEnSitios(disponibles.map(({ opciones }, i) => ({
    x: (i % 7 - 3) * .55, y: 0, z: (Math.floor(i / 7) - 2.5) * .43,
    yaw: 0, animacion: "parado", rol: opciones.rol, color: opciones.color, opciones,
  })));
  gestor.avatar.grupo.visible = false;
  escena.add(gestor.raiz);
  const rostros = gestor.raiz.children.slice(1).map(grupo => grupo.getObjectByName("rostro"));
  const resumen = [];

  for (const [fase, distancia] of [["cerca", 3.2], ["lejos", 12], ["vuelta", 3.2]]) {
    encuadrar(new T.Vector3(0, .96, 0), 5, 0, distancia);
    gestor.actualizar(1 / 60, camera, frustum, true);
    await esperar(() => rostros.every(rostro => (rostro.material.map?.image?.width ?? 0)
      >= (rostro.geometry.index.count / 3 > 3000 ? 768 : 192)), 8000);
    const texturas = rostros.map(rostro => rostro.material.map?.image?.width ?? 0);
    const altas = texturas.filter(ancho => ancho === 768).length;
    const bajas = texturas.filter(ancho => ancho === 192).length;
    const tiempos = [];
    for (let i = 0; i < 21; i++) {
      const inicio = performance.now();
      renderer.render(escena, camera);
      gl.finish();
      if (i > 4) tiempos.push(performance.now() - inicio);
    }
    tiempos.sort((a, b) => a - b);
    resumen.push({
      fase, distancia, altas, bajas, mapaProvisional: texturas.length - altas - bajas,
      personajesConMallaAlta: rostros.filter(rostro => rostro.geometry.index.count / 3 > 3000).length,
      llamadas: renderer.info.render.calls,
      triangulos: renderer.info.render.triangles,
      msMediana: tiempos[Math.floor(tiempos.length / 2)],
      msP90: tiempos[Math.floor(tiempos.length * .9)],
    });
  }
  escena.remove(gestor.raiz);
  gestor.dispose();
  window.revisionRostros = resumen;
}

async function iniciar() {
  const grupo = params.get("grupo");
  const id = params.get("id");
  const disponibles = protagonistas.filter(({ grupo: g, opciones: o }) =>
    (!grupo || g === grupo)
    && (!id || id === modeloRostro(o.rol, o.nombre)?.id)
    && modeloRostro(o.rol, o.nombre)
  );
  if (!disponibles.length) throw new Error("No hay modelos registrados para esta selección");
  if (!await cargarRecursosPersonajes()) throw new Error("No se pudieron cargar las prendas 3D del juego");
  const escenaJuego = params.get("escena");
  if (params.get("prueba") === "carga") {
    await probarCarga(disponibles);
  } else if (escenaJuego) {
    await dibujarEnElJuego(disponibles, escenaJuego);
  } else {
    for (const registro of disponibles) await dibujar(registro);
    window.revisionRostros = registros;
  }
  estado.textContent = "";
  document.body.dataset.estado = "listo";
}

iniciar().catch(error => {
  estado.textContent = error.stack ?? String(error);
  document.body.dataset.estado = "error";
});
