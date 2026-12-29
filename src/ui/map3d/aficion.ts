type Inscrito = { player?: boolean; d: { nombre: string; numero: number }; team: { id: string; nombre: string; color: string } };

/** Primero la escudería del jugador. Cada pareja de pancartas representa un equipo distinto. */
export function pancartas(coches: Inscrito[], plazas: number) {
  const vistos = new Set<string>(), telas: { texto: string; color: string; piloto: boolean }[] = [];
  for (const { d, team } of [...coches].sort((a, b) => Number(!!b.player) - Number(!!a.player))) {
    if (vistos.has(team.id)) continue;
    vistos.add(team.id);
    telas.push({ texto: d.nombre.trim().split(/\s+/).pop()!.toUpperCase() + " " + d.numero, color: team.color, piloto: true },
      { texto: team.nombre.toUpperCase(), color: team.color, piloto: false });
  }
  return telas.slice(0, Math.max(0, plazas));
}

/** Busca una zona de asientos que no corte la escalera de 1,3 m del sombreador. */
export function centroTela(semiancho: number, u: number, sector: number, ancho: number) {
  for (const x of [0, -semiancho / 2, semiancho / 2, -semiancho + ancho / 2, semiancho - ancho / 2]) {
    const inicio = ((u + x + sector * 3.1 - ancho / 2) % 14 + 14) % 14;
    if (Math.abs(x) + ancho / 2 <= semiancho && inicio >= 1.3 && inicio + ancho <= 14) return x;
  }
  return null;
}
