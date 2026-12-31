// Fin de semana completo: extiende WeekendInfo con construcción, restauración y cierre de sesiones.
import { WET, DRY, Compound, TyreSet, setWear, Q3_SET } from "./tyres";
import { Session, isRaceKind, isPracticeKind, type SessionKind, type ReunionSesion } from "./session";
import { hechosDeSesion } from "./cronica";
import { SessionSnapshot, snapshotConditions, applySnapshot } from "./snapshot";
import { origenDe, trasladaInstantanea } from "./origen";
import { PU_ELEMENTS, type PuElemKey, bestSpare, bestSparePool, fitElem, fitUnit, puPenalty, syncLegacyFromElements } from "./powerunit";
import {
  WeekendInfo,
  type WeekendState,
} from "./weekendInfo";

export * from "./weekendInfo";

export class Weekend extends WeekendInfo {
  build(kind: SessionKind, seedOffset = 0): Session {
    const { day, clock } = this.when(kind);
    const cond = this.conditions(day, clock);
    const rubber = Math.max(0, this.st.rubber - cond.rubberLoss);
    const sess = new Session({
      kind,
      seed: this.st.seed * 31 + this.sessions().indexOf(kind) * 7919 + seedOffset,
      track: this.track,
      entrants: this.entrants(kind),
      hidden: this.st.hidden,
      weather: cond.weather,
      water: cond.water,
      waterOff: cond.waterOff,
      rubber,
      grid: isRaceKind(kind) ? this.grid(kind) : undefined,
      minutes: kind === "TEST" ? ((this.st.year ?? 2026) >= 2027 ? 540 : 480) : 60,
      laps: this.vueltasDe(kind === "SPRINT" ? "SPRINT" : "RACE"),
      sprintWeekend: this.st.sprint,
      setup: this.sessionSetup(kind),
      year: this.st.year,
      moral: this.st.moral,
      rivals: this.st.rivals,
      pkgTest: kind.startsWith("FP") ? this.st.pkgTest : undefined,
      reunion: this.reunionSesion(kind),
      heatHazard: this.st.heatHazard,
      coolingVest: this.st.coolingVest,
      pitLaneStart: isRaceKind(kind) ? this.st.pitLaneStart : undefined,
      puntos: kind === "RACE" || kind === "SPRINT" ? this.st.puntos?.[kind] : undefined,
      lastre: this.st.lastre,
      caos: this.st.caos,
      guion: kind === "RACE" ? this.st.guion : undefined,
      ciegas: isRaceKind(kind) && this.st.ciegas,
      traidor: isRaceKind(kind) ? this.st.traidor : undefined,
      sinRegla: (this.st.distancia ?? 1) < 0.5,
    });
    if (kind === "RACE") this.applyReunion(sess);
    if (kind === "RACE") {
      for (const [id, p] of Object.entries(this.st.pu ?? {})) {
        const n = puPenalty(p);
        if (!n) continue;
        const c = sess.carById(Number(id));
        sess.log({ kind: "control", carId: c.id, important: c.player, text: `🔧 ${c.d.abrev} sale ${n} puestos atrás: unidad de potencia fuera del cupo` });
      }
      for (const [id, g] of Object.entries(this.st.gridPens ?? {})) {
        const c = sess.carById(Number(id));
        sess.log({ kind: "control", carId: c.id, important: c.player, text: `⚖️ ${c.d.abrev} sale ${g.places} puestos atrás: ${g.why} en la carrera anterior` });
      }
    }
    return sess;
  }

  /** Lo que la carrera necesita saber de la reunión de estrategia (compromiso, plan B y regla de equipo). */
  private reunionSesion(kind: SessionKind): ReunionSesion | undefined {
    const ru = kind === "RACE" ? this.st.reunion : undefined;
    if (!ru || ru.auto || !ru.pilotos.length) return undefined;
    return {
      cars: Object.fromEntries(ru.pilotos.map((p) => [p.carId, { compromiso: p.compromiso, planB: p.planB, ordenes: p.ordenes }])),
      regla: ru.regla,
      prioridad: ru.prioridad,
    };
  }

  /**
   * El plan A de la reunión: se sale con su neumático (en seco) y con su plan. Va después de construir la sesión, como
   * cuando se elige en la parrilla, para no tocar el azar de la carrera.
   */
  private applyReunion(sess: Session) {
    const ru = this.st.reunion;
    if (!ru || ru.auto) return;
    for (const p of ru.pilotos) {
      const c = sess.cars.find((x) => x.id === p.carId);
      if (!c || !c.player || !p.planA.length) continue;
      const first = p.planA[0];
      if (sess.startWater(c) <= WET.si && first.setId && c.tyres?.c !== first.c && c.e.sets.some((x) => x.id === first.setId && !x.returned)) sess.setStartTyre(c, first.setId);
      c.plan = { stints: p.planA.map((x) => ({ ...x })) };
    }
  }

  /** Retoma una sesión a medias desde su instantánea (el estado del fin de semana ya es el suyo). */
  restore(guardada: SessionSnapshot): Session {
    // si la meta del circuito se ha movido desde que se guardó, todo pasa a contarse desde la de ahora
    const { snap, cruces } = trasladaInstantanea(guardada, this.track);
    const kind = snap.kind;
    const cond = snapshotConditions(snap);
    const sess = new Session({
      kind,
      seed: this.st.seed * 31 + this.sessions().indexOf(kind) * 7919,
      track: this.track,
      entrants: this.entrants(kind),
      hidden: this.st.hidden,
      weather: cond.weather,
      water: cond.water,
      waterOff: cond.waterOff,
      rubber: snap.sess.rubber as number,
      minutes: kind === "TEST" ? ((this.st.year ?? 2026) >= 2027 ? 540 : 480) : 60,
      laps: this.vueltasDe(kind === "SPRINT" ? "SPRINT" : "RACE"),
      sprintWeekend: this.st.sprint,
      restore: true,
      setup: this.sessionSetup(kind),
      year: this.st.year,
      moral: this.st.moral,
      rivals: this.st.rivals,
      pkgTest: kind.startsWith("FP") ? this.st.pkgTest : undefined,
      reunion: this.reunionSesion(kind),
      heatHazard: this.st.heatHazard,
      coolingVest: this.st.coolingVest,
      pitLaneStart: isRaceKind(kind) ? this.st.pitLaneStart : undefined,
      puntos: kind === "RACE" || kind === "SPRINT" ? this.st.puntos?.[kind] : undefined,
      lastre: this.st.lastre,
      caos: this.st.caos,
      guion: kind === "RACE" ? this.st.guion : undefined,
      ciegas: isRaceKind(kind) && this.st.ciegas,
      traidor: isRaceKind(kind) ? this.st.traidor : undefined,
      sinRegla: (this.st.distancia ?? 1) < 0.5,
    });
    applySnapshot(sess, snap);
    sess.cierraVueltas(cruces);
    return sess;
  }

  /** Cierra una sesión: guarda resultados, goma y devuelve juegos tras los libres. */
  finish(sess: Session) {
    this.st.results[sess.kind] = sess.results();
    this.st.hechos = { ...this.st.hechos, [sess.kind]: hechosDeSesion(sess, this.playerTeam) };
    if (this.st.rookieRun && sess.kind === this.st.rookieRun.session) {
      const rr = this.st.rookieRun;
      const myCars = sess.cars.filter((c) => c.player);
      const car = myCars[rr.seat];
      if (car && (car.sessionLaps > 0 || car.lapTimes.length > 0)) {
        this.st.rookieCompleted = { seat: rr.seat, session: rr.session, driver: rr.driver.nombre };
      }
    }
    if (this.st.pu) {
      for (const c of sess.cars) {
        const p = this.st.pu[c.id];
        if (!p) continue;
        if (p.elements) {
          for (const k of PU_ELEMENTS) {
            const pool = p.elements[k];
            pool.units[pool.cur].km += c.puKm;
          }
          if (c.puBroken) {
            const elem: PuElemKey = c.puBrokenElem ?? "ICE";
            const pool = p.elements[elem];
            pool.units[pool.cur].broken = true;
            if (sess.kind !== "RACE") {
              const spare = bestSparePool(pool, elem);
              fitElem(p, elem, spare >= 0 ? spare : "new");
            }
          }
          syncLegacyFromElements(p);
        } else {
          const u = p.units[p.cur];
          u.km += c.puKm;
          if (c.puBroken) {
            u.broken = true;
            if (sess.kind !== "RACE") { const spare = bestSpare(p); fitUnit(p, spare >= 0 ? spare : "new"); }
          }
        }
      }
    }
    if (sess.longRuns.length) this.st.longRuns = { ...this.st.longRuns, [sess.kind]: sess.longRuns };
    const table = sess.pointsTable() ?? (sess.kind === "RACE" || sess.kind === "SPRINT" ? this.st.puntos?.[sess.kind] : undefined);
    if (table) this.st.scoring = { ...this.st.scoring, [sess.kind]: table };
    this.st.rubber = sess.rubber;
    if (sess.sessionWet) {
      const ws = this.st.wetSessions ?? [];
      if (!ws.includes(sess.kind)) this.st.wetSessions = [...ws, sess.kind];
    }
    const wetSet = new Set(this.st.wetSessions ?? []);
    if (sess.kind !== "TEST") this.st.cierre = { kind: sess.kind, day: this.when(sess.kind).day, clock: sess.weather.clock, water: Array.from(sess.water), waterOff: Array.from(sess.waterOff), rubber: sess.rubber, origen: origenDe(sess.track) };
    if (sess.kind === "SPRINT" && this.st.setup) {
      for (const c of sess.cars) { const k = this.st.setup.teams[c.team.id]; if (k) k.laps += Math.round(c.sessionLaps * 0.5 || c.lapTimes.length * 0.5); }
      this.st.setup.locked = undefined;
      this.st.parcFermeBroken = undefined;
      this.st.pitLaneStart = undefined;
    }
    if (sess.kind.startsWith("FP") && this.st.pkgTest) {
      const pl = (this.st.pkgLaps ??= { test: 0, other: 0 });
      for (const c of sess.cars) if (c.player) { pl.test += c.testLaps; pl.other += Math.max(0, c.sessionLaps - c.testLaps); }
    }
    const y2027 = (this.st.year ?? 2026) >= 2027;
    if (isPracticeKind(sess.kind) && sess.kind !== "TEST") {
      if (this.st.setup) for (const c of sess.cars) { const k = this.st.setup.teams[c.team.id]; if (k) k.laps += c.sessionLaps; }
      if (this.st.setup && !this.st.setup.locked) {
        for (const key of Object.keys(this.st.setup.cars)) {
          const cid = Number(key);
          if (!this.st.setup.manual?.[cid]) delete this.st.setup.cars[cid];
        }
      }
      const fp12Wet = y2027 && !this.st.sprint && wetSet.has("FP1") && wetSet.has("FP2");
      const n = this.st.sprint ? 1 : fp12Wet && sess.kind === "FP2" ? 1 : fp12Wet && sess.kind === "FP3" ? 3 : 2;
      for (const sets of Object.values(this.st.sets)) {
        for (let k = 0; k < n; k++) {
          const left = (c: Compound) => sets.filter((s) => !s.returned && s.c === c).length;
          const canReturn = (s: TyreSet) => {
            if (s.c === "H") return left("H") > 1 && left("M") + left("H") > 3;
            if (s.c === "M") return left("M") > 1 && left("M") + left("H") > 3;
            return left("S") > (this.st.sprint ? 3 : 4);
          };
          const dry = sets.filter((s) => !s.returned && !s.reservedQ3 && DRY.includes(s.c));
          const keep = (s: TyreSet) => sess.kind !== "FP3" && !this.st.sprint && setWear(s) < 0.45 ? 1 : 0;
          const pick = dry.filter((s) => s.laps > 0 && canReturn(s)).sort((a, b) => keep(a) - keep(b) || setWear(b) - setWear(a))[0]
            ?? dry.filter((s) => canReturn(s)).sort((a, b) => setWear(b) - setWear(a) || b.laps - a.laps)[0]
            ?? dry.filter((s) => s.laps > 0 && (s.c === "S" || left(s.c) > 1)).sort((a, b) => setWear(b) - setWear(a))[0]
            ?? dry.filter((s) => s.c === "S" || left(s.c) > 1).sort((a, b) => setWear(b) - setWear(a))[0];
          if (pick) pick.returned = true;
        }
      }
      if (y2027 && !this.st.sprint && sess.kind === "FP3" && (wetSet.has("FP1") || wetSet.has("FP2") || wetSet.has("FP3"))) {
        for (const sets of Object.values(this.st.sets)) {
          const inters = sets.filter((s) => !s.returned && s.c === "I");
          const pick = inters.filter((s) => s.laps > 0).sort((a, b) => setWear(b) - setWear(a))[0]
            ?? inters[inters.length - 1];
          if (pick) pick.returned = true;
        }
      }
    }
    if (y2027 && this.st.sprint && (sess.kind === "FP1" || sess.kind === "SQ" || sess.kind === "SPRINT") && sess.sessionWet) {
      for (const sets of Object.values(this.st.sets)) {
        const cond = sets.find((s) => s.conditionalWet && !s.returned);
        if (!cond) continue;
        cond.conditionalWet = false;
        const inters = sets.filter((s) => !s.returned && s.c === "I" && s !== cond);
        const pick = inters.filter((s) => s.laps > 0).sort((a, b) => setWear(b) - setWear(a))[0]
          ?? inters[inters.length - 1];
        if (pick) pick.returned = true;
      }
    }
    if (sess.kind === "SPRINT" && y2027) {
      for (const sets of Object.values(this.st.sets)) {
        const dry = sets.filter((s) => !s.returned && DRY.includes(s.c));
        const pick = dry.filter((s) => (s.sprintLaps ?? 0) > 0).sort((a, b) => (b.sprintLaps ?? 0) - (a.sprintLaps ?? 0) || setWear(b) - setWear(a))[0]
          ?? dry.filter((s) => s.laps > 0).sort((a, b) => setWear(b) - setWear(a))[0]
          ?? dry.sort((a, b) => setWear(b) - setWear(a))[0];
        if (pick) pick.returned = true;
      }
    }
    if (sess.kind === "Q") {
      if (y2027) {
        if (this.st.sprint) {
          for (const sets of Object.values(this.st.sets)) {
            for (let k = 0; k < 3; k++) {
              const left = (c: Compound) => sets.filter((s) => !s.returned && s.c === c).length;
              const dry = sets.filter((s) => !s.returned && DRY.includes(s.c));
              const canKeepMin = (s: TyreSet) => s.c === "S" || left(s.c) > 1;
              const pick = dry.filter((s) => s.laps > 0 && canKeepMin(s)).sort((a, b) => setWear(b) - setWear(a))[0]
                ?? dry.filter((s) => canKeepMin(s)).sort((a, b) => setWear(b) - setWear(a))[0]
                ?? dry.sort((a, b) => setWear(b) - setWear(a))[0];
              if (pick) pick.returned = true;
            }
          }
        } else {
          const qRes = this.st.results.Q ?? [];
          const q3Ids = new Set(qRes.filter((r, i) => r.part === "Q3" || i < 10).map((r) => r.id));
          for (const [idStr, sets] of Object.entries(this.st.sets)) {
            const id = Number(idStr);
            if (q3Ids.has(id)) {
              const softs = sets.filter((s) => !s.returned && s.c === "S");
              const pick = softs.find((s) => s.id === "S8")
                ?? softs.filter((s) => s.laps > 0).sort((a, b) => setWear(b) - setWear(a))[0]
                ?? softs[softs.length - 1];
              if (pick) pick.returned = true;
            }
            for (const s of sets) if (s.reservedQ3) s.reservedQ3 = false;
          }
        }
      } else {
        for (const sets of Object.values(this.st.sets)) for (const s of sets) if (s.id === Q3_SET) s.returned = true;
      }
    }
    for (const k of Object.values(this.st.knowledge)) { k.fc = null; k.profile = {}; }
    this.st.next++;
  }
}

export type { WeekendState };
