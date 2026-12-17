// Voz propia de los periodistas habituales del paddock (Bloque 5): la rueda de prensa del jueves y los
// corrillos de después de cada sesión. Cada uno pregunta con su estilo real y guiños de paddock.
//
// Reglas: nada de nombres de equipo fijos; {piloto} es TU piloto y {companero} tu segundo piloto.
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
    rivales: [riv(
      "Dime la verdad mirando a cámara: ¿qué coche de la parrilla te da más respeto… y a cuál tienes unas ganas tremendas de meterle el morro en la curva uno?",
      "«Al que va líder ahora mismo. Cuando se apague el semáforo iremos a por él sin complejos.»",
      "«Respetamos a toda la parrilla, porque en 2026 cualquier décima te manda cinco puestos atrás.»",
    )],
    postCarrera: [per(
      "¡Qué barbaridad de carrera acabamos de vivir! Hemos perdido la voz en cabina: ¿se te ha salido el corazón por el muro en las últimas vueltas?",
      "«Con el pulso a doscientas pulsaciones, pero así sabe mejor. Hoy hemos dado que hablar.»",
      "«Tensión normal de un gran premio apretado. Toca analizar la estrategia con calma.»",
      "«Ahora mismo solo necesito agua y silencio. Mañana veo la repetición contigo.»",
    )],
    clasi: [per(
      "Mañana la gente se pega al televisor desde el previo: dame una razón para creer que vuestros dos coches van a liar una buena en la salida.",
      "«Porque salimos con el cuchillo entre los dientes y este trazado permite adelantar.»",
      "«Porque tenemos buen ritmo de carrera y la degradación estará de nuestro lado.»",
      "«La mejor razón es no perderse la salida de mañana. Más no adelanto.»",
    )],
    rumor: [per(
      "El mercado está echando chispas en el paddock y me quema el micrófono: ¿hay bombazo en camino en vuestro box o es humo de jueves?",
      "«Guárdate espacio en el informativo porque pronto va a haber noticias importantes.»",
      "«En Fórmula 1 todo el mundo habla con todos, pero hoy no tenemos nada que anunciar.»",
      "«Si hubiera un bombazo, no te lo iba a filtrar en medio del pasillo.»",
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
    rivales: [riv(
      "Con la gestión de batería de este reglamento 2026, varios rivales recortan mucho en recta. ¿Os han pillado el truco del mapa eléctrico o tenéis as bajo la manga?",
      "«Que sigan mirando nuestros escapes en la recta, que todavía no han visto el mapa bueno.»",
      "«Cada motorista tiene su curva de entrega y aquí toca optimizar al detalle cada vatio.»",
    )],
    postCarrera: [per(
      "Mirando los sectores del último stint, vuestro coche cayó medio segundo justo al abrirse la ventana del undercut. ¿Fallo de temperatura o desgaste térmico?",
      "«Apretamos al límite buscando posición y los números hablarán en el análisis.»",
      "«Hubo más degradación de la prevista con este asfalto, nada fuera de lo solucionable.»",
      "«Las gráficas del último stint las revisamos a puerta cerrada en el camión.»",
    )],
    clasi: [per(
      "He visto parafina verde en el alerón delantero y mucha altura atrás: ¿habéis sacrificado una vuelta para proteger la carrera o os falta carga pura?",
      "«Hemos guardado pólvora para mañana; en carrera veréis el ritmo real del coche.»",
      "«Buscamos un compromiso equilibrado entre calificación y degradación del domingo.»",
      "«Solo era correlación aerodinámica estándar, nada que contar a la competencia.»",
    )],
    rumor: [per(
      "Me cuentan ingenieros de otra escudería que estáis tentando a piezas clave del mercado para el año que viene. ¿Necesitáis refuerzos o solo metéis presión?",
      "«Un equipo ambicioso siempre mira al mejor talento disponible, y nosotros no somos menos.»",
      "«Confiamos en nuestra estructura actual, aunque el mercado siempre está vivo.»",
      "«Eso lo llevan los despachos y yo me dedico a la aerodinámica.»",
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
    rivales: [riv(
      "Me chivan que dos jefes rivales llevan toda la semana intercambiando WhatsApps sobre vuestro coche. ¿Sabes quién te está haciendo la cama?",
      "«Si hablan tanto de nosotros es porque les quitamos el sueño. Que sigan escribiendo.»",
      "«En este paddock todo el mundo cotillea; nosotros miramos lo nuestro y trabajamos.»",
    )],
    postCarrera: [per(
      "Me dicen en el hospitality que la reunión tras la carrera ha sido tensa. Dame la versión real antes de que la escriba otro por ti.",
      "«La versión real es que tenemos hambre y no nos conformamos con migajas.»",
      "«Debriefing normal y corriente de ingenieros repasando la carrera vuelta a vuelta.»",
      "«Tus fuentes tienen demasiada imaginación. No hay nada que contar.»",
    )],
    clasi: [per(
      "Tengo un pálpito periodístico para mañana: va a haber lío en la primera curva y vosotros vais a estar en medio. ¿Frenamos tarde o conservamos?",
      "«Frenamos donde haya que frenar para ganar posiciones desde el metro uno.»",
      "«Saldremos con cabeza fría, porque las carreras largas se ganan en la última vuelta.»",
      "«Guárdate el pálpito para la porra del equipo, que yo no doy pistas.»",
    )],
    rumor: [per(
      "Tengo el nombre de un piloto rival apuntado en mi libreta que habría cenado con tu representante esta semana. ¿Confirmo el bombazo o lo guardo?",
      "«Guárdalo bien cerca del titular de portada, porque este equipo quiere a los mejores.»",
      "«La gente cena mucho en los grandes premios; de ahí a firmar hay un mundo.»",
      "«Ni confirmo cenas ni desmiento cafés. Siguiente pregunta.»",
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
    rivales: [riv(
      "En el cuerpo a cuerpo todos sabemos qué piloto te deja espacio y cuál te enseña el muro. ¿Hay algún rival al que vigiles el doble en el retrovisor?",
      "«Al que esté más cerca en la frenada. Hoy no levantamos el pie ante nadie.»",
      "«Todos aprietan muchísimo este año; la clave es ser listos y evitar toques tontos.»",
    )],
    postCarrera: [per(
      "Desde el cockpit el último relevo se hace eterno cuando las gomas caen de golpe. ¿Cómo has visto la gestión de tus pilotos ahí fuera?",
      "«De diez. Han peleado cada décima hasta la bandera sin bajar los brazos.»",
      "«Razonable con la degradación que había; hemos salvado lo que daba el coche.»",
      "«Esos detalles los comentamos primero con ellos en privado dentro del camión.»",
    )],
    clasi: [per(
      "Se notaba en el onboard que el coche pedía un pelín más de rotación en curva media. ¿Es cosa de reglaje o falta agarre puro?",
      "«Es justo el punto agresivo que buscamos para la carrera de mañana. Van a volar.»",
      "«Falta un pequeño ajuste de diferencial que ya tenemos controlado.»",
      "«Eso se queda entre los ingenieros y el piloto antes de acostarnos.»",
    )],
    rumor: [per(
      "Los representantes se pasean esta semana con demasiada sonrisa por el paddock. ¿Se cuece algún movimiento en vuestro asiento?",
      "«Siempre estamos atentos a mejorar el equipo en todas las áreas, y eso incluye pilotos.»",
      "«Estamos muy centrados en los dos pilotos que tenemos hoy en el garaje.»",
      "«De contratos no hablo a mitad de fin de semana, lo sabes de sobra.»",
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
    rivales: [riv(
      "Si pudieras copiarle un solo elemento técnico al coche que lidera ahora el mundial, ¿qué te llevabas a tu fábrica esta noche?",
      "«Nada que no podamos hacer mejor nosotros. Que nos miren ellos el difusor mañana.»",
      "«Siempre hay detalles interesantes en tracción o eficiencia, pero confiamos en nuestro camino.»",
    )],
    postCarrera: [per(
      "En los últimos quince giros el desgaste era brutal para casi toda la parrilla. ¿Os quedasteis con algo en el depósito o íbais al límite?",
      "«Íbamos a fondo hasta la última curva, sin guardarnos ni un gramo de energía.»",
      "«Gestionamos la ventana según lo previsto y pudimos aguantar hasta el final.»",
      "«Prefiero revisar los datos de temperatura antes de sacar conclusiones en caliente.»",
    )],
    clasi: [per(
      "En el último sector vi el coche muy vivo sobre los pianos. ¿Lo habéis reglado agresivo adrede o fue el límite del piloto?",
      "«Adrede. En clasificación hay que ir al milímetro o te quedas fuera de la Q3.»",
      "«Estaba justo en el límite aceptable, quizá un pelo blando atrás.»",
      "«Los detalles del set-up los guardamos para el parque cerrado.»",
    )],
    rumor: [per(
      "Se oye en el paddock que varios pilotos jóvenes están llamando a vuestra puerta para el año que viene. ¿Buscáis experiencia o hambre nueva?",
      "«Buscamos velocidad pura, tenga veinte o cuarenta años en el pasaporte.»",
      "«Tenemos buenos perfiles bajo radar, pero hoy toca arropar a nuestros pilotos.»",
      "«El mercado aún queda lejos y hoy solo pensamos en este gran premio.»",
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
    rivales: [riv(
      "Un jefe rival me acaba de susurrar fuera de cámara que vuestro último alerón flexiona más que una caña de pescar. ¿Te doy derecho de réplica?",
      "«Dile que mire sus propios vídeos antes de llorar en directo. Mañana hablamos en pista.»",
      "«Todas nuestras piezas pasan las pruebas de carga de la FIA sin problema alguno.»",
    )],
    postCarrera: [per(
      "Vi a tus mecánicos abrazarse y a otro darle una patada a una caja vacía. ¡Resumen rápido para mi cuaderno post-carrera!",
      "«Pon que este equipo nunca se rinde y que hoy hemos dejado huella en pista.»",
      "«Pon que fue una carrera intensa con cosas buenas y otras por corregir.»",
      "«Pon «sin comentarios» en letra grande y subráyalo dos veces.»",
    )],
    clasi: [per(
      "Mis ojos de pit lane vieron cinta americana nueva en los pontones justo antes de salir a pista. ¿Reparación exprés o truco aerodinámico?",
      "«Truco de última hora para ganar media décima. Si funciona, mañana la patentamos.»",
      "«Simple ajuste preventivo de temperatura por cómo subió el asfalto.»",
      "«Cinta para sujetar tus preguntas incómodas, Ted. Nos vemos mañana.»",
    )],
    rumor: [per(
      "Estaba grabando junto a la salida de emergencia y casi me choco con un agente famoso saliendo de vuestro hospitality. ¿A quién estáis fichando?",
      "«A alguien que nos va a hacer mucho más rápidos. Y hasta aquí puedo leer.»",
      "«Aquí entra mucha gente a tomar café, Ted. No veas contratos debajo de cada taza.»",
      "«Te recomiendo mirar hacia el box de al lado, que allí sí que tienen lío.»",
    )],
    r: {
      per_titular: "¡Oro puro para el cuaderno! Esto sale esta noche en el programa.",
      per_templado: "Muy diplomático… tendré que buscar el salseo en el garaje de al lado.",
      per_sin_comentarios: "Lo apunto igualmente: «el jefe sonríe y esquiva la pregunta».",
    },
  },
};
