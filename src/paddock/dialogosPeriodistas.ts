// Voz propia de los periodistas habituales del paddock (Bloque 5): la rueda de prensa del jueves y los
// corrillos de después de cada sesión. Cada uno pregunta con su estilo real y guiños de paddock.
//
// Reglas: nada de nombres de equipo fijos; {piloto} es TU piloto y {companero} tu segundo piloto.
import { duelo, exp, type Linea } from "./dialogosTextos";

export interface VozPeriodista {
  /** Jueves: expectativas del fin de semana. */
  expectativas: Linea[];
  /** Jueves: pulso entre tus dos pilotos. */
  duelo: Linea[];
  /** Cómo replica a un titular, una respuesta templada o un «sin comentarios». */
  r: Record<"per_titular" | "per_templado" | "per_sin_comentarios", string>;
}

/** Tema de encuentro → campo de la voz del periodista. */
export const TEMA_VOZ_PERIODISTA: Record<string, keyof Omit<VozPeriodista, "r">> = {
  jueves_expectativas: "expectativas",
  jueves_duelo_interno: "duelo",
};

/** Las respuestas del jueves se replican con la misma voz que las del corrillo, según su tono. */
export const ALIAS_REPLICA_PERIODISTA: Record<string, string> = {
  jueves_exp_ambicioso: "per_titular",
  jueves_duelo_respaldo: "per_titular",
  jueves_exp_prudente: "per_templado",
  jueves_duelo_igualdad: "per_templado",
  jueves_duelo_pista: "per_templado",
  jueves_exp_esquivo: "per_sin_comentarios",
  // fase 4: la pregunta cruzada de la rueda en panel
  cruz_replicar: "per_titular",
  cruz_matizar: "per_templado",
  cruz_no_entrar: "per_sin_comentarios",
};

export const VOCES_PERIODISTAS: Record<string, VozPeriodista> = {
  "Antonio Lobato": {
    expectativas: [exp(
      "¡Si parpadean se lo pierden! Arrancamos en {circuito} y la afición quiere magia: ¿venís a por todas desde el viernes o vais a esconder cartas como siempre?",
      "«Venimos a dar espectáculo del bueno. Prepara la garganta porque el domingo vamos a pelear arriba.»",
      "«Venimos a trabajar limpio desde el viernes y ver hasta dónde da el coche en tanda larga.»",
      "«No cuento el guion antes de apagar el semáforo. Conéctate el domingo y lo ves.»",
    )],
    duelo: [duelo(
      "¡Aquí hay morbo del bueno! Con {piloto} y {companero} compartiendo garaje, ¿hay libertad total rueda con rueda o vais a sacar la radio de órdenes?",
      "«Libertad absoluta en pista. Si se adelantan limpio, te dejamos narrarlo sin intervenir.»",
      "«Hay que sumar como equipo y {piloto} lleva la batuta cuando se juegan los puntos gordos.»",
      "«Que mande el cronómetro. El que frene más tarde el domingo se lleva la preferencia.»",
    )],
    r: {
      per_titular: "¡Brutal! Con esa frase abrimos el previo del domingo.",
      per_templado: "Muy correcto, muy institucional… me faltó un pelín de picante, pero compro.",
      per_sin_comentarios: "Qué esquivo eres cuando quieres. Ya lo sacaré yo en directo.",
    },
  },
  "Albert Fábrega": {
    expectativas: [exp(
      "He estado señalando vuestro fondo plano nuevo en el pit lane y los canales del difusor son distintos. ¿Eso vale tres décimas reales o es solo maquillaje para la foto?",
      "«Vale rendimiento real y venimos a demostrarlo peleando delante desde hoy.»",
      "«Es un paso lógico del desarrollo, aunque primero hay que correlacionarlo con el túnel.»",
      "«Te dejo seguir haciendo fotos con el dedo, pero los números se quedan dentro del box.»",
    )],
    duelo: [duelo(
      "Comparando las trazadas de {piloto} y {companero} en telemetría, uno carga más ala y el otro descarga para correr en recta. ¿Quién lleva la configuración buena?",
      "«Llevan exactamente las mismas piezas disponibles y cada uno ajusta según su estilo.»",
      "«El enfoque de {piloto} marca la referencia del equipo este fin de semana.»",
      "«Para eso están los libres: el viernes probamos los dos caminos y el sábado elegimos.»",
    )],
    r: {
      per_titular: "Apuntado. Ahora voy a comprobarlo con la cámara térmica en el pit lane.",
      per_templado: "Cuadra con los datos de telemetría. Análisis impecable.",
      per_sin_comentarios: "Muy hermético. Tendré que fijarme en los tornillos del alerón.",
    },
  },
  "Carlos Miquel": {
    expectativas: [exp(
      "Aquí en la plaza se habla mucho de vuestro techo presupuestario y de las promesas de invierno. ¿Este fin de semana toca golpe en la mesa o excusas?",
      "«Golpe en la mesa. Venimos a pelear por todo y sin esconder la ambición.»",
      "«Toca sumar con cabeza, aprovechar errores ajenos y consolidar el proyecto.»",
      "«Los golpes en la mesa se dan el domingo por la tarde, no el jueves ante un micro.»",
    )],
    duelo: [duelo(
      "Mis fuentes dentro del garaje dicen que entre el lado de {piloto} y el de {companero} no se pasan ni la sal en el comedor. ¿Hay incendio interno?",
      "«Cero incendios. Dos ganadores con el mismo coche y respeto total fuera de la pista.»",
      "«No hay incendio porque está clarísimo que el equipo gira en torno a {piloto}.»",
      "«En mi comedor se come muy bien; la batalla que importa es la de los cronos.»",
    )],
    r: {
      per_titular: "Titular de primera página. Mañana abre el periódico con tu foto.",
      per_templado: "Demasiado diplomático para mi gusto, pero lo recojo igual.",
      per_sin_comentarios: "Cuanto más callas, más me confirmas que ahí hay historia.",
    },
  },
  "Pedro de la Rosa": {
    expectativas: [exp(
      "Cuando llegas a {circuito} y ves los bordillos nuevos, sabes rápido si tu coche los va a digerir bien o te vas a dejar los empastes. ¿Cómo pinta desde dentro?",
      "«Pinta estupendo. El coche se siente firme y venimos a atacar desde la primera tanda.»",
      "«Tiene buena base, pero hasta que no rodemos con carga de gasolina no lo sabemos.»",
      "«Prefiero esperar a la primera tanda antes de vender humo desde la silla.»",
    )],
    duelo: [duelo(
      "Como ex piloto te digo que el peor rival siempre duerme en el box de al lado. ¿Cómo gestionas que {piloto} y {companero} no se arranquen las pegatinas?",
      "«Con reglas claras desde la reunión de la mañana: pelear duro pero dejar espacio.»",
      "«Aquí {piloto} marca la referencia y el equipo trabaja para maximizar sus opciones.»",
      "«Que hablen las vueltas del sábado; la parrilla siempre ordena la jerarquía sola.»",
    )],
    r: {
      per_titular: "Me encanta esa ambición. Así se corre en Fórmula 1.",
      per_templado: "Muy sensato. Se nota que piensas en la carrera larga.",
      per_sin_comentarios: "Te entiendo, yo en mis tiempos tampoco soltaba ni una pista.",
    },
  },
  "Marc Gené": {
    expectativas: [exp(
      "Viéndoos bajar la rampa del pit lane parece que habéis traído un paquete bastante agresivo para {circuito}. ¿Buscáis ritmo puro o estabilidad en tanda?",
      "«Ritmo puro. Queremos dar un golpe de autoridad desde el primer libre.»",
      "«Buscamos equilibrio, porque aquí la degradación trasera suele dar sustos el domingo.»",
      "«Eso lo sabremos cuando veamos los tiempos del viernes por la tarde.»",
    )],
    duelo: [duelo(
      "Cuando trabajas como probador ves enseguida qué piloto pide más tren delantero. ¿Están pidiendo lo mismo {piloto} y {companero} o van por caminos opuestos?",
      "«Tienen estilos distintos pero el coche es idéntico para ambos y funcionan en armonía.»",
      "«El desarrollo va guiado por {piloto}, que es quien mejor traduce la ventana del coche.»",
      "«Cada uno busca su comodidad en la puesta a punto y luego la pista decide.»",
    )],
    r: {
      per_titular: "Qué confianza transmites. Ojalá se vea reflejado en el crono.",
      per_templado: "Muy equilibrado, como una buena vuelta limpia sin bloqueos.",
      per_sin_comentarios: "Discreción total. Muy de garaje clásico.",
    },
  },
  "Ted Kravitz": {
    expectativas: [exp(
      "Acabo de pasar por detrás de vuestros camiones con la libreta en la mano y vi a vuestro director técnico sonriendo demasiado. ¿Qué truco legal escondéis esta semana?",
      "«Nada ilegal y mucha velocidad. Apúntalo en tu cuaderno porque mañana va a dar juego.»",
      "«Sonríe porque por fin hemos dormido seis horas seguidas. Todo trabajo normal.»",
      "«Cierra el cuaderno, Ted, que si miras demasiado acabas dentro de nuestro box.»",
    )],
    duelo: [duelo(
      "En mi paseo nocturno por el pit lane noté más mecánicos alrededor del coche de {piloto} que en el lado de {companero}. ¿Casualidad o favoritismo?",
      "«Pura casualidad de horario. En este equipo los dos lados reciben trato idéntico.»",
      "«Es normal que {piloto} tenga prioridad cuando se juega tanto en pista.»",
      "«Igual estaban buscando una llave inglesa caída, Ted. No hagas película.»",
    )],
    r: {
      per_titular: "¡Oro puro para el cuaderno! Esto sale esta noche en el programa.",
      per_templado: "Muy diplomático… tendré que buscar el salseo en el garaje de al lado.",
      per_sin_comentarios: "Lo apunto igualmente: «el jefe sonríe y esquiva la pregunta».",
    },
  },
};
