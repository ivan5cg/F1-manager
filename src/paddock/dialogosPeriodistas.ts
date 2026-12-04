// Voz propia de los periodistas habituales del paddock (Bloque 5): la rueda de prensa del jueves y los
// corrillos de después de cada sesión. Cada uno pregunta a su manera y tú le contestas a lo que pregunta.
//
// Los seis son caricaturas de juego de rostros habituales del
// paddock: el narrador, el analista de datos, el reportero de fuentes, el ex piloto... No son citas ni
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
  "Pedro de la Rosa": {
    expectativas: [exp(
      "Yo he estado dentro de un coche como el vuestro y sé cuándo un fin de semana pinta bien. ¿Cómo lo veis desde dentro?",
      "«Pinta para ir arriba. Si el coche responde como esperamos, vais a verlo desde la primera tanda.»",
      "«Bien, pero con los pies en el suelo. Los fines de semana se ganan vuelta a vuelta.»",
      "«Desde dentro se ve igual que desde fuera: lo sabremos el domingo.»",
    )],
    duelo: [duelo(
      "Ser compañero de equipo es lo más difícil de este deporte: el único con el mismo coche. ¿Cómo lo lleváis?",
      "«Con respeto y con navajas desenvainadas. Los dos tienen derecho a ganar.»",
      "«Hay un líder claro, {piloto}, y el otro lo sabe. Es lo que da resultados.»",
      "«Lo resuelve el cronómetro. Siempre lo ha hecho.»",
    )],
    rivales: [riv(
      "Cuando estás en pista, sabes quién te incomoda en el retrovisor. ¿Quién os incomoda a vosotros?",
      "«El que más cerca esté de nosotros. Y si le duele, mejor.»",
      "«Todos los que van delante. Y alguno de los que van detrás también, claro.»",
    )],
    postCarrera: [per(
      "Cuéntame cómo se vive esto desde el muro, que yo lo he vivido desde el volante y es muy distinto.",
      "«Con el corazón a mil y la voz firme. Hoy hemos dado el do de pecho.»",
      "«Con calma, que se decide por detalles. Hay que ir paso a paso.»",
      "«Cuando salga del box te lo cuento. Ahora toca trabajar.»",
    )],
    clasi: [per(
      "¿Cómo ha sido la sensación del coche en la última vuelta lanzada? Eso lo cuenta mejor el piloto que los datos.",
      "«Rápida y agresiva. Se notaba que el coche quería más.»",
      "«Correcta. Hay cosas por afinar, pero el coche respondió.»",
      "«Eso es de los pilotos. A mí déjame los comentarios del muro.»",
    )],
    rumor: [per(
      "Conozco este paddock y sé que hay conversaciones que no salen en los comunicados. ¿Hay alguna en vuestro garaje?",
      "«Siempre hay conversaciones. Y alguna te va a gustar.»",
      "«Las normales de un mercado vivo. Nada que contar de momento.»",
      "«Las conversaciones del paddock se quedan en el paddock.»",
    )],
    r: {
      per_titular: "Eso se dice con ganas. Me gusta, se nota que tenéis hambre.",
      per_templado: "Prudente. Sé lo que es medir las palabras, aunque a veces falte sal.",
      per_sin_comentarios: "Lo entiendo: yo también callaba cuando tocaba. Pero se te echa de menos.",
    },
  },
  "Marc Gené": {
    expectativas: [exp(
      "Tengo la sensación de que este coche se siente bien en este trazado. ¿Es lo que ve vuestro piloto o me engaño?",
      "«No te engañas: el coche vuela aquí. Vamos a por todo.»",
      "«Se siente bien, sí, pero hay que confirmarlo con un fin de semana limpio.»",
      "«Te digo lo que dicen los pilotos: nada. Lo dirá la pista.»",
    )],
    duelo: [duelo(
      "Cuando eres probador ves a los dos pilotos de cerca. ¿Hay algo que os cueste gestionar entre ellos?",
      "«Nada. Se respetan y se exigen. Lo mejor para el equipo.»",
      "«Hay un líder, {piloto}, y el equipo se organiza a su alrededor. Es lo sano.»",
      "«Se gestiona solo: quien rueda más rápido manda.»",
    )],
    rivales: [riv(
      "Si te pusiera delante a un rival para una vuelta lanzada, ¿a quién eliges para medirte?",
      "«Al más rápido de la parrilla. Si no, ¿para qué?»",
      "«A cualquiera que sea limpio. El respeto hace mejor la carrera.»",
    )],
    postCarrera: [per(
      "Te lo pregunto como piloto: ¿cómo era el coche en los últimos giros, cuando las gomas piden clemencia?",
      "«Cogido con alfileres, pero vivo. Se pudo apretar hasta el final.»",
      "«Correcto, con la degradación que tocaba. Nada fuera de lo previsto.»",
      "«Eso me lo guardo para el debriefing. En el garaje se habla de gomas.»",
    )],
    clasi: [per(
      "He visto el onboard de la vuelta de clasificación: hay una frenada donde se podía ganar una décima. ¿Lo habéis visto?",
      "«Claro que lo hemos visto. Mañana se aprovecha: eso es lo que se llama agresividad.»",
      "«Lo hemos revisado y hay detalles por afinar. Es normal.»",
      "«Eso se queda en el garaje. Quien lo vea, que lo vea.»",
    )],
    rumor: [per(
      "Entre pilotos y exjefes siempre corren cosas. ¿Hay algo que se diga por ahí y que se te haya quedado en la cabeza?",
      "«Hay algo que me ha gustado oír, y creo que va a ser cierto.»",
      "«Se dicen muchas cosas. Prefiero esperar a que se confirmen.»",
      "«Se dicen tantas que ya no me acuerdo de ninguna.»",
    )],
    r: {
      per_titular: "Eso sí es hablar claro. Se nota que lo sientes, y se agradece.",
      per_templado: "Equilibrado, como una buena frenada. Se podía haber arriesgado algo más, pero vale.",
      per_sin_comentarios: "Entiendo, hay cosas que no se cuentan. Te las preguntaré otro día.",
    },
  },
  "Ted Kravitz": {
    expectativas: [exp(
      "Llevo toda la mañana paseando por el pit lane, y dicen que vuestro box tiene una pinta distinta. ¿Qué escondéis?",
      "«Escondemos ambición. El resto lo vas a ver en pista.»",
      "«Nada raro. Un fin de semana normal con muchas ganas.»",
      "«Si te lo cuento, pierdes la sorpresa. Y yo, la ventaja.»",
    )],
    duelo: [duelo(
      "Mi cuaderno apunta que en vuestro garaje hay un reparto de trabajo curioso entre los dos pilotos. ¿Me confirmas?",
      "«Reparto equitativo, cuaderno al día. Anota lo que quieras.»",
      "«Lo que anotes sobre {piloto} es cierto: hoy manda él.»",
      "«Anota lo que veas en pista. Lo demás, rumor.»",
    )],
    rivales: [riv(
      "Esta semana he oído a un ingeniero rival criticar vuestra última actualización. ¿Te lo cuento o te lo imaginas?",
      "«Cuéntamelo. Me encantan las críticas: suelen venir de los que nos tienen miedo.»",
      "«Imagino que será constructivo. No me quita el sueño.»",
    )],
    postCarrera: [per(
      "Acabo de pasar por vuestro garaje y la cara de los mecánicos lo decía todo. ¿Qué ha pasado ahí dentro?",
      "«Que se acabó un día de trabajo bien hecho. Y que hay ganas de más.»",
      "«Cansancio normal de una jornada larga. Mañana, a repasar.»",
      "«Lo que pasa en el garaje, se queda en el garaje.»",
    )],
    clasi: [per(
      "Dicen por el pit lane que habéis cambiado algo en el coche entre sesiones. Me tienta preguntarlo, ¿lo desmientes?",
      "«No lo desmiento: hemos cambiado cosas, y mañana se verá que han funcionado.»",
      "«Los cambios de entre sesiones son lo normal. Nada extraordinario.»",
      "«Ni lo desmiento ni lo confirmo. Eso es pit lane.»",
    )],
    rumor: [per(
      "Tengo un chivatazo que no podría publicar ni con mil confirmaciones. ¿Me lo desmientes o lo dejo en el cuaderno?",
      "«Déjalo en el cuaderno. Lo vas a sacar pronto, y con mi permiso.»",
      "«Mejor que lo dejes ahí. Cuando haya algo oficial, lo sabrás.»",
      "«Sin comentarios, Ted. Y no me mires así.»",
    )],
    r: {
      per_titular: "¡Eso va al cuaderno! Con subrayado y todo.",
      per_templado: "Educado y diplomático. Poco jugo para el cuaderno, pero me vale.",
      per_sin_comentarios: "Lo apunto igual: «sin comentarios» también dice mucho.",
    },
  },
};
