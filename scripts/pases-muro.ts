// Lo que prevé el muro para adelantar (`Session.passOutlook()`) frente a lo que pasa.
//   npx tsx scripts/pases-muro.ts <circuito> [carreras=3]
// En cada vuelta (con bandera verde), para cada coche a menos de 1,2 s del de delante en la misma vuelta y sin paradas
// por medio, apunta la probabilidad que da el muro con el duelo y la del modelo de antes (sin duelo), y mira si le ha
// pasado al cerrar la vuelta siguiente. Saca, por tramos de probabilidad, la prevista y la real, el error cuadrático
// medio de cada una (Brier: menos es mejor), de dónde salen los pases que no se veían venir y algunos ejemplos.
// Semillas 501 en adelante (no se usan para calibrar).
import { benchRace } from "./banco";
const id = process.argv[2], n = Number(process.argv[3] ?? 3);
const bins = (k: string) => Array.from({ length: 5 }, () => ({ n: 0, pase: 0, p: 0, k }));
const nuevo = bins("nuevo"), viejo = bins("viejo");
const why = new Map<string, number>();
const brier = { nuevo: 0, viejo: 0, n: 0 };
let shown = 0;
const b = (p: number) => Math.min(4, Math.floor(p / 0.2));
for (let r = 0; r < n; r++) {
  const s = benchRace(id, 501 + r, true, false);
  const pend: { c: number; a: number; lap: number; pn: number; pv: number; o?: any; gap?: number }[] = [];
  const origen = new Map<string, string>();
  s.sonda = (e) => { if (["duelo", "lento", "cede", "orden", "toque"].includes(e.fase)) origen.set(`${e.c}-${e.a}`, e.fase); };
  let lastLeader = s.leaderLap;
  while (!s.finished && s.wall < 4 * 3600) {
    s.step();
    if (s.leaderLap !== lastLeader) {
      lastLeader = s.leaderLap;
      if (s.flag !== "green" || s.leaderLap < 2) { pend.length = 0; continue; }
      // los que tenían pendiente: ¿va delante ahora?
      for (const q of pend.splice(0)) {
        const c = s.carById(q.c), a = s.carById(q.a);
        if (c.loc !== "track" || a.loc !== "track" || c.pitRequest || a.pitRequest || (c.stops !== a.stops)) continue;
        const pase = c.s > a.s;
        if (pase && q.pn < 0.2 && origen.get(`${c.id}-${a.id}`) === "duelo" && shown++ < 12) console.log("   fallo:", JSON.stringify({ gap: q.gap?.toFixed(2), ...Object.fromEntries(Object.entries(q.o ?? {}).map(([k, v]) => [k, typeof v === "number" ? +v.toFixed(2) : v])) }));
        if (pase && q.pn < 0.2) { const k = origen.get(`${c.id}-${a.id}`) ?? "ninguno"; why.set(k, (why.get(k) ?? 0) + 1); }
        origen.delete(`${c.id}-${a.id}`);
        brier.nuevo += (q.pn - (pase ? 1 : 0)) ** 2; brier.viejo += (q.pv - (pase ? 1 : 0)) ** 2; brier.n++;
        for (const [arr, p] of [[nuevo, q.pn], [viejo, q.pv]] as const) { const x = arr[b(p)]; x.n++; x.p += p; if (pase) x.pase++; }
      }
      const ord = s.order().filter((c) => c.loc === "track");
      for (let i = 1; i < ord.length; i++) {
        const c = ord[i], a = ord[i - 1];
        if (s.lapsDone(c) !== s.lapsDone(a) || s.gapBetween(a, c) > 1.2 || c.pitRequest || a.pitRequest) continue;
        const o = s.passOutlook(c, a);
        const pn = o?.p ?? 0;
        s.duelo = false; const pv = s.passOutlook(c, a)?.p ?? 0; s.duelo = true;
        pend.push({ c: c.id, a: a.id, lap: s.leaderLap, pn, pv, o, gap: s.gapBetween(a, c) });
      }
    }
  }
}
for (const arr of [viejo, nuevo]) console.log(id, arr[0].k, arr.map((x, i) => `[${(i * 0.2).toFixed(1)}-${(i * 0.2 + 0.2).toFixed(1)}] n=${x.n} prev=${x.n ? (x.p / x.n).toFixed(2) : "-"} real=${x.n ? (x.pase / x.n).toFixed(2) : "-"}`).join("  "));
console.log(id, "pases con previsión < 0,2, por origen:", JSON.stringify(Object.fromEntries(why)));
console.log(id, process.env.OUT_MODO ?? "hueco", "Brier nuevo", (brier.nuevo / brier.n).toFixed(4), "viejo", (brier.viejo / brier.n).toFixed(4), "n", brier.n);
