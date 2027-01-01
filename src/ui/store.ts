import type { FichaPalmares } from "../sim/copa";
import type { SeasonState } from "../sim/season";
import { stripForSave } from "../sim/weekendInfo";
import { parseSnapshot, SessionSnapshot, replacer, reviver } from "../sim/snapshot";
import * as db from "./db";
import { DEFAULT_SOUND, type SoundPrefs } from "./audio";
import { tabBlocked } from "./pestanas";

// ---------------------------------------------------------------- partidas
// Cada modo (temporada, gran premio y campeonato a medida) tiene dos partidas guardadas (MODOS), cada una con su temporada, su sesión a medias y su marca de
// «aparcada». La 1 usa las claves de siempre (así siguen las partidas de antes); la activa se
// recuerda entre visitas. Todo vive en este navegador: para llevarla a otro sitio, exportar.
//
// Las partidas van en IndexedDB (localStorage se queda en unos 5 MB). Al arrancar, initStore()
// las carga todas a memoria; desde ahí se leen sin esperar, y cada escritura cambia la memoria y
// se manda a IndexedDB sin esperar. Sin IndexedDB (algunos modos privados), todo sigue en
// localStorage como antes. Los ajustes y la partida activa siguen siempre en localStorage: son
// pequeños y se leen al arrancar.
export type Modo = "temporada" | "gp" | "copa";
/** Las partidas de cada modo. El número es fijo (va en las claves guardadas): el 0 es el gran premio de siempre. */
export const MODOS: Record<Modo, number[]> = { temporada: [1, 2], gp: [0, 10], copa: [20, 21] };
/** La tercera temporada de cuando había tres: se sigue jugando hasta que se borra, y no se ofrece para partidas nuevas. */
const TEMPORADA_VIEJA = 3;
const TODAS = [...MODOS.temporada, TEMPORADA_VIEJA, ...MODOS.copa, ...MODOS.gp];
export const modoDe = (n: number): Modo => (MODOS.gp.includes(n) ? "gp" : MODOS.copa.includes(n) ? "copa" : "temporada");
/** Número de la partida dentro de su modo (1 o 2; 3, la temporada antigua). */
export const numeroDe = (n: number): number => (n === TEMPORADA_VIEJA ? 3 : MODOS[modoDe(n)].indexOf(n) + 1);
const ACTIVE = "muro-ranura";
const clave = (n: number, temporada: string, corta: string) => {
  const m = modoDe(n), k = numeroDe(n);
  return (m === "temporada" ? temporada : `muro-${m}-${corta}`) + (k === 1 ? "" : `-${k}`);
};
const seasonKey = (n: number) => clave(n, "muro-temporada-2026", "temporada");
const sessionKey = (n: number) => clave(n, "muro-sesion-2026", "sesion");
const parkedKey = (n: number) => clave(n, "muro-sesion-aparcada", "aparcada");
const PALMARES = "muro-palmares";
const PHOTO_PREFIX = "muro-fotos-";
const photoKey = (n: number, round: number, kind = "RACE") => `${PHOTO_PREFIX}${n}-${round}-${kind}`;
const SLOT_KEYS = [...TODAS.flatMap((n) => [seasonKey(n), sessionKey(n), parkedKey(n)]), PALMARES];

/** Último error de almacenamiento (cuota llena, etc.), si lo hubo. */
let storageErr: string | null = null;
export const lastStorageError = () => storageErr;

/** Lo que hay en IndexedDB (sin fotos), en memoria. null: sin IndexedDB (todo en localStorage). */
let cache: Map<string, string> | null = null;

const lsGet = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsDel = (k: string) => { if (tabBlocked()) return; try { localStorage.removeItem(k); } catch { /* nada */ } };
const lsSet = (k: string, v: string) => { if (tabBlocked()) return false; try { localStorage.setItem(k, v); return true; } catch (e) { storageErr = String(e); console.warn("localStorage:", e); return false; } };

const get = (k: string) => (cache ? cache.get(k) ?? null : lsGet(k));
// Si otra pestaña ha pasado a jugar (pestanas.ts), esta ya no escribe: pisaría su partida.
const del = (k: string) => {
  if (tabBlocked()) return;
  if (!cache) return lsDel(k);
  cache.delete(k);
  db.del(k).catch((e) => { console.warn("IndexedDB del:", e); });
};
/** Guarda una clave. false solo si no hay sitio en localStorage (con IndexedDB no se espera a saberlo). */
const put = (k: string, v: string) => {
  if (tabBlocked()) return false;
  if (!cache) return lsSet(k, v);
  cache.set(k, v);
  db.set(k, v).catch((e) => { storageErr = String(e); console.warn("IndexedDB set:", e); });
  return true;
};

export function saveRoundPhotos(round: number, pics: { src: string; text: string; lap: number }[], kind = "RACE", slot = getActiveSlot()) {
  if (!cache || tabBlocked() || !pics.length) return;
  db.set(photoKey(slot, round, kind), JSON.stringify(pics)).catch((e) => { storageErr = String(e); console.warn("IndexedDB photos:", e); });
}

export async function loadRoundPhotos(round: number, kind = "RACE", slot = getActiveSlot()): Promise<{ src: string; text: string; lap: number }[]> {
  if (!cache) return [];
  try {
    const raw = await db.get(photoKey(slot, round, kind));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/** Carga las partidas a memoria (sin fotos; y pasa a IndexedDB las de antes, si las hay). Antes de pintar nada. */
export async function initStore(): Promise<void> {
  const ok = await db.openDb();
  if (!ok) return;
  let mem: Map<string, string>;
  try { mem = await db.allExceptPrefix(PHOTO_PREFIX); } catch { return; }
  if (!mem.size) {
    // partidas de versiones anteriores, en localStorage: se copian y, solo con la copia hecha, se borran
    const old = SLOT_KEYS.map((k) => [k, lsGet(k)] as [string, string | null]).filter((e): e is [string, string] => e[1] !== null);
    if (old.length) {
      try {
        await db.setMany(old);
        // se comprueba leyendo de vuelta antes de borrar nada
        const back = await db.allExceptPrefix(PHOTO_PREFIX);
        if (old.some(([k, v]) => back.get(k) !== v)) return;
      } catch { return; } // si no se puede copiar, todo sigue en localStorage
      for (const [k, v] of old) { mem.set(k, v); lsDel(k); }
    }
  }
  cache = mem;
}

/** ¿Las partidas van en IndexedDB? (sin ella, no caben cosas grandes como las fotos) */
export const roomyStorage = () => !!cache;

/** Pide al navegador que no borre los datos por su cuenta (al crear la primera partida). */
export function askPersist() {
  try { void navigator.storage?.persist?.(); } catch { /* nada */ }
}

/** Espacio que usa el juego en este navegador (null si no se puede saber). */
export async function storageUse(): Promise<{ used: number; persisted: boolean } | null> {
  try {
    const e = await navigator.storage?.estimate?.();
    if (!e || e.usage === undefined) return null;
    const persisted = (await navigator.storage.persisted?.()) ?? false;
    return { used: e.usage, persisted };
  } catch {
    return null;
  }
}

export function getActiveSlot(): number {
  const raw = lsGet(ACTIVE);
  const n = Number(raw);
  return raw !== null && TODAS.includes(n) ? n : 1;
}
export function setActiveSlot(n: number) {
  if (tabBlocked()) return;
  try { localStorage.setItem(ACTIVE, String(n)); } catch { /* nada */ }
}

function parseSeason(raw: string | null): SeasonState | null {
  if (!raw) return null;
  try {
    // Infinity (un piloto sin vuelta) se guarda como "__Inf": JSON normal lo convertiría en null
    const s = JSON.parse(raw, reviver) as SeasonState;
    return s && s.v === 1 && typeof s.playerTeam === "string" && Array.isArray(s.rounds) ? s : null;
  } catch {
    return null;
  }
}

/** Temporada de una partida (por defecto, la activa). */
export function loadSeason(slot = getActiveSlot()): SeasonState | null {
  return parseSeason(get(seasonKey(slot)));
}

/** Extrae fotos inline a IndexedDB y devuelve una copia ligera de `rounds` sin base64. */
function detachPhotos(rounds: SeasonState["rounds"], slot: number): SeasonState["rounds"] {
  let changed = false;
  const out = rounds.map((r) => {
    const rSum = r.summary, sSum = r.sprintSummary;
    const hasR = !!rSum?.photos?.length, hasS = !!sSum?.photos?.length;
    if (!hasR && !hasS) return r;
    changed = true;
    const nr = { ...r };
    if (hasR && rSum) {
      saveRoundPhotos(r.round, rSum.photos!, "RACE", slot);
      nr.summary = { ...rSum, photoCount: rSum.photos!.length };
      delete nr.summary.photos;
    }
    if (hasS && sSum) {
      saveRoundPhotos(r.round, sSum.photos!, "SPRINT", slot);
      nr.sprintSummary = { ...sSum, photoCount: sSum.photos!.length };
      delete nr.sprintSummary.photos;
    }
    return nr;
  });
  return changed ? out : rounds;
}

export function saveSeason(s: SeasonState) {
  const slot = getActiveSlot();
  const rounds = cache ? detachPhotos(s.rounds, slot) : s.rounds;
  // sin almacenamiento: la partida dura lo que la pestaña
  put(seasonKey(slot), JSON.stringify({ ...s, rounds, weekend: s.weekend ? stripForSave(s.weekend) : null }, replacer));
}

/** Borra una partida entera: temporada, sesión a medias, marca de aparcada y fotos. */
export function deleteSlot(n: number) {
  del(seasonKey(n)); del(sessionKey(n)); del(parkedKey(n));
  if (cache && !tabBlocked()) db.delByPrefix(`${PHOTO_PREFIX}${n}-`).catch((e) => { console.warn("IndexedDB photos del:", e); });
}

export interface Partida { slot: number; season: SeasonState | null; midSession: boolean }
const partida = (slot: number): Partida => ({ slot, season: loadSeason(slot), midSession: !!get(sessionKey(slot)) });
/** Las partidas de un modo donde puede ir una nueva (vacías o no). */
export const huecosDe = (m: Modo): Partida[] => MODOS[m].map(partida);
/** Todas las partidas empezadas, para la pantalla de inicio. */
export const partidasGuardadas = (): (Partida & { season: SeasonState })[] => TODAS.map(partida).filter((x): x is Partida & { season: SeasonState } => !!x.season);

// ---------------------------------------------------------------- palmarés
/** Los campeonatos a medida terminados, del más reciente al más antiguo. */
export function loadPalmares(): FichaPalmares[] {
  try { const o = JSON.parse(get(PALMARES) ?? "[]"); return Array.isArray(o) ? o : []; } catch { return []; }
}
export function anotaPalmares(f: FichaPalmares) { put(PALMARES, JSON.stringify([f, ...loadPalmares()].slice(0, 60))); }

// ---------------------------------------------------------------- avisos de copia de seguridad
/** ¿Está instalada en la pantalla de inicio? (entonces el navegador no borra sus datos por no usarse) */
export const installed = () => { try { return matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true; } catch { return false; } };
/** Safari (o cualquier navegador de iPhone/iPad, que por debajo es Safari): borra los datos de las webs que no se usan en 7 días. */
export function isSafariLike(): boolean {
  const ua = navigator.userAgent;
  const ios = /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  return ios || (/Safari\//.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|Edg|Android/.test(ua));
}
/** Anota que se ha exportado una partida (para no recordarlo hasta dentro de 2 carreras). */
export function markExported(slot: number, races: number) {
  const p = loadPrefs();
  p.exportadas = { ...p.exportadas, [slot]: races };
  p.ultimaExportacion = Date.now();
  savePrefs(p);
}
/** ¿Toca recordar que se exporte esta partida? (sin instalar, cada 2 carreras desde la última copia) */
export function exportDue(slot: number, races: number): boolean {
  const p = loadPrefs();
  if (p.sinRecordatorio || installed() || races < 2) return false;
  return races - (p.exportadas?.[slot] ?? 0) >= 2;
}

// ---------------------------------------------------------------- exportar / importar
const APP = "muro-de-boxes";
interface ExportFile { app: string; formato: number; exportado: string; temporada: string; sesion: string | null; aparcada: boolean }

/** La partida como texto (JSON) para guardarla en un archivo. null si está vacía. */
export function exportSlot(n: number): string | null {
  const temporada = get(seasonKey(n));
  if (!temporada) return null;
  const f: ExportFile = { app: APP, formato: 1, exportado: new Date().toISOString(), temporada, sesion: get(sessionKey(n)), aparcada: get(parkedKey(n)) === "1" };
  return JSON.stringify(f);
}

/** Comprueba un archivo exportado. Devuelve la temporada que trae o el motivo por el que no vale. */
export function checkImport(text: string): { ok: true; season: SeasonState; file: ExportFile } | { ok: false; why: string } {
  let f: ExportFile;
  try { f = JSON.parse(text); } catch { return { ok: false, why: "El archivo no es una partida exportada (no se puede leer)." }; }
  if (!f || f.app !== APP || typeof f.temporada !== "string") return { ok: false, why: "El archivo no es una partida de Muro de Boxes." };
  if (f.formato !== 1) return { ok: false, why: "La partida es de una versión más nueva del juego: actualiza la app." };
  const season = parseSeason(f.temporada);
  if (!season) return { ok: false, why: "La partida del archivo está dañada." };
  return { ok: true, season, file: f };
}

/** Escribe en una partida lo que trae un archivo ya comprobado (sustituye lo que hubiera). */
export function importInto(n: number, file: ExportFile) {
  deleteSlot(n);
  if (!put(seasonKey(n), file.temporada)) return false;
  if (file.sesion && parseSnapshot(file.sesion)) put(sessionKey(n), file.sesion);
  if (file.sesion && file.aparcada) put(parkedKey(n), "1");
  return true;
}

// ---------------------------------------------------------------- sesión a medias
/** Guarda la instantánea de la sesión en curso. Devuelve false si no cabe o no hay almacenamiento. */
export function saveSession(raw: string): boolean {
  return put(sessionKey(getActiveSlot()), raw);
}

export function loadSession(): SessionSnapshot | null {
  const raw = get(sessionKey(getActiveSlot()));
  return raw ? parseSnapshot(raw) : null;
}

/** ¿Hay una sesión a medias en esa partida? */
export const hasSession = (n: number) => !!get(sessionKey(n));

export function clearSession() {
  const n = getActiveSlot();
  del(sessionKey(n)); del(parkedKey(n));
}

// El jugador salió de la sesión a propósito («Salir al fin de semana»): al abrir la app no se
// vuelve a meter en ella sola; espera en el fin de semana con «Reanudar».
export function setParked(on: boolean) {
  if (on) put(parkedKey(getActiveSlot()), "1"); else del(parkedKey(getActiveSlot()));
}
export function isParked(): boolean {
  return get(parkedKey(getActiveSlot())) === "1";
}

// ---------------------------------------------------------------- preferencias
/** Qué momentos paran la sesión sola. */
export interface PausePrefs {
  control: boolean; // dirección de carrera: coche de seguridad, banderas
  partes: boolean; // clasificación: fin y principio de cada parte
  estratega: boolean; // el estratega recomienda parar
  radio: boolean; // tus pilotos: neumáticos acabados, lluvia
  garaje: boolean; // un piloto que llevas tú se queda sin programa
}
export interface Prefs {
  pausas: PausePrefs;
  velCarrera: number;
  velSesion: number;
  /** El mapa de la sesión se abre en 3D (lo último que eligió el jugador). */
  mapa3d?: boolean;
  /** Comentarios de Antonio Lobato en la sesión (por defecto, sí). */
  lobato?: boolean;
  /** Comentarios del experto técnico (Toni Cuquerella) en la sesión (por defecto, sí). */
  experta?: boolean;
  /** Rótulos de tele sobre el mapa 3D: sectores, récords, batallas, neumáticos y radio (por defecto, sí). */
  rotulos?: boolean;
  /** Tus pilotos suben motor y ritmo solos en plena pelea (por defecto, sí). */
  pelea?: boolean;
  /** Modo rápido: salta reuniones previas obligatorias para encadenar sesiones más ágilmente. */
  modoRapido?: boolean;
  /** Medidor de rendimiento del mapa 3D (fps, calidad, triángulos). */
  rendimiento3d?: boolean;
  /** Gráficos HD experimentales en algunos circuitos (por defecto, no). */
  hd3d?: boolean;
  /** Calidad del mapa 3D fijada a mano (0 a 3); sin ella, automática. */
  calidad3d?: number;
  /** Modo ahorro de batería: limita el mapa 3D a 30 fotogramas por segundo. */
  ahorro3d?: boolean;
  /** Las cámaras a bordo y de piloto se ven como en una retransmisión (por defecto, sí; pide calidad 2 o 3). */
  imagenTv?: boolean;
  /** Los circuitos reconstruidos ya activados se ven así en el mapa 3D (por defecto, sí). */
  reconstruidos?: boolean;
  /** Realización automática en la cámara Tele (salida, boxes, incidentes y batallas; por defecto, sí). */
  autoTv?: boolean;
  /** Vibración háptica discreta en dispositivos compatibles (por defecto, sí). */
  haptica?: boolean;
  /** Capas tácticas opcionales sobre el mapa 3D: zonas DRS/MO, contraste seco/mojado y fantasma de parada. */
  capas3d?: { drs?: boolean; agua?: boolean; fantasma?: boolean };
  /** Sonido de la sesión: sí/no y volúmenes (0 a 1). */
  sonido: SoundPrefs;
  /** Copias de seguridad: carreras que llevaba cada partida (por número) la última vez que se exportó. */
  exportadas?: Record<number, number>;
  /** Fecha (ms) de la última exportación. */
  ultimaExportacion?: number;
  /** El jugador cerró para siempre el aviso de Safari, el de instalar o el recordatorio de exportar. */
  sinAvisoSafari?: boolean;
  sinAvisoInstalar?: boolean;
  sinRecordatorio?: boolean;
  /** Calendario de las temporadas nuevas: el corto (9 carreras, por defecto) o el completo de 2026. */
  calendario?: "corta" | "completa";
  /** Vista del fin de semana: paddock 3D o salas en 2D (por defecto, «3d»). */
  paddock?: "3d" | "2d";
  /** Cámara del paddock 3D: primera persona (por defecto), tercera persona o desde arriba. */
  camaraPaddock?: "primera" | "tercera" | "arriba";
  /** Sensibilidad al arrastrar para mirar en el paddock (0,5 a 2; por defecto, 1). */
  sensibilidadPaddock?: number;
  /** Modo escenario: las mejores estrellas (0 a 3) de cada escenario jugado. */
  escenarios?: Record<string, number>;
  /** Tema visual: «grafito» (rótulos de tele, por defecto) o «limpio» (tarjetas planas y redondeadas). */
  tema?: Tema;
}
/** Temas visuales; la interfaz usa siempre «limpio» y el grafismo de tele se queda en los rótulos del cuadro 3D. */
export type Tema = "grafito" | "limpio";
/** Pone el tema en la página (atributo data-tema de <html>). */
export function aplicaTema(_t?: Tema) {
  document.documentElement.dataset.tema = "limpio";
}
/** Velocidades de la sesión (× tiempo real). */
export const SPEEDS = [1, 2, 4, 8, 16, 64];
const PKEY = "muro-preferencias";
const DEFAULT_PREFS: Prefs = { pausas: { control: true, partes: true, estratega: true, radio: true, garaje: true }, velCarrera: 4, velSesion: 16, sonido: DEFAULT_SOUND, mapa3d: true };

let prefsCache: { raw: string | null; saveData: boolean; legacyAuto: string | null; val: Prefs } | null = null;
function clonePrefs(p: Prefs): Prefs {
  const out: Prefs = { ...p, pausas: { ...p.pausas }, sonido: { ...p.sonido } };
  if (p.capas3d) out.capas3d = { ...p.capas3d };
  if (p.exportadas) out.exportadas = { ...p.exportadas };
  if (p.escenarios) out.escenarios = { ...p.escenarios };
  return out;
}

export function loadPrefs(): Prefs {
  // con el ahorro de datos del navegador y sin haberlo elegido, el 3D no se descarga solo
  const saveData = !!(globalThis.navigator as { connection?: { saveData?: boolean } } | undefined)?.connection?.saveData;
  let raw: string | null = null;
  let legacyAuto: string | null = null;
  try {
    raw = localStorage.getItem(PKEY);
    if (raw === null) legacyAuto = localStorage.getItem("autopausa");
  } catch { /* por defecto */ }
  if (prefsCache && prefsCache.raw === raw && prefsCache.saveData === saveData && prefsCache.legacyAuto === legacyAuto) {
    return clonePrefs(prefsCache.val);
  }
  const p: Prefs = { ...DEFAULT_PREFS, pausas: { ...DEFAULT_PREFS.pausas }, sonido: { ...DEFAULT_SOUND } };
  if (saveData) p.mapa3d = false;
  try {
    if (raw) {
      const o = JSON.parse(raw) as Partial<Prefs>;
      Object.assign(p.pausas, o.pausas ?? {});
      if (SPEEDS.includes(o.velCarrera as number)) p.velCarrera = o.velCarrera as number;
      if (SPEEDS.includes(o.velSesion as number)) p.velSesion = o.velSesion as number;
      if (typeof o.mapa3d === "boolean") p.mapa3d = o.mapa3d;
      if (o.lobato === false) p.lobato = false;
      if (o.experta === false) p.experta = false;
      if (o.rendimiento3d === true) p.rendimiento3d = true;
      if (o.hd3d === true) p.hd3d = true;
      if (o.rotulos === false) p.rotulos = false;
      if (o.pelea === false) p.pelea = false;
      if ([0, 1, 2, 3].includes(o.calidad3d as number)) p.calidad3d = o.calidad3d;
      if (o.ahorro3d === true) p.ahorro3d = true;
      if (o.imagenTv === false) p.imagenTv = false;
      if (o.modoRapido === true) p.modoRapido = true;
      if (o.reconstruidos === false) p.reconstruidos = false;
      if (o.autoTv === false) p.autoTv = false;
      if (o.haptica === false) p.haptica = false;
      if (o.capas3d && typeof o.capas3d === "object") {
        const cp: NonNullable<Prefs["capas3d"]> = {};
        if (o.capas3d.drs === true) cp.drs = true;
        if (o.capas3d.agua === true) cp.agua = true;
        if (o.capas3d.fantasma === false) cp.fantasma = false;
        if (Object.keys(cp).length) p.capas3d = cp;
      }
      if (o.exportadas && typeof o.exportadas === "object") p.exportadas = o.exportadas;
      if (typeof o.ultimaExportacion === "number") p.ultimaExportacion = o.ultimaExportacion;
      if (o.sinAvisoSafari === true) p.sinAvisoSafari = true;
      if (o.sinAvisoInstalar === true) p.sinAvisoInstalar = true;
      if (o.sinRecordatorio === true) p.sinRecordatorio = true;
      if (o.calendario === "completa" || o.calendario === "corta") p.calendario = o.calendario;
      if (o.paddock === "3d" || o.paddock === "2d") p.paddock = o.paddock;
      if (o.camaraPaddock === "primera" || o.camaraPaddock === "tercera" || o.camaraPaddock === "arriba") p.camaraPaddock = o.camaraPaddock;
      if (typeof o.sensibilidadPaddock === "number" && o.sensibilidadPaddock >= 0.5 && o.sensibilidadPaddock <= 2) p.sensibilidadPaddock = o.sensibilidadPaddock;
      if (o.tema === "grafito" || o.tema === "limpio") p.tema = o.tema;
      if (o.escenarios && typeof o.escenarios === "object") p.escenarios = Object.fromEntries(Object.entries(o.escenarios).filter(([, v]) => typeof v === "number"));
      if (o.sonido && typeof o.sonido === "object") {
        const so = o.sonido as Partial<SoundPrefs>;
        if (typeof so.sonido === "boolean") p.sonido.sonido = so.sonido;
        for (const k of ["volumen", "motores", "ambiente", "radio"] as const) if (typeof so[k] === "number") p.sonido[k] = Math.max(0, Math.min(1, so[k]!));
        if (typeof so.voz === "boolean") p.sonido.voz = so.voz;
        if (typeof so.vozLobato === "boolean") p.sonido.vozLobato = so.vozLobato;
      }
    } else if (legacyAuto === "0") {
      // ajuste antiguo (todo o nada)
      for (const k of Object.keys(p.pausas) as (keyof PausePrefs)[]) p.pausas[k] = false;
    }
  } catch { /* por defecto */ }
  prefsCache = { raw, saveData, legacyAuto, val: p };
  return clonePrefs(p);
}
export function savePrefs(p: Prefs) {
  if (tabBlocked()) return;
  prefsCache = null;
  try { localStorage.setItem(PKEY, JSON.stringify(p)); } catch { /* nada */ }
}
