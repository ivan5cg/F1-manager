// Bloque 7 · Ambiente sonoro del paddock y altavoz del circuito (megafonía).
// Módulo autónomo en src/paddock/ que respeta SoundPrefs (audio.ts / store.ts) sin modificar src/ui/audio.ts.
// Genera al vuelo con Web Audio: murmullo del paddock, generadores, lluvia, viento, motores lejanos en pista
// y el aviso de megafonía con tono característico y anuncio de sesiones (texto + voz opcional).
import { DEFAULT_SOUND, type SoundPrefs } from "../ui/audio";
import { loadPrefs } from "../ui/store";
import type { MomentoFinDeSemana } from "./agenda";

export interface ContextoSonidoPaddock {
  momento: MomentoFinDeSemana;
  circuitoNombre: string;
  sesionSiguiente?: string;
  lluviaIntensidad: number; // 0..1
  vientoKmh: number;
  esNoche: boolean;
  enInterior?: boolean;
}

export interface OpcionesSonidoPaddock {
  contexto: ContextoSonidoPaddock;
  prefs?: SoundPrefs;
  onAnuncio?: (texto: string) => void;
  /** No anunciar nada ni hacer sonar motores hasta `empezar` (el paddock se está montando detrás del menú). */
  enEspera?: boolean;
}

export interface ControlSonidoPaddock {
  /** Pone en marcha los avisos y los motores lejanos (ver `enEspera`). */
  empezar(): void;
  desbloquear(): void;
  actualizarContexto(parcial: Partial<ContextoSonidoPaddock>): void;
  fijarEnInterior(dentro: boolean): void;
  anunciarAhora(): string;
  fijarSilencio(silenciado: boolean): void;
  estaSilenciado(): boolean;
  dispose(): void;
}

/**
 * Construye la lista de avisos de la megafonía del circuito según el momento del fin de semana,
 * el nombre del GP, la siguiente sesión y la meteorología. Función pura y testeable.
 */
export function mensajesAltavozPaddock(ctx: ContextoSonidoPaddock): string[] {
  const gp = ctx.circuitoNombre || "el circuito";
  const ses = ctx.sesionSiguiente;
  const lista: string[] = [];

  switch (ctx.momento) {
    case "jueves":
      lista.push(
        `Bienvenidos al paddock de ${gp}. La rueda de prensa oficial de la FIA comenzará en unos minutos.`,
        `Atención equipos: verificaciones técnicas abiertas en el garaje de la FIA.`,
      );
      break;
    case "antes_libres":
      lista.push(
        ses
          ? `Atención en el paddock: el pit lane abrirá en breve para ${ses}.`
          : `Atención en el paddock: los entrenamientos libres comenzarán en 15 minutos.`,
        `Recordatorio a los equipos: revisad la asignación de neumáticos antes de salir a pista.`,
      );
      break;
    case "despues_libres":
      lista.push(
        `Sesión de libres finalizada en ${gp}. Los comisarios revisan el parte técnico.`,
        ses
          ? `Próxima sesión en pista: ${ses}. El pit lane permanecerá cerrado hasta entonces.`
          : `Ingenieros y pilotos regresan a los boxes para el análisis de telemetría.`,
      );
      break;
    case "antes_clasi":
      lista.push(
        ses
          ? `Atención a todos los equipos: ${ses} comenzará en 10 minutos. Pilotos a sus monoplazas.`
          : `Atención en el paddock: la clasificación comenzará en 10 minutos.`,
        `Dirección de carrera recuerda el límite de velocidad en el pit lane durante toda la sesión.`,
      );
      break;
    case "despues_clasi":
      lista.push(
        `Clasificación concluida en ${gp}. Los coches entran en régimen de parque cerrado.`,
        `Los tres primeros clasificados están citados en la sala de prensa de la FIA.`,
      );
      break;
    case "antes_carrera":
      lista.push(
        ses
          ? `Atención en el paddock de ${gp}: el pit lane abrirá pronto para ${ses}.`
          : `Atención en el paddock de ${gp}: la formación de parrilla comenzará en breve.`,
        `Todos los equipos a sus posiciones: último aviso antes de la vuelta de formación.`,
      );
      break;
    case "despues_carrera":
      lista.push(
        `Bandera a cuadros en ${gp}. En breve dará comienzo la ceremonia del podio.`,
        `Atención prensa acreditada: acceso abierto al corralito de entrevistas tras el podio.`,
      );
      break;
  }

  if (ctx.lluviaIntensidad >= 0.25) {
    lista.push(`Aviso meteorológico en ${gp}: se registran precipitaciones en el trazado; pista declarada en mojado.`);
  }
  if (ctx.esNoche) {
    lista.push(`Iluminación nocturna de ${gp} al cien por cien. Visibilidad óptima en todo el recinto.`);
  }

  return lista;
}

/** Nivel de murmullo esperado (0..1) según el momento del fin de semana. */
export function densidadAmbientePorMomento(momento: MomentoFinDeSemana): number {
  switch (momento) {
    case "jueves": return 0.35;
    case "antes_libres":
    case "despues_libres": return 0.55;
    case "antes_clasi":
    case "despues_clasi": return 0.72;
    case "antes_carrera": return 0.95;
    case "despues_carrera": return 0.88;
  }
}

/** ¿Hay actividad de motores lejanos en pista en este momento? */
export function hayMotoresLejanos(momento: MomentoFinDeSemana): boolean {
  return momento === "antes_libres"
    || momento === "despues_libres"
    || momento === "antes_clasi"
    || momento === "antes_carrera";
}

function crearRuido(ctx: AudioContext, rosa: boolean): AudioBuffer {
  const n = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    if (!rosa) { d[i] = w; continue; }
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.0168980;
    d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return buf;
}

/** Crea el motor de sonido ambiental y megafonía del paddock 3D. */
export function crearSonidoPaddock(opts: OpcionesSonidoPaddock): ControlSonidoPaddock {
  const ctxInfo: ContextoSonidoPaddock = { ...opts.contexto };
  let prefs: SoundPrefs = opts.prefs ? { ...opts.prefs } : (() => {
    try { return { ...DEFAULT_SOUND, ...loadPrefs().sonido }; } catch { return { ...DEFAULT_SOUND }; }
  })();

  let ac: AudioContext | null = null;
  let master: GainNode | null = null;
  let extBus: GainNode | null = null;
  let extLp: BiquadFilterNode | null = null;
  let crowdG: GainNode | null = null;
  let genG: GainNode | null = null;
  let rainG: GainNode | null = null;
  let windG: GainNode | null = null;
  let windF: BiquadFilterNode | null = null;
  let paBus: GainNode | null = null;
  let silenciado = !prefs.sonido;
  let vivo = true;
  let idxAnuncio = 0;

  const AC: typeof AudioContext | undefined = typeof window !== "undefined"
    ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
    : undefined;
  const synth: SpeechSynthesis | null = typeof window !== "undefined" && "speechSynthesis" in window
    ? window.speechSynthesis
    : null;

  const construirGrafo = () => {
    if (!ac) return;
    const c = ac;
    master = c.createGain();
    master.gain.value = 0;
    master.connect(c.destination);

    // Bus exterior con paso-bajo (se amortigua al entrar a un interior)
    extLp = c.createBiquadFilter();
    extLp.type = "lowpass";
    extLp.frequency.value = 4600;
    extBus = c.createGain();
    extBus.gain.value = 1;
    extBus.connect(extLp).connect(master);

    // Bus de megafonía (bandpass de altavoz + ligero eco)
    const paBp = c.createBiquadFilter();
    paBp.type = "bandpass";
    paBp.frequency.value = 1450;
    paBp.Q.value = 0.9;
    const paDelay = c.createDelay(0.5);
    paDelay.delayTime.value = 0.13;
    const paEchoG = c.createGain();
    paEchoG.gain.value = 0.24;
    paBus = c.createGain();
    paBus.gain.value = 0.7;
    paBus.connect(paBp);
    paBp.connect(master);
    paBp.connect(paDelay).connect(paEchoG).connect(master);

    const rosa = crearRuido(c, true);
    const blanco = crearRuido(c, false);
    const bucle = (buf: AudioBuffer) => {
      const s = c.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      s.start(0, Math.random() * 1.4);
      return s;
    };

    // 1. Murmullo del paddock
    const cf = c.createBiquadFilter();
    cf.type = "bandpass";
    cf.frequency.value = 720;
    cf.Q.value = 0.65;
    crowdG = c.createGain();
    crowdG.gain.value = 0.08;
    bucle(rosa).connect(cf).connect(crowdG).connect(extBus);

    // 2. Generadores técnicos (zumbido grave muy suave)
    const gf = c.createBiquadFilter();
    gf.type = "lowpass";
    gf.frequency.value = 190;
    genG = c.createGain();
    genG.gain.value = 0.018;
    const gOsc = c.createOscillator();
    gOsc.type = "sawtooth";
    gOsc.frequency.value = 100;
    gOsc.connect(gf).connect(genG).connect(extBus);
    gOsc.start();

    // 3. Lluvia
    const rf1 = c.createBiquadFilter();
    rf1.type = "highpass";
    rf1.frequency.value = 1750;
    const rf2 = c.createBiquadFilter();
    rf2.type = "lowpass";
    rf2.frequency.value = 7800;
    rainG = c.createGain();
    rainG.gain.value = 0;
    bucle(blanco).connect(rf1).connect(rf2).connect(rainG).connect(extBus);

    // 4. Viento
    windF = c.createBiquadFilter();
    windF.type = "lowpass";
    windF.frequency.value = 320;
    windG = c.createGain();
    windG.gain.value = 0;
    bucle(rosa).connect(windF).connect(windG).connect(extBus);

    aplicarNiveles();
  };

  const aplicarNiveles = () => {
    if (!ac || !master || !extBus || !extLp || !crowdG || !rainG || !windG || !windF) return;
    const t = ac.currentTime;
    const activo = !silenciado && prefs.sonido && !document.hidden;
    const vol = activo ? prefs.volumen * prefs.ambiente * 0.55 : 0;
    master.gain.setTargetAtTime(vol, t, 0.12);

    const dentro = !!ctxInfo.enInterior;
    extLp.frequency.setTargetAtTime(dentro ? 480 : 4600, t, 0.18);
    extBus.gain.setTargetAtTime(dentro ? 0.35 : 1.0, t, 0.18);

    const dens = densidadAmbientePorMomento(ctxInfo.momento);
    crowdG.gain.setTargetAtTime(0.05 + dens * 0.14, t, 0.35);
    rainG.gain.setTargetAtTime(Math.min(1, ctxInfo.lluviaIntensidad) * 0.24, t, 0.45);
    const vNorm = Math.min(1, ctxInfo.vientoKmh / 45);
    windG.gain.setTargetAtTime(vNorm * vNorm * 0.22, t, 0.45);
    windF.frequency.setTargetAtTime(240 + ctxInfo.vientoKmh * 3.5, t, 0.45);
  };

  /** Pasada lejana de un F1 en pista (sutil barrido Doppler filtrado). */
  const reproducirMotorLejano = () => {
    if (!ac || !extBus || silenciado || !prefs.sonido || document.hidden) return;
    if (!hayMotoresLejanos(ctxInfo.momento)) return;
    const c = ac;
    const t = c.currentTime + 0.05;
    const dur = 2.1 + Math.random() * 1.1;
    const osc = c.createOscillator();
    osc.type = "sawtooth";
    const fIni = 340 + Math.random() * 120;
    osc.frequency.setValueAtTime(fIni, t);
    osc.frequency.exponentialRampToValueAtTime(fIni * 1.18, t + dur * 0.38);
    osc.frequency.exponentialRampToValueAtTime(fIni * 0.62, t + dur);

    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(950, t);
    bp.frequency.exponentialRampToValueAtTime(520, t + dur);
    bp.Q.value = 1.6;

    const g = c.createGain();
    const peak = 0.045 * prefs.motores;
    g.gain.setValueAtTime(0.0005, t);
    g.gain.linearRampToValueAtTime(peak, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);

    const pan = c.createStereoPanner();
    const dir = Math.random() > 0.5 ? 1 : -1;
    pan.pan.setValueAtTime(-0.65 * dir, t);
    pan.pan.linearRampToValueAtTime(0.65 * dir, t + dur);

    osc.connect(bp).connect(g).connect(pan).connect(extBus);
    osc.start(t);
    osc.stop(t + dur + 0.08);
  };

  /** Tono característico de megafonía de circuito (3 notas ascendentes con eco). */
  const reproducirChimeAltavoz = () => {
    if (!ac || !paBus || silenciado || !prefs.sonido || document.hidden) return;
    const c = ac;
    const t0 = c.currentTime + 0.04;
    const notas = [392.0, 493.88, 587.33]; // Sol4 - Si4 - Re5
    notas.forEach((freq, i) => {
      const t = t0 + i * 0.16;
      const o = c.createOscillator();
      o.type = "triangle";
      o.frequency.setValueAtTime(freq, t);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0005, t);
      g.gain.linearRampToValueAtTime(0.24, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.42);
      o.connect(g).connect(paBus!);
      o.start(t);
      o.stop(t + 0.48);
    });
  };

  const hablarAltavoz = (texto: string) => {
    if (!synth || silenciado || !prefs.sonido || !prefs.voz || document.hidden) return;
    if (synth.speaking || synth.pending) return;
    const voces = synth.getVoices().filter((v) => /^es/i.test(v.lang));
    if (!voces.length) return;
    const u = new SpeechSynthesisUtterance(texto);
    u.voice = voces[0];
    u.lang = voces[0].lang;
    u.rate = 0.96;
    u.pitch = 0.94;
    u.volume = Math.max(0.08, prefs.volumen * prefs.ambiente * 0.75);
    synth.speak(u);
  };

  const anunciarAhora = (): string => {
    const mensajes = mensajesAltavozPaddock(ctxInfo);
    const msg = mensajes[idxAnuncio % Math.max(1, mensajes.length)] ?? `Paddock de ${ctxInfo.circuitoNombre}.`;
    idxAnuncio++;
    reproducirChimeAltavoz();
    if (ac && !silenciado && prefs.sonido && prefs.voz) {
      window.setTimeout(() => { if (vivo) hablarAltavoz(msg); }, 580);
    }
    opts.onAnuncio?.(msg);
    return msg;
  };

  // Temporizadores periódicos para motores lejanos y avisos de megafonía
  let timerMotores = 0, timerPrimerAnuncio = 0, timerAnuncios = 0;
  const empezar = () => {
    if (!vivo || timerMotores || typeof window === "undefined") return;
    timerMotores = window.setInterval(() => {
      if (!vivo) return;
      if (Math.random() < 0.65) reproducirMotorLejano();
    }, 9500);
    timerPrimerAnuncio = window.setTimeout(() => {
      if (vivo && !document.hidden) anunciarAhora();
    }, 3200);
    timerAnuncios = window.setInterval(() => {
      if (vivo && !document.hidden) anunciarAhora();
    }, 48000);
  };
  if (!opts.enEspera) empezar();

  const onVis = () => {
    if (!ac) return;
    if (document.hidden) {
      if (synth?.speaking) synth.cancel();
      if (ac.state === "running") void ac.suspend().catch(() => {});
    } else if (!silenciado && prefs.sonido && ac.state === "suspended") {
      void ac.resume().catch(() => {});
    }
    aplicarNiveles();
  };
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVis);
  }

  return {
    empezar,
    desbloquear() {
      if (!vivo || !AC || silenciado || !prefs.sonido) return;
      try {
        if (!ac) {
          ac = new AC();
          construirGrafo();
        }
        if (ac.state === "suspended") void ac.resume().catch(() => {});
        aplicarNiveles();
      } catch {
        ac = null;
      }
    },
    actualizarContexto(parcial) {
      Object.assign(ctxInfo, parcial);
      aplicarNiveles();
    },
    fijarEnInterior(dentro) {
      ctxInfo.enInterior = dentro;
      aplicarNiveles();
    },
    anunciarAhora,
    fijarSilencio(s) {
      silenciado = s;
      if (s && synth?.speaking) synth.cancel();
      if (!s) this.desbloquear();
      aplicarNiveles();
    },
    estaSilenciado() {
      return silenciado;
    },
    dispose() {
      if (!vivo) return;
      vivo = false;
      if (typeof window !== "undefined") {
        window.clearInterval(timerMotores);
        window.clearTimeout(timerPrimerAnuncio);
        window.clearInterval(timerAnuncios);
      }
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVis);
      }
      if (synth && (synth.speaking || synth.pending)) synth.cancel();
      const c = ac;
      ac = null;
      if (c) void c.close().catch(() => {});
    },
  };
}
