// La fábrica entre carreras (PLAN-PADDOCK-GP.md, fase 6): lógica pura y determinista.
// Cuatro zonas con vistas fijas y sus responsables (aerodinámica, motor, taller y director técnico),
// atados al desarrollo real (s.dev) y a los hilos de la crónica (pieza_en_camino, pieza_no_rinde, rachas).
import type { SeasonState } from "./season";
import type { TeamDef } from "./session";
import { devLeft, DEV_AREAS, DEV_SIZES, isWorks, motorCapFor, devGains } from "./development";
import { hilosAbiertos } from "./cronica";

export type ZonaFabrica = "tunel" | "motor" | "taller" | "director";

export interface AvisoZonaFabrica {
  zona: ZonaFabrica;
  titulo: string;
  icono: string;
  responsable: string;
  cargo: string;
  mensaje: string;
  alerta?: string;
}

export interface InformeFabrica {
  presupuestoLibre: number;
  presupuestoTotal: number;
  piezasEnCurso: number;
  zonas: Record<ZonaFabrica, AvisoZonaFabrica>;
}

/** Construye los informes y avisos de las 4 zonas de la fábrica a partir del estado real de la temporada y la crónica. */
export function informeFabrica(
  s: SeasonState,
  team: TeamDef,
  cal: string[],
  gpNombre: (ronda: number) => string,
  topPotencia = 0,
  /** El dinero para la próxima mejora: lo que rinde (1, lo normal) y dónde se estrena (null, ya se trabaja para el año que viene). */
  dinero: { rinde: number; llega: string | null } = { rinde: 1, llega: null },
): InformeFabrica {
  const d = s.dev;
  const left = d ? devLeft(d) : 0;
  const total = d?.budget ?? 0;
  const r = s.round ?? 0;
  const enCurso = (d?.parts ?? []).filter((p) => p.ready > r);
  const hilos = s.gp ? [] : hilosAbiertos(s);
  const hNoRinde = hilos.find((h) => h.tipo === "pieza_no_rinde");
  const hCamino = hilos.find((h) => h.tipo === "pieza_en_camino");
  const hMala = hilos.find((h) => h.tipo === "racha_mala");
  const hBuena = hilos.find((h) => h.tipo === "racha_buena");

  const cap = motorCapFor(team, topPotencia);
  const gains = d ? devGains(d, r, isWorks(team), cap) : { aero: 0, motor: 0, fiab: 0 };
  const dirNombre = s.equipo?.tecnico ?? `Director técnico de ${team.nombre}`;

  // 1 · Túnel de viento y CFD
  const nextAero = d?.aero?.pkgs?.find((p) => p.ready >= r);
  const msgTunel = hNoRinde && hNoRinde.datos.area === "aero"
    ? `${hNoRinde.ultimo} Tenemos que revisar la correlación del túnel antes de cerrar el siguiente paquete.`
    : nextAero
      ? `El próximo paquete aerodinámico está planificado para el ${gpNombre(nextAero.ready)}. Nos dirá en los libres si el túnel acertaba.`
      : "El túnel no para. Cuantas más horas de ATR, más encontramos: a los de arriba les tocan menos.";

  // 2 · Banco de motor
  const motorEnCurso = enCurso.find((p) => p.area === "motor" || p.area === "fiab");
  const msgMotor = motorEnCurso
    ? `Tenemos una ${DEV_AREAS[motorEnCurso.area].name.toLowerCase()} en el banco: llega para el ${gpNombre(motorEnCurso.ready)}.`
    : !isWorks(team)
      ? "Como equipo cliente tenemos poco margen de potencia, pero sí en fiabilidad si le dedicáis el periodo."
      : gains.motor >= cap * 0.85
        ? "Estamos cerca del techo de potencia de la temporada; conviene vigilar la fiabilidad para evitar abandonos."
        : "Cada mejora del coche trae también algo de potencia. Si os preocupan las averías, dedicadle el periodo a que no se rompa.";

  // 3 · Taller y fabricación
  const proxima = [...enCurso].sort((a, b) => a.ready - b.ready)[0];
  const msgTaller = proxima
    ? `El autoclave trabaja a destajo: ${DEV_AREAS[proxima.area].name.toLowerCase()} (${DEV_SIZES[proxima.size].name.toLowerCase()}) lista para el ${gpNombre(proxima.ready)}. Quedan ${String(left).replace(".", ",")} M de presupuesto.`
    : hCamino
      ? `${hCamino.ultimo} El taller está preparado para fabricar el siguiente lote en cuanto des luz verde.`
      : dinero.llega
        ? `Preparamos la mejora para el ${dinero.llega}. ${dinero.rinde > 1.05 ? "Ha entrado más dinero del esperado: será mayor de lo normal." : dinero.rinde < 0.95 ? "Ha entrado menos dinero del esperado, y lo que se rompe en pista sale de aquí: será menor de lo normal." : "El dinero entra según lo previsto."}`
        : "Ya montamos los moldes del coche del año que viene.";

  // 4 · Despacho del director técnico
  const msgDirector = hMala
    ? `${hMala.ultimo} O apretamos con este coche o lo damos por perdido y pensamos en el del año que viene.`
    : hNoRinde
      ? `${hNoRinde.ultimo} Te recomiendo validar bien en libres antes de comprometer el resto de la temporada.`
      : hBuena
        ? `${hBuena.ultimo} Buen momento para decidir si apretamos ahora o guardamos para el próximo coche.`
        : "¿En qué trabajamos: en este coche, en que no se rompa o en el del año que viene?";

  return {
    presupuestoLibre: left,
    presupuestoTotal: total,
    piezasEnCurso: enCurso.length,
    zonas: {
      tunel: {
        zona: "tunel",
        titulo: "Túnel de viento y CFD",
        icono: "🌀",
        responsable: "Jefe de aerodinámica",
        cargo: "Aerodinámica · ATR",
        mensaje: msgTunel,
        alerta: hNoRinde?.datos.area === "aero" ? "Correlación baja" : undefined,
      },
      motor: {
        zona: "motor",
        titulo: "Banco de motor",
        icono: "⚡",
        responsable: "Jefe de unidad de potencia",
        cargo: "Motor y fiabilidad",
        mensaje: msgMotor,
      },
      taller: {
        zona: "taller",
        titulo: "Taller y fabricación",
        icono: "🏭",
        responsable: "Jefe de producción",
        cargo: "Fabricación y costes",
        mensaje: msgTaller,
        alerta: dinero.rinde < 0.8 ? "Falta dinero" : undefined,
      },
      director: {
        zona: "director",
        titulo: "Dirección técnica",
        icono: "📐",
        responsable: dirNombre,
        cargo: "Director técnico",
        mensaje: msgDirector,
        alerta: hNoRinde ? "Pieza por revisar" : hMala ? "Mala racha" : undefined,
      },
    },
  };
}
