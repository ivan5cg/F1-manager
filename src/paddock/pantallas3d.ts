// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto; los tipos exportados sí se comprueban)
// PLAN-PADDOCK-REVISION M5 · Las pantallas de crono del paddock dejan de ser huecos negros: muestran el GP, la
// próxima sesión, la hora local, el tiempo y (si se conoce) el mundial de constructores.
import * as THREE from "three";

export interface InfoPantallaCrono {
  gp: string;
  sesion?: string;
  horaMin: number;
  lluvia: number;
  vientoKmh: number;
  /** Equipos en el orden del mundial de constructores (solo si se conoce); con puntos si hay carreras. */
  constructores?: { nombre: string; color: string; puntos?: number }[];
  /** P2: los cinco primeros del mundial de pilotos. */
  pilotos?: { nombre: string; color: string; puntos: number }[];
  /** P2: ganador de la última carrera. */
  ultimoGanador?: { nombre: string; color: string };
  /** P2: tu equipo y su puesto en constructores (0 si aún no hay carreras). */
  equipoJugador?: string;
  posicionPropia?: number;
}

const hhmm = (m: number) => {
  const h = Math.floor((((m % 1440) + 1440) % 1440) / 60);
  const mm = Math.floor(((m % 60) + 60) % 60);
  return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
};

/** Pinta la pantalla (16:9) en un lienzo. Pura salvo el canvas: se puede reutilizar en otras vistas. */
export function pintarPantallaCrono(g: CanvasRenderingContext2D, w: number, h: number, info: InfoPantallaCrono) {
  g.fillStyle = "#070b12";
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#e10600";
  g.fillRect(0, 0, w, h * 0.12);
  g.fillStyle = "#ffffff";
  g.textBaseline = "middle";
  g.font = `900 ${Math.round(h * 0.075)}px system-ui, sans-serif`;
  g.textAlign = "left";
  g.fillText(info.gp.toUpperCase(), w * 0.03, h * 0.06);
  g.textAlign = "right";
  g.fillText(hhmm(info.horaMin), w * 0.97, h * 0.06);

  g.textAlign = "left";
  g.fillStyle = "#9fb0c6";
  g.font = `700 ${Math.round(h * 0.055)}px system-ui, sans-serif`;
  g.fillText("PRÓXIMA SESIÓN", w * 0.03, h * 0.2);
  g.fillStyle = "#ffd84a";
  g.font = `900 ${Math.round(h * 0.1)}px system-ui, sans-serif`;
  g.fillText((info.sesion ?? "—").toUpperCase(), w * 0.03, h * 0.3);

  g.fillStyle = "#9fb0c6";
  g.font = `700 ${Math.round(h * 0.05)}px system-ui, sans-serif`;
  const cielo = info.lluvia >= 0.5 ? "LLUVIA FUERTE" : info.lluvia >= 0.15 ? "LLUVIA" : "SECO";
  g.fillText(`PISTA: ${cielo} · VIENTO ${Math.round(info.vientoKmh)} KM/H`, w * 0.03, h * 0.41);

  // P2: ganador de la última carrera, a la derecha de la próxima sesión
  if (info.ultimoGanador) {
    g.textAlign = "right";
    g.fillStyle = "#9fb0c6";
    g.font = `700 ${Math.round(h * 0.055)}px system-ui, sans-serif`;
    g.fillText("ÚLTIMO GANADOR", w * 0.97, h * 0.2);
    g.fillStyle = info.ultimoGanador.color;
    g.fillRect(w * 0.97 - w * 0.012, h * 0.255, w * 0.012, h * 0.09);
    g.fillStyle = "#ffffff";
    g.font = `900 ${Math.round(h * 0.075)}px system-ui, sans-serif`;
    g.fillText(info.ultimoGanador.nombre.toUpperCase(), w * 0.95, h * 0.3, w * 0.45);
  }

  const columna = (titulo: string, filas: { nombre: string; color: string; puntos?: number }[], x0: number, resaltar?: string) => {
    g.textAlign = "left";
    g.fillStyle = "#9fb0c6";
    g.font = `700 ${Math.round(h * 0.048)}px system-ui, sans-serif`;
    g.fillText(titulo, x0, h * 0.52);
    const alto = (h * 0.4) / 5;
    filas.slice(0, 5).forEach((e, i) => {
      const y = h * 0.6 + i * alto;
      const propio = resaltar && e.nombre === resaltar;
      g.fillStyle = propio ? "#2c3a55" : "#1a2232";
      g.fillRect(x0, y - alto * 0.42, w * 0.455, alto * 0.84);
      g.fillStyle = e.color;
      g.fillRect(x0, y - alto * 0.42, w * 0.012, alto * 0.84);
      g.fillStyle = "#ffffff";
      g.font = `800 ${Math.round(alto * 0.5)}px system-ui, sans-serif`;
      g.textAlign = "left";
      g.fillText(`${i + 1}`, x0 + w * 0.022, y);
      g.fillText(e.nombre.toUpperCase(), x0 + w * 0.06, y, w * 0.3);
      if (e.puntos !== undefined) {
        g.textAlign = "right";
        g.fillStyle = "#ffd84a";
        g.fillText(`${e.puntos}`, x0 + w * 0.445, y);
      }
    });
  };

  const cons = info.constructores ?? [];
  if (info.pilotos?.length && cons.length) {
    columna("CONSTRUCTORES", cons, w * 0.03, info.equipoJugador);
    columna("PILOTOS", info.pilotos, w * 0.515);
    // Tu equipo, si no está entre los cinco primeros
    if (info.equipoJugador && info.posicionPropia && info.posicionPropia > 5) {
      g.textAlign = "left";
      g.fillStyle = "#ffd84a";
      g.font = `800 ${Math.round(h * 0.045)}px system-ui, sans-serif`;
      g.fillText(`${info.equipoJugador.toUpperCase()}: ${info.posicionPropia}.º`, w * 0.03, h * 0.975);
    }
  } else if (cons.length) {
    const lista = cons.slice(0, 10);
    g.fillStyle = "#9fb0c6";
    g.fillText("MUNDIAL DE CONSTRUCTORES", w * 0.03, h * 0.52);
    const fila = (h * 0.43) / 5;
    lista.forEach((e, i) => {
      const col = i < 5 ? 0 : 1;
      const x = w * 0.03 + col * w * 0.48;
      const y = h * 0.6 + (i % 5) * fila;
      g.fillStyle = "#1a2232";
      g.fillRect(x, y - fila * 0.42, w * 0.45, fila * 0.84);
      g.fillStyle = e.color;
      g.fillRect(x, y - fila * 0.42, w * 0.012, fila * 0.84);
      g.fillStyle = "#ffffff";
      g.font = `800 ${Math.round(fila * 0.5)}px system-ui, sans-serif`;
      g.textAlign = "left";
      g.fillText(`${i + 1}`, x + w * 0.025, y);
      g.fillText(e.nombre.toUpperCase(), x + w * 0.07, y);
    });
  } else {
    g.fillStyle = "#3a4a62";
    for (let i = 0; i < 5; i++) g.fillRect(w * 0.03, h * (0.55 + i * 0.085), w * (0.94 - (i % 3) * 0.12), h * 0.045);
  }
}

/**
 * Busca en `raiz` las pantallas de crono (mallas sueltas con el material PANTALLA del contrato) y les pone delante
 * y detrás un plano con la pantalla pintada. Devuelve cómo liberar los recursos.
 */
export function montarPantallasCrono(raiz: THREE.Object3D, info: InfoPantallaCrono): { dispose(): void } {
  if (typeof document === "undefined") return { dispose() {} };
  const destinos: THREE.Mesh[] = [];
  raiz.traverse((o) => {
    const m = o.material;
    if (o.isMesh && !o.isInstancedMesh && m && !Array.isArray(m) && m.name === "PANTALLA") destinos.push(o);
  });
  if (!destinos.length) return { dispose() {} };

  const cv = document.createElement("canvas");
  cv.width = 512;
  cv.height = 288;
  const g = cv.getContext("2d");
  if (!g) return { dispose() {} };
  pintarPantallaCrono(g, cv.width, cv.height, info);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  const geos: THREE.BufferGeometry[] = [];

  for (const malla of destinos) {
    malla.geometry.computeBoundingBox();
    const bb = malla.geometry.boundingBox;
    const tam = bb.getSize(new THREE.Vector3());
    const centro = bb.getCenter(new THREE.Vector3());
    // La cara de la pantalla es la perpendicular al eje más fino de la malla.
    const finoX = tam.x < tam.z;
    const ancho = (finoX ? tam.z : tam.x) * 0.96;
    const alto = Math.min(tam.y * 0.94, ancho * 0.5625);
    const geo = new THREE.PlaneGeometry(ancho, alto);
    geos.push(geo);
    for (const lado of [1, -1]) {
      const p = new THREE.Mesh(geo, mat);
      p.name = "pantalla_crono_contenido";
      if (finoX) {
        p.position.set(lado > 0 ? bb.max.x + 0.006 : bb.min.x - 0.006, centro.y, centro.z);
        p.rotation.y = lado > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        p.position.set(centro.x, centro.y, lado > 0 ? bb.max.z + 0.006 : bb.min.z - 0.006);
        p.rotation.y = lado > 0 ? 0 : Math.PI;
      }
      malla.add(p);
    }
  }
  return {
    dispose() {
      for (const g2 of geos) g2.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}
