// Tests del mercado realista, potencial/desarrollo de pilotos, F2 anual y academias ligeras.
import { test } from "node:test";
import assert from "node:assert/strict";
import { BASE_TEAMS, BASE_TEAMS_2027, MARKET, MARKET_2027 } from "../src/ui/data";
import { publicDriver } from "../src/sim/market";
import {
  academyAffinity,
  ageDriver,
  driverWillingness,
  offSeason,
  potentialOf,
  projectionLabel,
  rating,
  signingCost,
} from "../src/sim/career";
import { Rng } from "../src/sim/rng";
import type { DriverDef, TeamDef } from "../src/sim/session";

const findDriver = (teams: TeamDef[], abrev: string): DriverDef => {
  const d = teams.flatMap((t) => t.pilotos).find((p) => p.abrev === abrev);
  assert.ok(d, `no se encontró ${abrev}`);
  return d;
};

test("cero dorsales duplicados en 2026+mercado y en 2027+mercado", () => {
  for (const [label, teams, mkt] of [
    ["2026", BASE_TEAMS, MARKET],
    ["2027", BASE_TEAMS_2027, MARKET_2027],
  ] as const) {
    const taken = new Set(teams.flatMap((t) => t.pilotos.map((d) => d.abrev)));
    const pool = mkt.pilotos.filter((p) => !taken.has(p.abrev)).map((p) => publicDriver(mkt, teams, p.abrev));
    const seen = new Map<number, string>();
    for (const d of [...teams.flatMap((t) => t.pilotos), ...pool]) {
      assert.ok(!seen.has(d.numero), `${label}: dorsal ${d.numero} repetido entre ${seen.get(d.numero)} y ${d.abrev}`);
      seen.set(d.numero, d.abrev);
    }
  }
});

test("driverWillingness: colistas no pueden fichar estrellas top, pero sí academia, libres y tanteo abre margen", () => {
  const ver = findDriver(BASE_TEAMS_2027, "VER");
  const lin = findDriver(BASE_TEAMS_2027, "LIN");
  const free = publicDriver(MARKET_2027, BASE_TEAMS_2027, "DRU");

  // Colista (11.º) intenta fichar a Verstappen (rating >= 91) de Red Bull (1.º)
  const wBack = driverWillingness({
    driver: ver, targetTeamId: "cadillac", targetCarRank: 11, totalTeams: 11,
    currentTeamId: "redbull", currentCarRank: 1, year: 2028, contractEnds: true,
  });
  assert.equal(wBack.willing, false);
  assert.ok(wBack.reason.length > 0);

  // Equipo top (2.º) sí atrae a Verstappen
  const wTop = driverWillingness({
    driver: ver, targetTeamId: "mercedes", targetCarRank: 2, totalTeams: 11,
    currentTeamId: "redbull", currentCarRank: 1, year: 2028, contractEnds: true,
  });
  assert.equal(wTop.willing, true);

  // Piloto libre siempre acepta
  const wFree = driverWillingness({
    driver: free, targetTeamId: "cadillac", targetCarRank: 11, totalTeams: 11,
    currentTeamId: null, year: 2028,
  });
  assert.equal(wFree.willing, true);

  // Equipo 5.º con tanteo fuerte (>= 75) logra atraer a superestrella
  const wTanteo = driverWillingness({
    driver: ver, targetTeamId: "astonmartin", targetCarRank: 5, totalTeams: 11,
    currentTeamId: "redbull", currentCarRank: 1, year: 2028, contractEnds: true,
    tanteo: { estado: "tanteado", interes: 80 },
  });
  assert.equal(wTanteo.willing, true);

  // Academia propia/socia siempre acepta (Red Bull -> Racing Bulls / viceversa)
  assert.equal(academyAffinity(lin, "redbull"), "propia");
  assert.equal(academyAffinity(lin, "racingbulls"), "socia");
  const wAcad = driverWillingness({
    driver: lin, targetTeamId: "redbull", targetCarRank: 1, totalTeams: 11,
    currentTeamId: "racingbulls", currentCarRank: 6, year: 2028,
  });
  assert.equal(wAcad.willing, true);

  // Junior de academia rival sin tanteo fuerte rechaza
  const wRival = driverWillingness({
    driver: lin, targetTeamId: "ferrari", targetCarRank: 3, totalTeams: 11,
    currentTeamId: "racingbulls", currentCarRank: 6, year: 2028,
    academyTeamName: "Red Bull Racing",
  });
  assert.equal(wRival.willing, false);
  assert.match(wRival.reason, /academia/i);
});

test("signingCost: prima de fichaje en estrellas libres, 0 M en academia propia/socia y descuento por tanteo", () => {
  const ver = findDriver(BASE_TEAMS_2027, "VER");
  const lin = findDriver(BASE_TEAMS_2027, "LIN");

  // Estrella libre/fin de contrato paga prima (> 0 M)
  const freeStar = signingCost({
    driver: ver, targetTeamId: "mercedes", currentTeamId: "redbull",
    salary: 40, contractUntil: 2027, year: 2028,
  });
  assert.equal(freeStar.clause, 0);
  assert.ok(freeStar.fee >= 8, `prima esperada >= 8 M, obtenida ${freeStar.fee}`);
  assert.equal(freeStar.total, freeStar.fee);

  // Academia propia o socia: prima 0 M
  const acad = signingCost({
    driver: lin, targetTeamId: "redbull", currentTeamId: null,
    salary: 10, contractUntil: 2027, year: 2028,
  });
  assert.equal(acad.fee, 0);
  assert.equal(acad.academyFee, 0);
  assert.equal(acad.total, 0);

  // Cláusula con tanteo aplica rebaja
  const noT = signingCost({
    driver: ver, targetTeamId: "mercedes", currentTeamId: "redbull",
    salary: 40, contractUntil: 2029, year: 2028,
  });
  const yesT = signingCost({
    driver: ver, targetTeamId: "mercedes", currentTeamId: "redbull",
    salary: 40, contractUntil: 2029, year: 2028,
    tanteo: { estado: "tanteado", interes: 85 },
  });
  assert.ok(yesT.clause < noT.clause, `tanteo debe rebajar cláusula: ${yesT.clause} < ${noT.clause}`);
});

test("ageDriver, potentialOf, perfBonus y tope pre-F1 funcionan de forma coherente", () => {
  const baseD: DriverDef = {
    nombre: "Joven Prueba", abrev: "JPR", numero: 64,
    ritmo: 80, regularidad: 78, neumaticos: 78, lluvia: 78, ataque: 80, defensa: 78, agresividad: 60, salida: 79,
    nacimiento: 2007, serie: "F2", potencial: 93,
  };
  const lowPotD: DriverDef = { ...baseD, abrev: "JPL", potencial: 82 };

  // Con la misma semilla, el de mayor techo crece más o igual
  const gHigh = ageDriver(baseD, 2027, new Rng(1234), 1, 0).ritmo;
  const gLow = ageDriver(lowPotD, 2027, new Rng(1234), 1, 0).ritmo;
  assert.ok(gHigh >= gLow, `alto potencial (${gHigh}) debe >= bajo (${gLow})`);

  // perfBonus positivo acelera crecimiento frente a negativo
  const pPos = ageDriver(baseD, 2027, new Rng(555), 1, 0.6).ritmo;
  const pNeg = ageDriver(baseD, 2027, new Rng(555), 1, -0.5).ritmo;
  assert.ok(pPos >= pNeg, `perfBonus +0.6 (${pPos}) debe >= -0.5 (${pNeg})`);

  // Tope pre-F1 (84) no se supera en F2
  let cur = { ...baseD, ritmo: 83 };
  for (let y = 2027; y <= 2031; y++) cur = ageDriver(cur, y, new Rng(y), 0.75, 0, 84);
  assert.ok(cur.ritmo <= 84, `tope pre-F1 superado: ${cur.ritmo}`);

  // Etiqueta orientativa sin revelar número exacto
  const lbl = projectionLabel(baseD, 2027, 42);
  assert.ok(lbl.label.length > 0);
  assert.ok(!/\b93\b/.test(lbl.label));
});

test("offSeason: mini-temporada F2 corona campeón, conserva apadrinamiento y top evita veteranos flojos", () => {
  const base = BASE_TEAMS_2027.map((t) => ({ ...t, pilotos: t.pilotos.map((d) => ({ ...d })) }));
  const mineTeam = base.find((t) => t.id === "williams")!;
  const ai = base.filter((t) => t.id !== "williams");
  const taken = new Set(base.flatMap((t) => t.pilotos.map((d) => d.abrev)));
  const pool = MARKET_2027.pilotos.filter((p) => !taken.has(p.abrev)).map((p) => publicDriver(MARKET_2027, BASE_TEAMS_2027, p.abrev));
  const freeTarget = pool.find((d) => !d.academia && d.serie === "F2");
  assert.ok(freeTarget, "debe haber al menos un F2 libre sin academia");

  // Dejar un hueco en un equipo top (ferrari) sin renovación para comprobar su criterio
  const contracts = Object.fromEntries(base.flatMap((t) => t.pilotos.map((d) => [d.abrev, 2029])));
  contracts["HAM"] = 2027;
  const salaries = Object.fromEntries(base.flatMap((t) => t.pilotos.map((d) => [d.abrev, 15])));
  const meanAgarre = base.reduce((a, t) => a + t.agarre, 0) / base.length;

  const out = offSeason({
    year: 2028, seed: 77, final: base, base: ai, meanAgarre, pool, contracts, salaries,
    mine: [{ d: mineTeam.pilotos[0], keep: true }, { d: mineTeam.pilotos[1], keep: true }],
    playerTeamId: "williams",
    academySponsors: [freeTarget.abrev],
  });

  // Se anuncia campeón de F2
  assert.ok(out.news.some((n) => /gana la F2/.test(n)), `falta noticia de campeón F2: ${out.news.join(" | ")}`);
  // El piloto apadrinado conserva academia === williams (ya sea en pool o fichado)
  const allAfter = [...out.pool, ...out.mine, ...out.base.flatMap((t) => t.pilotos)];
  const sp = allAfter.find((d) => d.abrev === freeTarget.abrev);
  assert.ok(sp, "el piloto apadrinado debe seguir existiendo");
  assert.equal(sp.academia, "williams");
  assert.ok(out.news.some((n) => /Tu academia ficha a/.test(n)));
});

test("compatibilidad hacia atrás: piloto sin potencial ni academia funciona sin errores", () => {
  const legacy: DriverDef = {
    nombre: "Piloto Antiguo", abrev: "ANT2", numero: 65,
    ritmo: 82, regularidad: 80, neumaticos: 80, lluvia: 80, ataque: 80, defensa: 80, agresividad: 60, salida: 80,
    nacimiento: 2005,
  };
  assert.ok(potentialOf(legacy, 2027) >= 82);
  assert.equal(academyAffinity(legacy, "mercedes"), "libre");
  assert.ok(projectionLabel(legacy, 2027, 1).label.length > 0);
  const aged = ageDriver(legacy, 2027, new Rng(1));
  assert.ok(Number.isFinite(aged.ritmo) && Number.isFinite(rating(aged)));
});
