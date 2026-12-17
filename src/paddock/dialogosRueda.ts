// Textos de la rueda de prensa del jueves en panel (PLAN-PADDOCK-GP.md, fase 4).
//
// - La moderadora de la FIA abre y cierra.
// - A cada jefe rival se le pregunta por lo que le sienta contigo (src/sim/ruedaPrensa.ts: el pique entre jefes, tu
//   denuncia, el pique entre pilotos, el liderato, el mundial, sus mejoras o nada en especial) y contesta según su tono
//   (con un dardo a tu equipo, con elogios o sin mojarse).
// - La pregunta cruzada a ti («¿qué le contesta a X?»), con respuestas a medida: LINEAS_RUEDA (la resuelve dialogos.ts).
//
// Huecos de las preguntas y respuestas de los rivales: {jefe} (su jefe), {equipo} (su equipo), {mio} (tu equipo),
// {tu} (tu nombre), {circuito}, {pieza}, {pilotoMio}, {pilotoSuyo}, {puntos}, {lado}.
import type { MotivoPonente, PasoRueda, PonenteRueda, RuedaPrensa, TonoRival } from "../sim/ruedaPrensa";
import type { Linea } from "./dialogosTextos";

const cruz = (t: string, replicar: string, matizar: string, noEntrar: string): Linea => ({
  t,
  o: { cruz_replicar: replicar, cruz_matizar: matizar, cruz_no_entrar: noEntrar },
});

// ------------------------------------------------------------------ 1 · la moderadora

export const MODERADORA = {
  apertura: [
    "Buenas tardes y bienvenidos a la rueda de prensa de jefes de equipo del {gp}. Nos acompañan {ponentes}. Empezamos.",
    "Bienvenidos a {circuito}. En la mesa, {ponentes}. Preguntas desde la sala, por favor, y de una en una.",
    "Comenzamos la rueda de prensa del jueves del {gp} con {ponentes}. Micrófono para la sala.",
  ],
  cierre: [
    "Se nos acaba el tiempo. Gracias a los tres y buen fin de semana a todos.",
    "Lo dejamos aquí. Gracias por venir y nos vemos en pista.",
    "Muchas gracias. Esto ha sido todo; buena suerte el domingo.",
  ],
};

// ------------------------------------------------------------------ 2 · lo que se pregunta a cada rival

export const PREGUNTA_RIVAL: Record<MotivoPonente, string[]> = {
  pique_jefe: [
    "{jefe}, todo el paddock sabe que entre {equipo} y {mio} no hay buena relación. ¿Se puede arreglar?",
    "{jefe}, ¿qué ha pasado entre usted y {tu}? Ya ni se saludan en el paddock.",
  ],
  denuncia: [
    "{jefe}, {mio} llevó vuestro {pieza} ante la FIA. ¿Cómo lo habéis encajado?",
    "{jefe}, después de la denuncia de {mio} por el {pieza}, ¿hay rencor?",
  ],
  pique_rival: [
    "{jefe}, {pilotoSuyo} y {pilotoMio} llevan varias carreras buscándose en pista. ¿Le preocupa?",
    "{jefe}, ¿hablará con {mio} sobre los duelos entre {pilotoSuyo} y {pilotoMio}?",
  ],
  lider: [
    "{jefe}, {equipo} lidera el mundial. ¿Quién os puede parar?",
    "{jefe}, con {puntos} puntos de ventaja sobre {mio}, ¿os sentís favoritos?",
  ],
  mundial: [
    "{jefe}, {equipo} y {mio} estáis separados por {puntos} puntos. ¿Cómo ve esa pelea?",
    "{jefe}, en la tabla tenéis a {mio} muy cerca. ¿Es vuestro rival directo?",
  ],
  mejora: [
    "{jefe}, {equipo} estrena mejoras en {circuito}. ¿Qué esperáis de ellas?",
    "{jefe}, dicen que vuestro paquete nuevo da un buen paso. ¿Os acerca a equipos como {mio}?",
  ],
  vecino: [
    "{jefe}, ¿cómo llega {equipo} a {circuito}?",
    "{jefe}, en ritmo estáis muy cerca de {mio}. ¿Dónde os veis este fin de semana?",
  ],
};

// ------------------------------------------------------------------ 3 · lo que contesta cada rival, según su tono

export const RESPUESTA_RIVAL: Record<MotivoPonente, Record<TonoRival, string[]>> = {
  pique_jefe: {
    provoca: [
      "Arreglar, ¿qué? Nosotros no hemos empezado nada. Pregúntenle a {tu}, que es el que habla tanto.",
      "Cuando alguien juega sucio en los despachos, yo no le doy la mano. Así de sencillo.",
    ],
    elogia: [
      "Las cosas se dicen en caliente. {mio} es un gran equipo y estoy dispuesto a hablar.",
      "Con {tu} tengo diferencias, pero le respeto. Ya nos sentaremos.",
    ],
    esquiva: [
      "Yo me ocupo de mis coches. Lo demás no me quita el sueño.",
      "No voy a entrar en eso aquí.",
    ],
  },
  denuncia: {
    provoca: [
      "Nuestro {pieza} es legal y la FIA lo sabe. Quien denuncia es porque no sabe hacerlo mejor.",
      "Cuando no te llega en el túnel, vas a los comisarios. {mio} lo ha entendido muy bien.",
    ],
    elogia: [
      "{mio} tiene derecho a preguntar. Hemos aclarado lo del {pieza} y seguimos adelante.",
      "No hay rencor con {mio}. La FIA está para eso, y nosotros cumplimos.",
    ],
    esquiva: [
      "Lo del {pieza} ya está cerrado. Siguiente pregunta.",
      "Eso es asunto de la FIA, no mío.",
    ],
  },
  pique_rival: {
    provoca: [
      "{pilotoSuyo} no se aparta por nadie, y menos por {pilotoMio}. Que se vaya acostumbrando.",
      "Si {pilotoMio} no sabe defenderse limpio, que lo diga su jefe, no el mío.",
    ],
    elogia: [
      "{pilotoSuyo} y {pilotoMio} son dos pilotos muy buenos peleando duro. Es lo que quiere ver la gente.",
      "Respeto mucho a {pilotoMio}. Mientras sea limpio, que sigan.",
    ],
    esquiva: [
      "Que lo resuelvan en pista. No es asunto de los jefes.",
      "No he hablado de eso con {pilotoSuyo}. Ya veremos el domingo.",
    ],
  },
  lider: {
    provoca: [
      "¿Parar? Los que vienen detrás, como {mio}, tendrán que hacer mucho más de lo que hacen.",
      "Nadie. Y menos los que se pasan el día quejándose en la prensa.",
    ],
    elogia: [
      "Nadie es favorito. {mio} está trabajando muy bien y en cualquier momento da el salto.",
      "Queda mucho campeonato. Equipos como {mio} pueden ganar cualquier domingo.",
    ],
    esquiva: [
      "Nosotros vamos carrera a carrera. La tabla la miro en diciembre.",
      "Sin comentarios sobre favoritos. Hay que correr.",
    ],
  },
  mundial: {
    provoca: [
      "Es una pelea, sí, pero el que está {lado} está {lado} por algo. Ya veremos si {mio} aguanta el ritmo de desarrollo.",
      "{mio} hace mucho ruido para lo que suma. Nos vemos en la tabla.",
    ],
    elogia: [
      "Es una pelea preciosa. {mio} lo está haciendo muy bien y nos obliga a mejorar.",
      "Tener a {mio} tan cerca nos motiva. Que gane el mejor.",
    ],
    esquiva: [
      "No miro a nadie más que a nosotros.",
      "La tabla es lo que es. Hay que seguir sumando.",
    ],
  },
  mejora: {
    provoca: [
      "Esperamos dejar atrás a unos cuantos. A {mio}, por ejemplo.",
      "Funciona, y lo sabe todo el paddock. Algunos ya andan sacando fotos.",
    ],
    elogia: [
      "Es un buen paso, pero los demás también mejoran. {mio} trae cosas interesantes.",
      "Estamos contentos, aunque nadie se queda quieto en esta categoría; {mio}, tampoco.",
    ],
    esquiva: [
      "Lo veremos en pista. No adelanto números.",
      "Es una evolución más. Ni más ni menos.",
    ],
  },
  vecino: {
    provoca: [
      "Llegamos bien, mejor que algunos que se sientan en esta mesa.",
      "Con ganas de pasar a {mio} el domingo. No lo voy a esconder.",
    ],
    elogia: [
      "Bien, con trabajo por delante. {mio} va a ser un rival duro aquí.",
      "Con respeto por todos. Hay mucha igualdad con equipos como {mio}.",
    ],
    esquiva: [
      "Llegamos. Lo demás, el domingo.",
      "Como siempre: a hacer nuestro trabajo.",
    ],
  },
};

// ------------------------------------------------------------------ 4 · la pregunta cruzada (a ti)

export const LINEAS_RUEDA: Record<string, Linea[]> = {
  jueves_cruzada_provoca: [
    cruz(
      "Lo que ha dicho {jefe} va a ser titular mañana. ¿Le deja la última palabra?",
      "«Ni hablar. La última palabra la tendrá el cronómetro, y no le va a gustar.»",
      "«Se la dejo encantado. Yo prefiero hablar el domingo.»",
      "«Que titulen lo que quieran.»",
    ),
    cruz(
      "{jefe} acaba de lanzar un dardo a {mio}. ¿Hay guerra entre vosotros?",
      "«Si él quiere guerra, la va a tener. Pero en pista.»",
      "«Guerra no. Competencia, y mucha.»",
      "«Eso pregúnteselo a él.»",
    ),
    cruz(
      "Acaba de oír a {jefe}. ¿Qué le contesta?",
      "«Que se preocupe de su coche. Del mío ya me encargo yo, y el domingo hablaremos en pista.»",
      "«Respeto a {jefe}. Cada uno ve las cosas a su manera; nosotros, a lo nuestro.»",
      "«No voy a entrar en ese juego.»",
    ),
    cruz(
      "{jefe} no se ha cortado con {mio}. ¿Le ha molestado?",
      "«Molestar, no. Me ha hecho gracia. Cuando uno habla tanto, suele ser por miedo.»",
      "«Son cosas que se dicen en una rueda de prensa. Nos llevamos bien fuera de aquí.»",
      "«Paso de contestar a eso.»",
    ),
    cruz(
      "Ese dardo de {jefe} iba por usted. ¿Quiere responder?",
      "«Sí: que mire su clasificación antes de hablar de la nuestra.»",
      "«No hace falta. Seguro que en privado lo vemos de otra forma.»",
      "«Hoy no. Siguiente pregunta.»",
    ),
  ],
  jueves_cruzada_elogia: [
    cruz(
      "Muy buenas palabras de {jefe} hacia {mio}. ¿Hay buena sintonía entre vosotros?",
      "«Buena sintonía fuera; dentro de la pista, ninguna.»",
      "«Mucha. Nos respetamos y eso es bueno para el deporte.»",
      "«La normal.»",
    ),
    cruz(
      "{jefe} os ve como un gran rival. ¿Le preocupa más {equipo} o el resto?",
      "«Me preocupa que nos ganen, y no va a pasar.»",
      "«{equipo} es uno de los mejores. Les tenemos mucho respeto.»",
      "«No me preocupa nadie en concreto.»",
    ),
    cruz(
      "{jefe} ha tenido palabras amables para {mio}. ¿Le devuelve el cumplido?",
      "«Gracias, pero los elogios no dan puntos. El domingo no habrá regalos.»",
      "«Encantado. {jefe} y su equipo están haciendo un gran trabajo.»",
      "«Se agradece, sin más.»",
    ),
    cruz(
      "{jefe} habla muy bien de {mio}. ¿Le preocupa que os vean como rivales?",
      "«Nos ven como rivales porque lo somos. Y el domingo lo va a notar.»",
      "«Al contrario. Viniendo de alguien como {jefe}, es un halago.»",
      "«Ya se verá.»",
    ),
  ],
  jueves_cruzada_esquiva: [
    cruz(
      "{jefe} se ha ido por las ramas. ¿Usted también va a esconder las cartas?",
      "«Yo no escondo nada: venimos a ganar.»",
      "«Cada uno juega sus cartas. Las nuestras se verán en pista.»",
      "«Sí, también.»",
    ),
    cruz(
      "{jefe} dice que solo mira a su equipo. ¿Y usted a quién mira?",
      "«A {equipo}, y sabe por qué.»",
      "«A todos, con respeto. Aquí nadie regala nada.»",
      "«A mi garaje.»",
    ),
    cruz(
      "{jefe} no ha querido mojarse. ¿Se moja usted?",
      "«Yo sí: venimos a ganarles. A ellos y a todos.»",
      "«Entiendo a {jefe}. Es pronto para decir nada.»",
      "«Tampoco. Hoy toca escuchar.»",
    ),
    cruz(
      "Ni una palabra de {jefe} sobre la pelea entre vosotros. ¿Hay pacto de silencio?",
      "«Ningún pacto. Si él no quiere hablar, ya hablo yo: vamos a por ellos.»",
      "«Simplemente nos respetamos. No hace falta más.»",
      "«Será que no hay nada que contar.»",
    ),
  ],
};

// ------------------------------------------------------------------ 5 · el guion en líneas

export interface LineaRueda {
  /** Quién habla: «mod», «tu», «r:<equipo>» o «per:<periodista>». */
  quien: string;
  texto: string;
}

const pon = (t: string, d: Record<string, string | number | undefined>) =>
  t.replace(/\{(\w+)\}/g, (m, k: string) => (d[k] !== undefined && d[k] !== "" ? String(d[k]) : m));

export interface ContextoRueda {
  /** Tu equipo y tu nombre. */
  mio: string;
  tu: string;
  /** El gran premio («Gran Premio de Italia») y el nombre corto del circuito («Monza»). */
  gp: string;
  circuito: string;
}

const elegir = <T>(xs: T[], v: number): T => xs[((v % xs.length) + xs.length) % xs.length];

/** Las líneas de la moderadora (apertura o cierre). */
export function lineaModeradora(r: RuedaPrensa, momento: "apertura" | "cierre", ctx: ContextoRueda, v: number): LineaRueda {
  const nombres = [r.ponentes[0] && `${r.ponentes[0].jefe} (${r.ponentes[0].equipo})`, `${ctx.tu} (${ctx.mio})`, r.ponentes[1] && `${r.ponentes[1].jefe} (${r.ponentes[1].equipo})`].filter(Boolean) as string[];
  const ponentes = nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}` : nombres[0];
  return { quien: "mod", texto: pon(elegir(MODERADORA[momento], v), { gp: ctx.gp, circuito: ctx.circuito, ponentes }) };
}

/** La pregunta a un rival y su respuesta. */
export function lineasRival(paso: Extract<PasoRueda, { tipo: "rival" }>, p: PonenteRueda, ctx: ContextoRueda): LineaRueda[] {
  const d = { ...p.datos, jefe: p.jefe.split(" ").slice(1).join(" ") || p.jefe, equipo: p.equipo, mio: ctx.mio, tu: ctx.tu, circuito: ctx.circuito, puntos: p.datos.puntos !== undefined ? `${p.datos.puntos}` : undefined } as Record<string, string | number | undefined>;
  const nombreJefe = { ...d, jefe: p.jefe };
  return [
    { quien: `per:${paso.periodista}`, texto: pon(elegir(PREGUNTA_RIVAL[p.motivo], paso.variante), nombreJefe) },
    { quien: `r:${p.equipoId}`, texto: pon(elegir(RESPUESTA_RIVAL[p.motivo][p.tono], paso.variante >> 2), d) },
  ];
}
