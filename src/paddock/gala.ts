// La gala de fin de temporada en 3D (bloque 8 de PLAN-PADDOCK-3D.md): reparto de mesas por equipo, orden de la
// ceremonia, quién se sienta en cada silla y los encuentros sueltos en las mesas. Funciones puras, sin Three.js,
// para poder probarlas.
import { Rng } from "../sim/rng";
import { caracterOf, hash } from "../sim/caracter";
import { acotarEfecto, type Encuentro, type OpcionEncuentro } from "../sim/encuentros";

export interface PilotoGala {
  nombre: string;
  abrev: string;
}

export interface EquipoGala {
  id: string;
  nombre: string;
  color: string;
  color2?: string;
  jefe?: string;
  pilotos?: PilotoGala[];
}

/** Un premio tal como sale de galaOf() (src/sim/hitos.ts), con el equipo del premiado si se sabe. */
export interface PremioGala {
  icon: string;
  title: string;
  who: string;
  detail: string;
  equipoId?: string;
}

export interface PasoGala {
  icono: string;
  titulo: string;
  quien: string;
  detalle: string;
  equipoId?: string;
  /** El premio es para alguien de tu equipo. */
  esTuyo: boolean;
  /** Lo que dice el presentador al darlo. */
  frase: string;
}

/** Mesas de la escena escenas/gala: 2 filas de 5 (la 0 es la más cercana al escenario) con 6 sillas cada una. */
export const MESAS_GALA = 10;
export const SILLAS_POR_MESA = 6;

/**
 * Orden de las mesas de más a menos importante: el centro de la primera fila, luego hacia fuera, y después la segunda
 * fila. Índice de mesa = fila * 5 + columna (el mismo orden que las anclas SITIO_sentado de la escena).
 */
export const ORDEN_MESAS: readonly number[] = [2, 1, 3, 0, 4, 7, 6, 8, 5, 9];

/**
 * Qué equipo se sienta en cada mesa: por la clasificación de constructores (el campeón en el centro de la primera
 * fila). Tu equipo siempre tiene mesa: si no cabe (hay más equipos que mesas), ocupa la última.
 * Devuelve un array de MESAS_GALA posiciones con el equipo de cada mesa (o null si sobran mesas).
 */
export function mesasGala(ordenEquipos: readonly EquipoGala[], equipoJugador: string): (EquipoGala | null)[] {
  const lista = ordenEquipos.slice(0, MESAS_GALA);
  if (!lista.some((e) => e.id === equipoJugador)) {
    const mio = ordenEquipos.find((e) => e.id === equipoJugador);
    if (mio && lista.length) lista[lista.length - 1] = mio;
  }
  const mesas: (EquipoGala | null)[] = new Array(MESAS_GALA).fill(null);
  lista.forEach((e, i) => { mesas[ORDEN_MESAS[i]] = e; });
  return mesas;
}

/** Nombre del ancla de la silla `silla` (0-5) de la mesa `mesa` (0-9): SITIO_sentado_1 … SITIO_sentado_60. */
export function sillaGala(mesa: number, silla: number): string {
  return `SITIO_sentado_${mesa * SILLAS_POR_MESA + silla + 1}`;
}

/**
 * En qué orden se ocupan las sillas cuando no cabe todo el mundo (según la calidad): primero una por mesa, para que
 * todas tengan gente, y luego se van llenando por el lado que mira al escenario. La silla 0 de cada mesa es la del
 * protagonista de su equipo (el que sube si gana un premio).
 */
export function ordenSillasGala(): string[] {
  const out: string[] = [];
  for (const silla of [0, 3, 1, 5, 2, 4]) for (const mesa of ORDEN_MESAS) out.push(sillaGala(mesa, silla));
  return out;
}

const FRASES = [
  "Con permiso del reglamento y tras revisar las cámaras… el premio es para…",
  "Sin necesidad de pasar por comisarios ni de llamar a «we are checking»…",
  "Un aplauso enorme en la sala para…",
  "Esta temporada nadie pudo seguir su estela:",
  "El jurado del paddock lo tuvo cristalino:",
];

/**
 * Los pasos de la ceremonia: el campeón de constructores abre y el piloto del año cierra, como en una gala de verdad;
 * en medio, el resto de premios en el orden de galaOf().
 */
export function pasosGala(
  premios: readonly PremioGala[],
  equipoJugador: string,
  constructores?: { equipo: EquipoGala; puntos: number },
): PasoGala[] {
  const out: PasoGala[] = [];
  const mk = (p: PremioGala): PasoGala => ({
    icono: p.icon,
    titulo: p.title,
    quien: p.who,
    detalle: p.detail,
    equipoId: p.equipoId,
    esTuyo: !!p.equipoId && p.equipoId === equipoJugador,
    frase: "",
  });
  if (constructores) {
    out.push({
      icono: "🏆",
      titulo: "Campeón de constructores",
      quien: constructores.equipo.nombre,
      detalle: `${constructores.puntos} puntos`,
      equipoId: constructores.equipo.id,
      esTuyo: constructores.equipo.id === equipoJugador,
      frase: "",
    });
  }
  const [primero, ...resto] = premios;
  for (const p of resto) out.push(mk(p));
  if (primero) out.push(mk(primero));
  out.forEach((p, i) => {
    p.frase = i === out.length - 1 && primero ? "Y para terminar, el gran premio de la noche…" : FRASES[i % FRASES.length];
  });
  return out;
}

// =====================================================================================================
// Encuentros sueltos en las mesas de la gala (deterministas, mismo sistema que src/sim/encuentros.ts)
// =====================================================================================================

/** Máximo de encuentros en una gala para que no se haga pesada. */
export const MAX_ENCUENTROS_GALA = 3;

export interface EntradaEncuentrosGala {
  /** Mesas ya asignadas por mesasGala(). */
  mesas: readonly (EquipoGala | null)[];
  equipoJugador: string;
  semilla: number;
  /** Moral actual de cada piloto (nombre -> 0..100). Por defecto 60. */
  moralDe?: (nombre: string) => number;
  /** Rivalidad entre dos pilotos (a, b -> 0..1). Por defecto 0. */
  rivalidadDe?: (a: string, b: string) => number;
  /** Reputación con cada jefe rival (equipoId -> 0..100). Por defecto 50. */
  repRivalDe?: (equipoId: string) => number;
  /** Encuentros ya resueltos por id, si los hay. */
  resueltos?: Record<string, number>;
}

export interface EncuentroGala {
  /** Índice de la mesa (0..MESAS_GALA-1) donde ocurre el encuentro. */
  mesa: number;
  /** Silla del interlocutor en esa mesa (0 = piloto 1, 1 = piloto 2, 3 = jefe). */
  silla: number;
  /** Encuentro en el formato estándar de src/sim/encuentros.ts. */
  encuentro: Encuentro;
}

/** Centro (x, z) en metros de cada mesa en escenas/gala (2 filas de 5). */
export function centroMesaGala(mesa: number): { x: number; z: number } {
  return {
    x: -10 + (mesa % 5) * 5,
    z: -1 + Math.floor(mesa / 5) * 5.5,
  };
}

/** Punto transitable junto a una silla, hacia fuera del centro de la mesa (fuera de su obstáculo). */
export function puntoJuntoSillaGala(
  mesa: number,
  sillaPos: { x: number; z: number },
  distancia = 2.25,
): { x: number; z: number } {
  const c = centroMesaGala(mesa);
  const dx = sillaPos.x - c.x;
  const dz = sillaPos.z - c.z;
  const len = Math.hypot(dx, dz) || 1;
  return {
    x: c.x + (dx / len) * distancia,
    z: c.z + (dz / len) * distancia,
  };
}

const apellido = (nombre: string) => nombre.split(" ").slice(1).join(" ") || nombre;

/**
 * Decide de forma pura y determinista qué mesas de la gala tienen un encuentro (0 a MAX_ENCUENTROS_GALA),
 * con qué asistente (tu piloto, piloto rival o jefe rival), de qué tema según carácter, rivalidad y moral,
 * y qué opciones con efectos acotados ofrece. Si no hay asistentes en las mesas, devuelve [].
 */
export function encuentrosGala(entrada: EntradaEncuentrosGala): EncuentroGala[] {
  const { mesas, equipoJugador, semilla } = entrada;
  const moralDe = entrada.moralDe ?? (() => 60);
  const rivalidadDe = entrada.rivalidadDe ?? (() => 0);
  const repRivalDe = entrada.repRivalDe ?? (() => 50);
  const resueltos = entrada.resueltos ?? {};

  const mesasConEquipo: { mesa: number; equipo: EquipoGala }[] = [];
  for (let m = 0; m < mesas.length; m++) {
    const eq = mesas[m];
    if (eq && ((eq.pilotos?.length ?? 0) > 0 || !!eq.jefe)) {
      mesasConEquipo.push({ mesa: m, equipo: eq });
    }
  }
  if (!mesasConEquipo.length) return [];

  const rng = new Rng(((semilla * 2654435761) ^ hash(`gala_encuentros|${equipoJugador}`)) >>> 0);

  const mia = mesasConEquipo.find((x) => x.equipo.id === equipoJugador);
  const misPilotos = mia?.equipo.pilotos ?? [];
  const miEquipoNombre = mia?.equipo.nombre ?? "tu equipo";
  const rivales = mesasConEquipo.filter((x) => x.equipo.id !== equipoJugador);

  const candidatos: EncuentroGala[] = [];
  const mesasUsadas = new Set<number>();

  // 1) Piloto rival: prioridad al que tenga rivalidad activa; si no, charla de gala / tanteo de mercado
  const rivalesConPilotos = rivales.filter((r) => (r.equipo.pilotos?.length ?? 0) > 0);
  let hayRivalidadFuerte = false;
  if (rivalesConPilotos.length > 0) {
    let elegido: {
      mesa: number;
      silla: number;
      equipo: EquipoGala;
      piloto: PilotoGala;
      k: number;
      mio?: string;
    } | null = null;

    if (misPilotos.length > 0) {
      for (const r of rivalesConPilotos) {
        r.equipo.pilotos!.slice(0, 2).forEach((rd, idx) => {
          for (const md of misPilotos) {
            const k = rivalidadDe(md.nombre, rd.nombre);
            if (k >= 0.3 && (!elegido || k > elegido.k)) {
              elegido = { mesa: r.mesa, silla: idx, equipo: r.equipo, piloto: rd, k, mio: md.nombre };
            }
          }
        });
      }
    }

    if (!elegido) {
      const r = rivalesConPilotos[rng.int(0, rivalesConPilotos.length - 1)];
      const pils = r.equipo.pilotos!.slice(0, 2);
      // Si hay dos pilotos, preferimos un carácter expresivo (o elegimos por semilla)
      let silla = rng.int(0, pils.length - 1);
      if (pils.length === 2) {
        const c0 = caracterOf(pils[0].nombre);
        const c1 = caracterOf(pils[1].nombre);
        const expresivo = (c: string) => c === "socarron" || c === "volcanico" || c === "cerebral";
        if (expresivo(c0) && !expresivo(c1)) silla = 0;
        else if (expresivo(c1) && !expresivo(c0)) silla = 1;
      }
      elegido = {
        mesa: r.mesa,
        silla,
        equipo: r.equipo,
        piloto: pils[silla],
        k: 0,
        mio: misPilotos[0]?.nombre,
      };
    }

    hayRivalidadFuerte = elegido.k >= 0.3;
    const mio = elegido.mio;
    const opciones: OpcionEncuentro[] = hayRivalidadFuerte
      ? [
          {
            id: "tregua",
            claveTexto: "gala_rival_tregua",
            tono: "diplomatico",
            efecto: acotarEfecto({
              ...(mio ? { rival: { a: mio, b: elegido.piloto.nombre, k: -0.15 } } : {}),
              repRival: { equipoId: elegido.equipo.id, delta: 4 },
            }),
          },
          {
            id: "picar",
            claveTexto: "gala_rival_picar",
            tono: "agresivo",
            efecto: acotarEfecto({
              ...(mio ? { moral: { [mio]: 3 }, rival: { a: mio, b: elegido.piloto.nombre, k: 0.18 } } : {}),
              repPrensa: 2,
              titular: `Tensión en la gala entre ${miEquipoNombre} y ${apellido(elegido.piloto.nombre)}`,
            }),
          },
          {
            id: "tantear",
            claveTexto: "gala_rival_tantear",
            tono: "estrategico",
            accionEspecial: "tantear_fichaje",
            efecto: acotarEfecto({
              rumor: { piloto: elegido.piloto.nombre, equipoOrigen: elegido.equipo.nombre, deltaInteres: 15 },
              repRival: { equipoId: elegido.equipo.id, delta: -4 },
              titular: `Charla sospechosa en la gala: ${miEquipoNombre} tantea a ${elegido.piloto.nombre}`,
            }),
          },
        ]
      : [
          {
            id: "tantear",
            claveTexto: "gala_rival_tantear",
            tono: "estrategico",
            accionEspecial: "tantear_fichaje",
            efecto: acotarEfecto({
              rumor: { piloto: elegido.piloto.nombre, equipoOrigen: elegido.equipo.nombre, deltaInteres: 20 },
              repRival: { equipoId: elegido.equipo.id, delta: -3 },
              titular: `Antes de abrir el mercado: ${miEquipoNombre} habla en la gala con ${elegido.piloto.nombre}`,
            }),
          },
          {
            id: "brindar",
            claveTexto: "gala_rival_brindar",
            tono: "cercano",
            efecto: acotarEfecto({
              repRival: { equipoId: elegido.equipo.id, delta: 3 },
              repPrensa: 1,
            }),
          },
          {
            id: "provocar",
            claveTexto: "gala_rival_provocar",
            tono: "agresivo",
            efecto: acotarEfecto({
              ...(mio ? { moral: { [mio]: 2 }, rival: { a: mio, b: elegido.piloto.nombre, k: 0.16 } } : {}),
              repRival: { equipoId: elegido.equipo.id, delta: -2 },
            }),
          },
        ];

    const id = `gala_piloto_rival_${elegido.piloto.abrev}`;
    const enc: Encuentro = {
      id,
      tipo: "piloto_rival",
      prioridad: hayRivalidadFuerte ? 2 : 4,
      obligatorio: false,
      icono: hayRivalidadFuerte ? "⚔️" : "🥂",
      rolNpc: "piloto",
      quien: elegido.piloto.nombre,
      equipoId: elegido.equipo.id,
      equipoNombre: elegido.equipo.nombre,
      caracter: caracterOf(elegido.piloto.nombre),
      tema: hayRivalidadFuerte ? "gala_rival_pique" : "gala_rival_mercado",
      variante: rng.int(0, 999),
      contexto: {
        pilotoPropio: mio,
        pilotoRival: elegido.piloto.nombre,
        rivalidad: elegido.k,
      },
      opciones,
      alIgnorar: acotarEfecto({}),
    };
    if (resueltos[id] !== undefined) enc.resuelto = resueltos[id];
    candidatos.push({ mesa: elegido.mesa, silla: elegido.silla, encuentro: enc });
    mesasUsadas.add(elegido.mesa);
  }

  // 2) Jefe de equipo rival (en otra mesa distinta): balance de año, alianza o tensión
  const rivalesConJefe = rivales.filter((r) => !!r.equipo.jefe && !mesasUsadas.has(r.mesa));
  if (rivalesConJefe.length > 0) {
    // Si algún jefe tiene tensión (< 42), tiene preferencia; si no, elegimos por semilla
    const tensos = rivalesConJefe.filter((r) => repRivalDe(r.equipo.id) < 42);
    const pool = tensos.length > 0 ? tensos : rivalesConJefe;
    const r = pool[rng.int(0, pool.length - 1)];
    const rep = repRivalDe(r.equipo.id);
    const tema = rep < 42 ? "gala_jefe_tension" : "gala_jefe_balance";
    const id = `gala_jefe_rival_${r.equipo.id}`;
    const enc: Encuentro = {
      id,
      tipo: "jefe_rival",
      prioridad: rep < 42 ? 3 : 5,
      obligatorio: false,
      icono: "💼",
      rolNpc: "jefe",
      quien: r.equipo.jefe!,
      equipoId: r.equipo.id,
      equipoNombre: r.equipo.nombre,
      tema,
      variante: rng.int(0, 999),
      contexto: { repRival: rep },
      opciones: [
        {
          id: "alianza",
          claveTexto: "gala_jefe_alianza",
          tono: "diplomatico",
          accionEspecial: "alianza",
          efecto: acotarEfecto({
            repRival: { equipoId: r.equipo.id, delta: 6 },
            repPrensa: 2,
          }),
        },
        {
          id: "dardo",
          claveTexto: "gala_jefe_dardo",
          tono: "agresivo",
          efecto: acotarEfecto({
            repRival: { equipoId: r.equipo.id, delta: -6 },
            repPrensa: 4,
            titular: `Dardo en la gala: ${miEquipoNombre} y ${r.equipo.nombre} ya calientan la próxima temporada`,
          }),
        },
        {
          id: "cortes",
          claveTexto: "gala_jefe_cortes",
          tono: "cercano",
          efecto: acotarEfecto({
            repRival: { equipoId: r.equipo.id, delta: 2 },
          }),
        },
      ],
      alIgnorar: acotarEfecto({ repRival: { equipoId: r.equipo.id, delta: -2 } }),
    };
    if (resueltos[id] !== undefined) enc.resuelto = resueltos[id];
    candidatos.push({ mesa: r.mesa, silla: 3, encuentro: enc });
    mesasUsadas.add(r.mesa);
  }

  // 3) Tu propio piloto en tu mesa: moral alta, baja o balance tranquilo
  let hayMoralExtrema = false;
  if (mia && misPilotos.length > 0 && !mesasUsadas.has(mia.mesa)) {
    const pils = misPilotos.slice(0, 2);
    let silla = rng.int(0, pils.length - 1);
    if (pils.length === 2) {
      const d0 = Math.abs(moralDe(pils[0].nombre) - 60);
      const d1 = Math.abs(moralDe(pils[1].nombre) - 60);
      if (d1 > d0) silla = 1;
      else if (d0 > d1) silla = 0;
    }
    const pil = pils[silla];
    const moral = moralDe(pil.nombre);
    hayMoralExtrema = moral <= 45 || moral >= 72;
    const tema =
      moral <= 45
        ? "gala_mi_piloto_molesto"
        : moral >= 72
          ? "gala_mi_piloto_euforia"
          : "gala_mi_piloto_balance";
    const id = `gala_mi_piloto_${pil.abrev}`;
    const enc: Encuentro = {
      id,
      tipo: "mi_piloto",
      prioridad: hayMoralExtrema ? 1 : 3,
      obligatorio: false,
      icono: moral <= 45 ? "😠" : moral >= 72 ? "🥂" : "💬",
      rolNpc: "piloto",
      quien: pil.nombre,
      equipoId: mia.equipo.id,
      equipoNombre: mia.equipo.nombre,
      caracter: caracterOf(pil.nombre),
      tema,
      variante: rng.int(0, 999),
      contexto: { pilotoPropio: pil.nombre, moral },
      opciones: [
        {
          id: "prometer",
          claveTexto: "gala_piloto_prometer",
          tono: "cercano",
          efecto: acotarEfecto({
            moral: { [pil.nombre]: 5 },
            promesa: { tipo: "mejora", piloto: pil.nombre, origen: "piloto" },
          }),
        },
        {
          id: "exigir",
          claveTexto: "gala_piloto_exigir",
          tono: "agresivo",
          efecto: acotarEfecto({ moral: { [pil.nombre]: moral >= 60 ? 3 : -4 } }),
        },
        {
          id: "brindar",
          claveTexto: "gala_piloto_brindar",
          tono: "diplomatico",
          efecto: acotarEfecto({ moral: { [pil.nombre]: 3 }, repPrensa: 1 }),
        },
      ],
      alIgnorar: acotarEfecto({ moral: { [pil.nombre]: -2 } }),
    };
    if (resueltos[id] !== undefined) enc.resuelto = resueltos[id];
    candidatos.push({ mesa: mia.mesa, silla, encuentro: enc });
    mesasUsadas.add(mia.mesa);
  }

  candidatos.sort((a, b) => a.encuentro.prioridad - b.encuentro.prioridad || a.encuentro.id.localeCompare(b.encuentro.id));

  // Máximo 2 o 3 encuentros por gala, según tensión/moral y la semilla
  const tope =
    candidatos.length <= 2
      ? candidatos.length
      : hayRivalidadFuerte || hayMoralExtrema || rng.next() < 0.55
        ? MAX_ENCUENTROS_GALA
        : 2;

  return candidatos.slice(0, Math.min(tope, MAX_ENCUENTROS_GALA));
}
