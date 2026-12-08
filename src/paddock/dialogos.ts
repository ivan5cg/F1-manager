// Diálogos del paddock (Bloque 5): elección e interpolación de los textos (que viven en
// dialogosTextos.ts) con la personalidad del carácter de cada piloto (caracter.ts, en la línea
// de voces.ts) y control de no repetición durante el fin de semana.
//
// Cada encuentro se compone de tres piezas: la línea del NPC, tus respuestas (a veces escritas
// a medida de esa línea) y la réplica del NPC una vez contestas.
import { hash } from "../sim/caracter";
import type { Encuentro, OpcionEncuentro, ResultadoEncuentro } from "../sim/encuentros";
import { claveJefe, TEMA_VOZ_JEFE, VOCES_JEFES } from "./dialogosJefes";
import { ALIAS_REPLICA_PERIODISTA, TEMA_VOZ_PERIODISTA, VOCES_PERIODISTAS } from "./dialogosPeriodistas";
import { TEMA_VOZ, VOCES } from "./dialogosPilotos";
import { ALIAS_REPLICA_GALA, TEMA_VOZ_GALA, VOCES_GALA } from "./dialogosPilotosGala";
import {
  CODAS_CLASI,
  CODAS_MOMENTO,
  LINEAS_CARACTER,
  LINEAS_TEMA,
  OPCIONES,
  REPLICAS,
  REPLICAS_CARACTER,
  REPLICAS_IGNORAR,
  type Linea,
} from "./dialogosTextos";

export interface OpcionDialogo {
  id: string;
  texto: string;
  tono: OpcionEncuentro["tono"];
  pista: string;
}

export interface DialogoResuelto {
  clave: string;
  titulo: string;
  subtitulo: string;
  linea: string;
  opciones: OpcionDialogo[];
  textoIgnorar: string;
}

const apellido = (nombre?: string) => (nombre ? nombre.split(" ").slice(1).join(" ") || nombre : "tu piloto");

/** «el paquete aerodinámico», «la evolución de motor», «el difusor»: la pieza con su artículo. */
function conArticulo(pieza: string): string {
  return `${/^(evoluci|mejora)/.test(pieza) ? "la" : "el"} ${pieza}`;
}

function interpolar(tpl: string, enc: Encuentro): string {
  return tpl
    .replace(/\{lapieza\}/g, conArticulo(enc.contexto.pieza ?? "evolución"))
    .replace(/\{quien\}/g, enc.quien)
    .replace(/\{equipo\}/g, enc.equipoNombre ?? "el equipo")
    .replace(/\{piloto\}/g, apellido(enc.contexto.pilotoPropio))
    .replace(/\{rival\}/g, apellido(enc.contexto.pilotoRival))
    .replace(/\{pieza\}/g, enc.contexto.pieza ?? "la evolución")
    .replace(/\{pos\}/g, enc.contexto.posicionReciente ? `P${enc.contexto.posicionReciente}` : "la última carrera");
}

const TITULO_TIPO: Record<Encuentro["tipo"], string> = {
  prensa_jueves: "Rueda de prensa · Jueves",
  aviso_tecnico: "Aviso técnico",
  mi_piloto: "Tu piloto",
  piloto_rival: "Piloto rival",
  jefe_rival: "Jefe de equipo rival",
  periodista: "Prensa del paddock",
  invitado_vip: "Invitado de tu patrocinador",
};

function pistaEfecto(op: OpcionEncuentro): string {
  const parts: string[] = [];
  if (op.efecto.moral) {
    const vals = Object.values(op.efecto.moral);
    const suma = vals.reduce((a, b) => a + b, 0);
    if (suma > 0) parts.push("moral ↑");
    else if (suma < 0) parts.push("moral ↓");
  }
  if (op.efecto.repPrensa) parts.push(op.efecto.repPrensa > 0 ? "prensa ↑" : "prensa ↓");
  if (op.efecto.repRival) parts.push(op.efecto.repRival.delta > 0 ? "relación ↑" : "relación ↓");
  if (op.efecto.rival) parts.push(op.efecto.rival.k > 0 ? "rivalidad ↑" : "rivalidad ↓");
  if (op.accionEspecial === "tantear_fichaje") parts.push("mercado");
  else if (op.efecto.rumor) parts.push("rumor de mercado");
  if (op.accionEspecial === "denuncia_fia") parts.push("revisión FIA");
  if (op.accionEspecial === "alianza") parts.push("alianza");
  return parts.join(" · ");
}

/** Primer candidato libre a partir de `base`; si todos están usados, el propio `base`. */
function elegirLibre(
  n: number,
  base: number,
  clave: (i: number) => string,
  usados?: Set<string>,
): { idx: number; clave: string } {
  let idx = base % n;
  let k = clave(idx);
  if (usados) {
    for (let d = 0; d < n; d++) {
      const cand = (base + d) % n;
      const ck = clave(cand);
      if (!usados.has(ck)) {
        idx = cand;
        k = ck;
        break;
      }
    }
    usados.add(k);
  }
  return { idx, clave: k };
}

/**
 * Resuelve los textos de un encuentro sin repetir frases usadas durante el mismo fin de semana
 * (`usados`): la línea del NPC y, salvo que la línea traiga las suyas, una variante de cada respuesta.
 */
export function resolverDialogo(enc: Encuentro, usados?: Set<string>): DialogoResuelto {
  // Candidatas por orden de preferencia: primero las frases propias del carácter, luego las comunes.
  // La clave de las comunes no lleva el carácter: es la misma frase para todos los pilotos.
  const rotar = <T>(xs: T[], base: number): T[] => (xs.length ? [...xs.slice(base % xs.length), ...xs.slice(0, base % xs.length)] : []);
  const cands: { l: Linea; k: string }[] = [];
  const bancoCar = LINEAS_CARACTER[enc.tema];
  if (bancoCar) {
    const car = enc.caracter;
    const propias = car ? (bancoCar[car] ?? []) : [];
    const delCaracter = rotar(propias.map((l, i) => ({ l, k: `${enc.tema}:${car}:${i}` })), enc.variante);
    // Voz propia del piloto (dialogosPilotos.ts): dos de cada tres veces pasa por delante del carácter.
    const esPiloto = enc.tipo === "mi_piloto" || enc.tipo === "piloto_rival";
    const campoGala = TEMA_VOZ_GALA[enc.tema];
    const propiasVoz = !esPiloto
      ? undefined
      : campoGala
        ? [VOCES_GALA[enc.quien]?.[campoGala]].filter((f): f is string => !!f)
        : VOCES[enc.quien]?.[TEMA_VOZ[enc.tema]];
    const delPiloto = rotar((propiasVoz ?? []).map((l, i) => ({ l, k: `${enc.tema}:@${enc.quien}:${i}` })), enc.variante);
    cands.push(...(enc.variante % 3 !== 0 ? [...delPiloto, ...delCaracter] : [...delCaracter, ...delPiloto]));
    cands.push(...rotar(bancoCar._.map((l, i) => ({ l, k: `${enc.tema}:_:${i}` })), enc.variante));
  } else {
    const pool: Linea[] = LINEAS_TEMA[enc.tema] ?? ["Tenemos un momento para hablar antes de la siguiente sesión."];
    const generales = rotar(pool.map((l, i) => ({ l, k: `${enc.tema}:_:${i}` })), enc.variante);
    // Voz propia del jefe rival (dialogosJefes.ts), con el mismo reparto que la de los pilotos.
    const campoJefe = TEMA_VOZ_JEFE[enc.tema];
    const lineasJefe = enc.tipo === "jefe_rival" && campoJefe ? (VOCES_JEFES[claveJefe(enc.quien)]?.[campoJefe] ?? []) : [];
    const delJefe = rotar(lineasJefe.map((l, i) => ({ l, k: `${enc.tema}:@${enc.quien}:${i}` })), enc.variante);
    // Y la del periodista de turno (dialogosPeriodistas.ts), igual.
    const campoPer = TEMA_VOZ_PERIODISTA[enc.tema];
    const lineasPer =
      (enc.tipo === "periodista" || enc.tipo === "prensa_jueves") && campoPer ? (VOCES_PERIODISTAS[enc.quien]?.[campoPer] ?? []) : [];
    const delPeriodista = rotar(lineasPer.map((l, i) => ({ l, k: `${enc.tema}:@${enc.quien}:${i}` })), enc.variante);
    const propios = [...delJefe, ...delPeriodista];
    cands.push(...(enc.variante % 3 !== 0 ? [...propios, ...generales] : [...generales, ...propios]));
  }
  // 1.º una frase que no se haya oído en las últimas carreras; 2.º si todas suenan, al menos una
  // que no haya salido este fin de semana (la marca «wk:» se olvida al cambiar de ronda); 3.º la primera.
  const elegida =
    cands.find((c) => !usados?.has(c.k)) ?? cands.find((c) => !usados?.has(`wk:${c.k}`)) ?? cands[0];
  const clave = elegida.k;
  usados?.add(clave);
  usados?.add(`wk:${clave}`);
  const texto = typeof elegida.l === "string" ? elegida.l : elegida.l.t;
  const propias = typeof elegida.l === "string" ? undefined : elegida.l.o;

  let linea = interpolar(texto, enc);
  // Tu piloto remata hablando de lo que toca en ese punto del fin de semana (el id acaba en el momento).
  if (enc.tipo === "mi_piloto") {
    const momento = Object.keys(CODAS_MOMENTO).find((m) => enc.id.endsWith(`_${m}`));
    // Tras la clasificación habla de dónde ha quedado de verdad (pole, podio, medio, atrás).
    const pos = enc.contexto.posicionClasi;
    const nivel = pos === undefined ? undefined : pos === 1 ? "pole" : pos <= 3 ? "podio" : pos <= 10 ? "medio" : "atras";
    const codas = momento === "despues_clasi" && nivel ? CODAS_CLASI[nivel] : momento ? CODAS_MOMENTO[momento] : undefined;
    const ambito = momento === "despues_clasi" && nivel ? `${momento}_${nivel}` : momento;
    if (momento && codas) {
      const { idx } = elegirLibre(codas.length, enc.variante >> 3, (i) => `coda:${ambito}:${i}`, usados);
      linea = `${linea} ${codas[idx]}`;
    }
  }
  const opciones: OpcionDialogo[] = enc.opciones.map((op) => {
    let tpl = propias?.[op.claveTexto];
    if (tpl === undefined) {
      const clave = OPCIONES[`${enc.tema}/${op.claveTexto}`] ? `${enc.tema}/${op.claveTexto}` : op.claveTexto;
      const banco = OPCIONES[clave];
      if (banco?.length) {
        const base = enc.variante + hash(clave);
        tpl = banco[elegirLibre(banco.length, base, (i) => `op:${clave}:${i}`, usados).idx];
      }
    }
    return {
      id: op.id,
      texto: interpolar(tpl ?? "Responder", enc),
      tono: op.tono,
      pista: pistaEfecto(op),
    };
  });

  const textoIgnorar =
    enc.tipo === "prensa_jueves"
      ? "Salir sin contestar (baja la reputación con la prensa)"
      : enc.tipo === "mi_piloto"
        ? "«Ahora no puedo, hablamos luego» (baja un poco su moral)"
        : enc.tipo === "invitado_vip"
          ? "Excusarte con prisas (un plantón así sale en la prensa)"
          : "Seguir tu camino (ignorar)";

  return {
    clave,
    titulo: `${enc.icono} ${enc.quien}`,
    subtitulo: enc.equipoNombre ? `${TITULO_TIPO[enc.tipo]} · ${enc.equipoNombre}` : TITULO_TIPO[enc.tipo],
    linea,
    opciones,
    textoIgnorar,
  };
}

/** Lo que contesta el NPC a la opción elegida (con su voz si es un piloto), o su reacción si lo ignoras. */
export function replicaDe(enc: Encuentro, opcionIdx: number): string | undefined {
  const op = enc.opciones[opcionIdx];
  if (!op) {
    const banco = REPLICAS_IGNORAR[enc.tipo];
    return banco?.length ? banco[(enc.variante + hash(enc.id)) % banco.length] : undefined;
  }
  const deVoz = {
    ...VOCES[enc.quien]?.r,
    ...VOCES_GALA[enc.quien]?.r,
    ...VOCES_JEFES[claveJefe(enc.quien)]?.r,
    ...VOCES_PERIODISTAS[enc.quien]?.r,
  } as Record<string, string>;
  const propia = deVoz[ALIAS_REPLICA_GALA[op.claveTexto] ?? ALIAS_REPLICA_PERIODISTA[op.claveTexto] ?? op.claveTexto] ?? (enc.caracter ? REPLICAS_CARACTER[op.claveTexto]?.[enc.caracter] : undefined);
  if (propia) return interpolar(propia, enc);
  const banco = REPLICAS[`${enc.tema}/${op.claveTexto}`] ?? REPLICAS[op.claveTexto];
  return banco?.length ? interpolar(banco[(enc.variante + hash(enc.id)) % banco.length], enc) : undefined;
}

/** Texto narrativo corto tras aplicar una respuesta o una denuncia FIA, con la réplica del NPC. */
export function textoResultadoDialogo(enc: Encuentro, res: ResultadoEncuentro): string {
  const replica = replicaDe(enc, res.ignorado ? -1 : (enc.resuelto ?? -1));
  if (res.ignorado) {
    const base = enc.tipo === "prensa_jueves" ? "Dejas el atril sin contestar." : `Dejas pasar la charla con ${enc.quien}.`;
    return `${replica ?? base} ${res.resumen}.`;
  }
  const dicho = replica ? `${enc.quien}: «${replica}» ` : `${enc.quien} toma nota. `;
  if (res.denuncia) {
    const veredicto =
      res.denuncia.resultado === "aclaracion_tecnica"
        ? `La FIA emite una aclaración técnica sobre el ${res.denuncia.pieza} de ${res.denuncia.equipoObjetivo}.`
        : res.denuncia.resultado === "advertencia"
          ? `La FIA toma nota y lanza una advertencia a ${res.denuncia.equipoObjetivo}.`
          : `La FIA desestima la protesta contra ${res.denuncia.equipoObjetivo}: todo en regla.`;
    return `${dicho}${veredicto} (${res.resumen})`;
  }
  return `${dicho}· ${res.resumen}`;
}
