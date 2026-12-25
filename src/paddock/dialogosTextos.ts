// Bancos de texto de los diálogos del paddock (Bloque 5). Solo datos: la lógica de elección,
// interpolación y no repetición vive en dialogos.ts.
//
// Tres capas:
//  1. LINEAS_TEMA / LINEAS_CARACTER: lo que te dice el NPC. Una línea puede traer sus propias
//     respuestas (`o`, por claveTexto) para que lo que contestas encaje con lo que te preguntan.
//  2. OPCIONES: variantes de respuesta genéricas por opción, para cuando la línea no trae las suyas.
//  3. REPLICAS: lo que contesta el NPC después de tu respuesta (con voz propia por carácter en pilotos).
//
// Placeholders válidos: {quien} {equipo} {piloto} {companero} {rival} {pieza} {lapieza} {pos} {circuito}.
import type { Caracter } from "../sim/caracter";

export type Linea = string | { t: string; o?: Record<string, string> };
export type BancoCaracter = Partial<Record<Caracter, string[]>> & { _: string[] };

// ------------------------------------------------------------------ constructores de línea con respuestas propias

export const exp = (t: string, ambicioso: string, prudente: string, esquivo: string): Linea => ({
  t,
  o: { jueves_exp_ambicioso: ambicioso, jueves_exp_prudente: prudente, jueves_exp_esquivo: esquivo },
});
export const duelo = (t: string, igualdad: string, respaldo: string, pista: string): Linea => ({
  t,
  o: { jueves_duelo_igualdad: igualdad, jueves_duelo_respaldo: respaldo, jueves_duelo_pista: pista },
});
export const tec = (t: string, arriesgar: string, validar: string, conservador: string): Linea => ({
  t,
  o: { tec_arriesgar: arriesgar, tec_validar: validar, tec_conservador: conservador },
});
export const jefe = (t: string, alianza: string, denunciar: string, desmarcarse: string): Linea => ({
  t,
  o: { jefe_alianza_si: alianza, jefe_denunciar_fia: denunciar, jefe_desmarcarse: desmarcarse },
});
export const per = (t: string, titular: string, templado: string, sin: string): Linea => ({
  t,
  o: { per_titular: titular, per_templado: templado, per_sin_comentarios: sin },
});

// ------------------------------------------------------------------ 1 · lo que te dice el NPC (por tema)

export const LINEAS_TEMA: Record<string, Linea[]> = {
  // J7 · Invitados VIP de tu patrocinador (el domingo antes de la carrera)
  vip_estrella: [
    "¡Brutal el ruido aquí dentro! Mi agente me dijo que pasara por vuestro box de {circuito} para salir en el plano bueno de la tele. ¿Me enseñas el volante?",
    "Vengo directo del rodaje y todo el mundo me pide fotos, pero yo quiero saber si hoy vais a liar alguna en la salida.",
    "He visto tres cámaras de documental siguiendo a vuestro jefe rival. ¿Vosotros tenéis drama hoy o venís en plan zen?",
    "Mi estilista dice que el mono de {piloto} combina fatal con mis gafas, pero oye, si ganáis me hago fan.",
  ],
  vip_leyenda: [
    "En mi época nos jugábamos la carrera con caja manual y cero telemetría en {circuito}. Hoy miráis la batería hasta en la recta. ¿Cómo lo ves?",
    "Hacía años que no olía goma caliente tan de cerca. Tienes cara de estar rezando por el undercut, ¿me equivoco?",
    "Me han traído vuestros patrocinadores, pero yo vengo a mirar los alerones. ¿El coche muerde de delante o va bailando?",
    "Un consejo gratis de perro viejo: la carrera se gana sin inventar cosas raras en boxes. ¿Cómo tienes a {piloto} hoy?",
  ],
  vip_deportista: [
    "Sé lo que quema la espera diez minutos antes de salir a competir. ¿Cómo manejas la tensión en este muro antes de apagar el semáforo?",
    "Me alucina ver a veinte mecánicos moverse como un reloj en vuestro box. ¿Me dejas asomarme antes de que echen a todo el mundo?",
    "Yo en mi deporte no tengo que preocuparme de que un compañero me cierre en la curva uno. ¿Aquí hay paz hoy o hay chispas?",
    "Vengo con los jefes del patrocinador principal y queríamos ver si hoy toca descorchar algo gordo o sufrir.",
  ],
  vip_patrocinador: [
    "En el consejo de administración preguntan por qué nuestro logo no sale más tiempo en las retransmisiones. ¿Hoy toca adelantamiento épico o qué?",
    "Traigo a cuatro clientes gordos en el hospitality de {circuito}. Cinco minutos tuyos en el garaje nos aseguran la renovación sin regateos.",
    "Estamos encantados con la imagen del equipo, aunque una visita al podio el domingo vendría de cine para cerrar el trimestre.",
    "He oído en la sala VIP que medio paddock anda tanteando pilotos. ¿Vosotros estáis tranquilos o moviendo fichas?",
  ],

  jueves_expectativas: [
    "Arranca {circuito} y todos los ojos están puestos en el techo presupuestario. Tras lo de {pos}, ¿venís a morder desde la FP1 o a salvar los muebles?",
    "El último simulador os dejaba bien parados aquí, pero ya sabemos cómo funciona esto: ¿sandbagging del bueno o de verdad vais a pelear arriba?",
    "Los aficionados piden guerra desde el viernes en {circuito}. ¿Les prometemos resultado gordo o vamos con el discurso de manual?",
    "En la sala de prensa se comenta que este trazado os viene como anillo al dedo. ¿Firmáis repetir lo de {pos} o queréis dar el golpe?",
    exp(
      "Seamos honestos: con el dinero que os estáis gastando y el ruido de pretemporada, ¿no vais un pelín cortos de ritmo?",
      "«Cortos van los que dudan desde la silla. El domingo el cronómetro va a callar muchas bocas.»",
      "«Tenemos un plan técnico claro y vamos dando pasos medidos; aquí se juzga al final del año.»",
      "«Si quieres auditorías, pregunta en finanzas. Yo hablo en pista.»",
    ),
    exp(
      "Los patrocinadores miran la tabla de constructores y yo miro vuestra cara de cansancio. ¿Hay gasolina para dar el salto aquí?",
      "«Gasolina, batería y hambre de sobra: en {circuito} venimos a pelear por todo.»",
      "«Trabajamos sin ruido y con cabeza fría; las prisas en F1 siempre salen caras.»",
      "«Los patrocinadores saben exactamente cuál es nuestro proyecto. Siguiente pregunta.»",
    ),
    exp(
      "Hay quien dice en el paddock que escondéis ritmo en libres para despistar con el mapa eléctrico 2026. ¿Es verdad o no hay más?",
      "«Que sigan haciendo cábalas hasta el sábado por la tarde; nosotros vamos a por todas.»",
      "«Probamos programas distintos de carga como todo el mundo, sin misterios.»",
      "«Si te digo lo que escondemos, deja de ser ventaja.»",
    ),
    exp(
      "Todos los jefes soltáis el mismo rollo corporativo los jueves. Dame una respuesta real sin parecer un folleto de marketing.",
      "«Ahí va: venimos a pasar por encima de los que tenemos delante. Sin folletos.»",
      "«Esto se gana cometiendo menos errores en boxes y cuidando la goma. Así de simple.»",
      "«Una respuesta sin marketing se da con el coche en el parque cerrado.»",
    ),
    exp(
      "La prensa británica os pone por las nubes y la italiana os pide explicaciones cada lunes. ¿A quién hacemos caso en {circuito}?",
      "«A ninguno: leed la clasificación del domingo por la tarde y luego escribís.»",
      "«El ruido de fuera no cambia nuestro trabajo de fábrica ni un milímetro.»",
      "«No leo periódicos durante el gran premio, se duerme mucho mejor.»",
    ),
  ],

  jueves_duelo_interno: [
    "Todo el mundo habla de las reglas internas entre {piloto} y {companero}. Si se encuentran en pista en {circuito}, ¿hay vía libre o llamada por radio?",
    "Si el domingo vais P3 y P4 y {companero} viene más rápido con goma fresca, ¿aplicamos órdenes de equipo o dejamos que salten chispas?",
    "Dicen por el pit lane que el coche se está desarrollando más al gusto de {piloto} que de {companero}. ¿Cómo está la paz en el garaje?",
    "Con lo apretado que está el mundial, ¿quién manda de verdad en las reuniones técnicas: {piloto} o {companero}?",
    duelo(
      "Me cuentan que en vuestro box hay más tensión que en una salida con lluvia en {circuito}. ¿Quién encendió la mecha?",
      "«Tensión competitiva sana: {piloto} y {companero} tienen exactamente el mismo coche y reglas claras.»",
      "«No hay mecha alguna: {piloto} está marcando el ritmo del proyecto y vamos con él.»",
      "«Que se dejen la piel en pista limpiamente; fuera del casco hay cero dramas.»",
    ),
    duelo(
      "Si a mitad de carrera toca sacrificar la estrategia de uno para proteger al otro del undercut rival, ¿a quién llamas primero a boxes?",
      "«Al que vaya delante en pista o tenga mejor estrategia; no hay favoritismos previos.»",
      "«En caso de duda, protegemos la carrera de {piloto}, que es quien lidera nuestra apuesta.»",
      "«Eso lo decide el muro en tiempo real según el tráfico, no el jueves ante los micros.»",
    ),
    duelo(
      "Un mecánico me confesó sin querer que {piloto} y {companero} ya casi ni cruzan palabra en el camión. ¿Verdad o leyenda urbana?",
      "«Leyenda urbana total. Se respetan, compiten al límite y suman para el equipo.»",
      "«Son rivales duros con el mismo mono, y {piloto} no regala ni una décima a nadie.»",
      "«Mientras ambos traigan el coche entero con puntos el domingo, no necesito que se vayan de cañas.»",
    ),
    duelo(
      "¿Qué pasa si {piloto} y {companero} se tocan el domingo haciendo el ridículo en directo? ¿Quién paga el alerón de carbono?",
      "«Nos sentamos los tres con la telemetría delante y se aclara puertas adentro.»",
      "«Quien cierre sin espacio responde, y ya tengo bastante claro quién tiene el respaldo hoy.»",
      "«Si corren fuerte puede pasar, pero saben perfectamente dónde está el límite de no tocarse.»",
    ),
  ],



  tecnico_paquete: [
    "Jefe, ya tenemos {lapieza} montado en el caballete. En el CFD da ganancia clara, pero si lo forzamos en {circuito} puede sufrir la fiabilidad.",
    "Luz verde para {lapieza}. Podemos salir agresivos desde FP1 a por todas, validar paso a paso en tandas cortas o guardarlo en la caja.",
    "Los números de fábrica con {lapieza} ilusionan, pero en este asfalto con baches puede rebotar más de la cuenta.",
    tec(
      "Ojo: {lapieza} nos da casi décima y media por vuelta, pero deja la trasera muy nerviosa y castiga el cambio en los pianos de {circuito}.",
      "«Décima y media son tres puestos en parrilla. Móntalo al límite y que {piloto} lo dome.»",
      "«Primero una tanda comparativa con sensores de flujo; el sábado decidimos con datos.»",
      "«Si compromete la fiabilidad y los pianos, dejamos la especificación segura.»",
    ),
    tec(
      "El director de aerodinámica jura por su vida que {lapieza} funciona; el ingeniero de pista dice que el simulador miente más que habla. ¿A quién escuchamos?",
      "«A fábrica: quiero ese extra de agarre en el coche ya mismo aunque haya riesgo.»",
      "«Correlación cruzada en libres: pintamos con parafina y que decida el crono.»",
      "«A pista: prefiero un coche predecible y entero hasta la última vuelta.»",
    ),
    tec(
      "Con {lapieza} las cámaras de los rivales no se despegan de nuestro garaje. Podemos exprimirlo desde el minuto uno o disimular ritmo.",
      "«A exprimirlo desde el viernes. Que nos vean delante y se pongan nerviosos.»",
      "«Lo validamos sin enseñar el mapa motor bueno hasta clasificación.»",
      "«Bajamos carga y conservamos mecánica; este domingo se gana terminando.»",
    ),
  ],



  jefe_alianza: [
    jefe(
      "Un minuto sin micros delante: en la comisión de la semana que viene se vota el límite de flexibilidad y las pruebas de carga. Si {equipo} y vosotros vais juntos, salimos ganando.",
      "«Trato hecho. Votamos juntos y nos cubrimos las espaldas en la comisión.»",
      "«Paso de pactos de pasillo. Y ya que estamos, hoy pido a la FIA revisar vuestro {pieza}.»",
      "«Preferimos mantener nuestro voto independiente y fuera de bloques políticos.»",
    ),
    jefe(
      "Los gigantes quieren cambiar la norma a mitad de temporada para frenar a los demás. Si {equipo} apoya vuestra postura hoy, ¿contamos con vosotros?",
      "«Contad con nosotros. Más vale frenar juntos las ocurrencias de despacho.»",
      "«Quien cambia cosas raras sois vosotros con ese {pieza}. Hoy va a comisarios.»",
      "«Cada escudería defenderá lo suyo en la votación; no firmamos pactos.»",
    ),
    jefe(
      "Tengo información jugosa sobre cómo un rival común está bordeando la regla de la batería. Me guardo tu secreto si en la votación de neumáticos remamos juntos.",
      "«Pacto cerrado: información y voto coordinado durante las próximas carreras.»",
      "«Ese chantaje de mercadillo te lo ahorras. Y que la FIA mire tu {pieza} hoy.»",
      "«No compro dosieres de pasillo ni vendo votos. Suerte en pista.»",
    ),
  ],

  jefe_sospecha_fia: [
    jefe(
      "He visto a tu jefe aerodinámico mirando nuestro {pieza} de {equipo} demasiado cerca en la parrilla. ¿Vais a montar un circo o hablamos como adultos?",
      "«Falsa alarma, era pura curiosidad de colegas. Cerramos el asunto.»",
      "«No es un circo: es una protesta formal. Hoy mismo lo verifica la FIA.»",
      "«Mis ingenieros miran lo que pasa delante de sus narices. Sin más comentarios.»",
    ),
    jefe(
      "Qué casualidad: {equipo} mete tres décimas en recta en {circuito} y de golpe alguien filtra rumores sobre nuestro {pieza}. ¿Tienes algo que decirme a la cara?",
      "«Solo que enhorabuena por la mejora; de mi garaje no ha salido ninguna denuncia.»",
      "«Te lo digo a la cara: ese {pieza} es ilegal y hoy lo comprueba la FIA.»",
      "«El paddock habla mucho, yo me ocupo únicamente de mis dos coches.»",
    ),
    jefe(
      "Como presentes una aclaración técnica por nuestro {pieza} sin pruebas reales, en la siguiente carrera te miro hasta los tapones de las válvulas.",
      "«Tranquilo, no hay guerra. Busquemos una tregua y dejemos trabajar a los mecánicos.»",
      "«Pues empieza a buscar el reglamento, porque la consulta FIA sale hoy mismo.»",
      "«No acepto amenazas ni adelanto mis movimientos. Buenos días.»",
    ),
  ],

  jefe_tension: [
    jefe(
      "Llevamos media temporada tirándonos dardos en prensa y en {equipo} ya estamos hartos. ¿Firmamos tregua limpia o seguimos hasta acabar en los tribunales?",
      "«Tregua limpia. Bajamos la temperatura y nos medimos solo con el crono.»",
      "«Seguimos, porque vuestro {pieza} sigue oliendo raro y hoy va a la FIA.»",
      "«Ni tregua ni abrazos falsos. Cada equipo en su sitio y adiós.»",
    ),
    jefe(
      "Lo que ha pasado entre nosotros todavía escuece en {equipo}. Hoy tienes oportunidad de cerrar la herida o de abrirla todavía más.",
      "«Cerramos la herida aquí. Fue un lance de carrera y toca mirar adelante.»",
      "«Si os escuece, preparaos para cuando la FIA revise vuestro {pieza}.»",
      "«Eso es pasado; no tengo nada más que discutir contigo.»",
    ),
    jefe(
      "Cada vez que nos cruzamos delante de las cámaras de televisión tenemos que fingir educación. Dime ya si vamos a trabajar en paz o en guerra abierta.",
      "«Paz profesional. Nos respetamos en la comisión y peleamos en pista.»",
      "«Guerra abierta en comisarios, empezando por esa pieza vuestra.»",
      "«No necesito llevarme bien contigo para dirigir mi escudería.»",
    ),
  ],




  gala_jefe_tension: [
    "Bonito esmoquin para llevar media temporada tirándonos puñales en la prensa, ¿eh? En {equipo} no olvidamos ni una. ¿Paz o seguimos en marzo?",
    "Entre copas de champán todos parecemos amigos, pero sabemos cómo acabó lo de este año con {equipo}. ¿Bajamos el hacha antes del invierno?",
    "Las cámaras de la gala nos enfocan sonriendo, así que aprovechemos: ¿borrón de rencillas o nos vemos en los comisarios desde Australia?",
    "Dejemos los discursos para el escenario: entre {equipo} y vosotros saltaron chispas todo el campeonato. ¿Cómo quieres empezar la próxima?",
  ],
  gala_jefe_balance: [
    "Vaya maratón de temporada hemos sobrevivido. En {equipo} ya miramos las votaciones de invierno: si vamos juntos, nos respetan todos.",
    "Antes de que se abra la veda del mercado mañana, en {equipo} queríamos saber si podemos coordinar postura en la comisión técnica.",
    "Felicidades por llegar enteros al brindis final. De cara a los test de Barcelona, a {equipo} le interesaría tener un aliado serio en despachos.",
    "En estas mesas se arreglan más cosas que en diez reuniones oficiales de la FIA. ¿Cómo ves el reparto de fuerzas para el año que viene?",
  ],
};

// ------------------------------------------------------------------ líneas con voz propia (piloto / rival)

export const LINEAS_CARACTER: Record<string, BancoCaracter> = {
  mi_piloto_molesto: {
    _: [
      "Jefe, tenemos que hablar sin cámaras. Estamos regalando décimas por todos lados y así no aguanto toda la temporada.",
      "Me llegan demasiadas excusas desde el muro y pocas respuestas reales en el coche. ¿Cuál es el plan de verdad?",
      "O apretamos en fábrica de una vez o me voy a plantear muy en serio qué estoy haciendo aquí.",
    ],
    calmado: [
      "No soy de gritar por radio, pero llevo demasiadas carreras remando con un coche impredecible. Necesito soluciones concretas.",
      "Confío en el equipo, pero si seguimos prometiendo mejoras que no llegan, me cuesta mantener la calma.",
      "Prefiero decírtelo bajito y a la cara: necesito sentir que este garaje reacciona ya.",
    ],
    quejica: [
      "¡Así no hay quien conduzca! El coche subvira en la entrada, derrapa en la salida y encima me pedís ritmo de clasificación.",
      "Parece que llevo un carrito de la compra con alerón. ¡Haced algo ya o me quedo afónico por radio!",
      "Cada vez que me quejo me respondéis «we are checking». ¡Llevo tres carreras esperando respuesta!",
    ],
    volcanico: [
      "¡Estoy harto de hacer de espectador mientras nos pasan por fuera hasta en las rectas! ¡O cambia esto hoy o exploto!",
      "Me hierve la sangre perdiendo puntos estúpidos cada domingo. ¡Dame un coche que muerda ya!",
      "Te aviso por respeto antes de hablar delante de los micrófonos: si esto sigue igual, hoy salta la banca.",
    ],
    cerebral: [
      "He cruzado los datos de las últimas rondas y estamos perdiendo en la misma ventana térmica una y otra vez. ¿Nadie lo ve?",
      "Fríamente: me estáis pidiendo tiempos de podio con herramientas de mitad de parrilla. Hay que cambiar prioridades.",
      "Tengo doce gráficos explicando dónde nos equivocamos en estrategia. Te resumo el titular: reaccionamos tarde.",
    ],
    socarron: [
      "Bueno, jefe, ¿hoy toca hacer turismo mirando difusores ajenos o traéis por fin algo que agarre en las curvas?",
      "De tanto decir «el coche tiene potencial» en entrevistas me va a fichar el departamento de marketing.",
      "Si nuestro ritmo de carrera fuera un chiste, ni el periodista más aburrido se reiría.",
    ],
    novato: [
      "Sé que todavía pago el peaje de ser nuevo, jefe, pero cuando todo se tuerce siento que me dejáis remando solo.",
      "No quiero sonar desagradecido, pero necesito notar que seguís apostando por mí y por mi lado del box.",
      "Cuando acierto todo son abrazos y cuando el coche falla me miráis raro. Háblame claro, por favor.",
    ],
    autocritico: [
      "Sé que cometí fallos que nos costaron puntos, pero estoy bloqueado con este balance y necesito ayuda real del muro.",
      "Asumo mi parte de culpa sin problema, pero si no cambiamos nada en el coche nos vamos a hundir juntos.",
      "Dime a la cara si piensas que el problema soy yo. Prefiero oírlo aquí que leerlo en un titular.",
    ],
  },
  mi_piloto_promesa_rota: {
    _: [
      "Todavía me acuerdo de lo que prometiste la última carrera y no cumpliste. En este garaje la palabra debería valer algo, jefe.",
      "Hiciste mucho ruido prometiendo resultados que luego no llegaron. La prensa se acuerda, y yo todavía más.",
      "Aquí sigo esperando aquello que nos aseguraste el jueves pasado. ¿Era de verdad o solo teatro para las cámaras?",
    ],
    calmado: [
      "No voy a montar un espectáculo, pero incumplir lo que prometiste la última ronda ha dejado huella en el vestuario.",
      "Me pediste confianza a cambio de una promesa y fallamos. Si hoy me das tu palabra otra vez, que sea de verdad.",
    ],
    quejica: [
      "¡Nos vendiste la moto la semana pasada y luego nos comimos un rosco! ¡Ya no me creo ni el parte meteorológico del muro!",
      "¡Prometiste mejoras y seguimos igual o peor! ¿De verdad esperas que sonría para los patrocinadores?",
    ],
    volcanico: [
      "¡Si vuelves a prometer en falso delante mío o de la prensa, te juro que me bajo del coche en directo!",
      "¡Me la jugué confiando en tu palabra y quedamos en ridículo! Menos promesas baratas y más hechos.",
    ],
    cerebral: [
      "La credibilidad de un equipo se mide comparando lo que promete con lo que entrega. En la última ronda suspendimos.",
      "Prometer sin respaldo técnico solo añade presión inútil sobre los pilotos. Espero que hayas aprendido la lección.",
    ],
    socarron: [
      "Qué bonita quedó la promesa de la última carrera… lástima que la realidad no leyera tu guion.",
      "¿Hoy también toca prometer maravillas o probamos a cumplir primero lo de la semana pasada?",
    ],
    novato: [
      "Me ilusioné de verdad con lo que prometiste y luego me llevé un palo tremendo. No juegues así con nosotros, jefe.",
      "Todavía estoy aprendiendo cómo funciona la F1, pero sé perfectamente cuándo una promesa se queda en humo.",
    ],
    autocritico: [
      "Quizá yo tampoco estuve perfecto, pero vendiste algo que no teníamos y ahora nos señalan a todos.",
      "Me pesa que no saliera lo que prometiste. Necesito hechos claros hoy para recuperar la fe.",
    ],
  },
  mi_piloto_motivado: {
    _: [
      "El coche va fino, la cabeza está en el sitio y tengo unas ganas tremendas de salir a morder en {circuito}.",
      "Me siento imparable hoy. Dame pista libre en Q3 y te traigo algo digno de enmarcar.",
      "Hoy no necesito discursos ni café: necesito luz verde al final del pit lane.",
    ],
    calmado: [
      "Sensaciones buenísimas desde el simulador. Si ejecutamos limpio en boxes, vamos a hacer mucho daño hoy.",
      "Todo está en su ventana exacta. Calma, precisión y a sumar fuerte.",
    ],
    quejica: [
      "Por una vez no tengo ni una sola queja del tren delantero… y eso hasta me asusta. ¡No toquéis nada!",
      "¡El coche gira por fin donde apunto! Como la líen los estrategas ahora, les tiro la radio a la piscina.",
    ],
    volcanico: [
      "¡Estoy enchufadísimo! ¡Suelta los frenos que hoy me como los bordillos y a cualquiera que se ponga delante!",
      "¡Hoy salimos a arrasar! Que miren por el retrovisor porque no pienso levantar el pie.",
    ],
    cerebral: [
      "El balance está en la ventana óptima de temperatura y degradación. Si clavamos el undercut, el fin de semana es nuestro.",
      "Tengo estudiado cada metro de {circuito} y el coche acompaña. Hoy toca ejecución quirúrgica.",
    ],
    socarron: [
      "Aprovecha para sacarme una foto sonriendo, jefe, que este coche hasta parece fácil de llevar hoy.",
      "He saludado al jefe rival con una sonrisa de oreja a oreja; casi se atraganta con el café.",
    ],
    novato: [
      "¡Cada vuelta siento el límite más cerca y más natural! Gracias por confiar en mí, vamos a dar la campanada.",
      "¡Hoy no me asusta ningún campeón en la parrilla! Estoy disfrutando como un enano.",
    ],
    autocritico: [
      "He pulido los fallos de las últimas citas y me siento rapidísimo y limpio. Hoy no hay excusas.",
      "Me siento en deuda con el garaje por el curro que os habéis pegado y hoy os lo devuelvo en pista.",
    ],
  },
  mi_piloto_peticion: {
    _: [
      "Antes de salir quería alinear contigo un detalle de reglajes y estrategia para no ir a ciegas.",
      "Dame prioridad en aire limpio cuando toque salir a clasificar; en este trazado el tráfico te arruina el sábado.",
      "Tengo un par de ideas para exprimir mejor la entrega de batería en el sector rápido.",
    ],
    calmado: [
      "Si me dejas rodar una tanda larga sin tráfico en libres, te traigo el mapa exacto de degradación para el domingo.",
      "Solo te pido estabilidad atrás en las frenadas fuertes; de los tiempos ya me encargo yo.",
    ],
    quejica: [
      "Necesito que el morro muerda más en curva lenta, si no me paso media vuelta peleándome con el volante.",
      "A ver si hoy acertamos con la presión de gomas, porque en la última carrera parecían globos de feria.",
    ],
    volcanico: [
      "Dame un reglaje agresivo para clasificar delante y el domingo me encargo yo de defenderlo a cuchillo.",
      "Si salimos a conservar el sábado nos pasan por encima; quiero ir al límite desde la primera vuelta.",
    ],
    cerebral: [
      "Viendo el histórico de degradación en {circuito}, nos conviene sacrificar un blando menos hoy para guardar medios frescos el domingo.",
      "Necesito que el ingeniero me dé diferencias reales por sector en vez de mensajes genéricos de ánimo.",
    ],
    socarron: [
      "Solo pido dos cosas sencillas: coche que gire y que las cuatro tuercas entren a la primera en la parada.",
      "Dame aire limpio en clasificación y te prometo no salir en ningún vídeo de bloqueos vergonzosos.",
    ],
    novato: [
      "¿Podemos repasar las referencias de frenada antes de salir? Quiero clavar el primer intento sin bloqueos.",
      "Si me dais dos vueltas de margen para coger confianza con el agarre nuevo, luego aprieto al máximo.",
    ],
    autocritico: [
      "Quiero ensayar el procedimiento de salida dos veces más hoy; ahí perdí décimas tontas la semana pasada.",
      "Dime sin filtros dónde ves que pierdo tiempo frente a {companero} y lo corrijo hoy mismo.",
    ],
  },
  mi_piloto_euforia: {
    _: [
      "¡Qué barbaridad de fin de semana! Todo el box merece salir a hombros del circuito.",
      "Cuando el coche, el muro y la cabeza van a una, pasan cosas así. ¡Guárdalo en la memoria, jefe!",
    ],
    calmado: [
      "Ejecución impecable sin hacer ruido innecesario. Así es como se ganan los campeonatos largos.",
      "Gran paso adelante de todo el equipo. Lo celebramos hoy y mañana seguimos apretando.",
    ],
    volcanico: [
      "¡¡VAMOS!! ¡Que tome nota todo el paddock de quién manda cuando tenemos armas para pelear!!",
      "¡¡Brutal!! ¡Hoy no nos paraba ni un muro de hormigón!",
    ],
    socarron: [
      "No ha estado mal para un equipo del que dudaban en pretemporada, ¿eh? Hoy la cena la paga el muro.",
      "Apuntad el día de hoy en el calendario, que hasta el jefe rival ha tenido que aplaudir.",
    ],
    novato: [
      "¡Todavía me tiemblan las manos! Jamás pensé vivir un domingo así tan pronto.",
      "¡Decidme que esto no es una simulación del martes y que ha pasado de verdad!",
    ],
    cerebral: [
      "Leímos la ventana de parada mejor que toda la parrilla. Resultado redondo de principio a fin.",
      "Todo lo que simulamos el jueves salió clavado el domingo. Ingeniería y pista en armonía perfecta.",
    ],
    autocritico: [
      "Por fin siento que no dejé ni una décima en la mesa. Qué alivio y qué orgullo de equipo.",
      "Hoy sí salió todo limpio. Prometo disfrutarlo al menos hasta mañana por la mañana.",
    ],
    quejica: [
      "¡¿Veis?! ¡Cuando el coche frena y la estrategia no inventa cosas raras, volamos!",
      "¡Por fin una redonda sin sustos en boxes! Que sea la tónica de todo el año.",
    ],
  },
  mi_piloto_balance: {
    _: [
      "Toca pasar página con frialdad, exprimir la telemetría y llegar más fuertes a la próxima ronda.",
      "Un mal domingo no define el campeonato, aunque jode dejar puntos por el camino.",
    ],
    calmado: [
      "No salió todo de cara, así que analizamos los datos sin drama y a trabajar para la siguiente.",
      "Días así curten al equipo. Cabeza fría y foco en las mejoras que vienen.",
    ],
    volcanico: [
      "¡Qué rabia regalar puntos así! En la próxima salgo con el cuchillo entre los dientes desde la FP1.",
      "Me quema por dentro acabar así cuando había coche para mucho más.",
    ],
    socarron: [
      "Bueno, al menos volvemos con las cuatro ruedas puestas y sin multas de la FIA. Algo es algo.",
      "Otro día picando piedra en la oficina. Mañana me río, hoy todavía pica.",
    ],
    cerebral: [
      "La telemetría señala exactamente dónde perdimos la ventana de goma. Es corregible antes del viernes que viene.",
      "Conclusión incómoda pero útil: necesitamos afinar el ritmo en tráfico antes de la siguiente cita.",
    ],
    autocritico: [
      "Pude sacar un par de puestos más en el segundo relevo. Me lo apunto sin excusas.",
      "Asumo mi parte en los errores de hoy; toca currar el doble esta semana.",
    ],
    novato: [
      "Fue una carrera durísima, pero siento que aprendí más peleando atrás que en diez tests.",
      "Cometí fallos de novato bajo presión. Repasamos los vídeos y no me vuelve a pasar.",
    ],
    quejica: [
      "Sufrimos muchísimo con la degradación y nadie nos cubrió del undercut. Hay que darle una vuelta seria.",
      "Siempre se tuerce algo cuando mejor vamos. Necesitamos fiabilidad de estrategia ya.",
    ],
  },
  rival_pique: {
    _: [
      "Dile a {piloto} que la próxima vez use los espejos retrovisores antes de tirarme el coche encima.",
      "Lo que hizo {piloto} en pista no se olvida fácilmente. En la próxima frenada ajustamos cuentas.",
      "Si {piloto} vuelve a echarme hacia la línea blanca, esta vez no pienso levantar el pie.",
      "Entre {piloto} y yo ya hay demasiados roces acumulados; alguien tendrá que ceder y te aseguro que no seré yo.",
    ],
    calmado: [
      "Respeto a {piloto}, pero en el último duelo se pasó tres pueblos de optimista. En pista nos volveremos a encontrar.",
      "Soy muy educado fuera del casco, pero avisa a {piloto} de que la próxima vez no dejaré ni un centímetro extra.",
    ],
    quejica: [
      "¡Es de chiste que los comisarios no sancionaran a {piloto}! Si vuelve a cerrarme así, acabamos los dos en la grava.",
      "¡Lo de {piloto} defendiendo posición es un peligro público! ¿Tenéis cartas blancas en la FIA o qué?",
    ],
    volcanico: [
      "¡Avisa a {piloto} de que en la primera curva de {circuito} no me aparto ni medio metro!",
      "Dile a {piloto} que se prepare, porque me va a ver en el retrovisor hasta en sus pesadillas.",
    ],
    cerebral: [
      "He revisado las imágenes de {piloto} cerrando la trazada: roza el reglamento cada vez. Ya sé cómo anticiparlo.",
      "Hay un patrón claro en cómo defiende {piloto} bajo presión. En pista sabré explotarlo.",
    ],
    socarron: [
      "Precioso el toque de pintura con {piloto}, casi nos hacemos amigos para el episodio de Netflix.",
      "Lo nuestro con {piloto} ya parece una serie turca: mucho drama por radio y cero solución.",
    ],
    novato: [
      "Respeto la trayectoria de {piloto}, pero no pienso dejarme intimidar por veteranía en la frenada.",
      "Me da igual cuántos títulos o carreras lleve {piloto}: el metro de asfalto es mío si gano el interior.",
    ],
    autocritico: [
      "Quizá yo también apuré demasiado al entrar, pero {piloto} me cerró cuando ya tenía el coche metido.",
      "Nos calentamos los dos más de la cuenta, aunque con {piloto} siempre saltan chispas.",
    ],
  },
  rival_tanteo: {
    _: [
      "Qué interesante cómo está creciendo vuestro proyecto este año. En este paddock todo el mundo escucha ofertas serias.",
      "Hablemos sin micrófonos cerca: en {equipo} estoy bien, pero ningún piloto ambicioso cierra puertas.",
      "Si de verdad estáis pensando en mover el mercado, dime qué ofrecéis distinto al resto de la parrilla.",
      "Me gusta ver equipos que empujan sin miedo. Cuéntame qué tenéis en mente para el próximo coche.",
    ],
    calmado: [
      "En {equipo} me tratan bien, pero en Fórmula 1 siempre conviene escuchar a los proyectos serios y estables.",
      "No tengo prisa por decidir mi futuro, aunque me intriga hacia dónde vais.",
    ],
    quejica: [
      "En {equipo} a veces siento que hablo contra una pared en las reuniones técnicas. Da envidia ver buen ambiente fuera.",
      "Me tienen harto pidiéndome milagros cada domingo sin evolucionar el coche. Te escucho.",
    ],
    volcanico: [
      "Yo solo quiero un coche ganador para morder arriba desde marzo. Si tenéis armas, hablamos en serio.",
      "Dame una sola razón sólida para dejar {equipo} y me la estudio esta noche.",
    ],
    cerebral: [
      "He seguido vuestra curva de evoluciones desde Barcelona: muy inteligente. ¿Tenéis estructura para dar el salto grande?",
      "Me interesan los datos de vuestro proyecto a dos años, no los discursos bonitos.",
    ],
    socarron: [
      "¿Vienes a saludar por cortesía o llevas un precontrato escondido debajo de la gorra?",
      "Si me vas a tentar para fichar, al menos invítame a un café que no sepa a gasolina.",
    ],
    novato: [
      "¡Hola! Admiro un montón cómo trabajáis desde fuera. ¿De verdad habría hueco para alguien con hambre en vuestro box?",
      "¿Me estás tanteando en serio? Perdona la cara, ¡me pillas totalmente por sorpresa!",
    ],
    autocritico: [
      "Sé que todavía tengo mucho que pulir en {equipo}, pero nunca viene mal saber qué puertas podrían abrirse.",
      "No soy un piloto fácil cuando el coche falla, aviso desde ya. ¿Aun así te interesa hablar?",
    ],
  },
  gala_mi_piloto_molesto: {
    _: [
      "Mucho champán y mucha etiqueta, jefe, pero el año ha sido duro. Dime que en invierno vamos a dar un salto real.",
      "Sonrío para la foto oficial por respeto a los mecánicos, pero si no cambia el coche en marzo tendremos un problema.",
      "Te lo digo antes de que acabe la noche: necesito hechos en fábrica, no otra ronda de promesas vacías.",
    ],
    calmado: ["Hoy toca guardar las formas en la gala, pero en enero quiero ver un plan sólido para corregir lo que falló este año."],
    quejica: ["Mucha orquesta y mucho esmoquin, pero sufrimos demasiado cada domingo. ¡O arreglamos el coche en invierno o el año que viene lloramos!"],
    volcanico: ["Me cuesta brindar con sonrisa falsa tras una temporada así. ¡Dame un misil en marzo o se arma!"],
    cerebral: ["Los números del año dejan claro dónde perdimos puntos frente a los rivales. ¿Cuál es la hoja de ruta técnica de invierno?"],
    socarron: ["Al menos en la cena no se sobrecalientan las gomas traseras… aunque ya toca hablar en serio del coche nuevo."],
    novato: ["Ha sido un año duro para debutar entre tanta presión, jefe. Solo dime que seguís creyendo en mí."],
    autocritico: ["Sé que no estuve perfecto todo el año, pero necesitamos volver de cero en marzo con mejores armas."],
  },
  gala_mi_piloto_euforia: {
    _: [
      "¡Qué noche y qué temporada de locos hemos cerrado, jefe! Así da gusto ponerse el esmoquin y brindar hasta el amanecer.",
      "Os lo dije en marzo y nadie se lo creía. ¡Hoy paga el muro todas las rondas!",
      "Este traje de gala me lo pongo todos los diciembres si el resultado sigue siendo así.",
    ],
    calmado: ["Orgullo enorme por lo que construimos juntos este año. Si mantenemos el nivel en fábrica, repetimos alegría."],
    quejica: ["¡Por fin una gala sin caras largas mirando la tabla desde abajo! No soltemos el acelerador en invierno."],
    volcanico: ["¡Temporadón salvaje! Ya estoy tachando los días del calendario para subirme al coche nuevo y volver a arrasar."],
    cerebral: ["Cada decisión de estrategia y desarrollo dio frutos este año. Tenemos una base de oro para marzo."],
    socarron: ["Qué bien nos sienta la pajarita cuando hay trofeos en el centro de la mesa. ¿Quién abre la siguiente botella?"],
    novato: ["¡Todavía pienso que me voy a despertar en el simulador! Gracias por darme alas desde el primer día."],
    autocritico: ["Siento que he madurado muchísimo como piloto este año. Qué paz mental cerrar así la temporada."],
  },
  gala_mi_piloto_balance: {
    _: [
      "Se baja el telón, jefe. Toca brindar por lo aprendido y apretar tuercas desde mañana para el coche nuevo.",
      "Temporada de luces y sombras que nos deja exactamente con el hambre justa para volver mordiendo.",
      "Mira la mesa de los campeones celebrando… el año que viene les quitamos el sitio.",
    ],
    calmado: ["Año instructivo con momentos muy sólidos. Si acertamos con las evoluciones de invierno, damos el salto."],
    quejica: ["Tuvimos días brillantes y otros para tirar al mar. Ojalá el invierno nos traiga consistencia de verdad."],
    volcanico: ["Me voy con ganas de revancha. En cuanto abran los test de Barcelona, a por todas."],
    cerebral: ["Buen cierre de ciclo. Si pulimos la gestión de carrera en invierno, podemos escalar varios puestos."],
    socarron: ["Otro calendario entero sobrevivido sin perder el sentido del humor. ¿Qué fichajes o inventos tienes en mente?"],
    novato: ["Impresiona ver a toda la parrilla junta de etiqueta. Tengo unas ganas locas de empezar la pretemporada."],
    autocritico: ["Me llevo unos cuantos deberes personales apuntados para invierno, pero muy agradecido al garaje."],
  },
  gala_rival_pique: {
    _: [
      "Vaya colección de roces con {piloto} este año. Hoy vamos de etiqueta, pero en la curva uno de marzo nos acordamos seguro.",
      "Esta noche {piloto} y yo posamos juntos para la foto oficial; mañana volvemos a ser enemigos declarados.",
      "Brindemos hoy como caballeros y en pretemporada nos volvemos a enseñar el alerón.",
    ],
    calmado: ["Con el traje puesto todo parece más pacífico, pero los duelos con {piloto} fueron al límite absoluto."],
    quejica: ["Dile a {piloto} que esta noche no hace falta cerrarme el paso para coger canapés en la barra."],
    volcanico: ["¡Mucha sonrisa falsa en la sala, pero lo de {piloto} este año no se olvida! En marzo vuelvo el doble de agresivo."],
    cerebral: ["Temporada muy instructiva contra {piloto}. Ya tengo bien anotadas sus manías en frenada para la próxima."],
    socarron: ["Qué raro ver a vuestro piloto sin casco y sin intentar mandarme a la escapatoria. ¿Tregua por una noche?"],
    novato: ["Aprendí muchísimo peleando rueda con rueda contra {piloto}, aunque nos faltó pintura en los pontones."],
    autocritico: ["Nos dimos estopa de la buena con {piloto} todo el año, y yo también puse lo mío. Buen espectáculo al menos."],
  },
  gala_rival_mercado: {
    _: [
      "Buenas noches, jefe. Mañana abre oficialmente la locura del mercado y nunca viene mal saber qué planes tenéis.",
      "La gala es el mejor sitio del mundo para hablar de asientos futuros mientras nadie mira. ¿Hablamos?",
      "En {equipo} estoy a gusto, pero un proyecto ganador siempre hace pensar a cualquier piloto.",
    ],
    calmado: ["Enhorabuena por el año. En {equipo} estoy bien, pero una charla tranquila con café nunca sobra."],
    quejica: ["A veces miro vuestro box y veo la ambición que echo de menos en el mío. Qué ganas de ver moverse el mercado."],
    volcanico: ["Solo quiero un volante con opciones reales de ganar carreras. Si tenéis ese coche en marzo, ya sabes."],
    cerebral: ["Me llamó mucho la atención vuestra progresión técnica durante el año. Si buscáis talento ambicioso, escucho."],
    socarron: ["Aprovecha que mi jefe está distraído mirando el escenario… ¿brindamos o me enseñas un contrato en la servilleta?"],
    novato: ["¡Qué noche tan alucinante! Me encantaría saber cómo trabajáis dentro; desde fuera dais muy buena pinta."],
    autocritico: ["Quiero dar un paso adelante serio el año que viene, sea en {equipo} o donde pueda crecer más."],
  },
};

// ------------------------------------------------------------------ 2 · tu respuesta, por opción

export const OPCIONES: Record<string, string[]> = {
  vip_garaje: [
    "«Pasa dentro y te enseño el cockpit de cerca; saluda a los mecánicos que se lo curran como bestias.»",
    "«Ven al garaje un momento: verás las entrañas del coche antes de que echen los biombos.»",
    "«Nada como sentir el rugido desde dentro del box. Acompáñame cinco minutos.»",
  ],
  vip_contactos: [
    "«Tú que tienes oído en todas las mesas VIP… ¿qué rumor picante corre hoy sobre otros equipos?»",
    "«Cuéntame bajito: ¿qué agente anda moviendo sillas en el hospitality esta mañana?»",
    "«Seguro que en la zona VIP se suelta la lengua más que en el pit lane. ¿Algún chivatazo?»",
  ],
  vip_saludo: [
    "«Un placer tenerte aquí. Disfruta la carrera, que hoy nos toca sudar en el muro.»",
    "«Gracias por la visita; te dejo bien atendido mientras corro a revisar estrategia.»",
    "«Encantado de saludarte. Luego nos vemos si sale todo bien el domingo.»",
  ],
  jueves_exp_ambicioso: [
    "«Venimos a morder arriba desde el viernes. No hacemos kilómetros para pasear logos.»",
    "«Nuestro objetivo es el resultado gordo; quien quiera pararnos, que corra más.»",
    "«No nos escondemos: queremos estar en la pelea grande este domingo.»",
  ],
  jueves_exp_prudente: [
    "«Paso a paso: entender las gomas, clavar la estrategia y sumar todo lo que dé el coche.»",
    "«Sin vender humo los jueves: hacemos limpio nuestro trabajo y el domingo echamos cuentas.»",
    "«Objetivo realista y serio: cero errores y aprovechar cualquier hueco en pista.»",
  ],
  jueves_exp_esquivo: [
    "«Hablar los jueves no suma ni un punto. Que conteste el cronómetro.»",
    "«Mi trabajo está en el muro de boxes, no regalando titulares fáciles.»",
    "«Buena pregunta. La respuesta la tienes el domingo cuando baje la bandera.»",
  ],
  jueves_duelo_igualdad: [
    "«Material idéntico para {piloto} y {companero} y libertad limpia para competir.»",
    "«Mismas piezas, mismas reglas y cero favoritos; quien vaya más rápido se lo lleva.»",
    "«Aquí no hay primer y segundo piloto por decreto; manda la pista en igualdad.»",
  ],
  jueves_duelo_respaldo: [
    "«{piloto} está marcando el camino y hoy nuestra prioridad estratégica es arroparle.»",
    "«No me escondo: hoy miramos primero por {piloto}, que se ha ganado la referencia.»",
    "«Cuando hay que sumar fuerte, cerramos filas con {piloto}.»",
  ],
  jueves_duelo_pista: [
    "«Que se peleen con respeto y nos traigan ambos coches enteros con puntos.»",
    "«La pista ordenará a cada uno; mientras sumen para el equipo, adelante.»",
    "«Menos teatro por radio y más adelantamientos limpios.»",
  ],
  tec_arriesgar: [
    "«A por todas: montamos la configuración agresiva desde ya y asumimos el riesgo.»",
    "«Todo al rojo: quiero esa ganancia de ritmo aunque sufran las piezas.»",
    "«Saca el bisturí y pon el coche al límite; si sale mal, la responsabilidad es mía.»",
  ],
  tec_validar: [
    "«Correlación primero: hacemos tanda de sensores en libres para clavar el reglaje antes de jugárnosla.»",
    "«Datos antes que fe: comparamos configuraciones y afinamos la puesta a punto.»",
    "«Validamos bien en pista el viernes para no ir a ciegas en parque cerrado.»",
  ],
  tec_conservador: [
    "«Protegemos fiabilidad y desgaste; prefiero terminar la carrera entero antes que romper por una décima.»",
    "«Margen de seguridad primero. No nos regalamos un DNF absurdo.»",
    "«Mantenemos la base conocida y segura aunque sacrifiquemos algo de punta.»",
  ],
  piloto_apoyar: [
    "«Tienes mi respaldo total. Ajustamos prioridades contigo y te doy mi palabra de que vamos a responder.»",
    "«Estoy en tu rincón salga como salga. Vamos a darte las herramientas que pides.»",
    "«Confío en ti por encima del ruido de fuera. Remamos contigo desde ya.»",
  ],
  piloto_exigir: [
    "«Te necesito al límite este fin de semana: menos dudas por radio y más décimas en el crono.»",
    "«Aquí se paga por volar en pista, no por quejarse. Quiero reacción inmediata.»",
    "«Saca el orgullo con el casco puesto y demuéstrame por qué estás en este asiento.»",
  ],
  piloto_calmar: [
    "«Cabeza fría, respira hondo y olvídate de los memes. Confío en tu criterio dentro del coche.»",
    "«Una mala racha no borra tu talento. Calma y a ejecutar vuelta a vuelta.»",
    "«Sin dramas ni prisas: hablamos dentro del box y enderezamos el rumbo.»",
  ],
  rival_encender: [
    "«Si no aguantas la presión de {piloto} en la frenada, el problema es tuyo.»",
    "«{piloto} no levanta el pie ante nadie; si te molesta, apártate en la curva uno.»",
    "«Cuando tengas ganas de correr de verdad en vez de llorar por radio, avisas.»",
  ],
  rival_rebajar: [
    "«Fueron lances duros de carrera. Bajemos tensión y demos un duelo limpio el domingo.»",
    "«Nadie gana nada chocando; dejemos que hable el crono con respeto.»",
    "«Cabeza fría ambos: lo de la última carrera ya pasó.»",
  ],
  rival_tantear: [
    "«Dejando los roces aparte… ¿cómo ves cambiar de aires el año que viene? En nuestro box tendrías sitio.»",
    "«Si algún día te cansas de sufrir ahí, ya sabes qué puerta tocar.»",
    "«Tu velocidad merece un proyecto ambicioso de verdad. Piénsalo.»",
  ],
  rival_cordial: [
    "«Mucha suerte el domingo, salvo cuando te toque defenderte de nuestros coches.»",
    "«Buen rollo en el paddock; en pista, que gane el más listo.»",
  ],
  rival_provocar: [
    "«Disfruta del momento, porque en dos evoluciones os pasamos por encima.»",
    "«Míranos bien ahora que aún estamos parados, el domingo solo verás nuestro difusor.»",
    "«Qué bonito discurso para alguien que va a sufrir en tanda larga.»",
  ],
  jefe_alianza_si: [
    "«Trato cerrado. Coordinamos postura en la comisión y nos cubrimos en despachos.»",
    "«Pacto hecho durante las próximas rondas. Entre jefes nos entendemos.»",
    "«Cuenta con nuestro voto; nos conviene frenar las locuras de la comisión.»",
  ],
  jefe_denunciar_fia: [
    "«De pactos nada: hoy mismo presento consulta formal a la FIA sobre ese {pieza}.»",
    "«Si ese {pieza} camina por fuera del reglamento, que lo midan los comisarios esta tarde.»",
    "«Nos vemos en el camión de la FIA con planos y reglas en la mano.»",
  ],
  jefe_desmarcarse: [
    "«Votamos por libre y fuera de guerras políticas de pasillo.»",
    "«No me metas en tus bloques ni en tus líos; me centro en mi fábrica.»",
    "«Gracias por la oferta, pero preferimos mantener las manos libres.»",
  ],
  per_titular: [
    "«Apunta este titular: venimos a dar guerra arriba y nadie nos va a regalar nada.»",
    "«Te doy frase de portada: en pista vamos a sorprender a más de un favorito.»",
    "«Escribe que este equipo no se conforma con migajas y va a morder.»",
  ],
  per_templado: [
    "«Estamos concentrados en clavar la estrategia y extraer el máximo del coche.»",
    "«Trabajamos en silencio, analizamos datos y sumamos sin perder la calma.»",
    "«Queda mucho campeonato y lo importante es mantener consistencia cada domingo.»",
  ],
  per_sin_comentarios: [
    "«Ahora mismo sin comentarios, tengo reunión técnica urgente.»",
    "«Hoy paso de dar titulares; nos vemos después de la sesión.»",
    "«Con todo el respeto, eso se queda dentro del box.»",
  ],
  gala_rival_tregua: [
    "«Esta noche brindamos por los duelos y en marzo volvemos a competir limpio.»",
    "«Tregua de gala hasta que bajen las luces en Australia.»",
    "«Hoy amigos de mesa; en pretemporada ya sacamos el crono.»",
  ],
  gala_rival_picar: [
    "«Si todavía te escuece lo de {piloto}, prepárate porque el coche nuevo viene fuerte.»",
    "«Disfruta el postre de hoy, que el año que viene te quedas sin verlo delante.»",
  ],
  gala_rival_tantear: [
    "«Mañana abre el mercado… y en nuestro garaje encajarías como un guante.»",
    "«Hablando en serio antes del café: ¿tienes ganas de un proyecto para ganar ya?»",
  ],
  gala_rival_brindar: [
    "«Gran año el tuyo. Brindo por volver a cruzarnos peleando arriba.»",
    "«Brindo por la batalla limpia; sin rivales así esto sería aburrido.»",
  ],
  gala_rival_provocar: [
    "«Aprovecha la fiesta, porque en los test de Barcelona te toca mirar nuestros escapes.»",
    "«Hoy te cedo el protagonismo en la cena; en marzo ajustamos cuentas.»",
  ],
  gala_jefe_alianza: [
    "«Trato hecho para el invierno. Coordinamos votos en las comisiones técnicas.»",
    "«Pacto sellado entre copas: nos cubrimos cuando toque votar.»",
  ],
  gala_jefe_dardo: [
    "«En {equipo} dais grandes discursos en las galas, pero la pista siempre pone a cada uno en su sitio.»",
    "«Mucha sonrisa con el esmoquin, pero en marzo ya veremos quién corre de verdad.»",
  ],
  gala_jefe_cortes: [
    "«Buen cierre de año. Descansa en invierno y nos vemos en Barcelona.»",
    "«Felicidades por sobrevivir a otra temporada. Suerte el año que viene.»",
  ],
  gala_piloto_prometer: [
    "«Vamos a dejarnos la piel en fábrica este invierno para darte un coche ganador.»",
    "«Tienes mi palabra: en marzo tendrás armas de verdad para pelear arriba.»",
  ],
  gala_piloto_exigir: [
    "«Disfruta estas fiestas, pero en Barcelona te quiero afilado al cien por cien y cero excusas.»",
    "«Te quiero en forma y con hambre de título desde la primera vuelta de test.»",
  ],
  gala_piloto_brindar: [
    "«Gracias por todo el esfuerzo de este año. Brindemos hoy y mañana a pensar en el nuevo coche.»",
    "«Un orgullo trabajar contigo este curso. ¡Salud por lo que viene!»",
  ],

  "mi_piloto_motivado/piloto_apoyar": [
    "«Así da gusto verte. Pide lo que necesites de reglaje y salimos a por todas.»",
    "«Con esa mentalidad vamos a dar miedo este fin de semana. Cuentas conmigo.»",
  ],
  "mi_piloto_motivado/piloto_exigir": [
    "«Perfecto. Pues traslada ese hambre a una vuelta limpia en Q3 sin excusas.»",
    "«Si te sientes tan fuerte, quiero verlo reflejado en los sectores desde ya.»",
  ],
  "mi_piloto_motivado/piloto_calmar": [
    "«Me encanta el empuje, pero cabeza fría en la curva uno para no tirar el fin de semana.»",
    "«Guarda esa chispa para el domingo; hoy ejecutamos limpio y sin locuras.»",
  ],
  "mi_piloto_euforia/piloto_apoyar": [
    "«Te lo has ganado a pulso. Hoy celebra todo el garaje como se merece.»",
    "«Carrerón inolvidable. Gracias por dejarte el alma ahí fuera.»",
  ],
  "mi_piloto_euforia/piloto_exigir": [
    "«Enhorabuena, pero mañana se resetea el marcador y toca volver a demostrarlo.»",
    "«Disfrútalo esta noche, que el jueves que viene volvemos a empezar de cero.»",
  ],
  "mi_piloto_euforia/piloto_calmar": [
    "«Pies en el suelo: las temporadas largas se ganan manteniendo esta calma después de ganar.»",
    "«Respira, celebra con los chicos y guarda hambre para la siguiente.»",
  ],
  "mi_piloto_balance/piloto_apoyar": [
    "«Un domingo cruzado lo tiene cualquiera. Estoy contigo y lo levantamos juntos.»",
    "«No te castigues de más; confío plenamente en tu velocidad.»",
  ],
  "mi_piloto_balance/piloto_exigir": [
    "«Hoy no estuvimos al nivel que exige este escudo. Toca reacción inmediata.»",
    "«Dejar puntos así duele; espero un salto claro en la próxima cita.»",
  ],
  "mi_piloto_balance/piloto_calmar": [
    "«Cabeza fría. Sacamos las lecciones de la telemetría y pasamos página.»",
    "«Sin dramas innecesarios: el campeonato es largo y queda mucho por pelear.»",
  ],
};

// ------------------------------------------------------------------ 3 · lo que contesta el NPC a tu respuesta

export const REPLICAS: Record<string, string[]> = {
  vip_garaje: [
    "¡Qué locura verlo por dentro! Ya tengo foto con {piloto} y un par de vídeos para dar envidia en casa.",
    "Increíble la tensión que se respira aquí antes de salir. ¡Mucha suerte hoy!",
    "Los mecánicos son unos auténticos cracks. Ya tenéis un fan incondicional en el hospitality.",
  ],
  vip_contactos: [
    "Pues me contaron en la zona VIP que {rival} no aguanta otra temporada sin coche ganador y escucha ofertas. De mí no ha salido.",
    "Lo que más se comenta entre copas es que el agente de {rival} anda preguntando por asientos libres para el año que viene.",
    "Me susurraron muy bajito que {rival} está harto de cómo llevan su estrategia y miraría un cambio.",
  ],
  vip_saludo: [
    "Claro, a mandar. ¡A por todas cuando se apague el semáforo!",
    "Gracias por el trato de diez. Os veo desde el muro VIP.",
    "Te dejo trabajar tranquilo. ¡Suerte en la salida!",
  ],
  "jefe_sospecha_fia/jefe_alianza_si": [
    "Vale, lo dejamos ahí por hoy. Pero que no vuelva a ver objetivos apuntando a mis pontones.",
    "Aceptado. Cerramos el malentendido… por ahora.",
    "Bien. Prefiero resolver dudas entre jefes antes que alimentar titulares.",
  ],
  "jefe_sospecha_fia/jefe_denunciar_fia": [
    "Muy bien, prepara a tus abogados y asegúrate de que tu propio coche pasa cada milímetro de regla.",
    "Qué ganas de guerra tienes. Pues guerra tendrás en los despachos.",
    "Adelante con la FIA, pero recuerda que en este paddock nadie tiene las manos completamente limpias.",
  ],
  "jefe_sospecha_fia/jefe_desmarcarse": [
    "Qué diplomático te pones cuando conviene. Veremos cómo acaba esto.",
    "No sabes nada, claro… qué casualidad.",
    "Tomo nota de tu silencio.",
  ],
  "jefe_tension/jefe_alianza_si": [
    "Tregua aceptada. Pero cumplimos los dos o esto estalla el doble.",
    "De acuerdo: café, borrón y a pelear en pista.",
    "Me sorprende tu gesto, pero lo compro.",
  ],
  "jefe_tension/jefe_denunciar_fia": [
    "Guerra total, pues. Ve sacando el reglamento entero.",
    "Sabía que acabaríamos en comisarios. Suerte.",
    "Perfecto. A partir de hoy ni los buenos días.",
  ],
  "jefe_tension/jefe_desmarcarse": [
    "Indiferencia pura. Qué elegancia la tuya.",
    "Cada uno a su garaje y que el crono dicte sentencia.",
    "Como quieras. Tú te lo pierdes.",
  ],
  jueves_exp_ambicioso: [
    "Titular potente. El domingo por la tarde te lo saco si no pasáis de Q2.",
    "Me gusta la valentía, aunque a veces esos titulares pesan como plomo en la parrilla.",
    "Apuntado en negrita. A ver si el coche acompaña la ambición.",
  ],
  jueves_exp_prudente: [
    "Discurso de manual aprobado con nota. Aburrido para mi crónica, sensato para tu equipo.",
    "Muy prudente. Veremos si el domingo nos das una sorpresa.",
    "Correcto y medido, cero riesgo en los micrófonos.",
  ],
  jueves_exp_esquivo: [
    "Qué seco. Otro jueves que me toca exprimir la libreta buscando un titular.",
    "Mucho misterio por aquí… o escondéis ritmo o escondéis problemas.",
    "Anotado el «sin comentarios» elegante.",
  ],
  jueves_duelo_igualdad: [
    "Igualdad total suena precioso los jueves; ya veremos cuando lleguen a la curva uno juntos.",
    "Bonita teoría. A ver cuánto dura si hay un podio en juego.",
  ],
  jueves_duelo_respaldo: [
    "Clarito y sin anestesia. Al otro lado del garaje ya estarán ardiendo los móviles.",
    "Acabas de encender la mecha interna para todo el fin de semana.",
  ],
  jueves_duelo_pista: [
    "Cada uno a lo suyo y sin mojarte, clásico de jefe experimentado.",
    "Entendido: luz verde para pelear mientras no rompan carbono.",
  ],
  tec_arriesgar: [
    "Entendido, jefe. Montamos la configuración agresiva al límite. Si rompe algo, que conste en acta.",
    "Así me gusta: ambición pura. Ajustamos altura y carga para atacar desde ya.",
    "Luz verde recibida; a los mecánicos les va a tocar sudar pero el coche va a morder.",
  ],
  tec_validar: [
    "Buena cabeza: cruzamos sensores en libres y afinamos la ventana del reglaje sin riesgos tontos.",
    "Plan de validación en marcha; te traigo los números limpios en cuanto bajen del coche.",
    "Medimos dos veces antes de sellar el parque cerrado. Muy sensato.",
  ],
  tec_conservador: [
    "Prudente, jefe. Llegaremos enteros a la bandera, aunque los de delante igual se escapan un poco.",
    "Guardamos margen de seguridad en mecánica; sin sustos el domingo.",
    "Entendido: prioridad a terminar la carrera antes que arriesgar un abandono.",
  ],
  rival_encender: [
    "¡Ja! Eso me da gasolina gratis para el domingo. Veremos quién frena más tarde.",
    "Echando leña al fuego, perfecto. Me lo apunto en el casco.",
  ],
  rival_rebajar: [
    "Trato justo. Respeto en el pasillo, pero en pista no pienso regalar ni medio metro.",
    "Vale, bajamos el tono hoy. Pero el domingo nos vemos en la salida.",
  ],
  rival_tantear: [
    "Mmm… me dejas pensando bastante más de lo que debería.",
    "Interesante movimiento. No cierro la puerta, pero hablemos con discreción.",
    "Qué momento tan curioso para lanzar el anzuelo… lo estudio.",
  ],
  rival_cordial: [
    "Siempre tan correcto. Suerte, salvo cuando te cruce por la pista.",
    "Buen rollo hoy; mañana, a morder limpio.",
  ],
  rival_provocar: [
    "¿En serio? Guárdate esa chulería para cuando bajen las luces.",
    "Muy valiente detrás de la barrera. Nos vemos en la primera curva.",
    "Tomo buena nota. Tengo memoria de elefante.",
  ],
  jefe_alianza_si: [
    "Trato sellado. Cumple tu parte en la comisión y yo cumpliré la mía.",
    "Perfecto. Alianza activa durante las próximas carreras.",
    "Así se hace política inteligente en este paddock.",
  ],
  jefe_denunciar_fia: [
    "Qué desfachatez. Prepara tus propios planos porque la respuesta va a ser dura.",
    "Has elegido guerra de despachos. Nos vemos en comisarios.",
    "No se me olvida esta jugada. Tarde o temprano te la devuelvo.",
  ],
  jefe_desmarcarse: [
    "Cobardía elegante o prudencia, tú sabrás. Ya nos veremos cuando necesites un voto.",
    "Entendido. Cada cual por su camino.",
    "Mejor así, nos ahorramos favores.",
  ],
  per_titular: [
    "Oro puro para la portada de mañana. Gracias por mojarte.",
    "Apuntado letra por letra. Mañana arden las redes con esto.",
    "Por fin alguien habla sin miedo en este paddock.",
  ],
  per_templado: [
    "Correcto y sensato. Poco salseo para la tele, pero bien medido.",
    "Gracias por la templanza, aunque mi editor quería algo más de pólvora.",
    "Tomo nota: trabajo en silencio y cero dramas.",
  ],
  per_sin_comentarios: [
    "Qué hermético. Me va a tocar leer entre líneas otra vez.",
    "Vaya, otro «sin comentarios» para mi colección.",
    "Cuando calláis tanto es que algo gordo se cuece ahí dentro.",
  ],
  gala_rival_tregua: ["Brindemos por eso. Y vigila el retrovisor en los test de marzo."],
  gala_rival_picar: ["Mucha chulería para alguien con la copa todavía llena."],
  gala_rival_tantear: ["Anotado. Dame unos días y que no se entere mi jefe todavía."],
  gala_rival_brindar: ["Salud. Da gusto competir contra gente con nervio."],
  gala_rival_provocar: ["Ya veremos quién ríe cuando baje la bandera en Australia."],
  gala_jefe_alianza: ["Trato hecho para el invierno. Cumplamos ambos."],
  gala_jefe_dardo: ["Qué lengua más afilada para ir de esmoquin."],
  gala_jefe_cortes: ["Elegante hasta en la cena. Hasta marzo."],
  gala_piloto_prometer: ["Te tomo la palabra, jefe. En marzo pasamos examen."],
  gala_piloto_exigir: ["Mensaje recibido. Vuelvo hecho un animal en pretemporada."],
  gala_piloto_brindar: ["Salud, jefe. Un orgullo compartir batalla contigo."],
};

/** Réplica de tu piloto según su carácter (tiene prioridad sobre REPLICAS). */
export const REPLICAS_CARACTER: Record<string, Record<Caracter, string>> = {
  piloto_apoyar: {
    calmado: "Gracias, jefe. Saber que cuento con tu respaldo marca la diferencia.",
    quejica: "Menos mal, ya pensaba que os habíais olvidado de mi lado del garaje.",
    volcanico: "¡Así sí! ¡Con ese respaldo salgo a comerme el asfalto!",
    cerebral: "Anotado. Con ese apoyo técnico ajustamos el plan al detalle.",
    socarron: "Vaya discurso bonito, jefe… si me emociono no me enfoques con la cámara.",
    novato: "Gracias de verdad, jefe. Me quitas un peso enorme de encima.",
    autocritico: "Gracias por confiar incluso cuando dudo de mí mismo. No te fallo.",
  },
  piloto_exigir: {
    calmado: "Recibido. No comparto el tono, pero entiendo perfectamente el objetivo.",
    quejica: "¡Claro, siempre es más fácil señalar al piloto que arreglar el alerón!",
    volcanico: "¡Eso quería oír! ¡Ahora verás lo que saco de este coche!",
    cerebral: "Si la situación pide riesgo extra, recalculo márgenes y aprieto.",
    socarron: "Qué motivador eres, jefe… casi me entran ganas de correr más que el safety car.",
    novato: "Vale, vale, aprieto los dientes y doy el cien por cien.",
    autocritico: "Tienes razón y me lo merezco. Voy a responder en pista.",
  },
  piloto_calmar: {
    calmado: "Gracias. Aprecio mantener la cabeza fría cuando todo arde fuera.",
    quejica: "Qué fácil suena pedir calma desde el muro… pero vale, respiro.",
    volcanico: "¿Calma ahora? Bueno… cuento hasta diez y suelto presión.",
    cerebral: "Correcto. La varianza se equilibra si ejecutamos sin ansiedad.",
    socarron: "Tranquilo, si más zen que yo solo está el comisario de la grúa.",
    novato: "Gracias por arroparme, jefe. Prometo centrarme solo en la siguiente vuelta.",
    autocritico: "Gracias por no machacarme más. Me centro y seguimos remando.",
  },
};

/** Cuando dejas plantado al NPC, por tipo de encuentro. */
export const REPLICAS_IGNORAR: Record<string, string[]> = {
  zona_mixta: [
    "Pasas de largo por la valla; los micrófonos se quedan colgando y alguien grita tu nombre.",
    "Sigues hacia el motorhome sin pararte. Mañana lo contarán a su manera.",
  ],
  debrief: [
    "Te levantas antes de tiempo y el piloto se queda con la palabra en la boca.",
    "Cierras la carpeta sin contestar; en la sala se hace el silencio.",
  ],
  invitado_vip: [
    "Dejas al invitado plantado junto al hospitality y el patrocinador toma nota con cara larga.",
    "Sales corriendo sin saludar y alguien ya tuitea el feo desde la zona VIP.",
  ],
  prensa_jueves: [
    "Abandonas la sala de prensa sin contestar y los periodistas ya afilan el titular.",
    "Dejas el micrófono vacío; mañana escribirán la versión más incómoda posible.",
  ],
  aviso_tecnico: [
    "Tu director técnico resopla con la tablet en la mano: «Luego no me pidas milagros el domingo».",
    "El ingeniero niega con la cabeza y guarda las piezas sin tocar nada.",
  ],
  mi_piloto: [
    "Tu piloto aprieta los dientes y se mete al camión dando un portazo suave.",
    "Tu piloto asiente sin decir palabra, pero se apunta el desplante.",
  ],
  piloto_rival: [
    "El piloto rival suelta una sonrisa irónica y sigue hacia su motorhome.",
    "Levanta una ceja al verte pasar de largo: «Nos vemos en la frenada».",
  ],
  jefe_rival: [
    "El jefe rival sonríe frío: «Qué ocupado estás hoy… ya hablaremos en comisarios».",
    "Te mira alejarte y saca el móvil directo para llamar a alguien.",
  ],
  periodista: [
    "El reportero sonríe apuntando en su libreta: «Otro silencio sospechoso».",
    "Se encoge de hombros con el micro en mano: «Ya me invento yo el titular».",
  ],
};

// ------------------------------------------------------------------ codas por momento, circuito y contexto

/**
 * Remate que se suma a lo que te dice tu piloto según en qué punto del fin de semana estáis.
 * Son neutras de ánimo y no mencionan resultados de clasificación ni «había más».
 */

/**
 * Lo que dice tu piloto al salir de la clasificación (la del sprint), según dónde haya quedado:
 * pole, podio, zona media o atrás. Sin la posición se usan las frases neutras de CODAS_MOMENTO.
 */
export const CODAS_CLASI: Record<"pole" | "podio" | "medio" | "atras", string[]> = {
  pole: [
    "¡Pole! Mañana toca defender el interior en la curva uno y no regalar nada.",
    "Salir primero sabe a gloria, ahora falta clavar la salida sin nervios.",
    "Esa vuelta fue oro puro; nos ponemos en el mejor sitio para mandar.",
  ],
  podio: [
    "Ahí delante se puede soñar en grande si hacemos una buena arrancada.",
    "Salgo en primeras filas y mañana voy a atacar desde que se apaguen los semáforos.",
    "Casi rozamos la pole; mañana toca pelea directa por ganar.",
  ],
  medio: [
    "Se escapó algo de tiempo en el tráfico, pero desde aquí podemos pescar con estrategia.",
    "Parrilla apretadísima: mañana toca correr con cabeza y aprovechar el undercut.",
    "Los de delante no están lejos en ritmo de carrera; podemos subir puestos.",
  ],
  atras: [
    "La clasificación me ha dejado un sabor raro: había más.",
    "Salimos atrás, así que mañana toca remontada con paciencia y estrategia distinta.",
    "Sábado cruzado; mañana lo arreglamos adelantando desde la primera vuelta.",
  ],
};

/** Guiños locales realistas y gamberros por circuito (jueves / antes de libres). */
export const CODAS_CIRCUITO: Record<string, string[]> = {
  monaco: [
    "En Mónaco un error de dos centímetros te manda directo al yate del patrocinador.",
    "Aquí el sábado vale el noventa por ciento del domingo; ni un roce contra las barreras.",
  ],
  monza: [
    "En Monza vamos con alerones de papel de fumar y rezando para que nadie nos haga rebufo en Parabolica.",
    "Los tifosi esperan espectáculo aquí, y las frenadas de la primera variante no perdonan.",
  ],
  silverstone: [
    "En Silverstone el viento de Copse y Maggotts-Becketts te dice la verdad sobre tu carga aerodinámica.",
    "Si llueve a mitad de tanda en Silverstone como siempre, más vale tener el radar abierto.",
  ],
  spa: [
    "En Spa puede estar lloviendo en La Source y haciendo sol en Blanchimont; menudo clásico.",
    "Eau Rouge a fondo con poca carga impone respeto hasta con el simulador apagado.",
  ],
  suzuka: [
    "En Suzuka si te sales de trazada en las eses pierdes medio segundo de golpe y no lo recuperas.",
    "Este trazado separa los coches con carga real de los que solo corren en recta.",
  ],
  interlagos: [
    "En Interlagos siempre pasa alguna locura con lluvia, safety car o remontadas imposibles.",
    "Aquí las curvas peraltadas de la subida piden tracción limpia o te comen con DRS.",
  ],
  madrid: [
    "Estrenando calles en Madring con toda la grada encima; ojo con la zona peraltada que engancha.",
    "Aquí en Madring el ambiente está por las nubes y los muros quedan muy cerca si apuras.",
  ],
  barcelona: [
    "En Montmeló todos nos conocemos cada centímetro de asfalto tras los test, cero excusas.",
    "La curva tres y el último sector de Barcelona no mienten nunca sobre la degradación.",
  ],
  lasvegas: [
    "Correr de noche con tanto neón y frío glacial en Las Vegas hace que calentar las gomas sea un suplicio.",
    "Entre el frío del asfalto y la recta interminable del Strip, la temperatura de frenos va a mandar.",
  ],
  singapur: [
    "En Singapur se pierden tres kilos de sudor dentro del casco y un muro mal medido te saca el safety car.",
    "Con esta humedad de Singapur y veintitrés curvas seguidas, el desgaste físico decide el final.",
  ],
  baku: [
    "En Bakú el castillo mide un suspiro de ancho y la recta parece una autopista de despegue.",
    "Entre los rebufos eternos y los muros de Bakú, aquí nadie firma una carrera tranquila.",
  ],
  miami: [
    "Más famosos por metro cuadrado que mecánicos en Miami; a ver si nos dejan concentrarnos en el asfalto.",
    "Entre el calor húmedo y la chicane lenta bajo la autopista, cuidar gomas aquí vale oro.",
  ],
  austin: [
    "Los baches de Austin y la subida ciega de la curva uno siempre dejan hueco para adelantamientos valientes.",
    "En las eses de Austin necesitas un tren delantero obediente o te pasas la tarde corrigiendo.",
  ],
  mexico: [
    "Con la altitud de México los frenos y el motor respiran fatal; el que refrigere mejor aguanta.",
    "La recta infinita hasta la curva uno en México con rebufo es una lotería brutal en la salida.",
  ],
  jeddah: [
    "Las curvas ciegas entre muros de Yeda a casi trescientos por hora no admiten ni medio parpadeo.",
    "En Yeda un coche lento en vuelta de preparación te monta un susto de bandera roja en segundos.",
  ],
  spielberg: [
    "En Spielberg la vuelta dura un suspiro y los límites de pista de las últimas curvas reparten sanciones sin piedad.",
    "Aquí medio segundo separa diez puestos en parrilla; cada milésima cuenta el doble.",
  ],
  hungaroring: [
    "El Hungaroring es como Mónaco sin muros: el que falla el sábado sufre todo el domingo en tráfico.",
    "Con este calor en Budapest el asfalto quema las traseras en diez vueltas.",
  ],
  zandvoort: [
    "Las curvas peraltadas de Zandvoort entre dunas y viento marino ponen a prueba el cuello y el fondo plano.",
    "Aquí adelantar cuesta sudor y lágrimas; el sábado es medio gran premio.",
  ],
  imola: [
    "Imola es estrecha, rápida y con grava esperando en cada salida de curva si pisas fuera.",
    "Los pianos altos de Tamburello y Variante Alta exigen un coche valiente pero estable.",
  ],
  melbourne: [
    "Albert Park siempre empieza sucio el viernes y termina evolucionando a toda velocidad para el domingo.",
    "Entre los árboles de Melbourne y las zonas rápidas nuevas, un despiste llama al safety car fijo.",
  ],
  montreal: [
    "El Muro de los Campeones en Montreal siempre espera con los brazos abiertos a quien apure de más.",
    "Aquí en Montreal todo son frenadas fuertes y tracción al salir de las chicanes.",
  ],
  bahrein: [
    "En Bahréin la arena del desierto y la caída de temperatura de noche cambian el coche de la FP1 a la clasi.",
    "El asfalto abrasivo de Sakhir devora las gomas traseras como papel de lija.",
  ],
  yasmarina: [
    "En Abu Dabi empezamos al atardecer y acabamos bajo focos: el balance cambia cada veinte minutos.",
    "Última bala bajo las luces de Yas Marina; aquí nadie guarda nada.",
  ],
  lusail: [
    "Las curvas rápidas continuas de Lusail trituran el neumático delantero izquierdo si fuerzas demasiado pronto.",
    "De noche con viento del desierto en Lusail, la aerodinámica trabaja al límite.",
  ],
  shanghai: [
    "La eterna curva uno de Shanghái castiga el hombro izquierdo de la goma desde la primera vuelta.",
    "Con la recta trasera tan larga en Shanghái, la gestión eléctrica decide el adelantamiento.",
  ],
  sepang: [
    "En Sepang el calor tropical te derrite las gomas y puede caer un diluvio en cinco minutos.",
    "Las curvas rápidas enlazadas de Malasia son una delicia cuando el coche tiene carga.",
  ],
  portimao: [
    "En Portimão la pista sube y baja como una montaña rusa y el viento barre las cimas sin avisar.",
  ],
  estambul: [
    "La curva ocho de Estambul con cuatro vértices sigue poniendo a prueba el cuello y la goma delantera.",
  ],
  nurburgring: [
    "En el Nürburgring nunca te fíes del cielo: sales con sol y te cae granizo en el último sector.",
  ],
  mugello: [
    "Mugello no da ni un segundo de respiro entre curvas rápidas; acabas con el cuello roto.",
  ],
  fuji: [
    "La recta interminable de Fuji y el último sector trabado piden un compromiso de ala complicadísimo.",
  ],
};

/** Guiños según el resultado real de la última carrera del piloto/equipo. */
