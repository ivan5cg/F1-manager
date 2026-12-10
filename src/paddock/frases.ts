// P3 · Lo que dice la gente al pasar a su lado: depende de quién es (rol, si es de tu equipo o de tu rival directo),
// de cómo llega tu equipo (tono de la partida) y del mundial. Puro: sin DOM ni three.
import type { RolPersonaje } from "./personajes";
import type { TonoPartida } from "./partida";

export interface QuienHabla {
  rol: RolPersonaje;
  /** Es de tu equipo. */
  propio: boolean;
  /** Es del rival directo en constructores. */
  rival: boolean;
  /** Nombre del equipo de quien habla (o el tuyo, para los aficionados que te reconocen). */
  equipo?: string;
}

export interface EstadoPartidaFrases {
  tono: TonoPartida;
  tuEquipo: string;
  lider?: string;
  ganador?: string;
  /** Moral media de tus pilotos (0-100). */
  moral?: number;
}

const elegir = <T>(xs: readonly T[], r: () => number): T => xs[Math.floor(r() * xs.length) % xs.length];

/** Frase corta para el bocadillo, o null si esa persona no dice nada. */
export function fraseAlPasar(q: QuienHabla, p: EstadoPartidaFrases, r: () => number): string | null {
  const { tono } = p;
  const buena = tono === "euforia" || tono === "bien";
  const mala = tono === "mal" || tono === "crisis";
  switch (q.rol) {
    case "mecanico":
    case "ingeniero":
      if (q.propio) {
        if (tono === "euforia") return elegir(["¡Qué carrera, jefe!", "Hoy invito yo a los cafés.", "El coche vuela, no lo toquemos.", "¡Así se hace!"], r);
        if (tono === "bien") return elegir(["El podio nos ha dado alas.", "A repetir el fin de semana, jefe.", "Buen ambiente en el garaje."], r);
        if (tono === "crisis") return elegir(["El ambiente está tenso en el garaje...", "Necesitamos un resultado ya.", "Nadie ha dormido mucho esta semana."], r);
        if (tono === "mal") return elegir(["Hay que darle una vuelta a la puesta a punto.", "No nos podemos permitir otro así.", "Hemos revisado todo dos veces."], r);
        return elegir(["Todo listo en el garaje, jefe.", "Los neumáticos ya están en las mantas.", "El coche está a punto."], r);
      }
      if (q.rival) return elegir(["Esta vez no os escapáis.", "Os tenemos vigilados.", "Hoy va a estar apretado."], r);
      return r() < 0.5 ? elegir(["Buenas.", "¿Qué tal, jefe?", "Mucho calor en el garaje hoy."], r) : null;
    case "piloto":
      if (q.propio) {
        const m = p.moral ?? 60;
        if (m >= 70) return elegir(["Tengo muy buenas sensaciones.", "Estoy listo, jefe.", "Hoy podemos hacer algo grande."], r);
        if (m <= 35) return elegir(["No me siento cómodo con el coche.", "Tenemos que hablar, jefe.", "Esto tiene que cambiar."], r);
        return elegir(["Vamos a por ello.", "Con un buen ritmo de carrera, sumamos.", "Lista la reunión de ingenieros."], r);
      }
      if (q.rival) return elegir(["Nos vemos en la primera curva.", "Hoy no me vais a ganar."], r);
      return r() < 0.4 ? elegir(["Hola.", "Suerte hoy."], r) : null;
    case "jefe":
      if (q.rival) return buena ? elegir(["Disfrutadlo mientras dure.", "No os acostumbréis."], r) : elegir(["Se os está escapando el mundial.", "Ya veremos al final del año."], r);
      if (tono === "euforia") return elegir(["Enhorabuena por la victoria.", "Gran trabajo el último GP."], r);
      if (mala) return elegir(["Ya llegarán tiempos mejores.", "Esto es muy largo, no te preocupes."], r);
      return r() < 0.5 ? elegir(["Buenos días.", "¿Todo bien por tu garaje?"], r) : null;
    case "periodista":
      if (tono === "euforia") return elegir(["¿Qué se siente al ganar?", "¿Podéis pelear por el mundial?", "Una pregunta rápida, ¡por favor!"], r);
      if (tono === "crisis") return elegir(["¿Peligra tu puesto?", "¿Hay tensión entre tus pilotos?", "¿Qué falla en el equipo?"], r);
      if (tono === "mal") return elegir(["¿Qué pasó en la última carrera?", "¿Esperáis reaccionar aquí?"], r);
      if (p.lider) return elegir([`¿Alguien puede parar a ${p.lider}?`, "¿Alguna novedad técnica este fin de semana?"], r);
      return "¿Alguna novedad técnica este fin de semana?";
    case "fotografo":
      return buena ? elegir(["¡Una foto, por favor!", "¡Aquí, mira a cámara!"], r) : r() < 0.4 ? "¡Una foto!" : null;
    case "aficionado":
      if (q.propio) return buena ? elegir([`¡Vamos ${p.tuEquipo}!`, "¡Campeones!", "¡Qué carrera la del otro día!"], r) : elegir([`¡Ánimo, ${p.tuEquipo}!`, "¡Seguimos con vosotros!"], r);
      if (p.ganador && r() < 0.5) return `¡Qué carrera hizo ${p.ganador}!`;
      if (p.lider) return elegir([`¡Qué ganas de ver a ${p.lider}!`, `${p.lider} va lanzado este año.`], r);
      return elegir(["¡Qué ambiente!", "¿Me firmas la gorra?"], r);
    case "vip":
      return elegir(["Fantástica hospitalidad este año.", "¿Nos vemos en la terraza?", "Un placer, de verdad."], r);
    case "comisario":
    case "fia":
      return elegir(["Recuerda: velocidad limitada en el paddock.", "Todo en orden por aquí.", "Buenos días."], r);
  }
  return null;
}
