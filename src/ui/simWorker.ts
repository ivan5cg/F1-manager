// Simula una sesión hasta el final en segundo plano (Web Worker), sin bloquear la pantalla.
// Recibe la instantánea de la sesión, la retoma, la corre hasta la bandera y devuelve la final.
import { buildTrack } from "../sim/track";
import { Weekend } from "../sim/weekend";
import { parseSnapshot, snapshotSession } from "../sim/snapshot";
import { isRaceKind, TeamDef } from "../sim/session";

type CircuitDef = Parameters<typeof buildTrack>[0];
self.onmessage = (ev: MessageEvent<{ raw: string; playerTeam: string; teams: TeamDef[]; circuitDef: CircuitDef }>) => {
  const snap = parseSnapshot(ev.data.raw);
  if (!snap) { (self as unknown as Worker).postMessage({ type: "error" }); return; }
  // la parrilla y el circuito llegan con el mensaje: el worker no descarga los 31 circuitos
  const wk = new Weekend(snap.weekend, buildTrack(ev.data.circuitDef), ev.data.teams, ev.data.playerTeam);
  const sess = wk.restore(snap);
  const race = isRaceKind(sess.kind);
  const t0 = sess.wall;
  const totalS = sess.parts.length ? 70 * 60 : sess.durationS || 3600;
  const maxWall = t0 + Math.max(6 * 3600, totalS + 3600);
  let last = 0;
  while (!sess.finished && sess.wall < maxWall) {
    for (let i = 0; i < 500 && !sess.finished; i++) sess.step();
    const now = performance.now();
    if (now - last > 100) {
      last = now;
      const p = race ? sess.leaderLap / sess.laps : (sess.wall - t0) / Math.max(1, totalS - t0);
      (self as unknown as Worker).postMessage({ type: "progress", p: Math.min(1, p) });
    }
  }
  if (!sess.finished) {
    sess.finished = true;
    (self as unknown as Worker).postMessage({ type: "error" });
    return;
  }
  (self as unknown as Worker).postMessage({ type: "done", raw: snapshotSession(sess, wk.st) });
};
