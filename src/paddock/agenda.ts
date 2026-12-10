// Vida del paddock (Bloque 6): rutinas deterministas por rol y momento del fin de semana.
// El tiempo avanza por momentos (jueves, antes/después de cada sesión, después de la carrera),
// sin reloj que corra. Incluye:
//  - pilotos yendo a su garaje antes de cada sesión,
//  - prensa rodeando al ganador y celebración en el hospitality ganador tras la carrera,
//  - paraguas y refugio bajo toldos/aleros cuando llueve,
//  - corrillos de 2 o 3 personas en la plaza y saludos breves al cruzarse sin chocar.
import { Rng } from "../sim/rng";
import paddockJson from "../../data/paddock.json";
import type { PlanoRecinto } from "./mundo";
import type { Punto2D } from "./navegacion";
import type { AnimacionPersonaje, RolPersonaje } from "./personajes";
import { interesPrensa, type TonoPartida } from "./partida";

export type MomentoFinDeSemana =
  | "jueves"
  | "antes_libres"
  | "despues_libres"
  | "antes_clasi"
  | "despues_clasi"
  | "antes_carrera"
  | "despues_carrera";

export type EstadoRutina = "ir_a" | "quedarse" | "hablar_con" | "ocupado";

export interface ContextoAgenda {
  momento: MomentoFinDeSemana;
  semilla: number;
  lluvia: boolean;
  equipoGanador?: string;
  plano: PlanoRecinto;
  /** P2: tu equipo y cómo llega (la prensa acude a tu garaje si hay noticia, buena o mala). */
  equipoJugador?: string;
  tono?: TonoPartida;
  /** P2: equipo líder del mundial (más aficionados en su garaje). */
  liderEquipoId?: string;
}

export interface DestinoAgenda {
  estado: EstadoRutina;
  pos: Punto2D;
  animacion: AnimacionPersonaje;
  duracion: number;
  zona: string;
  mirarA?: Punto2D;
  corrilloId?: number;
  llevaParaguas: boolean;
  /** P4: al llegar se sienta aquí (el asiento puede estar fuera de la rejilla transitable, p. ej. en un banco). */
  asiento?: { x: number; z: number; yaw: number };
}

export interface NpcAgendaInfo {
  id: number;
  rol: RolPersonaje;
  equipoId?: string;
  pos: Punto2D;
  estado: EstadoRutina;
  enCamino: boolean;
  enSaludo: boolean;
}

export interface Corrillo {
  id: number;
  centro: Punto2D;
  miembros: { npcId: number; pos: Punto2D; mirarA: Punto2D }[];
}

export interface ParejaSaludo {
  a: number;
  b: number;
  duracion: number;
}

/** Zonas de la agenda que no se cambian por una rutina (prensa en tu garaje, fotos al garaje, garajes y oficinas). */
const ZONAS_FIJAS = new Set(["prensa_garaje_jugador", "fotos_garaje", "refugio_toldo", "corrillo_plaza", "direccion_carrera"]);
const PANTALLA = (() => {
  const e = paddockJson.edificios.find((x) => x.clave === "exterior/pantalla_crono");
  return { x: e?.x ?? -9, z: e?.z ?? -12, rotY: e?.rotY ?? 0 };
})();
/** Peana del coche de exposición (detalles3d.ts). */
const PEANA_EXPO = { x: 0, z: 50.2 };
type Instancia = { x: number; z: number; rotY: number };
const instanciasDe = (clave: string) => (paddockJson.mobiliario.find((m) => m.clave === clave)?.instancias ?? []) as Instancia[];
/**
 * P4: asientos del exterior. Bancos (dos plazas, de cara a donde mira el banco) y sillas de las mesas de terraza
 * (cuatro, a 0,85 m del centro, mirando a la mesa). `ax, az`: punto de llegada por fuera, ya transitable.
 */
const ASIENTOS = (() => {
  const out: { clave: string; x: number; z: number; yaw: number; ax: number; az: number; terraza: boolean }[] = [];
  instanciasDe("exterior/banco").forEach((b, i) => {
    const c = Math.cos(b.rotY);
    const sn = Math.sin(b.rotY);
    const fx = Math.sin(b.rotY);
    const fz = Math.cos(b.rotY);
    for (const lado of [-0.45, 0.45]) {
      const x = b.x + c * lado;
      const z = b.z - sn * lado;
      out.push({ clave: `banco|${i}|${lado}`, x, z, yaw: b.rotY, ax: x + fx, az: z + fz, terraza: false });
    }
  });
  instanciasDe("muebles/mesa_terraza").forEach((m, i) => {
    const c = Math.cos(m.rotY);
    const sn = Math.sin(m.rotY);
    for (const [lx, lz] of [[0.85, 0], [-0.85, 0], [0, 0.85], [0, -0.85]]) {
      const dx = c * lx + sn * lz;
      const dz = -sn * lx + c * lz;
      const x = m.x + dx;
      const z = m.z + dz;
      // Mira al centro de la mesa; llega desde fuera, 1 m más allá de la silla
      out.push({ clave: `mesa|${i}|${lx}|${lz}`, x, z, yaw: Math.atan2(-dx, -dz), ax: x + dx * 1.25, az: z + dz * 1.25, terraza: true });
    }
  });
  return out;
})();

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const ES_ANTES_SESION = (m: MomentoFinDeSemana) =>
  m === "antes_libres" || m === "antes_clasi" || m === "antes_carrera";

/**
 * Extrae las zonas de referencia del plano del recinto (garajes, hospitalities, prensa,
 * dirección de carrera, camiones, plaza y refugios contra la lluvia).
 */
export interface MapaZonasPaddock {
  garajePorEquipo: Map<string, Punto2D>;
  hospPorEquipo: Map<string, Punto2D>;
  prensa: Punto2D;
  direccion: Punto2D;
  quiosco: Punto2D;
  carpa: Punto2D;
  plaza: Punto2D;
  paseoGarajes: Punto2D[];
  camiones: Punto2D[];
  puntosCharla: Punto2D[];
  refugiosLluvia: Punto2D[];
  /** R1: hacia dónde abren los portones de los garajes (+1 al sur, −1 al norte, al pit lane). */
  frenteGarajes: number;
}

export function extraerZonas(plano: PlanoRecinto): MapaZonasPaddock {
  const garajePorEquipo = new Map<string, Punto2D>();
  const hospPorEquipo = new Map<string, Punto2D>();
  const camiones: Punto2D[] = [];
  const refugiosLluvia: Punto2D[] = [];

  let frenteGarajes = 1;
  for (const p of plano.puertas) {
    if (p.id.startsWith("garaje_")) {
      const eqId = p.id.slice("garaje_".length);
      frenteGarajes = Math.sign(p.umbral.z - p.pos.z) || 1;
      garajePorEquipo.set(eqId, { x: p.umbral.x, z: p.umbral.z });
      refugiosLluvia.push({ x: p.umbral.x, z: p.umbral.z - frenteGarajes * 0.8 });
    }
  }

  for (const c of plano.colocaciones) {
    if (c.clave.startsWith("exterior/hospitality_") && c.equipoId) {
      const pt = { x: c.x, z: c.z - 8.5 };
      hospPorEquipo.set(c.equipoId, pt);
      refugiosLluvia.push({ x: c.x, z: c.z - 7.4 });
    } else if (c.clave === "exterior/camion_equipo") {
      camiones.push({ x: c.x, z: c.z - 4.2 });
    } else if (c.clave === "exterior/carpa" || c.clave === "exterior/quiosco") {
      refugiosLluvia.push({ x: c.x + (c.x > 0 ? -4.2 : 4.2), z: c.z });
    }
  }

  const poi = (id: string, fallback: Punto2D): Punto2D => {
    const f = plano.puntosInteres.find((x) => x.id === id);
    return f ? { x: f.x, z: f.z } : fallback;
  };

  const prensa = poi("frente_prensa", { x: 23.5, z: -4 });
  const direccion = poi("frente_direccion", { x: -34, z: -4 });
  const quiosco = poi("frente_quiosco", { x: 34, z: -8 });
  const carpa = { x: 64, z: -12 };
  const plaza = poi("centro_plaza", { x: 0, z: -10 });
  const paseoGarajes = [
    poi("paseo_garajes_izq", { x: -28, z: -18 }),
    poi("paseo_garajes_der", { x: 28, z: -18 }),
    { x: 0, z: -18 },
  ];

  // Si hay pocos refugios, aseguramos al menos la carpa, quiosco y frente de prensa
  if (!refugiosLluvia.length) {
    refugiosLluvia.push(carpa, quiosco, prensa);
  }

  return {
    garajePorEquipo,
    hospPorEquipo,
    prensa,
    direccion,
    quiosco,
    carpa,
    plaza,
    paseoGarajes,
    camiones: camiones.length ? camiones : [{ x: -32, z: 25 }, { x: 32, z: 25 }],
    puntosCharla: plano.puntosCharla.length ? plano.puntosCharla : [plaza],
    refugiosLluvia,
    frenteGarajes,
  };
}

function jitter(base: Punto2D, radio: number, rng: Rng): Punto2D {
  const ang = rng.next() * Math.PI * 2;
  const r = Math.sqrt(rng.next()) * radio;
  return {
    x: Math.round((base.x + Math.cos(ang) * r) * 100) / 100,
    z: Math.round((base.z + Math.sin(ang) * r) * 100) / 100,
  };
}

/**
 * Planificador determinista de rutinas del paddock según el momento del fin de semana,
 * la lluvia y el equipo ganador tras la carrera.
 */
export class PlanificadorAgenda {
  readonly ctx: ContextoAgenda;
  readonly zonas: MapaZonasPaddock;
  private rng: Rng;
  private pasoPorNpc = new Map<number, number>();
  private corrillos: Corrillo[] = [];
  private corrilloDeNpc = new Map<number, { corrilloId: number; pos: Punto2D; mirarA: Punto2D }>();
  private ultimoSaludo = new Map<string, number>();

  constructor(ctx: ContextoAgenda) {
    this.ctx = ctx;
    this.zonas = extraerZonas(ctx.plano);
    const seed = ((ctx.semilla * 2654435761) ^ hashStr(`${ctx.momento}|${ctx.lluvia ? 1 : 0}|${ctx.equipoGanador ?? ""}`)) >>> 0;
    this.rng = new Rng(seed);
  }

  /**
   * Agrupa NPCs candidatos en corrillos de 2 o 3 personas alrededor de los `puntosCharla` de la plaza.
   * No forma corrillos al descubierto cuando llueve fuerte (se refugian bajo toldos/aleros).
   */
  prepararCorrillos(npcs: { id: number; rol: RolPersonaje; equipoId?: string }[]): Corrillo[] {
    this.corrillos = [];
    this.corrilloDeNpc.clear();
    if (this.ctx.lluvia) return [];

    // Roles que suelen charlar en la plaza según el momento
    const candidatos = npcs.filter((n) => {
      if (this.ctx.momento === "despues_carrera") {
        if (n.rol === "periodista" || n.rol === "fotografo") return false; // rodean al ganador
        if (n.equipoId && n.equipoId === this.ctx.equipoGanador) return false; // celebran en su hospitality
      }
      if (ES_ANTES_SESION(this.ctx.momento) && (n.rol === "piloto" || n.rol === "mecanico")) {
        return false; // antes de sesión los pilotos y mecánicos están en su garaje
      }
      return n.rol === "jefe" || n.rol === "vip" || n.rol === "periodista" || n.rol === "ingeniero" || n.rol === "piloto";
    });

    const maxCorrillos = Math.min(this.zonas.puntosCharla.length, Math.floor(candidatos.length / 2), 4);
    let cursor = 0;

    for (let c = 0; c < maxCorrillos; c++) {
      const tam = this.rng.next() < 0.5 && cursor + 3 <= candidatos.length ? 3 : 2;
      if (cursor + tam > candidatos.length) break;
      const centro = this.zonas.puntosCharla[c % this.zonas.puntosCharla.length];
      const radio = 1.15;
      const ang0 = this.rng.next() * Math.PI * 2;
      const miembros: Corrillo["miembros"] = [];

      for (let k = 0; k < tam; k++) {
        const npc = candidatos[cursor++];
        const ang = ang0 + (k * Math.PI * 2) / tam;
        const pos: Punto2D = {
          x: Math.round((centro.x + Math.cos(ang) * radio) * 100) / 100,
          z: Math.round((centro.z + Math.sin(ang) * radio) * 100) / 100,
        };
        miembros.push({ npcId: npc.id, pos, mirarA: centro });
        this.corrilloDeNpc.set(npc.id, { corrilloId: c, pos, mirarA: centro });
      }
      this.corrillos.push({ id: c, centro, miembros });
    }
    return this.corrillos;
  }

  obtenerCorrillos(): readonly Corrillo[] {
    return this.corrillos;
  }

  /**
   * Calcula el siguiente destino y estado de la máquina de estados para un NPC dado su rol,
   * equipo y el momento actual del fin de semana.
   */
  siguienteDestino(npcId: number, rol: RolPersonaje, equipoId?: string): DestinoAgenda {
    // P4: suelta el asiento que tuviera y, a veces, cambia el plan por una rutina (pantalla, fotos al coche, banco)
    for (const [k, id] of this.asientos) if (id === npcId) this.asientos.delete(k);
    let d = this.destinoBase(npcId, rol, equipoId);
    if (!this.ctx.lluvia && !d.corrilloId && (d.estado === "ir_a" || d.estado === "quedarse") && !ZONAS_FIJAS.has(d.zona)) {
      d = this.rutinaExtra(npcId, rol) ?? d;
    }
    // P3: el ánimo de tu equipo se nota. Si llegáis eufóricos, celebran a veces al llegar a su sitio; en crisis, apenas charlan.
    const propio = !!equipoId && equipoId === this.ctx.equipoJugador && (rol === "mecanico" || rol === "ingeniero" || rol === "piloto");
    if (propio && d.estado !== "ocupado") {
      const h = hashStr(`${npcId}|${this.pasoPorNpc.get(npcId) ?? 0}|animo`) % 100;
      if (this.ctx.tono === "euforia" && h < 35) return { ...d, animacion: "celebrar", duracion: Math.min(d.duracion, 4) };
      if (this.ctx.tono === "crisis" && d.animacion === "hablar") return { ...d, animacion: "parado" };
    }
    return d;
  }

  /** Asientos de banco ocupados: clave → NPC. */
  private asientos = new Map<string, number>();

  private rutinaExtra(npcId: number, rol: RolPersonaje): DestinoAgenda | null {
    const paso = this.pasoPorNpc.get(npcId) ?? 0;
    const rng = new Rng(((this.ctx.semilla * 40503) ^ hashStr(`${npcId}|${paso}|extra`)) >>> 0);
    const t = rng.next();
    // Ver la pantalla de crono
    if (rol !== "mecanico" && rol !== "comisario" && t < 0.1) {
      const p = PANTALLA;
      const nx = Math.sin(p.rotY);
      const nz = Math.cos(p.rotY);
      const d = 2.6 + rng.next() * 1.6;
      const lado = (rng.next() - 0.5) * 3;
      return {
        estado: "quedarse",
        pos: { x: p.x + nx * d + nz * lado, z: p.z + nz * d - nx * lado },
        animacion: rng.next() < 0.3 ? "hablar" : "parado",
        duracion: 6 + rng.next() * 6,
        zona: "pantalla_crono",
        mirarA: { x: p.x, z: p.z },
        llevaParaguas: false,
      };
    }
    // Fotos al coche de exposición (aficionados, y algún invitado)
    const pFotos = rol === "aficionado" ? 0.32 : rol === "vip" ? 0.08 : 0;
    if (t >= 0.1 && t < 0.1 + pFotos) {
      const ang = Math.PI + 0.45 + rng.next() * (Math.PI - 0.9);
      const r = 4.2 + rng.next() * 0.8;
      return {
        estado: "quedarse",
        pos: { x: PEANA_EXPO.x + Math.cos(ang) * r, z: PEANA_EXPO.z + Math.sin(ang) * r },
        animacion: "interactuar",
        duracion: 5 + rng.next() * 5,
        zona: "fotos_coche",
        mirarA: PEANA_EXPO,
        llevaParaguas: false,
      };
    }
    // Sentarse un rato: en un banco del paseo o en una silla de terraza (invitados y jefes prefieren las terrazas)
    const pSentarse = rol === "vip" || rol === "jefe" ? 0.2 : rol === "aficionado" || rol === "periodista" || rol === "fia" ? 0.13 : 0;
    if (t >= 0.5 && t < 0.5 + pSentarse) {
      const terraza = rol === "vip" || rol === "jefe" ? rng.next() < 0.75 : rng.next() < 0.35;
      const libres = ASIENTOS.filter((a) => a.terraza === terraza && !this.asientos.has(a.clave));
      if (!libres.length) return null;
      const a = libres[Math.floor(rng.next() * libres.length) % libres.length];
      this.asientos.set(a.clave, npcId);
      return {
        estado: "quedarse",
        // Se acerca por fuera y, al llegar, da el último paso hasta el asiento
        pos: { x: a.ax, z: a.az },
        animacion: rng.next() < (terraza ? 0.6 : 0.35) ? "sentado_hablar" : "sentado",
        duracion: 12 + rng.next() * 12,
        zona: terraza ? "terraza" : "banco",
        llevaParaguas: false,
        asiento: { x: a.x, z: a.z, yaw: a.yaw },
      };
    }
    return null;
  }

  private destinoBase(npcId: number, rol: RolPersonaje, equipoId?: string): DestinoAgenda {
    const paso = (this.pasoPorNpc.get(npcId) ?? 0) + 1;
    this.pasoPorNpc.set(npcId, paso);
    const rng = new Rng(
      ((this.ctx.semilla * 2654435761) ^ hashStr(`${this.ctx.momento}|${npcId}|${rol}|${paso}`)) >>> 0,
    );
    const { momento, lluvia, equipoGanador } = this.ctx;
    const garajePropio = (equipoId && this.zonas.garajePorEquipo.get(equipoId)) || this.zonas.paseoGarajes[npcId % this.zonas.paseoGarajes.length];
    const hospPropio = (equipoId && this.zonas.hospPorEquipo.get(equipoId)) || this.zonas.plaza;
    const ganadorId = equipoGanador ?? this.ctx.plano.ordenEquipos[0]?.id;
    const garajeGanador = (ganadorId && this.zonas.garajePorEquipo.get(ganadorId)) || this.zonas.paseoGarajes[0];
    const hospGanador = (ganadorId && this.zonas.hospPorEquipo.get(ganadorId)) || this.zonas.plaza;

    // 1. Si llueve: la gente lleva paraguas y busca refugio bajo toldos/aleros
    if (lluvia) {
      // Aun lloviendo, pilotos y mecánicos antes de sesión van a su garaje (resguardado)
      if (ES_ANTES_SESION(momento) && (rol === "piloto" || rol === "mecanico")) {
        return {
          estado: rol === "mecanico" ? "ocupado" : "ir_a",
          pos: jitter(garajePropio, 1.4, rng),
          animacion: rol === "mecanico" ? "mecanico" : "parado",
          duracion: 5 + rng.next() * 5,
          zona: `garaje_${equipoId ?? "general"}`,
          llevaParaguas: false, // bajo el alero del garaje
        };
      }
      const refugio = this.zonas.refugiosLluvia[(npcId + paso) % this.zonas.refugiosLluvia.length];
      return {
        estado: "quedarse",
        pos: jitter(refugio, 1.6, rng),
        animacion: rng.next() < 0.45 ? "hablar" : "parado",
        duracion: 6 + rng.next() * 6,
        zona: "refugio_toldo",
        llevaParaguas: true,
      };
    }

    // 2. Si pertenece a un corrillo en la plaza y está en turno de charla
    const corr = this.corrilloDeNpc.get(npcId);
    if (corr && paso % 2 === 1) {
      return {
        estado: "hablar_con",
        pos: corr.pos,
        animacion: "hablar",
        duracion: 7 + rng.next() * 5,
        zona: "corrillo_plaza",
        mirarA: corr.mirarA,
        corrilloId: corr.corrilloId,
        llevaParaguas: false,
      };
    }

    // 3. Después de la carrera: prensa rodea al ganador y celebración en hospitality ganador
    if (momento === "despues_carrera") {
      if (rol === "periodista" || rol === "fotografo") {
        // Rodean la zona del ganador (delante de su garaje / plaza de entrevistas)
        const ang = ((npcId * 1.37) % (Math.PI * 2));
        const rad = 2.2 + (npcId % 3) * 0.6;
        return {
          estado: "hablar_con",
          pos: {
            x: Math.round((garajeGanador.x + Math.cos(ang) * rad) * 100) / 100,
            z: Math.round((garajeGanador.z + this.zonas.frenteGarajes * 2.5 + Math.sin(ang) * rad) * 100) / 100,
          },
          animacion: rol === "periodista" ? "hablar" : "interactuar",
          duracion: 8 + rng.next() * 5,
          zona: "prensa_ganador",
          mirarA: { x: garajeGanador.x, z: garajeGanador.z + this.zonas.frenteGarajes * 2.5 },
          llevaParaguas: false,
        };
      }
      if (equipoId && equipoId === ganadorId) {
        return {
          estado: "ocupado",
          pos: jitter(hospGanador, 3.2, rng),
          animacion: "celebrar",
          duracion: 8 + rng.next() * 6,
          zona: "celebracion_hospitality",
          mirarA: hospGanador,
          llevaParaguas: false,
        };
      }
    }

    // 4. Antes de cualquier sesión: los pilotos se van a su garaje; mecánicos trabajan allí
    if (ES_ANTES_SESION(momento)) {
      if (rol === "piloto") {
        return {
          estado: "ocupado",
          pos: jitter(garajePropio, 1.5, rng),
          animacion: rng.next() < 0.5 ? "interactuar" : "parado",
          duracion: 6 + rng.next() * 5,
          zona: `garaje_${equipoId ?? "general"}`,
          llevaParaguas: false,
        };
      }
      if (rol === "mecanico") {
        return {
          estado: "ocupado",
          pos: jitter(garajePropio, 1.8, rng),
          animacion: rng.next() < 0.7 ? "mecanico" : "agachado",
          duracion: 6 + rng.next() * 6,
          zona: `garaje_${equipoId ?? "general"}`,
          llevaParaguas: false,
        };
      }
    }

    // 5. Rutinas generales por rol y momento
    switch (rol) {
      case "piloto": {
        const dest =
          momento === "jueves"
            ? (rng.next() < 0.5 ? this.zonas.prensa : hospPropio)
            : (rng.next() < 0.55 ? hospPropio : garajePropio);
        return {
          estado: "ir_a",
          pos: jitter(dest, 2.8, rng),
          animacion: rng.next() < 0.4 ? "hablar" : "parado",
          duracion: 4 + rng.next() * 4,
          zona: dest === this.zonas.prensa ? "sala_prensa" : dest === hospPropio ? "hospitality" : "garaje",
          llevaParaguas: false,
        };
      }
      case "mecanico": {
        return {
          estado: "ocupado",
          pos: jitter(garajePropio, 2.2, rng),
          animacion: rng.next() < 0.65 ? "mecanico" : "agachado",
          duracion: 5 + rng.next() * 5,
          zona: `garaje_${equipoId ?? "general"}`,
          llevaParaguas: false,
        };
      }
      case "ingeniero": {
        const cam = this.zonas.camiones[npcId % this.zonas.camiones.length];
        const dest = paso % 2 === 0 ? garajePropio : cam;
        return {
          estado: "ocupado",
          pos: jitter(dest, 2.4, rng),
          animacion: "interactuar",
          duracion: 4 + rng.next() * 5,
          zona: dest === cam ? "camion_tecnico" : "garaje",
          llevaParaguas: false,
        };
      }
      case "periodista":
      case "fotografo": {
        // P2: si tu equipo es noticia, parte de la prensa hace guardia delante de tu garaje
        const garajeJugador = this.ctx.equipoJugador ? this.zonas.garajePorEquipo.get(this.ctx.equipoJugador) : undefined;
        if (garajeJugador && this.ctx.tono && rng.next() < interesPrensa(this.ctx.tono)) {
          const ang = rng.next() * Math.PI;
          return {
            estado: "quedarse",
            pos: { x: Math.round((garajeJugador.x + Math.cos(ang) * 3.2) * 100) / 100, z: Math.round((garajeJugador.z + this.zonas.frenteGarajes * (2.2 + Math.sin(ang) * 1.6)) * 100) / 100 },
            animacion: rol === "periodista" ? "hablar" : "interactuar",
            duracion: 6 + rng.next() * 6,
            zona: "prensa_garaje_jugador",
            mirarA: garajeJugador,
            llevaParaguas: false,
          };
        }
        const dest =
          momento === "jueves"
            ? (rng.next() < 0.65 ? this.zonas.prensa : this.zonas.plaza)
            : (rng.next() < 0.4 ? this.zonas.prensa : rng.next() < 0.7 ? this.zonas.plaza : this.zonas.paseoGarajes[npcId % this.zonas.paseoGarajes.length]);
        return {
          estado: "ir_a",
          pos: jitter(dest, 3.8, rng),
          animacion: rol === "periodista" ? "hablar" : "interactuar",
          duracion: 4 + rng.next() * 4,
          zona: dest === this.zonas.prensa ? "sala_prensa" : "plaza",
          llevaParaguas: false,
        };
      }
      case "comisario":
      case "fia": {
        const dest = rng.next() < 0.6 ? this.zonas.direccion : this.zonas.paseoGarajes[npcId % this.zonas.paseoGarajes.length];
        return {
          estado: "ocupado",
          pos: jitter(dest, 3.0, rng),
          animacion: "parado",
          duracion: 5 + rng.next() * 5,
          zona: "direccion_carrera",
          llevaParaguas: false,
        };
      }
      case "aficionado": {
        // P2: el garaje del líder del mundial atrae aficionados; el tuyo también si llegas en racha
        const garajeLider = this.ctx.liderEquipoId ? this.zonas.garajePorEquipo.get(this.ctx.liderEquipoId) : undefined;
        const garajeJugador = this.ctx.equipoJugador ? this.zonas.garajePorEquipo.get(this.ctx.equipoJugador) : undefined;
        const tiron = this.ctx.tono === "euforia" ? 0.45 : this.ctx.tono === "bien" ? 0.25 : 0;
        const ir = (g: Punto2D | undefined, p: number) => !!g && rng.next() < p;
        const fotoGaraje = ir(garajeJugador, tiron) ? garajeJugador : ir(garajeLider, 0.3) ? garajeLider : undefined;
        if (fotoGaraje) {
          return {
            estado: "quedarse",
            pos: jitter({ x: fotoGaraje.x, z: fotoGaraje.z + this.zonas.frenteGarajes * 3 }, 2.2, rng),
            animacion: "interactuar",
            duracion: 5 + rng.next() * 5,
            zona: "fotos_garaje",
            mirarA: fotoGaraje,
            llevaParaguas: false,
          };
        }
        // Pasean por delante de los garajes (fotos al coche) y por la plaza; a veces al quiosco
        const t = rng.next();
        const dest = t < 0.55 ? this.zonas.paseoGarajes[(npcId + paso) % this.zonas.paseoGarajes.length] : t < 0.85 ? this.zonas.plaza : this.zonas.quiosco;
        return {
          estado: "ir_a",
          pos: jitter(dest, 3.2, rng),
          animacion: rng.next() < 0.5 ? "interactuar" : "parado",
          duracion: 4 + rng.next() * 4,
          zona: dest === this.zonas.plaza ? "plaza" : dest === this.zonas.quiosco ? "quiosco" : "paseo_garajes",
          llevaParaguas: false,
        };
      }
      case "jefe":
      case "vip": {
        const dest = rng.next() < 0.45 ? hospPropio : rng.next() < 0.75 ? this.zonas.plaza : this.zonas.quiosco;
        return {
          estado: "quedarse",
          pos: jitter(dest, 3.5, rng),
          animacion: rng.next() < 0.55 ? "hablar" : "parado",
          duracion: 5 + rng.next() * 5,
          zona: dest === hospPropio ? "hospitality" : "plaza",
          llevaParaguas: false,
        };
      }
    }
  }

  /**
   * Detecta parejas de NPCs que caminan cerca (sin chocar) y deben parar brevemente a saludarse.
   * Respeta un tiempo mínimo entre saludos de la misma pareja para no atascar el paso.
   */
  detectarSaludos(npcs: NpcAgendaInfo[], tiempoActual: number, distSaludo = 1.65): ParejaSaludo[] {
    const parejas: ParejaSaludo[] = [];
    const ocupados = new Set<number>();

    for (let i = 0; i < npcs.length; i++) {
      const a = npcs[i];
      if (!a.enCamino || a.enSaludo || ocupados.has(a.id)) continue;
      for (let j = i + 1; j < npcs.length; j++) {
        const b = npcs[j];
        if (!b.enCamino || b.enSaludo || ocupados.has(b.id)) continue;
        const d = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
        if (d > distSaludo || d < 0.35) continue;

        const key = a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`;
        const prev = this.ultimoSaludo.get(key) ?? -999;
        if (tiempoActual - prev < 22) continue;

        this.ultimoSaludo.set(key, tiempoActual);
        ocupados.add(a.id);
        ocupados.add(b.id);
        parejas.push({ a: a.id, b: b.id, duracion: 1.6 });
        break;
      }
    }
    return parejas;
  }
}
