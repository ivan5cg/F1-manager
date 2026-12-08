// Voz propia de cada piloto en la gala de fin de año (Bloque 5).
// Esmoquin, copas de más, resúmenes de temporada, mercado a punto de abrir y guiños reales.
// Reglas: nada de nombres de equipo fijos ({equipo} es el del propio NPC), {piloto} es TU piloto.

export interface VozGala {
  /** Tu piloto con la moral baja en la gala. */
  molesto: string;
  /** Tu piloto eufórico. */
  euforia: string;
  /** Tu piloto con ánimo normal. */
  balance: string;
  /** Piloto rival con cuentas pendientes con el tuyo. */
  pique: string;
  /** Piloto rival que aprovecha la gala para tantear. */
  mercado: string;
  /** Réplicas a tus respuestas (gala_rival_picar reutiliza la de provocar). */
  r: Record<
    "gala_piloto_prometer" | "gala_piloto_exigir" | "gala_piloto_brindar" | "gala_rival_tantear" | "gala_rival_provocar",
    string
  >;
}

/** Tema de gala → campo de la voz de gala. */
export const TEMA_VOZ_GALA: Record<string, keyof Omit<VozGala, "r">> = {
  gala_mi_piloto_molesto: "molesto",
  gala_mi_piloto_euforia: "euforia",
  gala_mi_piloto_balance: "balance",
  gala_rival_pique: "pique",
  gala_rival_mercado: "mercado",
};

/** Opciones de gala que comparten réplica con otra. */
export const ALIAS_REPLICA_GALA: Record<string, string> = {
  gala_rival_picar: "gala_rival_provocar",
};

export const VOCES_GALA: Record<string, VozGala> = {
  "George Russell": {
    molesto: "Me he puesto el esmoquin impecable, pero traigo el PDF del año impreso en el bolsillo. Perdimos demasiados puntos en estrategia.",
    euforia: "Hasta el nudo de la pajarita cuadra con los gráficos de hoy. Si el invierno sigue este guion, el año que viene arrasamos.",
    balance: "Un año correcto con tres errores operacionales evitables. Esta noche brindo; en enero te mando la presentación.",
    pique: "Esta noche comparto mesa con {piloto} como un caballero, pero en marzo vuelvo a enseñarle el reglamento en curva uno.",
    mercado: "Incluso entre canapés miro la letra pequeña de los contratos. Si en {equipo} no me dan coche campeón, hablemos.",
    r: {
      gala_piloto_prometer: "Perfecto. Mándame las fechas clave de fábrica antes de Año Nuevo.",
      gala_piloto_exigir: "Entendido. En marzo llegaré con el crono clavado.",
      gala_piloto_brindar: "Salud, jefe. Gracias por aguantar mis gráficos todo el año.",
      gala_rival_tantear: "Hablemos de cifras sin micrófonos ni música de violín.",
      gala_rival_provocar: "Muy agudo. Lo apunto en mi lista de adelantamientos pendientes.",
    },
  },
  "Kimi Antonelli": {
    molesto: "Todos se hacen selfies con trofeos y yo sigo repasando mis sustos en la cabeza. Jefe, ¿vamos a dar un salto real en invierno?",
    euforia: "¡Estoy cenando entre leyendas con pajarita y casi no me lo creo! ¡Mamma mia, qué temporada!",
    balance: "He aprendido en un año lo que otros en tres. Ahora mismo mi mayor objetivo es no manchar el traje con la salsa.",
    pique: "{piloto} me dio bien duro en pista este año. Hoy chocamos las copas, pero en marzo no levanto el pie.",
    mercado: "Si mi jefe me ve hablando contigo aquí me quita el postre… pero bueno, ¿qué tienes pensado para el año que viene?",
    r: {
      gala_piloto_prometer: "¡Grazie, jefe! Esta noche duermo como un tronco.",
      gala_piloto_exigir: "Vale, en los test de Barcelona llego hecho un toro.",
      gala_piloto_brindar: "¡Salute! Por lo que viene el año próximo.",
      gala_rival_tantear: "Uf, qué vértigo… déjame pensarlo con la almohada.",
      gala_rival_provocar: "¡Eh, qué borde! Ya veremos quién saluda a quién en la primera curva.",
    },
  },
  "Charles Leclerc": {
    molesto: "Sonrío para las fotos porque toca, pero otro invierno diciendo «we are checking» y me da algo. Dime que el coche nuevo vuela.",
    euforia: "¡FORZA! ¡Esta noche bailo hasta las cuatro y que pague el muro todas las rondas!",
    balance: "Temporada de luces brillantes y cagadas monumentales. Hoy brindo por las luces y mañana arreglamos lo demás.",
    pique: "{piloto} y yo casi nos llevamos el premio al mayor número de radios gritando. Esta noche tregua… hasta la primera salida.",
    mercado: "Mi corazón late con {equipo}, pero quiero títulos reales antes de jubilarme. Cuéntame sin que mire nadie.",
    r: {
      gala_piloto_prometer: "¡Eso quería oír! ¡Brindo por un coche que muerda desde marzo!",
      gala_piloto_exigir: "¡Hecho! En marzo vuelvo con el cuchillo puesto.",
      gala_piloto_brindar: "¡Salute! Gracias por creer incluso cuando todo ardía.",
      gala_rival_tantear: "Mmm… me tienta más de lo que debería decir aquí.",
      gala_rival_provocar: "Perfecto. En la primera frenada de Australia seguimos la charla.",
    },
  },
  "Lewis Hamilton": {
    molesto: "Llevo demasiadas galas en mi historial para engañarme: este año perdimos el rumbo técnico. Toca reacción seria en fábrica.",
    euforia: "El hambre sigue intacto y esta copa sabe a gloria bendita. Qué orgullo de equipo.",
    balance: "Cada año te deja cicatrices y lecciones. Me quedo con lo aprendido y con ganas de dar guerra en marzo.",
    pique: "{piloto} sabe que me lo puso difícil todo el año. Eso me mantiene despierto, y en pista volveremos a vernos.",
    mercado: "Sé exactamente cuándo un proyecto va hacia arriba y cuándo se estanca. Si buscáis liderazgo campeón, hablemos.",
    r: {
      gala_piloto_prometer: "Tomo tu palabra. Confío en lo que vais a construir.",
      gala_piloto_exigir: "Siempre he rendido mejor cuando el listón está altísimo.",
      gala_piloto_brindar: "Salud. Ha sido un honor compartir garaje este año.",
      gala_rival_tantear: "Hablemos con calma la semana que viene, fuera de los focos.",
      gala_rival_provocar: "He oído cosas peores de camino a siete campeonatos. Nos vemos en pista.",
    },
  },
  "Max Verstappen": {
    molesto: "Me obligan a ponerme traje para esta fiesta de la FIA y encima el coche fue un tractor. Arregladlo o me dedico al simracing.",
    euforia: "Buen año, trofeo para la estantería y mañana a dormir hasta las doce. Pero no me pidas que baile.",
    balance: "No ha sido el año que quería. Ya sabes que a mí el segundo puesto me da alergia, así que a currar en invierno.",
    pique: "{piloto} estuvo todo el año pegado a mi difusor dando guerra. Hoy me da igual; en marzo vuelvo a cerrar la puerta.",
    mercado: "Odio estos eventos, así que sé breve: si tenéis el coche más rápido del año que viene, dime cuánto y cuándo.",
    r: {
      gala_piloto_prometer: "Más os vale cumplirlo en febrero, porque yo no tengo paciencia.",
      gala_piloto_exigir: "Sobra el discurso: yo voy al límite hasta en las vueltas de instalación.",
      gala_piloto_brindar: "Vale, brindis rápido y me voy a cenar.",
      gala_rival_tantear: "Dos frases y sin adornos de marketing. Te escucho.",
      gala_rival_provocar: "Qué chistoso. A ver si aguantas el ritmo cuando bajen las luces.",
    },
  },
  "Isack Hadjar": {
    molesto: "Aquí todo el mundo ríe entre copas y yo sigo comiéndome la cabeza por lo que nos faltó este año. Quiero un plan claro.",
    euforia: "¡C'est magnifique! ¡Qué locura cerrar el año así, casi tiro el trofeo al subir la escalera!",
    balance: "Un año eléctrico de aprendizaje. Me voy con hambre de lobo y ganas de demostrar mucho más.",
    pique: "{piloto} y yo nos dimos de palos todo el año. Esta noche tregua, jefe… hasta que se encienda el semáforo.",
    mercado: "En {equipo} me han dado espacio, pero quiero pelear arriba ya. ¿Qué sitio tenéis en mente?",
    r: {
      gala_piloto_prometer: "Merci, jefe. Con eso duermo tranquilo este parón.",
      gala_piloto_exigir: "D'accord. En Barcelona llego volando.",
      gala_piloto_brindar: "Santé! Por un año próximo todavía más fuerte.",
      gala_rival_tantear: "Hmm… interesante. Hablamos lejos de mi jefe.",
      gala_rival_provocar: "Qué gracia. En pista veremos quién mira el alerón de quién.",
    },
  },
  "Lando Norris": {
    molesto: "Mucha gala y mucho esmoquin, pero mi lista de radios lamentándome este año ocupa tres capítulos de Drive to Survive. Necesitamos paso adelante.",
    euforia: "¡Ganamos y ni siquiera rompí el trofeo al celebrarlo! ¡Milagro de Navidad!",
    balance: "Año de montaña rusa emocional, como siempre conmigo. Hoy toca brindar y olvidarse de las salidas malas.",
    pique: "{piloto} y yo casi acabamos sin alerones medio calendario. Hoy brindo contigo, pero escondiendo la sonrisa mala.",
    mercado: "En {equipo} estoy como en casa… aunque si me pones sobre la mesa un coche ganador sin dramas internos, escucho.",
    r: {
      gala_piloto_prometer: "Gracias, jefe. Me quitas un peso gigante de encima.",
      gala_piloto_exigir: "Vale, prometo menos memes por radio y más poles en marzo.",
      gala_piloto_brindar: "¡Salud! Por sobrevivir sin perder la cabeza.",
      gala_rival_tantear: "Uf, qué tentación… pero baja la voz que hay micros en los centros de mesa.",
      gala_rival_provocar: "Muy gracioso. Ya veremos quién llora en marzo, campeón.",
    },
  },
  "Oscar Piastri": {
    molesto: "No voy a montar un espectáculo en la cena, pero dejamos escapar demasiados puntos por errores evitables. Quiero orden en invierno.",
    euforia: "Gran temporada. Me voy a tomar dos copas tranquilo y mañana ya pienso en mejorar el sector dos.",
    balance: "Temporada sólida con margen evidente. Ya tengo apuntado qué pulir antes de Barcelona.",
    pique: "{piloto} y yo tenemos cuentas abiertas en pista. Esta noche brindamos educadamente; en marzo hablamos.",
    mercado: "Estoy cómodo en {equipo}, aunque un profesional siempre escucha proyectos inteligentes.",
    r: {
      gala_piloto_prometer: "Gracias. Confío en que las piezas lleguen a tiempo.",
      gala_piloto_exigir: "Recibido. En marzo estaré listo.",
      gala_piloto_brindar: "Salud. Por un invierno productivo.",
      gala_rival_tantear: "Interesante propuesta. Hablemos con calma la próxima semana.",
      gala_rival_provocar: "Lo anoto para la vuelta uno de Australia. Sin prisas.",
    },
  },
  "Liam Lawson": {
    molesto: "He cambiado más veces de equipo y de asiento que de chaqueta este año. Necesito saber si el año que viene tengo respaldo real.",
    euforia: "¡Para todos los que me daban por muerto en verano! ¡Brindo por nosotros!",
    balance: "Año salvaje. Sobreviví al ruido y sigo en la parrilla con más hambre que nadie.",
    pique: "{piloto} me dio guerra toda la temporada y me encantó. Esta noche cerveza en mano; en marzo, a cuchillo.",
    mercado: "Quiero un volante donde no me amenacen cada martes por la prensa. ¿Tenéis sitio de verdad?",
    r: {
      gala_piloto_prometer: "Gracias, jefe. Eso me da paz para entrenar a muerte.",
      gala_piloto_exigir: "¡Hecho! En marzo voy sin frenos.",
      gala_piloto_brindar: "¡Salud! Por los que no se bajan del coche.",
      gala_rival_tantear: "Me gusta oír eso. Cuéntame detalles mañana.",
      gala_rival_provocar: "¿Ah, sí? En la parrilla te quiero ver igual de valiente.",
    },
  },
  "Arvid Lindblad": {
    molesto: "Mi primera gala y ya sé lo duro que es sufrir atrás todo el año. Dime que en invierno damos la vuelta al coche.",
    euforia: "¡Estoy en la gala oficial rodeado de campeones! ¡Qué locura de debut!",
    balance: "Aprendí a palos pero a velocidad supersónica. Esta noche disfruto y mañana al simulador.",
    pique: "{piloto} me enseñó todos los trucos sucios de la parrilla. Hoy brindo con él; en marzo intento devolvérselos.",
    mercado: "Sigo asimilando estar en F1, pero si un proyecto grande pregunta por mí, claro que escucho.",
    r: {
      gala_piloto_prometer: "¡Gracias! Con eso entreno el doble estas vacaciones.",
      gala_piloto_exigir: "Entendido, jefe. En marzo daré el salto.",
      gala_piloto_brindar: "¡Salud! Por el primer año de muchos.",
      gala_rival_tantear: "¿De verdad? ¡Qué fuerte! Lo hablamos fuera de aquí.",
      gala_rival_provocar: "Muy elegante. Veremos si te ríes cuando te pase por fuera.",
    },
  },
  "Pierre Gasly": {
    molesto: "Llevo toda la noche poniendo sonrisa de foto para tapar lo duro que fue el año. Necesito hechos en el túnel de viento.",
    euforia: "¡Qué cierre de año! Después de sufrir tanto, esta copa sabe diez veces mejor.",
    balance: "Año de pico y pala. Sacamos petróleo de donde apenas había y toca dar el siguiente paso.",
    pique: "{piloto} no me dio ni un respiro este año. Hoy brindamos como caballeros; en marzo vuelve la batalla.",
    mercado: "Estoy a gusto en {equipo}, pero quiero luchar por podios regulares antes de que pase mi momento. ¿Qué ofrecéis?",
    r: {
      gala_piloto_prometer: "Merci, jefe. Necesitaba oír ese compromiso.",
      gala_piloto_exigir: "D'accord. En marzo llego afilado.",
      gala_piloto_brindar: "Santé. Por un invierno fructífero.",
      gala_rival_tantear: "Suena atractivo. Hablemos con calma esta semana.",
      gala_rival_provocar: "Muy bien. En la pista ajustamos cuentas.",
    },
  },
  "Franco Colapinto": {
    molesto: "Che, jefe, linda la fiesta pero nos comimos cada garrón este año… Decime que en invierno armamos un cohete en serio.",
    euforia: "¡VAMOS CARAJO! ¡Qué año hermoso y qué noche! ¡Hoy brindo por todo el box y por Argentina!",
    balance: "Año de curtirse a lo grande, che. Hoy copa en alto y mañana a romper el simulador.",
    pique: "{piloto} me cerró la puerta medio campeonato. Hoy nos sacamos la selfie juntos; en marzo le paso por arriba.",
    mercado: "En {equipo} me quieren mucho, pero si me armás un proyecto serio para pelear arriba, tomamos unos mates y charlamos.",
    r: {
      gala_piloto_prometer: "¡Gracias, jefe! Me dejás re tranquilo para el parón.",
      gala_piloto_exigir: "Dale, en marzo vengo con todo, ¡te lo firmo!",
      gala_piloto_brindar: "¡Salud, che! Por un año próximo gigante.",
      gala_rival_tantear: "Mirá vos… me copa la idea. Charlamos lejos de las cámaras.",
      gala_rival_provocar: "¿Ah sí? Guardá esa lengua para la frenada de marzo.",
    },
  },
  "Esteban Ocon": {
    molesto: "He aguantado sin explotar en prensa todo el año, pero los números no engañan: hace falta un cambio profundo este invierno.",
    euforia: "Cuando la ejecución es milimétrica, llegan los resultados. Hoy brindo tranquilo.",
    balance: "Temporada correcta con un par de sanciones absurdas y margen técnico claro para mejorar.",
    pique: "{piloto} y yo tuvimos demasiado contacto esta temporada. Hoy tregua de etiqueta; en pista ya veremos.",
    mercado: "Miro contratos, estructura y túnel de viento, no fiestas de etiqueta. ¿Tenéis algo serio?",
    r: {
      gala_piloto_prometer: "Gracias. Espero verlo reflejado en los tiempos de Barcelona.",
      gala_piloto_exigir: "Entendido. Estaré al cien por cien en marzo.",
      gala_piloto_brindar: "Santé. Por un invierno de trabajo duro.",
      gala_rival_tantear: "Hablemos de estructura y condiciones concretas.",
      gala_rival_provocar: "Tomado nota. Hablo mejor con el casco puesto.",
    },
  },
  "Oliver Bearman": {
    molesto: "Me encantaría estar de fiesta, pero acabamos demasiado lejos de donde queríamos. ¿Qué cambia en fábrica este mes?",
    euforia: "¡Qué locura de temporada, jefe! ¡Pásame otra copa que hoy cerramos el bar!",
    balance: "He aprendido a golpes y me he divertido muchísimo. El año que viene quiero dar más sustos arriba.",
    pique: "{piloto} me dio la bienvenida a la parrilla con un par de sustos. Hoy cheers; en marzo le devuelvo el saludo.",
    mercado: "Estoy bien en {equipo}, pero si tenéis asiento rápido y ambición, no me tiembla el pulso.",
    r: {
      gala_piloto_prometer: "Cheers, jefe. Con eso vuelvo con las pilas cargadas.",
      gala_piloto_exigir: "Right. En marzo voy a por todas.",
      gala_piloto_brindar: "Cheers! Por un invierno rápido.",
      gala_rival_tantear: "Interesante… suéltalo sin rodeos.",
      gala_rival_provocar: "Brindo a eso. A ver quién frena más tarde en Australia.",
    },
  },
  "Nico Hülkenberg": {
    molesto: "Pocos años me quejo en público, pero este coche nos dejó vendidos demasiados domingos. Toca espabilar en invierno.",
    euforia: "Después de tantos años en este circo, no sabes lo bien que sienta brindar con resultados en la mano.",
    balance: "Temporada seria, sin fuegos artificiales pero dando el callo. Ahora a desconectar dos semanas.",
    pique: "{piloto} buscó guerra todo el año y me encontró firme. Hoy brindamos; en marzo seguimos.",
    mercado: "A estas alturas solo firmo por proyectos con pies y cabeza. Si tenéis uno, habla despacio.",
    r: {
      gala_piloto_prometer: "Gracias. Lo apunto para cuando lleguemos a Barcelona.",
      gala_piloto_exigir: "Entendido. Nunca me ha faltado profesionalidad.",
      gala_piloto_brindar: "Salud. Y que los discursos sean cortos.",
      gala_rival_tantear: "Mmm. Mándame los detalles por escrito la semana que viene.",
      gala_rival_provocar: "Qué simpático. Nos vemos en la primera curva.",
    },
  },
  "Gabriel Bortoleto": {
    molesto: "Eu não sou de reclamar en las fiestas, jefe, pero sufrimos demasiado los domingos. ¿Qué cambiamos en el coche?",
    euforia: "¡Olha isso, Brasil! ¡Qué temporada inolvidable! ¡Hoy celebramos hasta el amanecer!",
    balance: "Un año absorbiendo todo como una esponja. Hoy brindo agradecido y mañana vuelvo a entrenar.",
    pique: "{piloto} peleó duro conmigo todo el calendario. Hoy paz de gala; en marzo vuelvo al ataque.",
    mercado: "En {equipo} me tratan muy bien, pero quiero ganar grandes premios. ¿Qué proyecto tenéis?",
    r: {
      gala_piloto_prometer: "Obrigado, jefe. Me da muchísima confianza para el parón.",
      gala_piloto_exigir: "Beleza. En marzo veréis mi mejor versión.",
      gala_piloto_brindar: "Saúde! Por un gran año nuevo.",
      gala_rival_tantear: "Interesante… cuéntame más lejos de los fotógrafos.",
      gala_rival_provocar: "¿En serio? En pista veremos quién ríe al final.",
    },
  },
  "Carlos Sainz": {
    molesto: "Me he pasado el año apagando fuegos por radio mientras el muro dudaba. Necesito un invierno serio y cero inventos.",
    euforia: "¡Operador suave de etiqueta! Esto no es suerte: es curro de todo el año sin bajar los brazos.",
    balance: "Temporada de mucho análisis y puntos peleados con uñas. Hay margen claro para dar el salto en invierno.",
    pique: "{piloto} y yo nos las tuvimos tiesas toda la temporada. Hoy brindis elegante; en pista seguimos.",
    mercado: "Tengo contrato, pero escucho siempre a los proyectos inteligentes y sin caos interno.",
    r: {
      gala_piloto_prometer: "Gracias, jefe. Eso me da muchísima tranquilidad.",
      gala_piloto_exigir: "Recibido. En marzo llego al cien por cien y con los deberes hechos.",
      gala_piloto_brindar: "Salud. Por trabajar juntos aún mejor el año que viene.",
      gala_rival_tantear: "Interesante. Lo estudio con cabeza fría la semana que viene.",
      gala_rival_provocar: "No hace falta calentar la cena. En pista hablamos.",
    },
  },
  "Alexander Albon": {
    molesto: "Pongo sonrisa de gala por las cámaras, jefe, pero fue duro remar sin coche. Dime que el invierno trae carga de verdad.",
    euforia: "¡Qué temporadón y qué ambiente increíble! ¡Pásame otra copa para brindar con los mecánicos!",
    balance: "Año de altibajos pero con el equipo siempre unido. Brindo por eso y por dar un salto en marzo.",
    pique: "{piloto} me apretó todo el año al límite. Hoy paz y buen rollo; en marzo volvemos a bailar.",
    mercado: "Estoy muy feliz en {equipo}, aunque escuchar una buena conversación nunca hace daño.",
    r: {
      gala_piloto_prometer: "¡Gracias! Con eso me voy feliz de vacaciones.",
      gala_piloto_exigir: "Entendido. En marzo a tope desde el día uno.",
      gala_piloto_brindar: "¡Salud! Por todo lo bueno que viene.",
      gala_rival_tantear: "Vaya sorpresa. Cuéntame con calma.",
      gala_rival_provocar: "Sin rencor, amigo. Nos vemos en los cronos de marzo.",
    },
  },
  "Fernando Alonso": {
    molesto: "Veinte galas llevo ya oyendo el discurso de «el año que viene será mejor». Haz que esta vez sea verdad, jefe, o saco la silla de camping.",
    euforia: "Cuando la cabeza y la experiencia mandan, pasa esto. Ahora pásame un café doble, que ya tengo una edad para tanto brindis.",
    balance: "He visto inviernos mucho más feos. Este proyecto tiene arreglo si nadie se duerme en fábrica.",
    pique: "{piloto} cree que ya lo sabe todo por hacer un par de adelantamientos. Esta noche le doy clase gratis de etiqueta.",
    mercado: "He pasado por medio pit lane y sigo aquí dando guerra. Si tenéis coche rápido, habla claro.",
    r: {
      gala_piloto_prometer: "Me quedo con tu palabra. Más te vale tener el túnel caliente en enero.",
      gala_piloto_exigir: "Con veinte años de oficio, la exigencia viene de serie.",
      gala_piloto_brindar: "Salud, jefe. Un placer pelear contigo.",
      gala_rival_tantear: "Suena bien, pero a mí me convences con tiempos del simulador, no con champán.",
      gala_rival_provocar: "Qué majo el chaval. En Australia te devuelvo el recado.",
    },
  },
  "Lance Stroll": {
    molesto: "El coche fue ingobernable medio año y la gente en redes ni lo mira. Necesito que en invierno acertemos de una vez.",
    euforia: "Cuando el coche y yo conectamos, salen noches así. ¡Qué lujo celebrarlo juntos!",
    balance: "Año irregular por ambas partes. Toca trabajar en silencio y volver fuertes en marzo.",
    pique: "{piloto} tuvo suerte este año en los momentos clave. El próximo no se escapa.",
    mercado: "Estoy bien en {equipo}, pero siempre escucho donde haya respeto y coche competitivo.",
    r: {
      gala_piloto_prometer: "Gracias. Hacía falta oírlo de frente.",
      gala_piloto_exigir: "Vale. En marzo estaré preparado.",
      gala_piloto_brindar: "Salud. Hasta los test.",
      gala_rival_tantear: "Podría ser. Lo hablamos sin ruido fuera de aquí.",
      gala_rival_provocar: "Ya veremos quién tiene la última palabra en pista.",
    },
  },
  "Sergio Pérez": {
    molesto: "Aguanté palos toda la temporada para ayudar al equipo, pero así no se puede otro año más. Necesito mejoras reales en invierno.",
    euforia: "¡Ándale, qué temporada y qué fiesta! ¡Que viva todo el garaje!",
    balance: "Año de aguantar como ministro de defensa y sumar cada migaja posible. Brindo por el esfuerzo, jefe.",
    pique: "{piloto} me cerró mil veces este año. Hoy chocamos copa; en pista ya le enseñaré otra vez el alerón trasero.",
    mercado: "Estoy cómodo en {equipo}, pero sabes lo que aporto en experiencia y patrocinios. Platica sin pena.",
    r: {
      gala_piloto_prometer: "Gracias, jefe. Eso me da fuerza para volver al cien.",
      gala_piloto_exigir: "Va, hecho. En marzo salgo con el cuchillo puesto.",
      gala_piloto_brindar: "¡Salud, jefe! Por un gran año próximo.",
      gala_rival_tantear: "Suena interesante, mi amigo. Lo platicamos con café mañana.",
      gala_rival_provocar: "Híjole, qué gallito saliste. En la pista nos vemos.",
    },
  },
  "Valtteri Bottas": {
    molesto: "Hablo poco en estas fiestas, pero el año fue malo y los dos lo sabemos. Cambiad el coche en invierno.",
    euforia: "Buen año. Me quito el esmoquin en cuanto pueda y mañana salgo a rodar cien kilómetros en bici.",
    balance: "Año duro, sin dramas. Café por la mañana, análisis en fábrica y a seguir.",
    pique: "{piloto} se pasó un par de veces este año. Hoy no digo nada; en marzo me acuerdo.",
    mercado: "En Fórmula 1 nunca cierro ninguna puerta. {equipo} está bien, pero habla si tienes oferta seria.",
    r: {
      gala_piloto_prometer: "Gracias. Lo valoro.",
      gala_piloto_exigir: "Entendido. Listo para marzo.",
      gala_piloto_brindar: "Salud. Brindis corto, mejor.",
      gala_rival_tantear: "Mmm. Mándame los detalles por correo.",
      gala_rival_provocar: "Vale. Ya veremos en marzo.",
    },
  },
};
