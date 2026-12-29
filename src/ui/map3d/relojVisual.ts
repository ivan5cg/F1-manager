// Reloj de lo que se dibuja. Con bandera roja el de la sesión (`t`) se para, pero en pista siguen pasando cosas: el coche
// que la ha provocado aún tiene que llegar al muro. Este sigue corriendo y suma lo que duró cada parón.
interface Sesion { t: number; wall: number; flag: string; redWall: number }

export class RelojVisual {
  private parones: { t: number; desde: number; dura: number }[] = [];

  /** Hay que llamarlo al menos una vez por paso de la simulación. */
  sincroniza(s: Sesion): void {
    if (s.flag !== "red") return;
    let p = this.parones[this.parones.length - 1];
    if (!p || p.desde !== s.redWall) this.parones.push(p = { t: s.t, desde: s.redWall, dura: 0 });
    p.dura = Math.max(p.dura, s.wall - s.redWall);
  }

  /** Hora de dibujo de un suceso de la sesión. El que provocó la bandera roja ocurre antes del parón. */
  de(t: number): number {
    let r = t;
    for (const p of this.parones) if (p.t < t) r += p.dura;
    return r;
  }

  ahora(s: Sesion): number {
    this.sincroniza(s);
    let r = s.t;
    for (const p of this.parones) r += p.dura;
    return r;
  }
}
