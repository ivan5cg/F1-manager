// Voz propia de los periodistas habituales del paddock (Bloque 5): la rueda de prensa del jueves y los
// corrillos de después de cada sesión. Cada uno pregunta a su manera y tú le contestas a lo que pregunta.
//
// Antonio Lobato, Albert Fábrega y Carlos Miquel son caricaturas de juego de tres rostros habituales del
// paddock español: el narrador apasionado, el analista de datos y el reportero de fuentes. No son citas ni
// pretenden atribuirles opiniones reales; si hay que retocar o quitar a alguien, basta con editar este
// fichero y la lista PERIODISTAS de src/sim/encuentros.ts.
//
// Reglas como en dialogosPilotos.ts: nada de nombres de equipo fijos. Aquí {piloto} es TU piloto y no hay
// {equipo} (el periodista no tiene equipo).
import { duelo, exp, per, riv, type Linea } from "./dialogosTextos";

export interface VozPeriodista {
  /** Jueves: expectativas del fin de semana. */
  expectativas: Linea[];
  /** Jueves: pulso entre tus dos pilotos. */
  duelo: Linea[];
  /** Jueves: rivales. */
  rivales: Linea[];
  /** Después de la carrera. */
  postCarrera: Linea[];
  /** Antes o después de la clasificación. */
  clasi: Linea[];
  /** Rumores de mercado. */
  rumor: Linea[];
  /** Cómo replica a un titular, una respuesta templada o un «sin comentarios». */
  r: Record<"per_titular" | "per_templado" | "per_sin_comentarios", string>;
}

/** Tema de encuentro → campo de la voz del periodista. */
export const TEMA_VOZ_PERIODISTA: Record<string, keyof Omit<VozPeriodista, "r">> = {
  jueves_expectativas: "expectativas",
  jueves_duelo_interno: "duelo",
  jueves_rivales: "rivales",
  prensa_post_carrera: "postCarrera",
  prensa_clasi: "clasi",
  prensa_rumor: "rumor",
};

/** Las respuestas del jueves se replican con la misma voz que las del corrillo, según su tono. */
export const ALIAS_REPLICA_PERIODISTA: Record<string, string> = {
  jueves_exp_ambicioso: "per_titular",
  jueves_riv_picante: "per_titular",
  jueves_duelo_respaldo: "per_titular",
  jueves_exp_prudente: "per_templado",
  jueves_riv_respeto: "per_templado",
  jueves_duelo_igualdad: "per_templado",
  jueves_duelo_pista: "per_templado",
  jueves_exp_esquivo: "per_sin_comentarios",
};

export const VOCES_PERIODISTAS: Record<string, VozPeriodista> = {
  "Antonio Lobato": {
    expectativas: [exp(
      "Vamos a ser claros, que esto va de carreras: ¿venís a darnos un domingo para el recuerdo o a hacernos bostezar?",
      "«Un domingo para el recuerdo. Ten el micrófono a punto, que vas a gritar.»",
      "«Un domingo bueno, sin prometer más que trabajo. Los recuerdos los hace la pista.»",
      "«Si te cuento el final, ¿quién ve la carrera? Ponte cómodo.»",
    )],
    duelo: [duelo(
      "Lo que más me gusta de una parrilla es un duelo entre compañeros. ¿Os vais a dejar pelear de verdad o hay correa corta?",
      "«Sin correa. Los dos corren, los dos pelean y gana el mejor. Que disfrute el espectador.»",
      "«Pelea sí, pero con jerarquía: {piloto} manda y lo demás es espectáculo secundario.»",
      "«Que se peleen limpio y lo narras tú. Mejor que cualquier orden por radio.»",
    )],
    rivales: [riv(
      "Dime un rival con el que os apetezca pelear rueda con rueda, de esos que dan ganas de subir el volumen.",
      "«Con el primero que se me ponga delante. Y si es el favorito, mejor: más ruido.»",
      "«Con cualquiera que sea limpio. Lo bonito es el respeto en pista.»",
    )],
    postCarrera: [per(
      "¡Qué carrera! Hoy ha habido de todo y vosotros habéis estado en medio. ¿Cómo la has vivido desde el muro?",
      "«Con el corazón en la garganta y el pie en el acelerador. Vamos a dar mucho que narrar.»",
      "«Intensa, como suelen ser. Hemos hecho lo que tocaba y ahora a repasarla con calma.»",
      "«Mañana la veo repetida. Hoy déjame respirar.»",
    )],
    clasi: [per(
      "Mañana se enciende la tele con una parrilla de las que hacen afición. ¿Qué le dices al aficionado que madruga por vosotros?",
      "«Que se traiga café y emociones. Mañana habrá espectáculo.»",
      "«Que confíe: hemos trabajado bien y tenemos opciones.»",
      "«Que vea la carrera. Yo no cuento el final.»",
    )],
    rumor: [per(
      "Lo del mercado está que arde, y una buena exclusiva siempre sube la audiencia. ¿Me das algo o me quedo con las ganas?",
      "«Te doy un titular: este equipo va a sorprender antes de lo que crees.»",
      "«Hay conversaciones, como siempre, pero nada que anunciar hoy.»",
      "«Te quedas con las ganas y con un café de cortesía.»",
    )],
    r: {
      per_titular: "¡Eso es! Ya estoy oyendo la narración.",
      per_templado: "Educado y sensato. Me falta un poco de pólvora, pero vale.",
      per_sin_comentarios: "Qué lástima. Con lo que me gusta una buena frase…",
    },
  },
  "Albert Fábrega": {
    expectativas: [exp(
      "Los números de vuestro ritmo en tanda larga no cuadran con las declaraciones de esta mañana. ¿Cuál es el objetivo real, con datos?",
      "«Podio. Los datos de tanda larga dicen que podemos, y si no, ya apretaremos.»",
      "«Entrar en puntos con margen y ver cómo evoluciona el coche. El resto, a partir de ahí.»",
      "«Los datos son nuestros. En la rueda de prensa, solo las conclusiones.»",
    )],
    duelo: [duelo(
      "Mirando los datos de los dos coches, uno rinde mejor que el otro en degradación. ¿Eso condiciona la estrategia interna?",
      "«No condiciona nada: mismo material, mismas reglas, estrategia según carrera.»",
      "«Condiciona: la estrategia favorecerá a {piloto}, que es quien mejor la ejecuta.»",
      "«Condicionará lo que pase en pista. El crono manda sobre cualquier tabla.»",
    )],
    rivales: [riv(
      "Si comparo vuestro ritmo con el de los rivales directos, hay uno que parece un paso por delante. ¿Quién es y por qué?",
      "«Lo sabes tú y lo sé yo. Y a ese paso lo vamos a alcanzar antes de lo que crees.»",
      "«Hay varios que van fuertes y los respeto. Nos centramos en cerrar la brecha.»",
    )],
    postCarrera: [per(
      "Revisando los tiempos de paso, hay un tramo de carrera donde se perdió casi un segundo por vuelta. ¿Qué pasó ahí?",
      "«Lo vamos a investigar, y cuando lo sepamos lo vas a leer primero.»",
      "«Hubo un problema de degradación. Estamos revisando los datos con calma.»",
      "«Eso lo analizamos puertas adentro, con datos delante.»",
    )],
    clasi: [per(
      "En los sectores, vuestra vuelta rápida tuvo margen en el sector dos. ¿Era el límite del coche o una vuelta sin aprovechar?",
      "«Margen había, y mañana se nota: venimos a por todo.»",
      "«Fue una vuelta sólida. Hay detalles por pulir para la carrera.»",
      "«Los sectores los miramos en el box. Hoy no te adelanto nada.»",
    )],
    rumor: [per(
      "Según mis fuentes técnicas, algún ingeniero clave de vuestro equipo ha sonado fuera. ¿Preocupa la fuga de talento?",
      "«Que suenen. Aquí hay un proyecto serio y los buenos lo saben.»",
      "«Los ingenieros se mueven; es el mercado. Tenemos una estructura sólida.»",
      "«Eso lo lleva recursos humanos, y recursos humanos no me cuenta nada.»",
    )],
    r: {
      per_titular: "Buena respuesta. La contrastaré con los datos.",
      per_templado: "Entendido. Me quedo con los números, que nunca mienten.",
      per_sin_comentarios: "Sin datos no hay artículo. Pero respeto la decisión.",
    },
  },
  "Carlos Miquel": {
    expectativas: [exp(
      "Llevo muchos años en este paddock y sé distinguir un jueves de postureo de uno de verdad. ¿Cuál es este?",
      "«De los de verdad: venimos a pelear arriba y lo vas a ver.»",
      "«De los medidos. Sé que no es lo que quieres oír, pero es lo que hay.»",
      "«De los que se miden el domingo. Pregúntame luego.»",
    )],
    duelo: [duelo(
      "Mis fuentes dicen que en vuestro garaje hay más política que en el Congreso. ¿Desmientes o confirmas?",
      "«Desmiento. Dos pilotos, el mismo trato. Cualquier otra cosa es ruido.»",
      "«Confirmo lo justo: hay un líder, {piloto}, y lo demás se arregla a su alrededor.»",
      "«Ni confirmo ni desmiento. Lo que pase, lo verás en pista.»",
    )],
    rivales: [riv(
      "Me han dicho en la plaza que hay un jefe rival que no os traga. ¿Quién es y por qué?",
      "«Alguno habrá. Cuando nos tengan delante, hablarán menos.»",
      "«No me consta que nadie no nos trague. Y si es así, me lo callo.»",
    )],
    postCarrera: [per(
      "Esto que ha pasado hoy en pista no se ve todos los domingos. Dame algo que no hayas dicho a los demás.",
      "«Te doy una: este equipo no ha tocado techo, y hoy se ha visto.»",
      "«Lo que he dicho a los demás: hemos hecho lo que tocaba y ahora a seguir.»",
      "«Lo que no les he dicho a los demás se queda sin decir.»",
    )],
    clasi: [per(
      "En la plaza dicen que mañana alguien va a sorprender. ¿Vais a ser vosotros?",
      "«Podemos serlo. Apunta lo que digo: mañana hay sorpresa.»",
      "«Puede pasar de todo. Estamos listos para aprovechar lo que venga.»",
      "«Mañana lo veremos juntos. Y sin spoilers.»",
    )],
    rumor: [per(
      "Tengo una fuente fiable que dice que hay movimiento en vuestro garaje. ¿La llamo o me ahorro el trabajo?",
      "«Llámala y dile que el movimiento es bueno. No te cuento más.»",
      "«Llámala si quieres, pero hoy no hay nada oficial.»",
      "«Ahórrate la llamada. Que descanse tu fuente.»",
    )],
    r: {
      per_titular: "Eso me sirve. Me lo apunto con tu nombre.",
      per_templado: "Correcto. Poco jugo, pero lo anoto.",
      per_sin_comentarios: "Siempre con las puertas cerradas. Ya me acostumbraré.",
    },
  },
  "Elena Morales": {
    expectativas: [exp(
      "Sin rodeos: si el domingo no puntuáis, ¿qué le dices a la afición?",
      "«Que nos vea en el podio y se coma sus dudas.»",
      "«Que seguimos trabajando y que los puntos llegarán.»",
      "«Que pregunte el domingo. Hoy no doy titular.»",
    )],
    duelo: [duelo(
      "¿{piloto} y su compañero se ayudan o se tiran piedras en la telemetría?",
      "«Se ayudan y se pelean. Las dos cosas, sanas.»",
      "«{piloto} lidera. Y su compañero lo sabe.»",
      "«Que lo diga la pista. Las piedras son para el gimnasio.»",
    )],
    rivales: [riv(
      "¿A quién tienes más ganas de ganarle?",
      "«A quien más hable. Y suele hablar mucho.»",
      "«A todos, con educación.»",
    )],
    postCarrera: [per(
      "Dime la verdad: ¿esto es lo que esperabas o te han vendido humo?",
      "«Humo, ninguno. Lo que hay es lo que ves, y mañana, más.»",
      "«Es lo que esperaba. Con matices, claro.»",
      "«La verdad la cuentas tú en tu crónica. Yo ahorro palabras.»",
    )],
    clasi: [per(
      "Un titular valiente para mañana. Y sin evasivas.",
      "«Mañana pasamos a más de uno. Escríbelo.»",
      "«Mañana, a ejecutar la carrera con inteligencia.»",
      "«Sin evasivas: mañana lo veremos. Vale, eso era una evasiva.»",
    )],
    rumor: [per(
      "¿Habéis firmado a alguien y no queréis decirlo?",
      "«Si lo hubiéramos firmado, ya lo habrías escrito tú.»",
      "«Nada firmado. Cuando haya algo, saldrá por el cauce oficial.»",
      "«Ya sabes cómo trabajo: ni confirmo ni desmiento.»",
    )],
    r: {
      per_titular: "Eso sí es una frase. Gracias.",
      per_templado: "Entendido. Me quedo con la duda.",
      per_sin_comentarios: "Qué parquedad. Ya la rellenaré yo.",
    },
  },
  "Sofía Navarro": {
    expectativas: [exp(
      "Entre nosotras: ¿esto del «paso a paso» os lo creéis o es lo que toca decir?",
      "«Nos lo creemos tanto que vamos a pasar del primer paso al podio.»",
      "«Nos lo creemos, y lo que toca decir y lo que hacemos coinciden.»",
      "«Entre nosotras: ni me lo creo ni lo digo. Siguiente.»",
    )],
    duelo: [duelo(
      "¿Quién friega los platos en el garaje, {piloto} o su compañero?",
      "«Turnos. En el garaje todo es a medias.»",
      "«{piloto} cocina y el otro friega. Con cariño, eh.»",
      "«Eso se decide en pista. Quien gane, no friega.»",
    )],
    rivales: [riv(
      "Cuéntame una anécdota de un rival que no te haya gustado esta temporada.",
      "«Hay una que no te cuento, pero mañana estará en tus mensajes.»",
      "«Anécdotas buenas, todas. Las malas me las callo.»",
    )],
    postCarrera: [per(
      "Dime tres palabras para el día de hoy. Y no valen «cansado», «contento» y «trabajo».",
      "«Fuego, caos y orgullo. Y las tres, por ese orden.»",
      "«Intenso, aprendizaje y calma. Perdona la falta de color.»",
      "«Prefiero no poner palabras. Se me acaba el vocabulario.»",
    )],
    clasi: [per(
      "Si tuvieras que describir la parrilla de mañana con un emoji, ¿cuál sería?",
      "«El de la llama, claro. Esto arde.»",
      "«El de la balanza. Hay equilibrio y habrá que ver.»",
      "«Ninguno. Los emojis se los dejo a la crónica.»",
    )],
    rumor: [per(
      "Un pajarito me ha contado cosas de vuestro garaje. ¿Me lo confirmas o te lo canto yo?",
      "«Cántalo tú, que cantas mejor que yo. Pero ojo con la letra.»",
      "«Si el pajarito tiene más datos, que los comparta.»",
      "«Pregunta al pajarito. A mí, hoy, déjame en paz.»",
    )],
    r: {
      per_titular: "Qué bien. Esto se lo cuento a mis amigas.",
      per_templado: "Vale, qué sensatez. Qué aburrimiento.",
      per_sin_comentarios: "Ay, qué serio. Te lo perdono, esta vez.",
    },
  },
  "Marcos Vidal": {
    expectativas: [exp(
      "Ya he oído mil «venimos a pelear arriba». ¿Tienes algo mejor o vamos a cenar?",
      "«Algo mejor: te lo demostraremos el domingo. Cena, cuando acabe.»",
      "«No, solo trabajo. Y a veces el trabajo es lo mejor que hay.»",
      "«Vamos a cenar. Pero antes, siguiente pregunta.»",
    )],
    duelo: [duelo(
      "En mi experiencia, los dos pilotos de un equipo se odian al tercer año. ¿Vais en plazo?",
      "«Nos odiamos solo a ratos. Muy dentro de los plazos.»",
      "«Hay uno que odia perder más que el otro: {piloto}. Y se nota.»",
      "«En pista se odian lo justo. Fuera, se saludan. De momento.»",
    )],
    rivales: [riv(
      "¿Quién es el rival más insoportable y por qué lo sabes tan bien?",
      "«Uno que se parece a ti: pregunta mucho y hace poco.»",
      "«Todos son insoportables un poco. Es el precio del talento.»",
    )],
    postCarrera: [per(
      "Tras veinte carreras así, ¿esto es un equipo o un chiste de domingo?",
      "«Un equipo. Y el chiste lo cuentas tú.»",
      "«Un equipo. Con altibajos, como cualquier otro.»",
      "«Mejor que el chiste, ¿no? Ahí lo dejo.»",
    )],
    clasi: [per(
      "Parrilla de mañana: ¿lotería o aburrimiento?",
      "«Lotería. Y yo vengo con boleto.»",
      "«Ni lotería ni aburrimiento. Una carrera, sin más.»",
      "«Una de dos. Ya lo verás mañana.»",
    )],
    rumor: [per(
      "Me han dicho que ya tenéis al sustituto de alguien. ¿Pongo el titular o espero a la siguiente?",
      "«Pon el titular. Nos honra, aunque aún no sea verdad.»",
      "«Espera. Cuando sea cierto, serás el primero.»",
      "«Pon lo que quieras. Yo no confirmo nada.»",
    )],
    r: {
      per_titular: "Hecho. Por fin una frase decente.",
      per_templado: "Sensato. Y soso.",
      per_sin_comentarios: "Qué elegante evitar la pregunta. Lo anoto.",
    },
  },
};
