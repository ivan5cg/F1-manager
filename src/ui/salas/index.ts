export * as garaje from "./garaje";
export * as oficina from "./oficina";
export * as hospitality from "./hospitality";
export * as prensa from "./prensa";
export * as tablon from "./tablon";
export * as direccion from "./direccion";
export * as salida from "./salida";

export {
  type Nav,
  type SalaId,
  type SalaOpciones,
  type SalaHandle,
  USO_A_SALA,
  empezarFinDeSemana,
  fijarGuardaSesion,
  lanzarConGuarda,
  exportarPartida,
  seasonTeam,
  resultsTable,
  mineHeadline,
  resultsSheet,
  roundSheet,
} from "./comun";

export {
  type HubModo,
  type SalaResumen,
  abrirSala,
  abrirUso,
  resumenSalas,
  ordenSalas2D,
  tarjetasSalasHtml,
  wireTarjetasSalas,
  barraRapidaHtml,
  wireBarraRapida,
} from "./barra";

export { setPills, knowledgeTable, weekendLongRuns, longRunsPanel, nextSteps } from "./garaje";
export { preseasonPanel, wirePreseason } from "./oficina";
export { sancionesPendientes } from "./direccion";
