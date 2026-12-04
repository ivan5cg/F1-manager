// Voz propia de cada piloto en la gala de fin de año (Bloque 5). Complementa a dialogosPilotos.ts:
// misma gente, otro escenario (esmoquin, brindis, invierno, mercado a punto de abrir).
// Reglas como en dialogosPilotos.ts: nada de nombres de equipo fijos ({equipo} es el del propio NPC),
// y en `pique` {piloto} es TU piloto.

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
    molesto: "Brindo por el equipo, pero este año me debéis un coche. Tengo apuntado dónde, cuándo y cuánto perdimos.",
    euforia: "Hoy el esmoquin y el balance cuadran. Si el invierno sale como he planificado, el año que viene será más de lo mismo. Mejor.",
    balance: "Un año correcto con tres fallos evitables. Los traigo anotados: esta noche no, pero en enero sí.",
    pique: "Esta noche brindo con {piloto}. Mañana vuelvo a su telemetría, que sé dónde se pasa de frenada.",
    mercado: "Los contratos me los leo hasta en las galas. Si en {equipo} no cuadran las cuentas, hablemos.",
    r: {
      gala_piloto_prometer: "Eso me sirve. Mándame el plan de invierno con fechas, por favor.",
      gala_piloto_exigir: "Entendido. Marzo con todo ejecutado, sin sorpresas.",
      gala_piloto_brindar: "Salud. Y gracias por la franqueza de este año.",
      gala_rival_tantear: "Hablemos de cifras. Sin música de fondo.",
      gala_rival_provocar: "Gracioso. Lo anoto en la lista de pendientes de marzo.",
    },
  },
  "Kimi Antonelli": {
    molesto: "Todos ríen en la gala y yo me acuerdo de mis errores. Jefe, ¿me ayudáis este invierno?",
    euforia: "¡Estoy en una gala con campeones y me han dejado sentarme! ¡Mamma mia, qué año!",
    balance: "Un año de aprender a lo bestia. Esta noche solo quiero no derramar el champán sobre el esmoquin.",
    pique: "{piloto} me ha dado una lección este año. Se la devolveré, pero esta noche brindo con él, ¿eh?",
    mercado: "Mi jefe me ha dicho que no hable de contratos… pero ¿qué tienes en mente?",
    r: {
      gala_piloto_prometer: "¡Grazie! Esta noche duermo tranquilo.",
      gala_piloto_exigir: "Vale, jefe. En marzo, al cien por cien. Lo prometo.",
      gala_piloto_brindar: "¡Salute! Por el año que viene.",
      gala_rival_tantear: "Uf… me has dejado sin palabras. Lo pienso.",
      gala_rival_provocar: "¡Eh! Eso no es muy amable… ¡pero en marzo te paso!",
    },
  },
  "Charles Leclerc": {
    molesto: "Esta noche sonrío por las cámaras, pero por dentro me muero. Dime que el invierno traerá algo grande.",
    euforia: "¡Este año se lo debíamos a la gente! ¡Que suene la música, que hoy bailo!",
    balance: "Un año con luces y sombras. Las sombras las llevo clavadas, jefe. Ahora a bailar y a olvidar. Un rato.",
    pique: "{piloto} me ha dado guerra todo el año y esta noche me toca fingir que somos amigos. Qué teatro.",
    mercado: "Mi corazón está en {equipo}, pero mi cabeza escucha. Y esta noche mi cabeza tiene oídos.",
    r: {
      gala_piloto_prometer: "¡Eso es lo que quería oír! ¡Brindo por ti, jefe!",
      gala_piloto_exigir: "¡Sí! ¡En marzo me vais a ver con el cuchillo entre los dientes!",
      gala_piloto_brindar: "¡Salute! Gracias por todo, jefe.",
      gala_rival_tantear: "Mmm… me gusta, me gusta. Pero que no se entere nadie.",
      gala_rival_provocar: "¿Ah, sí? Pues nos vemos en la primera curva.",
    },
  },
  "Lewis Hamilton": {
    molesto: "He vivido muchas galas y sé distinguir un año de crecimiento de uno perdido. Este se parece más al segundo.",
    euforia: "Sigo teniendo el mismo hambre de siempre. Esta noche, la copa sabe mejor.",
    balance: "Año de lecciones. He sido campeón y he sido segundo, y me quedo con lo que aprendo de todo.",
    pique: "{piloto} sabe que esta temporada nos hemos dado bien. Qué bien estaría repetirlo… en pista.",
    mercado: "He visto muchos mercados abrirse y cerrarse. Si buscáis a alguien con memoria, aquí estoy.",
    r: {
      gala_piloto_prometer: "Gracias. Tomo la palabra y la guardo.",
      gala_piloto_exigir: "Lo tendré presente. En marzo, al máximo.",
      gala_piloto_brindar: "Salud. Ha sido un honor este año.",
      gala_rival_tantear: "Hablemos con calma. No tengo prisa, pero sí principios.",
      gala_rival_provocar: "He oído cosas peores. Y las he respondido en pista.",
    },
  },
  "Max Verstappen": {
    molesto: "Qué fiesta más larga para un año tan malo. Arreglad el coche en invierno o vengo con cara de funeral.",
    euforia: "Bueno, ha sido un buen año. Pero no esperes que baile.",
    balance: "El año ha sido regular. Y yo no soy de los que se conforman, así que ya sabéis lo que toca.",
    pique: "{piloto} ha estado todo el año pegado a mi alerón. Esta noche me da igual. Mañana no.",
    mercado: "No me gustan las galas, y menos hablar de contratos aquí. Pero si es interesante, dímelo en dos frases.",
    r: {
      gala_piloto_prometer: "Más te vale cumplirlo.",
      gala_piloto_exigir: "No hace falta que me lo digas. Siempre voy al máximo.",
      gala_piloto_brindar: "Bien. Que sea corto el brindis.",
      gala_rival_tantear: "Dos frases. Y que tengan sentido.",
      gala_rival_provocar: "Qué gracioso. Ya veremos en marzo.",
    },
  },
  "Isack Hadjar": {
    molesto: "Esta noche todos ríen. Yo tengo la sensación de haberme dejado la piel sin que nadie lo vea.",
    euforia: "¡C'est magnifique! ¡Esta sí que es una noche para recordar!",
    balance: "Un año de aprendizaje. Me voy con hambre, jefe, y con ganas de demostrar más.",
    pique: "{piloto} y yo hemos tenido nuestras cosas. Esta noche, trêve. Mañana, otra vez a morder.",
    mercado: "Estoy a gusto en {equipo}, pero esta noche tengo la mente abierta. Cuéntame.",
    r: {
      gala_piloto_prometer: "Merci. Con eso me voy tranquilo.",
      gala_piloto_exigir: "D'accord. En marzo, al cien por cien.",
      gala_piloto_brindar: "Santé, jefe. Por el año que viene.",
      gala_rival_tantear: "Hmm… me intriga. Hablamos.",
      gala_rival_provocar: "Vale. En pista nos vemos.",
    },
  },
  "Lando Norris": {
    molesto: "Mucha gala y mucho esmoquin, pero yo me voy con una lista de errores propios más larga que el menú. Necesito un invierno decente.",
    euforia: "¡Hemos ganado algo! ¡Y no me he caído al subir al escenario!",
    balance: "Año de altibajos, como mi estado de ánimo. Pero hoy hay champán, así que tregua conmigo mismo.",
    pique: "{piloto} me ha dado guerra todo el año. Esta noche brindo con él, pero con una sonrisa mala.",
    mercado: "Estoy muy a gusto en {equipo}. Lo digo ahora por si luego hay prensa cerca. ¿Qué querías contarme?",
    r: {
      gala_piloto_prometer: "Gracias, jefe. Ya me siento mejor… un poco.",
      gala_piloto_exigir: "Vale, vale. En marzo, sin errores. Bueno, pocos.",
      gala_piloto_brindar: "¡Salud! Por no haber hecho el ridículo del todo.",
      gala_rival_tantear: "Uf, me has pillado de sorpresa. Pero cuéntame.",
      gala_rival_provocar: "Qué fuerte. Vale, pues nos vemos en la pista, campeón.",
    },
  },
  "Oscar Piastri": {
    molesto: "No me gusta quejarme en una gala, pero este año hemos dejado demasiado por el camino. Quiero un plan.",
    euforia: "Un año muy bueno. Lo celebro, pero ya estoy pensando en el siguiente.",
    balance: "Año correcto, con margen de mejora. Me lo apunto todo.",
    pique: "{piloto} y yo hemos tenido nuestras cosas. Esta noche no toca hablar de eso. En marzo, sí.",
    mercado: "Estoy bien en {equipo}. Pero una conversación nunca sobra.",
    r: {
      gala_piloto_prometer: "Gracias. Me quedo más tranquilo.",
      gala_piloto_exigir: "Entendido. En marzo, listo.",
      gala_piloto_brindar: "Salud. Por el año que viene.",
      gala_rival_tantear: "Interesante. Hablemos con calma.",
      gala_rival_provocar: "Lo apunto para marzo. Sin prisa.",
    },
  },
  "Liam Lawson": {
    molesto: "Me han cambiado de sitio y de mesa más veces este año que de coche. Necesito saber si hay un proyecto para mí.",
    euforia: "¡Esto es por los que nunca creyeron! ¡Brindo por mí, que me lo merezco!",
    balance: "Año raro. Me quedo con que sigo aquí. Y con ganas de que el próximo sea mejor.",
    pique: "{piloto} me ha dado guerra y se la devuelvo con intereses. Pero hoy, copa en mano.",
    mercado: "Quiero un sitio donde confíen en mí. Si en {equipo} no es así, quizá lo sea en el tuyo.",
    r: {
      gala_piloto_prometer: "Gracias. Necesitaba oír eso.",
      gala_piloto_exigir: "¡Vale! En marzo, al cien por cien.",
      gala_piloto_brindar: "¡Salud! Por los que sobreviven.",
      gala_rival_tantear: "Me gusta que me tengan en cuenta. Dime más.",
      gala_rival_provocar: "¿Ah, sí? Pues nos vemos en la parrilla.",
    },
  },
  "Arvid Lindblad": {
    molesto: "Es mi primera gala y el año no ha sido como esperaba. ¿Me contáis qué haremos distinto en invierno?",
    euforia: "¡Estoy en una gala de la F1, con trofeos! ¡Esto es de locos!",
    balance: "Un año de aprender muchísimo. Esta noche toca disfrutar y mañana volver a trabajar.",
    pique: "{piloto} me ha enseñado muchísimo. Esta noche brindo con él. En marzo, intento pasarle.",
    mercado: "Todavía estoy aprendiendo todo esto, pero me gustaría saber más. ¿Qué proponéis?",
    r: {
      gala_piloto_prometer: "¡Gracias! Me da muchísima fuerza.",
      gala_piloto_exigir: "Vale. En marzo, a tope.",
      gala_piloto_brindar: "¡Salud! ¡Por mi primer año!",
      gala_rival_tantear: "¿En serio? Vaya. Me lo apunto.",
      gala_rival_provocar: "Eso no ha sido muy amable, pero vale.",
    },
  },
  "Pierre Gasly": {
    molesto: "Sonrío porque toca, pero este año ha sido largo. Necesito saber que vamos a mejorar de verdad.",
    euforia: "Un año con ganas y con resultados. Esta noche, copa merecida.",
    balance: "Año de luces y sombras. Hemos dado lo máximo, y eso se agradece. Hay que mejorar, claro.",
    pique: "{piloto} ha apretado mucho este año. Esta noche brindo con él. Mañana sigo apretando yo.",
    mercado: "Estoy cómodo en {equipo}, pero escucho. Soy práctico: ¿qué traéis?",
    r: {
      gala_piloto_prometer: "Merci. Es lo que necesito oír.",
      gala_piloto_exigir: "D'accord. Marzo, al máximo.",
      gala_piloto_brindar: "Santé. Por un buen invierno.",
      gala_rival_tantear: "Interesante. Hablemos sin prisa.",
      gala_rival_provocar: "Tranquilo. Ya veremos en marzo.",
    },
  },
  "Franco Colapinto": {
    molesto: "Mucha gala, pero yo vengo con la cabeza en el garrón del año. Decime que el invierno viene mejor.",
    euforia: "¡Vamos, carajo! ¡Qué año y qué noche! ¡Brindo por todo el equipo y por Argentina!",
    balance: "Un año de aprender, che. Hoy toca brindar y mañana, a laburar.",
    pique: "{piloto} me dio guerra todo el año. Esta noche brindamos. En marzo, revancha.",
    mercado: "Estoy contento en {equipo}, ¿eh? Pero si me proponés algo, te escucho. Dale.",
    r: {
      gala_piloto_prometer: "¡Gracias, jefe! Me quedo tranquilo.",
      gala_piloto_exigir: "Dale, ¡en marzo me vas a ver a full!",
      gala_piloto_brindar: "¡Salud, che! Por el año que viene.",
      gala_rival_tantear: "Mirá vos… Hablemos con calma, entonces.",
      gala_rival_provocar: "¿Ah, sí? Ya vas a ver en la pista.",
    },
  },
  "Esteban Ocon": {
    molesto: "He pasado el año callado y analizando. La conclusión es incómoda: hay que cambiar bastante más que el alerón.",
    euforia: "Todo ha salido según lo analizado. Esta noche no discuto con nadie.",
    balance: "Año correcto con errores evitables. Los tengo anotados, para enero.",
    pique: "{piloto} y yo hemos tenido más roces de los necesarios. Esta noche hay tregua. Pero tomo notas.",
    mercado: "Me interesan la estructura y los números, no la música de fondo. ¿Tenéis algo serio?",
    r: {
      gala_piloto_prometer: "Gracias. Espero que lo cumplas con hechos.",
      gala_piloto_exigir: "Entendido. En marzo, resultados.",
      gala_piloto_brindar: "Santé. Por un buen invierno de trabajo.",
      gala_rival_tantear: "Hablemos de números y condiciones.",
      gala_rival_provocar: "Lo registro. Respondo en pista.",
    },
  },
  "Oliver Bearman": {
    molesto: "Esta noche me lo pasaría bien si el año hubiera sido mejor. Necesito saber qué vamos a cambiar.",
    euforia: "¡Qué año! ¡Y qué noche! ¡Pásame otra copa!",
    balance: "Año de aprendizaje a lo bestia. Me gusta lo que he aprendido. Y lo que me queda.",
    pique: "{piloto} me ha dado un par de sustos este año. Esta noche, cheers. En marzo, ya veremos.",
    mercado: "Estoy bien en {equipo}, pero estoy abierto a oír propuestas. Sin miedo.",
    r: {
      gala_piloto_prometer: "Cheers, jefe. Eso me da energía.",
      gala_piloto_exigir: "Right. En marzo, a tope.",
      gala_piloto_brindar: "Cheers! Por el año que viene.",
      gala_rival_tantear: "Interesante. Cuéntame.",
      gala_rival_provocar: "Brindo a eso. Y en marzo, a ver quién ríe.",
    },
  },
  "Nico Hülkenberg": {
    molesto: "Muchos años en esto y pocas veces me quejo. Pero este ha sido de los malos. Que se note el cambio en invierno.",
    euforia: "Después de tantos años, todavía me sorprende cuánto sabe una buena copa tras un buen año.",
    balance: "Año correcto. Sin aspavientos. Mañana, a trabajar.",
    pique: "{piloto} me ha dado guerra y yo he aguantado. Esta noche brindamos. Mañana ya veremos.",
    mercado: "He visto muchos proyectos de cerca. Si el vuestro es serio, cuéntamelo despacio.",
    r: {
      gala_piloto_prometer: "Gracias. Lo apunto.",
      gala_piloto_exigir: "Vale. En marzo, listo.",
      gala_piloto_brindar: "Salud. Y que sea corto.",
      gala_rival_tantear: "Veremos. Envíame algo serio.",
      gala_rival_provocar: "Qué simpático. Nos vemos en la pista.",
    },
  },
  "Gabriel Bortoleto": {
    molesto: "Eu não sou de queixar-me, jefe, pero este año ha sido duro. ¿Qué vamos a hacer distinto?",
    euforia: "¡Brasil, vejam o que fizemos! ¡Qué año! ¡Qué noche!",
    balance: "Año de aprender rápido. Esta noche, brindis. Mañana, a seguir creciendo.",
    pique: "{piloto} me ha dado guerra todo el año. Esta noche brindo con él. En marzo, vuelvo a morder.",
    mercado: "Esta noche tengo la cabeza abierta: {equipo} está bien, pero la ambición no se apaga. ¿Qué traes?",
    r: {
      gala_piloto_prometer: "Obrigado, jefe. Me quedo tranquilo.",
      gala_piloto_exigir: "Beleza. En marzo, a tope.",
      gala_piloto_brindar: "Saúde! Por el año que viene.",
      gala_rival_tantear: "Interesante… Cuéntame más.",
      gala_rival_provocar: "¿Ah, sí? Vamos a ver quién se ríe.",
    },
  },
  "Carlos Sainz": {
    molesto: "He arreglado muchas cosas este año que no eran mías. Esta noche solo pido un invierno que arregle lo que falta.",
    euforia: "Smooth operator y gala redonda. Esto no es suerte: es el trabajo de todo el año.",
    balance: "Año de luces y sombras, con detalles que se podían evitar. Los revisamos en invierno.",
    pique: "{piloto} ha jugado duro este año. Hoy brindo con él. En pista, ya veremos.",
    mercado: "Tengo contrato, pero escucho siempre. Si el proyecto es serio, hablamos.",
    r: {
      gala_piloto_prometer: "Gracias. Eso me da mucha calma.",
      gala_piloto_exigir: "Entendido. En marzo, al máximo.",
      gala_piloto_brindar: "Salud. Por un buen invierno.",
      gala_rival_tantear: "Interesante. Estudio los detalles con calma.",
      gala_rival_provocar: "No hace falta calentarse. Ya hablamos en pista.",
    },
  },
  "Alexander Albon": {
    molesto: "Esta noche sonrío, pero por dentro no. Dime que el invierno traerá algo mejor y vuelvo a sonreír de verdad.",
    euforia: "¡Qué año! ¡Qué equipo! ¡Qué noche! ¡Pásame otra copa!",
    balance: "Año de altibajos, pero siempre con buen rollo. Brindo por eso.",
    pique: "{piloto} me ha dado guerra todo el año. Esta noche, buen rollo. En marzo, ya veremos.",
    mercado: "Estoy muy a gusto en {equipo}, pero una buena charla en una gala nunca sobra.",
    r: {
      gala_piloto_prometer: "¡Gracias! Me quedo más tranquilo.",
      gala_piloto_exigir: "Ok. En marzo, a tope.",
      gala_piloto_brindar: "¡Salud! Por lo que viene.",
      gala_rival_tantear: "Vaya, no me lo esperaba. Cuéntame.",
      gala_rival_provocar: "Sin rencor, amigo. Brindemos y en marzo hablamos.",
    },
  },
  "Fernando Alonso": {
    molesto: "Veinte años de galas y siempre prometen el invierno. Esta vez, jefe, que sea verdad.",
    euforia: "Se puede ganar con experiencia y cabeza. Ahora que alguien me pase el café. Bueno, la copa.",
    balance: "He visto años peores. Este tiene arreglo. En invierno lo hablamos con calma.",
    pique: "{piloto} aún tiene mucho que aprender. Esta noche le doy una clase gratis: brindar con elegancia.",
    mercado: "He estado en más equipos que invitados hay aquí. Cuéntame qué tienes tú.",
    r: {
      gala_piloto_prometer: "Palabra de jefe, me gusta. La guardo.",
      gala_piloto_exigir: "Con oficio, eso lo hago yo.",
      gala_piloto_brindar: "Salud. Un placer.",
      gala_rival_tantear: "Interesante. Dame algo concreto y lo pienso.",
      gala_rival_provocar: "Qué gracioso. Ya te lo diré yo en pista.",
    },
  },
  "Lance Stroll": {
    molesto: "Este año el coche no giraba. Esta noche solo quiero oír que el invierno lo arregla.",
    euforia: "El coche y yo hemos estado de acuerdo todo el año. Qué raro. Qué bonito.",
    balance: "Año regular. Hay que mejorar el coche y yo también.",
    pique: "{piloto} ha tenido suerte este año. La próxima vez no tendrá tanta.",
    mercado: "No me quejo de {equipo}, pero esta noche escucho a quien me trate mejor.",
    r: {
      gala_piloto_prometer: "Gracias. Esto me hacía falta.",
      gala_piloto_exigir: "Ok. En marzo, preparado.",
      gala_piloto_brindar: "Salud. Hasta marzo.",
      gala_rival_tantear: "Podría ser. Con calma y sin música.",
      gala_rival_provocar: "Ya veremos quién tiene la última palabra en marzo.",
    },
  },
  "Sergio Pérez": {
    molesto: "Siempre me han dicho «Checo, aguanta». Pues ya aguanté todo el año. Que el invierno traiga el arreglo.",
    euforia: "¡Ándale! ¡Qué año y qué noche! ¡Que viva el equipo!",
    balance: "Año de aguantar y sacar lo que se pudo. Brindo por eso, jefe.",
    pique: "{piloto} me cerró muchas veces este año. Esta noche brindamos. Mañana ya veremos.",
    mercado: "Estoy a gusto en {equipo}, pero no le cierro la puerta a nadie, mi amigo. Platica.",
    r: {
      gala_piloto_prometer: "Gracias, jefe. Eso vale oro.",
      gala_piloto_exigir: "Va. En marzo, listo.",
      gala_piloto_brindar: "¡Salud, jefe! Por el año que viene.",
      gala_rival_tantear: "Qué interesante, mi amigo. Mañana platicamos con café.",
      gala_rival_provocar: "Híjole, qué valiente. Nos vemos en pista.",
    },
  },
  "Valtteri Bottas": {
    molesto: "No soy de hablar mucho. Pero este año ha sido malo. Cambiad cosas en invierno.",
    euforia: "Ha sido un buen año. No suelo decir esto, pero estoy contento.",
    balance: "Año duro. Lo analizamos y mejoramos.",
    pique: "{piloto} ha hecho cosas este año que no me gustaron. Esta noche, nada. En pista, sí.",
    mercado: "No cierro puertas ni en las galas. {equipo} está bien, pero habla.",
    r: {
      gala_piloto_prometer: "Gracias. Lo valoro de verdad.",
      gala_piloto_exigir: "Entendido. En marzo, preparado.",
      gala_piloto_brindar: "Salud. En silencio, mejor.",
      gala_rival_tantear: "Mmm. Interesante, de verdad.",
      gala_rival_provocar: "Ya. Lo veremos en marzo.",
    },
  },
};
