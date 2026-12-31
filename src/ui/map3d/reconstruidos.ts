// Qué circuitos reconstruidos ven los jugadores sin pedirlo en la URL. Va aparte de tramosCircuito.ts para que la
// pantalla de inicio no cargue el generador de tramos.

/** Los activados para todos. Antes de añadir uno, pruébalo en un móvil con ?tramos=ID. */
export const ACTIVADOS: readonly string[] = [
  "spa", "bahrein", "interlagos", "silverstone", "suzuka", "spielberg", "monza", "hungaroring", "austin",
  "lusail", "estambul", "portimao", "shanghai", "montreal", "miami", "monaco", "jeddah", "mexico",
  "yasmarina", "melbourne", "baku", "madrid", "singapur", "lasvegas", "barcelona", "zandvoort",
  "sepang", "imola", "mugello", "fuji", "nurburgring",
];

// Lo enciende el juego según los ajustes. En el editor y en las herramientas queda apagado: ahí se pide por URL.
let encendidos = false;
export const usaReconstruidos = (si: boolean) => { encendidos = si; };

/** ?tramos=ID pide ese circuito reconstruido; ?tramos=ninguno, ninguno. Sin nada en la URL, los activados. */
export const pideTramos = (id: string) => {
  const url = new URLSearchParams(globalThis.location?.search).get("tramos");
  return url !== null ? url === id : encendidos && ACTIVADOS.includes(id);
};
