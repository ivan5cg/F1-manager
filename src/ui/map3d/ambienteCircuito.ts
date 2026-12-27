/** Paletas de las tribunas y de la afición, independientes de las escuderías de la partida. */
export const aficiones: Record<string, readonly [number, number]> = {
  austin: [0x234879, 0xd84038], bahrein: [0xc92338, 0xf2eee3], baku: [0x1699bd, 0x28a260],
  barcelona: [0xe43829, 0xffc42c], estambul: [0xc9253b, 0xe9e9ea], fuji: [0xf6f4ee, 0xce243f],
  hungaroring: [0xd43544, 0x25895c], imola: [0xb81c27, 0xe0c345], interlagos: [0xffd544, 0x149454],
  jeddah: [0x00875c, 0xe8edeb], lasvegas: [0xc53186, 0x663fa6], lusail: [0x8c2145, 0xe5e4d9],
  madrid: [0xf6c02f, 0xb42435], melbourne: [0x11855e, 0xf3cb32], mexico: [0x087b55, 0xc92236],
  miami: [0x14b8bf, 0xf06493], monaco: [0xe53046, 0xfff6eb], montreal: [0xe13734, 0xf2f1e7],
  monza: [0xdb201f, 0x118752], mugello: [0xa9242d, 0xebe6d7], nurburgring: [0x363945, 0xd3392e],
  portimao: [0xc72929, 0x198054], sepang: [0x1265a4, 0xfacb40], shanghai: [0xda382e, 0xf3c64b],
  silverstone: [0x244583, 0xe93d40], singapur: [0xf24656, 0xd6e1ea], spa: [0xf1c62a, 0x242529],
  spielberg: [0x1e3971, 0xf6f5f0], suzuka: [0xe8eef2, 0xcf2139], yasmarina: [0x24b7be, 0x26458f],
  zandvoort: [0xff7418, 0x1759ad],
};

function suave(x: number) {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

export interface Cubierta { centro: number; radio: number; margen: number; sombra: number }

/** Distancia circular para incluir estructuras que cruzan la línea de meta. */
export function sombraEn(s: number, largo: number, cubiertas: readonly Cubierta[]) {
  let valor = 0;
  for (const c of cubiertas) {
    const d = Math.abs(s - c.centro) % largo;
    const dentro = c.radio - Math.min(d, largo - d);
    valor = Math.max(valor, c.sombra * suave(0.5 + dentro / (2 * c.margen)));
  }
  return valor;
}

/** Adaptación a la penumbra y breve recuperación al volver a la luz exterior. */
export function exposicion(sombra: number, previa: number, luz: number) {
  return 0.94 + luz * (0.075 * sombra + 0.105 * Math.max(0, previa - sombra));
}

export function animacionGrada(edad: number, meta: boolean) {
  return suave(edad / 0.43) * (1 - suave((edad - 1) / (meta ? 5 : 2.4)));
}

/** Entrada escalonada, con velocidad continua al arrancar y al detenerse. */
export function avanceComisario(t: number, puesto: number) {
  return suave((t - 6 - puesto * 0.55) / (5.9 + puesto * 0.32));
}

/**
 * Dónde se pone el que atiende al piloto: junto a la cabina, del lado de la pista y mirando al coche. `giro` es el rumbo del
 * coche respecto a la pista (positivo hacia la defensa); largo y lado, su centro en metros a lo largo de la pista y hacia fuera.
 */
export function puestoAsistencia(giro: number, largo: number, lado: number, escala = 1) {
  const c = Math.cos(giro), n = Math.sin(giro), s = c >= 0 ? 1 : -1;
  const a = n * s, o = -c * s; // perpendicular al coche, hacia la pista
  return { largo: largo + (c * 0.2 + a * 1.4) * escala, lado: lado + (n * 0.2 + o * 1.4) * escala, rumbo: Math.atan2(o, -a) };
}
