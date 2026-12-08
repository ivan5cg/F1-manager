// Bancos de texto de los diálogos del paddock (Bloque 5). Solo datos: la lógica de elección,
// interpolación y no repetición vive en dialogos.ts.
//
// Tres capas:
//  1. LINEAS_TEMA / LINEAS_CARACTER: lo que te dice el NPC. Una línea puede traer sus propias
//     respuestas (`o`, por claveTexto) para que lo que contestas encaje con lo que te preguntan.
//  2. OPCIONES: variantes de respuesta genéricas por opción, para cuando la línea no trae las suyas.
//  3. REPLICAS: lo que contesta el NPC después de tu respuesta (con voz propia por carácter en pilotos).
//
// Placeholders: {quien} {equipo} {piloto} {rival} {pieza} {pos}. Mira qué trae el contexto de cada
// tipo de encuentro antes de usarlos (p. ej. en jefes y periodistas no hay {rival}).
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
export const riv = (t: string, picante: string, respeto: string): Linea => ({
  t,
  o: { jueves_riv_picante: picante, jueves_riv_respeto: respeto },
});
const tec = (t: string, arriesgar: string, validar: string, conservador: string): Linea => ({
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
    "¡Qué ambiente! Es mi primera carrera desde dentro. ¿Me cuentas qué se cuece hoy en el equipo?",
    "Me han dicho que eres quien manda aquí. Tengo mil preguntas y un rato antes de que empiece todo.",
    "Vengo de un rodaje y no me lo quería perder. ¿Qué tal pinta el domingo para vosotros?",
    "Todo el mundo me mira a mí, pero yo solo quiero ver vuestro coche de cerca. ¿Se puede?",
  ],
  vip_leyenda: [
    "Cuando yo corría, el domingo se decidía en la primera curva. ¿Sigue siendo así?",
    "Hacía años que no pisaba este paddock. Huele igual: a goma y a nervios. ¿Cómo lo ves hoy?",
    "Me han invitado vuestros patrocinadores, pero vengo por el coche. ¿Qué tal se porta?",
    "Un consejo de viejo: el domingo se gana con la cabeza fría. ¿Cómo están tus pilotos?",
  ],
  vip_deportista: [
    "Yo sé lo que es jugarse todo en un día. ¿Cómo se prepara un equipo como el vuestro para el domingo?",
    "Es increíble la coordinación que hay aquí. ¿Me enseñas cómo trabajáis antes de la carrera?",
    "Me encanta la presión de antes de competir, y aquí se respira. ¿Qué esperáis de hoy?",
    "Vengo con la directiva del patrocinador y no quería irme sin saludar al jefe. ¿Cómo va el fin de semana?",
  ],
  vip_patrocinador: [
    "Los del consejo quieren saber cómo va todo. Y yo quiero ver por qué ponemos nuestro logo en vuestro coche.",
    "Hoy he traído a varios invitados de la empresa. Un detalle con ellos vale mucho para nosotros.",
    "Estamos muy contentos con la temporada, pero un domingo bueno siempre ayuda a renovar. ¿Qué tal pinta?",
    "Me han dicho que hoy hay ambiente de los buenos. ¿Me das cinco minutos antes de la carrera?",
  ],
  jueves_expectativas: [
    "Arranca el fin de semana y el paddock os mira de cerca. ¿Cuál es el objetivo real para el domingo?",
    "Tras lo visto en {pos}, ¿venís aquí a atacar desde el viernes o a salvar los muebles?",
    "Los aficionados esperan un paso adelante este fin de semana. ¿Qué les puedes prometer hoy?",
    "En el paddock se comenta que este trazado se os da bien. ¿Firmáis el resultado de {pos} o queréis más?",
    exp(
      "Seamos sinceros: con el presupuesto que tenéis y lo que prometisteis en invierno, ¿no os estáis quedando cortos?",
      "«Cortos se quedan los que dudan. El cronómetro os va a callar la boca.»",
      "«Hay un plan y no pienso destaparlo hoy: se mide en pista, no en titulares.»",
      "«Si quieres cifras, pregúntale a mi contable. Yo hablo de carreras.»",
    ),
    exp(
      "Los patrocinadores empiezan a preguntar por resultados y yo por vuestra paciencia. ¿Cuánto os queda?",
      "«Poca paciencia y mucha hambre: este fin de semana se enteran de lo que han comprado.»",
      "«La paciencia se gana trabajando. Esto no se arregla en dos carreras y lo saben.»",
      "«Los patrocinadores hablan con mi equipo, no conmigo delante de un micrófono.»",
    ),
    exp(
      "Hay quien dice que este equipo vive de las rentas del pasado. ¿Os escuece o os da igual?",
      "«Escuece, claro. Y por eso vamos a callar bocas en pista.»",
      "«Las críticas forman parte del juego. Lo que cuenta es lo que hagamos desde aquí.»",
      "«Quien hable de rentas que mire la tabla de tiempos el sábado.»",
    ),
    exp(
      "Si el domingo acabáis fuera de los puntos, ¿qué cabeza rueda? Pregunto por si hay que ir preparando titulares.",
      "«Ninguna cabeza. Rodará un coche que adelanta. Guárdate ese titular.»",
      "«Esto es trabajo de grupo y se juzga con calma. Nadie va a rodar.»",
      "«Esa pregunta tiene una respuesta: ninguna. Siguiente.»",
    ),
    exp(
      "Las apuestas os dan fuera del podio otra vez. ¿Es una ofensa o una descripción justa?",
      "«Una ofensa. Y una gran oportunidad de cobrarla.»",
      "«Es una opinión respetable. Ya veremos qué dice la pista cuando se apaguen los semáforos.»",
      "«Yo no apuesto. Prefiero ganar.»",
    ),
    exp(
      "Dicen que sois el equipo que más trabaja y el que menos habla. ¿Qué escondéis?",
      "«Un coche que te va a dar mucho que escribir mañana.»",
      "«Horas de simulador y mucho café. Sin misterio.»",
      "«Si te lo cuento ya no lo escondo. Buen intento.»",
    ),
    exp(
      "Todos los jefes dicen lo mismo en la rueda del jueves. Dame una frase que no sea de manual.",
      "«Os vamos a hacer sudar. A todos.»",
      "«Nadie gana un mundial un jueves: lo gana quien pierde menos tiempo en errores.»",
      "«Una frase que no sea de manual no se dice un jueves. Pregúntame el domingo.»",
    ),
    exp(
      "La prensa italiana os da por muertos y la inglesa por sobrevalorados. ¿Quién tiene razón?",
      "«Ninguna. Leed el domingo y rectificad con el titular que toca.»",
      "«Cada uno cuenta lo que ve. Nosotros miramos lo que podemos mejorar.»",
      "«No leo prensa de ningún país el día antes. Mala costumbre.»",
    ),
  ],

  jueves_duelo_interno: [
    "Se habla mucho del pulso dentro del garaje con {piloto}. ¿Hay libertad total para pelear en pista?",
    "¿Habrá órdenes de equipo si los dos coches se encuentran rueda con rueda el domingo?",
    "Algunos analistas dicen que el garaje se inclina hacia {piloto}. ¿Cómo gestionáis ese equilibrio?",
    "Con la igualdad que hay este año, ¿quién lleva la voz cantante en el desarrollo del coche?",
    duelo(
      "Me cuentan que en vuestro garaje hay más tensión que en un semáforo en rojo. ¿Quién la provoca?",
      "«Tensión sana: los dos tienen el mismo coche y las mismas reglas, y lo saben.»",
      "«La provoca quien va delante. {piloto} lo está haciendo y le vamos a seguir.»",
      "«Que se peleen en pista, que para eso cobran. Fuera del coche, paz.»",
    ),
    duelo(
      "Si un día hay que sacrificar a uno de los dos para salvar el campeonato, ¿quién sería?",
      "«Nadie se sacrifica. Si llega ese día, se lo explicaré a los dos, cara a cara.»",
      "«Si llegara, sería el otro. Lo digo ya, para que nadie se haga ilusiones.»",
      "«El día que llegue lo decidirá la pista. El que sume más, se queda el mérito.»",
    ),
    duelo(
      "Dicen que uno de vuestros pilotos no soporta que el otro le gane. ¿Cuál? Puedo guardar el secreto. Bueno, no.",
      "«Los dos. Se llama ser piloto de F1. Si no, no estarían aquí.»",
      "«No es secreto: {piloto} odia perder y yo lo quiero así.»",
      "«Cuando uno gana al otro sube el listón. Ese es el único problema que queremos.»",
    ),
    duelo(
      "¿Ha habido gritos en el garaje esta semana? Un mecánico se ha hecho viral por una cara muy reveladora.",
      "«Gritos hay siempre, es un deporte de presión. A la hora de la verdad, los dos reman a una.»",
      "«Hubo gritos, sí, y alguien los ha escuchado. El equipo cierra filas con {piloto}.»",
      "«Los gritos se quedan en el garaje. Las conclusiones se sacan en pista.»",
    ),
    duelo(
      "¿Qué pasa si vuestros dos coches se tocan el domingo? ¿Quién paga la factura del carbono?",
      "«Lo veremos con los dos delante y con las imágenes. Sin culpables de antemano.»",
      "«Pagará quien haya cerrado la puerta. Y ya sé de qué lado voy a mirar primero.»",
      "«Se tocarán porque pelean, y pelear es lo que queremos. La factura la pago yo.»",
    ),
    duelo(
      "{piloto} ha dicho en privado que el coche «le obedece más» que a su compañero. ¿Se lo habéis dicho al otro?",
      "«Lo que se diga en privado, en privado se queda. Los dos tienen el mismo material.»",
      "«Si el coche le obedece más a {piloto}, es que sabe pedirlo. Y se lo premiamos.»",
      "«Eso se resolverá en pista. Las frases sueltas no ganan carreras.»",
    ),
  ],

  jueves_rivales: [
    "Vuestros rivales directos traen piezas nuevas esta semana. ¿Os preocupa quedaros atrás?",
    "En el pit lane varios jefes de equipo han lanzado indirectas sobre vuestro ritmo. ¿Algo que responder?",
    "¿A qué equipo señalas como el rival a batir en este circuito?",
    "La lucha en la zona media está al rojo vivo. ¿Dónde marcáis la diferencia frente al resto?",
    riv(
      "Un jefe rival ha dicho que sois «un equipo de segunda con ínfulas». ¿Respondes ahora o esperas al domingo?",
      "«Ahora, y delante de tu micrófono: que hable cuando nos tenga delante en la parrilla.»",
      "«No entro en ese juego. Quien necesita hablar del vecino es porque no mira su propio coche.»",
    ),
    riv(
      "¿Qué equipo os da más miedo? Y no me digas que ninguno.",
      "«Ninguno. Y si quieres un nombre te doy tres: los que se pelean por el segundo puesto.»",
      "«Todos merecen respeto, pero lo que más miedo nos da es nuestro propio nivel si no lo mejoramos.»",
    ),
    riv(
      "Se rumorea que alguien os espía el coche. ¿Habéis reforzado los biombos o sois de los que espían?",
      "«Nosotros tenemos biombos. Otros, cámaras. Que cada uno saque sus conclusiones.»",
      "«Aquí todo es legal y transparente. Si alguien tiene dudas, que hable con la FIA, no con vosotros.»",
    ),
    riv(
      "¿Hay algún piloto rival al que no soportéis? Prometo no citar nombres. Bueno, sí.",
      "«Hay alguno que se cree el dueño de la primera curva. Ya se lo recordaremos.»",
      "«Hay rivales duros, no enemigos. Y los duros nos hacen mejores.»",
    ),
    riv(
      "Os acusan de usar la prensa para presionar a la FIA. ¿Es verdad o es estrategia?",
      "«Es estrategia, y funciona. Que preocupe más lo que decimos que lo que hacemos.»",
      "«No usamos la prensa para nada: decimos lo que pensamos y punto.»",
    ),
    riv(
      "Si pudieras cambiar tu coche por el de otro de la parrilla, ¿cuál elegirías? Prometo no publicarlo.",
      "«Ninguno. Pero si me obligas, el del que va primero… para quitárselo el domingo.»",
      "«Estoy contento con el mío. Del ajeno, lo que haría es aprender.»",
    ),
  ],

  // Hoy no se genera (la rueda del jueves solo usa tres temas), se conserva por si se amplía.
  jueves_evoluciones: [
    "Hemos visto cajas nuevas entrando en vuestro garaje esta mañana. ¿Cuánto esperáis ganar?",
    "¿El paquete que estrenáis aquí es un cambio de rumbo o solo un ajuste para este trazado?",
    "¿Llegan a tiempo las evoluciones para cambiar la foto del mundial?",
    "Los mecánicos han trabajado hasta tarde en el coche. ¿Qué habéis tocado exactamente?",
  ],

  tecnico_paquete: [
    "Jefe, ya tenemos montada la novedad de este fin de semana: {lapieza}. En simulación pinta bien, pero hace falta decidir cuánto arriesgamos en libres.",
    "Lo nuevo, {lapieza}, está listo para pista. Podemos exprimirlo desde la primera salida o validarlo paso a paso.",
    "Los datos de fábrica sobre {lapieza} son prometedores, aunque en pista real puede comportarse distinto con este asfalto.",
    "Tenemos luz verde con {lapieza}. Dime si quieres ir agresivo con el mapa de reglajes o priorizar correlación.",
    tec(
      "Lo nuevo, {lapieza}, da tres décimas en simulación y también más ruido en el tren trasero. Si lo montamos, hay que asumirlo.",
      "«Tres décimas son tres décimas. Móntalo y que {piloto} se acostumbre al ruido.»",
      "«Móntalo en una salida de control y compáralo con el viejo antes de comprometernos.»",
      "«Con ruido atrás no juego. Si no es estable, se queda en el camión.»",
    ),
    tec(
      "Seré claro: o montamos todo lo de {lapieza}, o no montamos nada. A medias es peor que lo viejo.",
      "«Entero y sin mirar atrás. Si sale mal, la culpa es mía.»",
      "«Entero, pero con una tanda larga el viernes para saber qué nos estamos jugando.»",
      "«Si es todo o nada, lo viejo. No me juego el domingo a una moneda.»",
    ),
    tec(
      "Los de fábrica juran que {lapieza} funciona. Los de pista dicen que fábrica jura muchas cosas. ¿A quién hago caso?",
      "«A fábrica. Quiero ver lo que hay en esa caja ahora mismo.»",
      "«A los dos: pista valida lo que fábrica promete y me traéis los datos.»",
      "«A pista, que es quien va a ir a 300 por hora con eso detrás.»",
    ),
    tec(
      "Con {lapieza} los dos coches van mejor en simulación y los rivales han dejado de seguirnos con las cámaras. ¿Lo escondemos?",
      "«Lo enseñamos todo. Que vean lo que se les viene y que sufran.»",
      "«Lo usamos poco y bien: no hay que dar pistas antes de tiempo.»",
      "«Lo escondemos hasta que sea imprescindible. La sorpresa también cuenta.»",
    ),
    tec(
      "El ingeniero de pista dice que {lapieza} cambia el equilibrio y que {piloto} no se va a fiar al principio. ¿Se lo contamos todo?",
      "«Se lo contamos todo y que se las apañe. Para eso es piloto.»",
      "«Se lo contamos tanda a tanda, ajustando según lo que sienta.»",
      "«Se lo contamos, y si no confía, no lo monta. Su confianza vale más que la pieza.»",
    ),
  ],

  tecnico_tunel: [
    tec(
      "Acaba de entrar el informe del túnel de viento sobre {lapieza}. Hay una ganancia clara, pero exige comprometer la altura.",
      "«Compromete la altura. La ganancia manda, que los bordillos se arreglen solos.»",
      "«Sin comprometer nada aún: una tanda corta y vemos qué dicen los pilotos.»",
      "«Ni un milímetro de altura. Perder el fondo plano nos cuesta el fin de semana.»",
    ),
    tec(
      "En el túnel hemos encontrado algo interesante en {lapieza}. Si lo probamos hoy, {piloto} tendrá que hacer una tanda de sensores.",
      "«Que la haga. Una tanda de sensores hoy puede valer una pole mañana.»",
      "«Que la haga, pero corta y con gomas usadas: no quiero tirar un juego por esto.»",
      "«Hoy no. No voy a gastar una tanda de libres en jugar a laboratorio.»",
    ),
    tec(
      "Los últimos números del túnel confirman la dirección que llevamos con {lapieza}. ¿Damos prioridad al ritmo de clasificación o al desgaste?",
      "«Ritmo de clasificación. El desgaste se gestiona; la pole no se regala.»",
      "«Los dos, en orden: libres para medir desgaste, clasificación para exprimir.»",
      "«Desgaste. Una carrera se gana con goma, no con una vuelta.»",
    ),
    tec(
      "El equipo de aerodinámica pide tu visto bueno para probar la configuración nueva con {lapieza} este fin de semana.",
      "«Visto bueno. Y que se note que no me asusto: a fondo con la configuración.»",
      "«Visto bueno condicionado: ensayo corto y datos sobre la mesa antes de decidir.»",
      "«Visto malo. Si no está validado dos veces en túnel, no sale del garaje.»",
    ),
    tec(
      "El túnel y el CFD no se ponen de acuerdo en {lapieza}: uno dice +4 décimas, el otro +1. ¿Quién miente?",
      "«Los dos dicen verdad; la pista decide. Probamos lo del túnel y que hable el crono.»",
      "«Ni uno ni otro: lo pesamos en pista el viernes y ya sabremos.»",
      "«Me fío del CFD. Ante la duda, la décima que no se promete es la que no se pierde.»",
    ),
    tec(
      "Los aerodinamicistas llevan 48 horas sin dormir por {lapieza}. Si digo que no, hay motín. Si digo que sí, quizá también.",
      "«Que no duerman más: a pista con todo. Les debemos un fin de semana de recompensa.»",
      "«Que duerman. Con la cabeza fresca decidimos y probamos mejor.»",
      "«Que descansen. Un fallo por cansancio nos costaría más que una décima.»",
    ),
    tec(
      "Alguien ha filtrado una foto donde se ve {lapieza} en pista. No es grave, pero ya hay quien especula con lo que hemos montado.",
      "«Que especulen. Si lo ven, que se asusten.»",
      "«Revisemos qué se vio realmente. Si no es nada, seguimos como estábamos.»",
      "«Retiramos esa pieza y pasamos al plan B. Que sigan adivinando.»",
    ),
    tec(
      "Lo que tenemos con {lapieza} está al límite de lo que permite el reglamento. Legal, pero justo. ¿Nos pegamos al borde?",
      "«Pegados al borde. Para eso se paga a los ingenieros.»",
      "«Pegados, pero con un margen que la FIA no pueda discutir.»",
      "«Con margen, mejor. No quiero explicarle nada a un comisario.»",
    ),
  ],

  tecnico_reglaje: [
    tec(
      "El viento y la temperatura del asfalto han cambiado respecto al simulador. Necesitamos marcar la línea de trabajo para {piloto}.",
      "«Vamos a por la configuración que más le dé a {piloto}; el viento es problema del domingo.»",
      "«Prueba doble: dos configuraciones en paralelo y lo que decida el crono.»",
      "«Línea neutra, sin sorpresas. Ajustamos conforme veamos.»",
    ),
    tec(
      "Los ingenieros de pista están divididos entre cargar más ala o proteger la velocidad punta. ¿Qué enfoque prefieres?",
      "«Más ala. Quiero ganar en la curva lo que pierda en la recta.»",
      "«Una de cada: un coche con más ala, otro con menos, y mañana decidimos.»",
      "«Velocidad punta. Con tráfico delante no quiero estar vendido en las rectas.»",
    ),
    tec(
      "La degradación trasera puede ser clave aquí. ¿Preparamos el coche pensando ya en el domingo o buscamos pole el sábado?",
      "«Pole el sábado. El domingo ya lo escribiremos.»",
      "«Las dos cosas: tanda larga el viernes y clasificación con gomas frescas el sábado.»",
      "«Pensando en el domingo. Los puntos se reparten en carrera, no el sábado.»",
    ),
    tec(
      "Antes de sacar los coches, conviene fijar si vamos agresivos con la altura o dejamos margen contra el desgaste.",
      "«A ras de suelo y que sufra el fondo: queremos la décima.»",
      "«A medio camino hoy; más agresivos si los datos acompañan.»",
      "«Margen. Los bordillos de este circuito no perdonan.»",
    ),
    tec(
      "Los datos dicen que {piloto} pierde tiempo en el sector dos. Puedo tocar el coche o tocar al piloto. ¿Quién cambia?",
      "«Tocamos el coche a fondo. Que no tenga excusas.»",
      "«Un poco de cada: ajusta el coche y que {piloto} pruebe otra trazada.»",
      "«Al piloto. Si el coche está bien, el cambio es suyo.»",
    ),
    tec(
      "Hay un 30 % de probabilidad de lluvia. ¿Preparamos el coche para la tormenta o para la fe?",
      "«Para la fe. Apostamos seco y rezamos.»",
      "«Plan mixto: coche seco con alerón de repuesto y estrategia lista para la lluvia.»",
      "«Para la tormenta. Mojarse es peor que ir lento.»",
    ),
    tec(
      "Los reglajes del otro lado del garaje funcionan mejor que los nuestros. ¿Copiamos o aguantamos?",
      "«Aguantamos y lo hacemos mejor. Copiar es admitir que vamos mal.»",
      "«Copiamos lo que funcione y aguantamos lo que no. Sin orgullo estúpido.»",
      "«Copiamos. Si funciona, funciona; el orgullo no da puntos.»",
    ),
    tec(
      "El neumático duro es una tortura aquí y el blando es una fábrica de gripajes. ¿Qué rezas?",
      "«Blando, al límite. Si nos pasamos, que sea dando espectáculo.»",
      "«Preparamos el coche para trabajar bien con los dos y decidimos en carrera.»",
      "«Duro. Mejor un coche aburrido que uno en la grava.»",
    ),
  ],

  jefe_alianza: [
    jefe(
      "Un minuto en privado: la semana que viene se vota el borrador técnico en la comisión. Si vamos juntos con {equipo}, nos conviene a los dos.",
      "«Trato hecho: votamos juntos y nos cubrimos las espaldas.»",
      "«Votamos separados. Y por cierto, hoy mismo pido a la FIA que revise vuestro {pieza}.»",
      "«Preferimos votar por libre y mantenernos al margen de guerras políticas.»",
    ),
    "Entre nosotros, los equipos grandes quieren apretar con la normativa. ¿Podemos contar con vuestro apoyo desde {equipo}?",
    "Te veo centrado este fin de semana. En {equipo} creemos que podríamos coordinar postura ante la FIA en la próxima reunión.",
    "Antes de que nos vean los periodistas: si nos cubrimos las espaldas en la votación de neumáticos, todos salimos ganando.",
    jefe(
      "Hablemos claro: tu equipo y el mío contra los de arriba. Pacto de no agresión en la comisión de neumáticos. ¿Qué dices?",
      "«Pacto cerrado. Nos cubrimos mutuamente; de lo demás ya hablaremos.»",
      "«Pacto con quien me mira los alerones, no. Y tu {pieza} lo va a ver un comisario.»",
      "«No firmo pactos con nadie. Cada uno con su fábrica y con su voto.»",
    ),
    jefe(
      "Tengo información que te interesa sobre uno de nuestros rivales comunes. A cambio, solo pido un voto en la próxima reunión.",
      "«Cuéntame lo que sea. El voto lo tienes.»",
      "«Información a cambio de voto se llama chantaje. Esto se lo cuento a la FIA.»",
      "«No compro información ajena ni vendo la mía. Pasa un buen fin de semana.»",
    ),
    jefe(
      "Entre tú y yo, los grandes ya han pactado el reparto del presupuesto. Si nos movemos rápido, aún podemos colarnos en la mesa.",
      "«Cuéntame más. Si hay mesa, me siento. Y si hay pastel, quiero mi trozo.»",
      "«Si hay pacto en la sombra, la FIA debería saberlo. Y de paso, que miren tu {pieza}.»",
      "«Mesas y pasteles no son lo mío. Prefiero ganarme el trozo en pista.»",
    ),
    jefe(
      "No me importa si nos caemos mal, pero nos conviene que el reglamento de motores no cambie. ¿Votamos juntos o me quedo solo?",
      "«Juntos. Caernos mal puede esperar: lo importante es que nadie toque el motor.»",
      "«Solo, y mientras tanto la FIA va a mirar tu {pieza} con lupa.»",
      "«Ni juntos ni solos: cada uno vota lo que le convenga y con eso basta.»",
    ),
  ],

  jefe_sospecha_fia: [
    jefe(
      "He visto a tus ingenieros haciendo demasiadas fotos a nuestro {pieza} en {equipo}. Si tenéis dudas, id a la FIA.",
      "«Mis ingenieros solo miraban. Lo hablamos con calma y olvidamos el asunto.»",
      "«Fotos, las que hagan falta. Si escondéis algo, la FIA lo verá hoy.»",
      "«No sé de qué fotos hablas. Mis ingenieros están a lo suyo.»",
    ),
    jefe(
      "En el paddock corre el rumor de que miráis de reojo el {pieza} de {equipo}. Todo es legal, pero tú sabrás qué quieres hacer.",
      "«Rumores. No hay nada que denunciar, y si lo hubiera lo hablaríamos entre nosotros.»",
      "«No es un rumor: lo estamos mirando. Y la FIA también lo hará.»",
      "«Rumores del paddock. Yo no entro en ellos.»",
    ),
    jefe(
      "Qué curioso, {equipo} mejora unas décimas y de repente todo el mundo pregunta por nuestro {pieza}. ¿Vais a protestar?",
      "«Protestar, no. Hablar, sí: ¿lo arreglamos ahora y nos quitamos el problema?»",
      "«Sí. Ya lo tengo escrito. Avisa a tus ingenieros.»",
      "«No adelanto mis movimientos. Lo sabrás cuando lo sepa la FIA.»",
    ),
    jefe(
      "No nos ha hecho gracia oír comentarios sobre el {pieza} de {equipo}. Mejor hablamos claro aquí que en los despachos.",
      "«Si se ha malentendido, lo siento. Cerramos el tema aquí, de hombre a hombre.»",
      "«Pues no habléis claro: que hable la FIA. Esta semana, con documentos.»",
      "«Yo no he dicho nada y no pienso decir más.»",
    ),
    jefe(
      "Si sigues paseando por mi garaje con cara de inspector, la próxima te cobro entrada. Y ojo, que el {pieza} es legal.",
      "«Perdona la visita. Cero mala intención; ya me voy.»",
      "«Cobra lo que quieras. En cuanto salga de aquí, voy a la FIA.»",
      "«Yo solo paseaba. Quien se siente mirado, será por algo.»",
    ),
    jefe(
      "He oído que tu director técnico dice que mi {pieza} es ilegal. Dile que venga y me lo diga a la cara.",
      "«Habla por él. Yo prefiero que lo veamos juntos, sin escándalo.»",
      "«Se lo diré yo, y lo dirá más alto la FIA que ninguno de los dos.»",
      "«Yo no llevo recados. Si quiere hablar, tiene mi teléfono.»",
    ),
    jefe(
      "Si montas un circo con el {pieza}, te aseguro que lo pagas con intereses. Te lo digo como amigo. Más o menos.",
      "«Nada de circo. Entre jefes todo se arregla con un café.»",
      "«Pues empieza a contar intereses: la denuncia ya está en camino.»",
      "«Amenazas no, gracias. Yo sigo a lo mío.»",
    ),
    jefe(
      "Alguien ha filtrado a la prensa un dato de nuestro {pieza}. Si has sido tú, es el último error que cometes.",
      "«No he sido yo, te lo juro. Si quieres, investigamos juntos.»",
      "«Si hay filtración, que lo investigue la FIA. Y yo tengo preguntas sobre tu pieza.»",
      "«Yo no filtro nada ni te debo explicaciones.»",
    ),
  ],

  jefe_tension: [
    jefe(
      "Desde la última carrera la relación con {equipo} está bastante fría. ¿Vamos a seguir tirándonos dardos en prensa?",
      "«Se acabaron los dardos. Café mañana y empezamos de cero.»",
      "«Los dardos siguen, y los míos van a la FIA.»",
      "«Ni dardos ni cafés. Cada uno en su sitio y se acabó.»",
    ),
    jefe(
      "En {equipo} no hemos olvidado lo de {pos}. Si quieres rebajar la tensión, hoy es buen momento.",
      "«Aquello fue carrera. Pasamos página y empezamos de nuevo.»",
      "«Que no lo olvidéis nos viene bien: así sabéis lo que os espera.»",
      "«Yo sí lo he olvidado. Y ya es tarde para recordármelo.»",
    ),
    jefe(
      "Cada vez que nos cruzamos en el paddock hay chispas con {equipo}. ¿Tregua o seguimos en guerra?",
      "«Tregua. Que quede claro que es tregua, no rendición.»",
      "«Guerra. Y empezamos con vuestro {pieza}.»",
      "«Ni tregua ni guerra: indiferencia.»",
    ),
    jefe(
      "Sabes perfectamente que lo de vuestro {pieza} está al límite. Si empezamos a denunciar, aquí perdemos todos.",
      "«Si dejamos de denunciarnos, dejamos de hacernos daño. Hablemos de cómo seguir sin miedo mutuo.»",
      "«Al límite, sí. Y lo vamos a poner a prueba con la FIA, que para eso están.»",
      "«No hablo de piezas con quien me amenaza. Cada cual con su conciencia.»",
    ),
    jefe(
      "Me han dicho que me estás poniendo a parir por los pasillos. Si tienes algo que decirme, dímelo a la cara.",
      "«Lo que dije me lo has oído. Si prefieres, lo hablamos ahora y cerramos el tema.»",
      "«A la cara y con testigos: tu {pieza} no pasa mi examen.»",
      "«Hablo con quien quiero y de lo que quiero. Cada uno a lo suyo.»",
    ),
    jefe(
      "Estoy harto de cruzarme contigo y fingir que me caes bien. Dime qué quieres, que tengo cosas que hacer.",
      "«Quiero paz. Dime qué necesitas y vemos qué podemos hacer.»",
      "«Quiero una FIA que mire de cerca lo que hacéis. Nada más.»",
      "«No quiero nada de ti. Y sospecho que tú de mí tampoco.»",
    ),
    jefe(
      "En las últimas reuniones has votado contra mí sin parpadear. ¿Eso es política o es personal?",
      "«Era política, nada personal. Si te sentó mal, lo hablamos.»",
      "«Era personal. Y lo que viene, también.»",
      "«No explico mis votos. Mi equipo y yo decidimos, y punto.»",
    ),
    jefe(
      "Corre el rumor de que me estás saboteando en el paddock. Si es verdad, te lo hago pagar. Si es mentira, dime ya que lo es.",
      "«Es mentira. Si hay sabotaje, no ha salido de mi garaje.»",
      "«Es verdad a medias. Y mi denuncia ya está lista. Tú sabrás.»",
      "«Ni sí ni no. Lo que tengas que hacer, hazlo.»",
    ),
  ],

  prensa_post_carrera: [
    "Carrera terminada y el paddock echa humo. ¿Qué valoración haces del resultado de hoy?",
    "Con el sudor todavía frío, ¿te vas satisfecho con cómo ha gestionado el muro la carrera?",
    "Mañana todas las portadas hablarán de lo que ha pasado en pista. ¿Qué titular pondrías tú?",
    "¿Sabe a victoria o a oportunidad perdida este fin de semana?",
    per(
      "El muro ha tomado hoy decisiones de estrategia muy discutidas. ¿Lo reconocéis o buscáis un culpable?",
      "«Si hubo error, lo asumo yo. Y el siguiente que dude de este muro, que se vaya preparando.»",
      "«Hay cosas a revisar y las vamos a revisar con calma. Nadie sale señalado.»",
      "«No voy a señalar a nadie. Lo analizamos puertas adentro.»",
    ),
    per(
      "Hay quien dice que {piloto} se ha dejado ir hoy. ¿Es verdad o es la prensa buscando morbo?",
      "«Es la prensa buscando morbo. {piloto} se ha dejado la piel y quien diga otra cosa no miraba.»",
      "«Cada uno ve lo que quiere ver. Hemos analizado la carrera y estamos contentos con su trabajo.»",
      "«No entro en esa pregunta. Os veo mañana.»",
    ),
    per(
      "Los comisarios os han dejado tranquilos hoy. ¿Os sentís protegidos o es suerte?",
      "«Ni protegidos ni suerte: conocemos el reglamento mejor que ellos.»",
      "«Confiamos en los comisarios siempre, aunque a veces no nos den la razón.»",
      "«No comento decisiones de comisarios. Para eso hay un reglamento.»",
    ),
    per(
      "Os han adelantado en pista un par de veces. ¿Es un problema de coche o de agresividad?",
      "«De agresividad, no. Si hace falta empujar más, empujamos. Y que se aparten.»",
      "«Un poco de todo. Hay que mejorar el coche y mantener la cabeza fría.»",
      "«Esa pregunta es para un psicólogo, no para un jefe de equipo.»",
    ),
    per(
      "Un compañero tuyo de profesión dice que hoy habéis tenido un coche de segunda. ¿Qué le dices?",
      "«Que se pase por mi garaje y lo diga con el casco puesto.»",
      "«Cada uno opina de lo que ve. Yo solo veo lo que hay que mejorar.»",
      "«Con ese compañero ya me veré en otro sitio.»",
    ),
  ],

  prensa_clasi: [
    "La parrilla ya empieza a tomar forma. ¿Tenéis ritmo de carrera para remontar o defender mañana?",
    "¿Os ha sorprendido el rendimiento de los rivales a una vuelta?",
    "Se comenta en el muro que la estrategia de neumáticos mañana será una lotería. ¿Qué ves tú?",
    "Un titular rápido para la edición de mañana antes de que cierren el parque cerrado.",
    per(
      "Os han visto salir del garaje con cara seria. ¿Es táctica o tenéis un problema?",
      "«Es la cara de quien sabe que mañana va a hacer daño.»",
      "«La cara es la de quien lleva doce horas trabajando. Todo bajo control.»",
      "«Mi cara es mía. Siguiente.»",
    ),
    per(
      "¿Qué rival os preocupa más para mañana: el de delante o el de detrás? Y no me digas que «los dos».",
      "«El de delante. Y por eso le voy a pasar. El de detrás que vigile sus espejos.»",
      "«Los dos merecen respeto. Lo que importa es nuestro ritmo de carrera.»",
      "«Guardo mi opinión para el muro.»",
    ),
    per(
      "Dicen que {piloto} ha ido más lento de lo que pedía el coche. ¿Hay algo que no nos habéis contado?",
      "«Lo que hay es un piloto que va a dar mucho que hablar en la carrera.»",
      "«Los números cuentan una historia más compleja. Trabajamos en ello.»",
      "«Hay cosas que se quedan en el garaje.»",
    ),
    per(
      "Con tanta penalización posible y tanto tráfico, ¿no es la parrilla de mañana un campo de minas?",
      "«Pues a mí me encantan los campos de minas.»",
      "«Será una carrera abierta y habrá que estar atentos.»",
      "«Mañana lo contamos.»",
    ),
  ],

  prensa_rumor: [
    "Nos llega un rumor de mercado que implica a vuestro garaje. ¿Algo que confirmar o desmentir?",
    "En el paddock dicen que habéis estado hablando con varios agentes esta semana. ¿Se mueven fichas?",
    "Varios fotógrafos te han visto charlando con rivales en la plaza. ¿Pura cortesía o hay negociación?",
    "¿Está cerrada vuestra alineación o todavía puede haber sorpresas antes de final de año?",
    per(
      "Un agente ha dicho en un pasillo que {piloto} tiene ofertas. ¿Cierto, falso o «sin comentarios»?",
      "«Ofertas tiene, y todas se rechazan. Está donde quiere estar.»",
      "«Los rumores son parte del juego. Nuestra prioridad es que se sienta valorado.»",
      "«Sin comentarios, claro. Lo de siempre.»",
    ),
    per(
      "Tengo un chivatazo: uno de vuestros ingenieros clave habla con otra fábrica. ¿Os preocupa la fuga de talento?",
      "«Que se vayan los que quieran. Aquí queda quien de verdad cree en el proyecto.»",
      "«El talento va y viene. Tenemos un equipo sólido y confío en él.»",
      "«Esa pregunta es para recursos humanos.»",
    ),
    per(
      "¿Es verdad que el año que viene cambiará la cara del garaje? Os hemos visto en reuniones con gente rara.",
      "«Lo que viene te va a sorprender. Más no digo.»",
      "«Hablamos con mucha gente, como todos. No hay nada cerrado.»",
      "«Lo dirá el comunicado oficial.»",
    ),
    per(
      "Se dice que habéis ofrecido una barbaridad por un fichaje. ¿Tirar el dinero o jugada maestra?",
      "«Jugada maestra. Y cuando se vea, me darás la razón.»",
      "«Valoramos mucho el talento y a veces hay que invertir.»",
      "«Los números los dirá el comunicado. Hasta entonces, nada.»",
    ),
  ],

  gala_jefe_tension: [
    "Bonita fiesta, pero en {equipo} seguimos acordándonos de los roces de esta temporada. ¿Dejamos el hacha enterrada antes del invierno?",
    "Entre brindis y fotos, toca hablar claro: este año ha habido demasiadas chispas con {equipo}. ¿Tregua o repetimos el año que viene?",
    "Se acaba el campeonato y todavía nos miramos de reojo desde {equipo}. Tú dirás si cerramos el año en paz.",
    "Con el esmoquin puesto todos sonreímos, pero en {equipo} sabemos lo duro que ha sido el pulso. ¿Qué tono quieres para la próxima temporada?",
    "Brindo contigo porque queda feo no hacerlo, pero {equipo} no se olvida de nada. Que lo sepas.",
    "Te he visto sonreír en la entrega de premios. Qué bien actúas, de verdad. Hablemos como personas antes de que sirvan el postre.",
  ],
  gala_jefe_balance: [
    "Buen año para cerrar con una copa. En {equipo} estamos mirando ya las votaciones de invierno: si vamos de la mano, salimos ganando.",
    "Qué noche más larga… Antes de que abra el mercado, en {equipo} queríamos tantear si podemos remar juntos en la próxima comisión.",
    "Enhorabuena por sobrevivir a otra temporada entera. Desde {equipo} creemos que nos conviene coordinarnos antes de los test de Barcelona.",
    "Entre mesa y mesa se arreglan más cosas que en las reuniones de la FIA. ¿Cómo ves el invierno desde vuestro garaje?",
    "Han pasado muchas cosas este año. Lo importante es saber con quién contar en el siguiente, y {equipo} te tiene en cuenta.",
    "Entre postre y café, hablemos de política: al invierno le sobra tiempo y a la FIA le falta cabeza.",
  ],
};

// ------------------------------------------------------------------ líneas con voz propia (piloto / rival)

export const LINEAS_CARACTER: Record<string, BancoCaracter> = {
  mi_piloto_molesto: {
    _: [
      "Jefe, tenemos que hablar. Últimamente siento que no estamos sacando lo que toca.",
      "Jefe, me han llegado cosas a las orejas. Y no me gustan.",
      "O hablamos como adultos o voy a ser el primero en poner en duda este proyecto.",
    ],
    calmado: [
      "No me gusta levantar la voz, pero las últimas carreras han sido duras. Necesito saber cuál es el plan.",
      "Confío en el equipo, pero llevo dos fines de semana remando contracorriente.",
      "Voy a decirlo sin gritar, que es peor: o hay cambios esta semana, o me lo replanteo todo.",
      "Me prometéis cosas y luego el coche no responde. Me estoy cansando, jefe, y se me nota poco porque sé disimular.",
    ],
    quejica: [
      "¡Es que así no se puede! Todo sale cruz últimamente y siempre me toca a mí pagar el pato.",
      "Necesito un coche que responda de verdad, no excusas cada domingo.",
      "Me habéis dado un coche que parece un carro de supermercado, y encima me piden que sonría para las cámaras.",
      "Cada vez que pido algo me dicen «ya lo miraremos». ¡Llevo cientos de «ya lo miraremos»!",
    ],
    volcanico: [
      "¡Estoy harto de regalar puntos! Si no cambiamos algo hoy mismo, vamos a explotar.",
      "Me hierve la sangre viendo a los demás pasar por delante mientras perdemos décimas tontas.",
      "Como esto siga así, hablo con la prensa y se arma. Te lo digo en privado primero, que conste.",
      "¡Dame algo! ¡Lo que sea! Un alerón, una estrategia, un café. ¡Pero algo!",
    ],
    cerebral: [
      "He revisado los datos de las últimas rondas y estamos perdiendo en los detalles. Hay que reajustar prioridades.",
      "Si analizamos fríamente la estrategia reciente, me han faltado herramientas para pelear.",
      "Los números no mienten, y últimamente dicen que alguien en este garaje toma malas decisiones. No diré quién.",
      "Tengo un informe de doce páginas con lo que falla. Te lo resumo en una palabra: todo.",
    ],
    socarron: [
      "Bueno, jefe, ¿hoy toca sufrir otra vez o nos han traído por fin un coche de carreras?",
      "A este paso me voy a hacer experto en mirar alerones traseros ajenos. Algo habrá que hacer.",
      "He contado las veces que he dicho «el coche es bueno» este año por compromiso. Ya me sale hasta con acento.",
      "Si el coche fuese un chiste, nadie se reiría. Y mira que soy un público fácil.",
    ],
    novato: [
      "Oye, sé que todavía estoy aprendiendo, pero me siento un poco solo cuando las cosas se tuercen...",
      "No quiero sonar mal, pero necesito notar que el equipo sigue confiando en mí.",
      "Siento que me tratáis como a un crío cuando fallo y como a un titular cuando acierto. ¿Qué queréis de mí?",
      "No me atrevo a decirlo en la reunión, pero creo que me estáis dejando solo con los problemas.",
    ],
    autocritico: [
      "Sé que parte de los errores han sido míos, pero estoy bloqueado y necesito un empujón del muro.",
      "Llevo toda la semana dándole vueltas a mis fallos. ¿Seguimos remando juntos?",
      "Reconozco que la culpa es mía. Pero si yo soy el único culpable, algo en este equipo falla más que yo.",
      "Dime con franqueza si piensas que soy el problema. Prefiero oírlo de ti que leerlo en la prensa.",
    ],
  },
  mi_piloto_motivado: {
    _: [
      "El coche se siente vivo y yo estoy al cien por cien. Vamos a por todas este fin de semana.",
      "Ahora mismo me siento capaz de ganarle a cualquiera. Que no se te olvide que lo dije.",
      "Dame una pista y una excusa. Ni una ni otra me van a hacer falta.",
    ],
    calmado: [
      "Muy buenas sensaciones en el simulador. Si hacemos nuestro trabajo limpio, podemos pescar algo grande.",
      "Todo está en su sitio. Me siento muy cómodo con el equipo ahora mismo.",
      "Estoy tranquilo y con hambre. Mala combinación para los de delante.",
      "Hoy el coche me habla, jefe. Y lo que dice me gusta.",
    ],
    quejica: [
      "Por una vez parece que todo funciona como debería. A ver si no lo estropeamos en boxes.",
      "El coche va bien, ¡pero no os relajéis que los de detrás vienen fuerte!",
      "Por una vez no tengo de qué quejarme y eso me pone nervioso. ¿Qué os traéis entre manos?",
      "El coche va de lujo. Si fallamos, habrá que echarle la culpa a los astros.",
    ],
    volcanico: [
      "¡Tengo unas ganas tremendas de salir a pista! Hoy me como el asfalto, jefe.",
      "¡Estamos enchufadísimos! Dame pista libre y te traigo un resultado enorme.",
      "¡Estoy imparable! Quien se cruce conmigo hoy se va a acordar.",
      "¡Dame vía libre y que se aparten! Esta tanda va a ser un espectáculo.",
    ],
    cerebral: [
      "El equilibrio está justo en la ventana buena. Si clavamos la degradación, el domingo es nuestro.",
      "Los números cuadran y el ambiente en el garaje es excelente. Buen momento para apretar.",
      "Todo encaja: ritmo, gomas, mapa. Si no gano así, se acabaron las excusas.",
      "Tengo ventaja sobre los rivales, y no es del coche: es que me los he estudiado a todos.",
    ],
    socarron: [
      "Mira qué cara de felicidad tengo hoy, jefe. Aprovecha para sacarme una foto antes de que llueva.",
      "El coche gira donde yo le digo. Eso ya es noticia, así que vamos a disfrutarlo.",
      "Estoy tan de buenas que he saludado al jefe del equipo rival. Casi se le cae el café.",
      "El coche va perfecto. Lo dicho: algo va a salir mal, ya veréis.",
    ],
    novato: [
      "¡Qué pasada cómo se siente el equipo esta semana! Estoy aprendiendo muchísimo y con ganas de dar la sorpresa.",
      "Cada vuelta me encuentro más suelto. ¡Gracias por la confianza!",
      "¡Me siento un piloto de verdad! Y cuando llegue el domingo os lo voy a demostrar con puntos.",
      "Hoy no tengo miedo. Que lo tengan ellos.",
    ],
    autocritico: [
      "Por fin siento que estoy devolviendo al equipo el trabajo que merece. No voy a bajar la guardia.",
      "He pulido los fallos de la última carrera y llego con la cabeza muy limpia.",
      "Hoy no hay excusas ni dudas. Si fallo, será por mala suerte, y eso ya es mejorar.",
      "Me siento limpio, rápido y sin nervios. Desconfío de esa sensación, pero la disfruto.",
    ],
  },
  mi_piloto_peticion: {
    _: [
      "Quería comentarte un par de cosas del coche antes de salir a pista.",
      "Antes de la próxima tanda, me gustaría alinear contigo el plan de reglajes y neumáticos.",
      "Tengo un par de ideas para afinar el equilibrio del coche en las curvas clave.",
      "Voy a pedirte algo que no me gusta pedir: más confianza en mis decisiones durante la carrera.",
    ],
    calmado: [
      "Si podemos priorizar una tanda larga limpia, creo que nos va a dar mucha tranquilidad para el domingo.",
      "Pido que nadie me exija más ritmo sin darme antes un coche estable. Es lo único.",
      "Dejadme trabajar sin interrupciones en la primera tanda y os traigo todo el análisis.",
    ],
    quejica: [
      "Necesito que el tren delantero muerda más en curva lenta, si no me paso media vuelta peleando con el volante.",
      "El asiento me hace daño, el volante pesa y los frenos no me gustan. Pero aparte de eso, todo bien.",
      "Alguien tiene que explicarme por qué me tocan siempre las gomas peores.",
    ],
    volcanico: [
      "Quiero un coche agresivo para clasificación. En carrera ya me encargo yo de defenderlo a cuchillo.",
      "Dadme el coche que pido y os prometo un ataque que se verá desde la luna.",
      "Quiero salir el último y ver cómo los adelanto a todos. Apuntadlo en la estrategia.",
    ],
    cerebral: [
      "He estado viendo el perfil de desgaste del año pasado: nos conviene guardar un juego medio nuevo para el domingo.",
      "Propongo comparar tres reglajes en la misma tanda. Cuesta gomas, pero la información compensa.",
      "Quiero que el ingeniero deje de decirme qué hacer y me diga por qué.",
    ],
    socarron: [
      "Un favor sencillo: que en la parada no se nos olvide apretar ninguna tuerca, que luego da mucho juego en la tele.",
      "Solo pido una cosa: que el café del garaje deje de saber a neumático quemado.",
      "Dame un coche que gire y te prometo no salir en los memes del domingo.",
    ],
    novato: [
      "¿Podemos repasar juntos la referencia de frenada y el plan de neumáticos? Quiero ir seguro desde la primera vuelta.",
      "¿Puedo pedirte un favor? Que alguien me acompañe en la telemetría. A veces no entiendo lo que veo.",
      "Quiero ir más rápido pero me da miedo equivocarme. ¿Me dais un par de vueltas de margen?",
    ],
    autocritico: [
      "Quiero trabajar especialmente las salidas este fin de semana; sé que ahí dejé puntos sobre la mesa.",
      "Quiero ensayar la salida cinco veces. Si no, duermo mal toda la noche.",
      "Dime con franqueza qué ves mal en mi conducción y trabajamos en ello.",
    ],
  },
  mi_piloto_euforia: {
    _: [
      "¡Qué fin de semana hemos firmado! Todo el garaje se lo merece.",
      "Esto es lo que se siente cuando todo encaja. Guárdalo, jefe, que no pasa todos los domingos.",
    ],
    calmado: [
      "Gran trabajo de todos. Así es como se construyen los campeonatos, sin hacer ruido y sumando fuerte.",
      "Esto es solo el principio. Lo bueno es que hemos ganado sin hacer ruido.",
    ],
    volcanico: [
      "¡¡SÍ!! ¡Esto es por lo que estamos aquí! ¡El paddock entero sabe quién manda hoy!",
      "¡¡Que se enteren todos: aquí hay un equipo que muerde!!",
    ],
    socarron: [
      "No ha estado mal para un domingo cualquiera, ¿no? Invitas tú en el hospitality.",
      "Apuntad esta fecha, que no habrá muchas. Y ahora, ¿quién invita a champán?",
    ],
    novato: [
      "¡Todavía estoy temblando! Jamás olvidaré este resultado con el equipo.",
      "No me lo creo todavía. ¿Podéis pellizcarme?",
    ],
    cerebral: [
      "Ejecución impecable de principio a fin. Hemos leído la carrera mejor que nadie.",
      "Lo teníamos calculado al milímetro. Los demás ni lo vieron venir.",
    ],
    autocritico: [
      "Esta vez sí que no he fallado. Qué alivio y qué orgullo por todo el equipo.",
      "Se acabó el sufrimiento… por hoy. Mañana ya vuelvo a ver mis fallos.",
    ],
    quejica: [
      "¡Por fin nos sale una redonda! Cuando el coche y el muro van a una, no nos para nadie.",
      "¿Veis? ¡Cuando queréis, el coche va! Que sea la última vez que me hacéis dudar.",
    ],
  },
  mi_piloto_balance: {
    _: [
      "Toca pasar página, sacar conclusiones de lo de hoy y preparar la siguiente.",
      "Con la cabeza fría: hoy no salió, pero un resultado no define una temporada.",
    ],
    calmado: [
      "No siempre sale todo de cara. Analizamos los datos con calma y volvemos más fuertes.",
      "No ha sido el día. Ahora a corregir lo que haya que corregir, sin dramas.",
    ],
    volcanico: [
      "Me da rabia dejar puntos en la pista, pero en la próxima nos desquitamos seguro.",
      "¡Qué rabia! Con lo bien que iba, y mira cómo acabo.",
    ],
    socarron: [
      "Bueno, al menos hemos traído el coche entero al garaje. Algo es algo.",
      "Pues nada, otro día en la oficina. Mañana me quejo con más ganas.",
    ],
    cerebral: [
      "Tenemos material de sobra en la telemetría para corregir el punto débil antes de la próxima ronda.",
      "Tenemos los datos. La conclusión es incómoda pero útil: hay que mejorar la estrategia.",
    ],
    autocritico: [
      "Pude haber sacado un par de puestos más. Me lo apunto para la siguiente.",
      "Los errores de hoy son míos. Los aciertos, vuestros. Así funciona esto.",
    ],
    novato: [
      "Ha sido duro, pero siento que hoy he aprendido más que en tres libres juntos.",
      "No sé qué he hecho mal, pero seguro que algo. ¿Me lo explicas?",
    ],
    quejica: [
      "Hemos sufrido demasiado con las gomas. Hay que darle una vuelta seria antes de la próxima.",
      "¡Otra vez! Se nos escapa siempre por detalles que no dependen de mí.",
    ],
  },
  rival_pique: {
    _: [
      "Dile a {piloto} que la próxima vez mire los espejos antes de cerrar así.",
      "Lo de la última carrera con {piloto} no se me olvida; en pista hablamos.",
      "Si {piloto} vuelve a apretarme contra la línea blanca, no voy a levantar.",
      "Escucha: {piloto} y yo tenemos asuntos pendientes. Y los vamos a resolver en pista.",
      "Cuéntale a {piloto} que lo de las radios del otro día no se me ha olvidado. A ver quién ríe en la próxima.",
      "Con {piloto} el límite es una línea que ninguno de los dos respeta. Alguien tendrá que dar el primer paso. Yo no.",
      "Hay maneras de ganar y maneras de ganar a la fuerza. {piloto} siempre elige la segunda.",
    ],
    calmado: [
      "Respeto mucho a {piloto}, pero en la última carrera se pasó de optimista. En pista nos volveremos a ver.",
      "Respeto a {piloto} y a su equipo, pero la próxima vez que me cierre así, no voy a ser tan educado.",
    ],
    quejica: [
      "¡Es increíble lo que le dejan hacer a {piloto}! Si vuelvo a verlo cerrarme así, no voy a levantar el pie.",
      "¡Lo de {piloto} es un escándalo! ¿Cómo es que no le sancionan por cada cosa que hace?",
    ],
    volcanico: [
      "¡Avisa a {piloto} de que esta vez no me aparto! Ya está bien de jugar al límite conmigo.",
      "Dile a {piloto} que me busque en la próxima curva. Se llevará un recuerdo, y no será un trofeo.",
    ],
    cerebral: [
      "Vuestra defensa contra mí en {equipo} estuvo muy cerca del reglamento. Esta semana vendré preparado.",
      "He analizado cada maniobra de {piloto} contra mí. Hay un patrón, y no es casual.",
    ],
    socarron: [
      "Bonito duelo con {piloto}, oye. Casi me deja sin pintura en el pontón, pero se agradece el detalle.",
      "Lo de {piloto} conmigo ya es una telenovela: mucho drama y final por decidir.",
    ],
    novato: [
      "No quiero líos con {piloto}, pero en pista no pienso regalar ni un metro a nadie.",
      "Me da algo de vértigo pelearme con {piloto}, pero no pienso echarme atrás.",
    ],
    autocritico: [
      "Nos tocamos los dos y quizá yo también apuré demasiado, pero con {piloto} siempre saltan chispas.",
      "Yo también me he pasado con {piloto}, pero él me provoca. No me lo puedes negar.",
    ],
  },
  rival_tanteo: {
    _: [
      "¿Qué tal va todo por vuestro garaje? Me han hablado muy bien del proyecto que estáis montando.",
      "Curioso ver cómo está creciendo vuestro equipo este año; da que pensar para el futuro.",
      "Siempre merece la pena charlar un minuto contigo en el paddock, nunca se sabe qué trae el año que viene.",
      "No voy a mentir: en este paddock todo el mundo tantea a todo el mundo. La pregunta es quién va en serio.",
      "¿Es verdad que andáis buscando piloto? En este paddock las paredes oyen, y las mías tienen las orejas bien abiertas.",
      "Hablemos sin cámaras: ¿qué ofrecéis vosotros que no tenga ya donde estoy?",
      "Tengo contrato, sí, pero los contratos se leen de dos maneras. Cuéntame lo tuyo.",
      "Si me vas a tentar, que sea con ganas y con números. Lo demás ya lo he oído.",
    ],
    calmado: [
      "Siempre da gusto charlar con gente seria del paddock. En {equipo} estoy bien, pero en Fórmula 1 nunca se cierra ninguna puerta.",
      "No tengo prisa, pero sí curiosidad. ¿Qué os hace pensar que tendríais un asiento para mí?",
    ],
    quejica: [
      "A veces en {equipo} no me escuchan tanto como deberían... Se agradece ver equipos que empujan de verdad.",
      "En {equipo} me tratan como a un muerto de hambre. Sé que lo dices por educación, pero me gusta oírlo.",
    ],
    volcanico: [
      "Yo solo quiero un coche que me deje pelear arriba. Si algún día tenéis sitio y ambición, ya sabes dónde encontrarme.",
      "Dime un solo motivo para dejar {equipo} y lo pienso. Que sea bueno, o te corto.",
    ],
    cerebral: [
      "He seguido vuestra curva de desarrollo este año: muy inteligente. Interesante ver hasta dónde llegáis la próxima temporada.",
      "Tu equipo crece rápido, pero ¿tenéis estructura para sostener a un campeón?",
    ],
    socarron: [
      "¿Vienes a saludar o a enseñarme un contrato debajo de la servilleta? Que aquí las paredes oyen.",
      "Si me estás haciendo una oferta, al menos invítame a un café. Y no del garaje, que sabe a aceite.",
    ],
    novato: [
      "¡Hola! Admiro mucho cómo trabajáis. Ojalá algún día pueda probar un proyecto tan sólido como el vuestro.",
      "¿Me estás… ofreciendo algo? Perdona, es que nadie me había hablado así antes.",
    ],
    autocritico: [
      "Estoy centrado en mejorar en {equipo}, pero nunca viene mal saber qué planes tenéis para el futuro.",
      "No soy el piloto más fácil de gestionar, y lo sé. ¿Seguro que quieres meterte en este lío?",
    ],
  },
  gala_mi_piloto_molesto: {
    _: [
      "Qué larga se me ha hecho esta temporada, jefe. Antes de pensar en el año que viene necesito saber si vamos a dar un salto de verdad.",
      "Brindemos por un año que, siendo honestos, mejor olvidar. Y pasemos pronto al que viene.",
      "Te lo digo en la gala porque aquí hay testigos: o cambiamos de verdad, o este puede ser mi último año aquí.",
    ],
    calmado: ["Hoy toca sonreír por el equipo, pero el año ha sido muy duro. Necesito sentir que en invierno vamos a corregir el rumbo."],
    quejica: ["Mucha gala y mucho brindis, pero hemos sufrido demasiado en pista. O cambia el coche en invierno o el año que viene lo pasamos fatal."],
    volcanico: ["Me cuesta celebrar nada después de un año así. ¡Dame un coche con el que morder desde la primera carrera!"],
    cerebral: ["He repasado los números de todo el año: nos han faltado herramientas en los momentos clave. ¿Cuál es el plan de invierno?"],
    socarron: ["Al menos esta noche no hay que mirar el desgaste de las gomas… aunque ya toca hablar en serio del coche del año que viene."],
    novato: ["Ha sido un año complicado para aprender, jefe. Solo necesito saber que seguís confiando en mí para la próxima temporada."],
    autocritico: ["Sé que no ha sido mi mejor temporada, pero me voy con la espina clavada. ¿Arrancamos de cero en invierno?"],
  },
  gala_mi_piloto_euforia: {
    _: [
      "¡Qué noche y qué temporada hemos cerrado, jefe! Así da gusto ponerse el traje y brindar con toda la mesa.",
      "Este traje me lo pongo todos los años si es para celebrar algo así.",
      "Os lo dije en marzo y no me creísteis. Ahora, a invitar.",
    ],
    calmado: ["Orgulloso de lo que hemos construido este año. Si mantenemos esta línea en invierno, el que viene será aún mejor."],
    quejica: ["¡Por fin una gala en la que no nos toca mirar desde el fondo! No bajemos el ritmo ahora que hemos encontrado el camino."],
    volcanico: ["¡Esta temporada ha sido brutal! Ya estoy contando los días para subirme al coche nuevo y volver a dar guerra."],
    cerebral: ["Todo el trabajo del año se ha notado en la pista. Tenemos una base magnífica para exprimir el desarrollo de invierno."],
    socarron: ["Mira qué bien nos sienta el esmoquin cuando salen los resultados. Esta ronda la paga el muro, ¿no?"],
    novato: ["¡Todavía no me creo el año que hemos hecho! Gracias por confiar en mí desde el primer día, jefe."],
    autocritico: ["Siento que he crecido muchísimo esta temporada. Qué alivio cerrar el año con tan buenas sensaciones."],
  },
  gala_mi_piloto_balance: {
    _: [
      "Se acaba el año, jefe. Momento de respirar un poco y decidir dónde apretamos en invierno.",
      "Año de altibajos. De los dos tipos de año, este me gusta más: nos deja hambre.",
      "Mira esa mesa: el campeón sonríe, y yo ya estoy pensando en cómo quitarle la sonrisa.",
    ],
    calmado: ["Temporada de aprendizaje y momentos buenos. Si acertamos con el coche nuevo, podemos dar un paso claro."],
    quejica: ["Hemos tenido días buenos y otros para olvidar. Ojalá el invierno nos traiga un poco más de estabilidad."],
    volcanico: ["Me quedo con hambre de más. En cuanto abran el túnel de viento, quiero estar arriba desde Australia."],
    cerebral: ["Buen cierre de ciclo. Si pulimos la degradación y la clasificación en invierno, el salto va a ser evidente."],
    socarron: ["Otra temporada a la espalda y seguimos todos con ganas de pelea. ¿Qué nos tienes preparado para el mercado?"],
    novato: ["Qué experiencia ver toda la parrilla reunida aquí. Tengo mil ganas de empezar la pretemporada en Barcelona."],
    autocritico: ["Me llevo deberes apuntados para el invierno, pero estoy contento de cómo hemos trabajado juntos."],
  },
  gala_rival_pique: {
    _: [
      "Vaya año de roces con {piloto}. Hoy vamos de gala, pero en la primera curva de la temporada que viene nos acordaremos.",
      "{piloto} y yo esta noche somos amigos. Mañana, enemigos. Así funciona esto.",
      "Voy a brindar con {piloto} y a sonreír para la foto. Y en marzo, a cobrarme todas las deudas.",
    ],
    calmado: ["Con el traje puesto todo se ve más tranquilo, pero los duelos con {piloto} este año han sido al límite. Que siga la pelea limpia."],
    quejica: ["Dile a {piloto} que esta noche no hace falta cerrarme el paso para llegar a la barra. ¡Menudo añito me ha dado!"],
    volcanico: ["¡Aquí todo el mundo sonríe, pero lo de {piloto} este año no se olvida! El año que viene voy a ir el doble de fuerte."],
    cerebral: ["Interesante temporada contra {piloto}. He tomado buena nota de vuestros puntos débiles para la próxima."],
    socarron: ["Qué raro ver a vuestro equipo sin el casco puesto y sin intentar sacarme de la trazada. ¿Brindamos por la tregua?"],
    novato: ["He aprendido mucho peleando rueda con rueda contra {piloto}, aunque alguna vez nos faltó pintura."],
    autocritico: ["Nos hemos dado estopa todo el año con {piloto}, y yo también puse de mi parte. Al menos hemos dado espectáculo."],
  },
  gala_rival_mercado: {
    _: [
      "Buenas noches, jefe. Antes de que abra el mercado mañana… siempre interesa saber qué planes tiene vuestro equipo.",
      "La gala es el mejor momento para hablar de lo que no se puede hablar. ¿Hablamos?",
      "Yo estoy a gusto en {equipo}, pero a veces un cambio de aire, ya me entiendes, sienta de maravilla.",
    ],
    calmado: ["Enhorabuena por la temporada. En {equipo} estoy a gusto, pero una charla tranquila en la gala nunca sobra."],
    quejica: ["A veces miro vuestro garaje y pienso que ahí sí que empujáis en la dirección correcta. Qué ganas de ver cómo se mueve el mercado."],
    volcanico: ["Yo solo pienso en ganar. Si vuestro coche del año que viene da la talla, nunca se sabe dónde acaba cada uno."],
    cerebral: ["Me ha llamado la atención vuestra evolución durante el año. Si buscáis ambición para el proyecto, podemos hablar."],
    socarron: ["Aprovecha que mi jefe está mirando al escenario… ¿vienes a brindar o a hablar de asientos para el año que viene?"],
    novato: ["¡Qué noche increíble! Me encantaría saber cómo trabajáis en vuestro equipo; desde fuera tenéis muy buena pinta."],
    autocritico: ["Quiero dar un paso adelante la temporada que viene, sea en {equipo} o donde toque. Un placer coincidir aquí."],
  },
};

// ------------------------------------------------------------------ 2 · tu respuesta, por opción (el primer texto es el original)

export const OPCIONES: Record<string, string[]> = {
  vip_garaje: [
    "«Ven, que te enseño el garaje por dentro. Y saluda a los chicos, que les hará ilusión.»",
    "«Acompáñame al garaje: verás el coche y a los mecánicos preparando la carrera.»",
    "«Nada como verlo de cerca. Vamos al garaje y te presento al equipo.»",
  ],
  vip_contactos: [
    "«Tú que te mueves por todo el paddock… ¿has oído algo interesante estos días?»",
    "«Cuéntame: ¿qué se dice por ahí de los otros equipos?»",
    "«Seguro que hoy has hablado con medio paddock. ¿Algún rumor que deba saber?»",
  ],
  vip_saludo: [
    "«Un placer tenerte aquí. Disfruta de la carrera, que hoy toca sufrir un poco.»",
    "«Gracias por venir. Te dejo en buenas manos con nuestro equipo de hospitality.»",
    "«Encantado. Ahora tengo que volver al muro, pero luego hablamos con calma.»",
  ],
  jueves_exp_ambicioso: [
    "«Venimos a pelear arriba desde el viernes. No nos escondemos.»",
    "«Vamos a por el podio y me da igual quién se ponga delante. Que tiemblen.»",
    "«Venimos a ganar. Si alguien duda, que mire la pista el domingo.»",
    "«No hemos viajado hasta aquí para figurar. Quien quiera podio, que nos gane.»",
  ],
  jueves_exp_prudente: [
    "«Paso a paso: primero entender las gomas y luego sumar todo lo posible.»",
    "«Sin prometer lo que no controlo: hacemos bien el trabajo y miramos el resultado.»",
    "«Objetivo realista: sumar con inteligencia y no regalar nada a nadie.»",
  ],
  jueves_exp_esquivo: [
    "«Hablar el jueves no da puntos. Ya contestará el cronómetro.»",
    "«Mi trabajo es hablar con el coche. Con los micrófonos, mal.»",
    "«Pregunta lista. Respuesta, el domingo.»",
  ],
  jueves_duelo_igualdad: [
    "«Los dos pilotos tienen exactamente el mismo material y libertad para competir.»",
    "«Mismo coche, mismas piezas, mismas reglas. El que corra más, gana.»",
    "«Aquí no hay favoritos ni hijos predilectos. Hay dos pilotos y un objetivo.»",
  ],
  jueves_duelo_respaldo: [
    "«{piloto} está tirando del carro y hoy nuestra prioridad es respaldarle.»",
    "«No pienso esconderlo: hoy el equipo mira hacia {piloto}. Se lo ha ganado a pulso.»",
    "«Hay jerarquías, y {piloto} las encabeza. Sin dramatismos.»",
  ],
  jueves_duelo_pista: [
    "«La pista pondrá a cada uno en su sitio, siempre pensando en el equipo.»",
    "«Que se peleen limpio. Mientras suban los dos, yo estoy contento.»",
    "«Mi consejo para los dos: menos hablar y más acelerar.»",
  ],
  jueves_riv_picante: [
    "«Algunos rivales hablan mucho en prensa porque en pista nos ven demasiado cerca.»",
    "«Quien más habla es quien más nos teme. Dejad que hablen.»",
    "«Nos quieren ver caer. Qué pena que vayamos a decepcionarles.»",
  ],
  jueves_riv_respeto: [
    "«Respetamos a toda la parrilla, pero nos centramos en nuestro trabajo.»",
    "«No hablo de rivales: hablo de mi coche y de mi gente.»",
    "«Cada equipo tiene lo suyo. Yo me ocupo del mío.»",
  ],
  tec_arriesgar: [
    "«Vamos a por todas: montamos la configuración agresiva desde ya.»",
    "«Todo o nada: configuración agresiva y que sufran los de enfrente.»",
    "«Que se note la ambición: a fondo con todo lo que tengas.»",
    "«Si hay riesgo, lo asumo yo. Móntalo ya y que {piloto} lo pruebe.»",
  ],
  tec_validar: [
    "«Prioridad a la correlación en libres: medimos bien y decidimos el sábado.»",
    "«Datos antes que valentía: tanda corta, comparación y luego decido.»",
    "«Midamos dos veces, cortemos una: viernes de validación, sábado de decisión.»",
  ],
  tec_conservador: [
    "«Mejor no comprometer la fiabilidad ni el equilibrio que ya conocemos.»",
    "«Aquí se juega a no perder. Si no hay garantías, no se toca nada.»",
    "«Prefiero un coche aburrido y entero que uno rápido y en el box.»",
  ],
  piloto_apoyar: [
    "«Tienes todo mi respaldo. Vamos a ajustar el plan para que te sientas cómodo.»",
    "«Estoy contigo, salga como salga. Para eso somos un equipo.»",
    "«Dime qué falla y lo arreglo hoy. En serio.»",
    "«Si el equipo te ha fallado, lo reconozco. Dime qué cambio y lo hacemos.»",
  ],
  piloto_exigir: [
    "«Te necesito al límite este fin de semana: menos dudas y a exprimir el coche.»",
    "«Cobras por ir rápido, no por quejarte. Mañana te quiero en la pole.»",
    "«Aquí se viene a ganar, no a dar explicaciones. Menos palabras y más décimas.»",
    "«No me traigas excusas: tráeme resultados.»",
  ],
  piloto_calmar: [
    "«Cabeza fría. La temporada es larga y confío en tu criterio en pista.»",
    "«Respira. Un mal momento no es un mal año. Confío en ti.»",
    "«Aquí nadie te deja solo. Lo hablamos con calma y arreglamos lo que haga falta.»",
  ],
  rival_encender: [
    "«Si no aguantas la presión rueda con rueda con {piloto}, el problema es tuyo.»",
    "«{piloto} es un pitbull. Si no aguantas, apártate; si aguantas, te pasamos igual.»",
    "«Si le temes a {piloto}, mejor que no vengas el domingo.»",
  ],
  rival_rebajar: [
    "«Son lances de carrera. Seguro que este fin de semana vemos un duelo limpio.»",
    "«Nadie quiere líos. Dejemos que hable la pista.»",
    "«Cabeza fría los dos. Lo que pasó, pasó, y no merece repetirse.»",
  ],
  rival_tantear: [
    "«Dejando la pista aparte… ¿cómo ves tu futuro el año que viene? Aquí tendrías sitio.»",
    "«Si algún día quieres un volante de verdad, ya tienes mi número.»",
    "«Tu talento está desperdiciado en {equipo}. Nosotros sabríamos aprovecharlo.»",
  ],
  rival_cordial: [
    "«Mucha suerte este fin de semana, salvo cuando te cruces con nuestros coches.»",
    "«Buen rollo hoy. Mañana, cada uno a lo suyo y que gane el mejor. O sea, nosotros.»",
  ],
  rival_provocar: [
    "«Disfruta mientras puedas: en dos carreras os pasamos por encima.»",
    "«Mírame bien, que dentro de poco solo me verás por el retrovisor.»",
    "«Qué bien te sienta ese mono. Pena que no sea de ganador.»",
  ],
  jefe_alianza_si: [
    "«Trato hecho. Coordinamos postura y nos apoyamos en la comisión.»",
    "«Hablemos. Si me cubres, te cubro. Pero que no se entere nadie.»",
    "«Pacto sellado. Nos vemos en la comisión y cada uno hace su papel.»",
  ],
  jefe_denunciar_fia: [
    "«De acuerdo nada: vamos a pedir a la FIA que revise ese {pieza} hoy mismo.»",
    "«Si hay trampa, la FIA lo verá. No voy a esperar a que salga sola.»",
    "«Tu {pieza} me huele a chamusquina. Esta tarde lo mira un comisario.»",
  ],
  jefe_desmarcarse: [
    "«Preferimos votar por libre y mantenernos al margen de guerras políticas.»",
    "«No me metas en tus peleas. Yo estoy aquí para hacer coches, no política.»",
    "«Gracias, pero no. Mi voto y mi opinión no están en venta.»",
    "«Ni contigo ni contra ti: yo a mi fábrica, tú a la tuya.»",
  ],
  per_titular: [
    "«Apunta esto: este fin de semana vamos a dar mucho que hablar en pista.»",
    "«Os doy el titular: quedamos por delante de quien diga lo contrario.»",
    "«Escribe esto: o ganamos o dejamos a más de uno sin palabras.»",
  ],
  per_templado: [
    "«Estamos centrados en la estrategia y en sacar el máximo de cada tanda.»",
    "«Trabajamos, mejoramos y sumamos. No hay más misterio.»",
    "«Estamos contentos con el equipo y miramos adelante, sin dramas.»",
  ],
  per_sin_comentarios: [
    "«Ahora mismo no puedo entretenerme, sin comentarios.»",
    "«Hoy no. Mañana, quizá, si me apetece.»",
    "«Con todo el respeto: no.»",
  ],
  gala_rival_tregua: [
    "«Hoy se brinda y punto. En la próxima temporada, duelo limpio en pista.»",
    "«Tregua hasta marzo. Después, a morder.»",
    "«Esta noche somos amigos. Mañana ya veremos.»",
  ],
  gala_rival_picar: [
    "«Si te escuece lo de {piloto}, prepárate: el año que viene vamos a apretar todavía más.»",
    "«Disfruta del postre, que el año que viene te quedas sin él.»",
  ],
  gala_rival_tantear: [
    "«Dejemos los roces atrás… mañana abre el mercado y en nuestro garaje encajarías muy bien.»",
    "«Te lo digo sin rodeos: tu futuro no está donde estás.»",
  ],
  gala_rival_brindar: [
    "«Gran temporada por tu parte. Brindo por volver a vernos peleando arriba.»",
    "«Brindo por la competencia: sin ella esto sería muy aburrido.»",
  ],
  gala_rival_provocar: [
    "«Disfruta la cena: en cuanto salgamos de Barcelona te tocará mirar nuestros escapes.»",
    "«Esta noche te dejo ganar. Ya me cobraré en pista.»",
  ],
  gala_jefe_alianza: [
    "«Trato hecho. Coordinamos postura este invierno y nos apoyamos en las votaciones.»",
    "«De acuerdo, pactemos. Pero de verdad y sin traiciones.»",
  ],
  gala_jefe_dardo: [
    "«En {equipo} habláis mucho en las galas, pero donde hay que hablar es en la pista.»",
    "«Mucha sonrisa en la gala, pero en los despachos os conocemos. Cuidado.»",
  ],
  gala_jefe_cortes: [
    "«Buen cierre de campeonato. Que paséis un buen invierno y nos vemos en los test.»",
    "«Gran año. Descansa, que el próximo va a ser largo.»",
  ],
  gala_piloto_prometer: [
    "«Vamos a volcar todo el invierno en darte un coche mejor. Cuento contigo a tope.»",
    "«Tendrás un coche a la altura. Si no, me despido yo.»",
  ],
  gala_piloto_exigir: [
    "«Disfruta la noche, pero en marzo te quiero al cien por cien y sin excusas.»",
    "«Te quiero en forma, concentrado y sin pretextos. Lo demás te lo doy yo.»",
  ],
  gala_piloto_brindar: [
    "«Gracias por el trabajo de todo el año. Brindemos hoy y mañana empezamos con la próxima.»",
    "«Gracias por todo. Ahora, a disfrutar: mañana empieza la pretemporada.»",
  ],

  // Respuestas a tu piloto según cómo llega (clave «tema/claveTexto»; si no hay, se usa la genérica).
  "mi_piloto_motivado/piloto_apoyar": [
    "«Así me gusta: con ese ánimo, pídeme lo que necesites y lo tienes.»",
    "«Da gusto verte así. Cuenta conmigo para lo que haga falta.»",
  ],
  "mi_piloto_motivado/piloto_exigir": [
    "«Perfecto. Pues demuéstralo: pole y victoria, que para eso estás así.»",
    "«Con esa energía no hay excusa: quiero ritmo desde la primera vuelta.»",
    "«El ánimo no me basta. Quiero resultados de los que se ven.»",
  ],
  "mi_piloto_motivado/piloto_calmar": [
    "«Bien, pero ojo con el exceso de confianza. Cabeza fría y a ejecutar.»",
    "«Guarda esa energía para la pista. Sin heroicidades en la primera curva.»",
  ],
  "mi_piloto_euforia/piloto_apoyar": [
    "«Te lo has ganado. Hoy toca celebrarlo: esto es de todos.»",
    "«Eres un crack y lo sabes. Gracias por darlo todo.»",
  ],
  "mi_piloto_euforia/piloto_exigir": [
    "«Bien. Pero un buen domingo no hace un campeonato: la semana que viene, otra vez.»",
    "«Disfruta hasta mañana. Luego quiero verte con el mismo hambre.»",
  ],
  "mi_piloto_euforia/piloto_calmar": [
    "«Sin euforia: la próxima carrera no sabe lo que has hecho hoy.»",
    "«Respira, celebra y descansa. Esto se repite o no vale de nada.»",
  ],
  "mi_piloto_balance/piloto_apoyar": [
    "«Un mal día lo tiene cualquiera. Estoy contigo y lo arreglamos juntos.»",
    "«No te comas la cabeza. Lo de hoy no cambia lo que pienso de ti.»",
  ],
  "mi_piloto_balance/piloto_exigir": [
    "«Esto no vale. Quiero explicaciones y, sobre todo, una reacción la semana que viene.»",
    "«Con este resultado no alcanza. Hay que apretar más y se acabó.»",
  ],
  "mi_piloto_balance/piloto_calmar": [
    "«Cabeza fría. Una carrera mala no es el fin del mundo.»",
    "«Analicemos con calma y tiramos adelante. Aquí nadie se rinde.»",
  ],
};

// ------------------------------------------------------------------ 3 · lo que contesta el NPC a tu respuesta

export const REPLICAS: Record<string, string[]> = {
  vip_garaje: [
    "¡Qué pasada! No me imaginaba tanto ruido ni tanta gente alrededor de un coche. Gracias, de verdad.",
    "Los mecánicos son geniales. Ya me he hecho una foto con {piloto}. Esto lo voy a contar mucho tiempo.",
    "Increíble. Ahora entiendo por qué os jugáis tanto en cada parada.",
  ],
  vip_contactos: [
    "Pues dicen por ahí que {rival} no está nada a gusto donde está. Yo no te he dicho nada.",
    "Lo que más se oye es que {rival} escucharía ofertas. Haz con eso lo que quieras.",
    "Me han contado, muy bajito, que {rival} está buscando equipo para el año que viene.",
  ],
  vip_saludo: [
    "Claro, ve, ve. Mucha suerte hoy.",
    "Gracias por el rato. ¡A por todas!",
    "Te dejo trabajar. Ya me contarás cómo ha ido.",
  ],
  // Réplicas según el tema (clave «tema/claveTexto»): la misma opción suena distinta según qué te preguntaron.
  "jefe_sospecha_fia/jefe_alianza_si": [
    "Vale, lo dejamos ahí. Pero a la próxima, esta conversación no será tan amable.",
    "Aceptado. Cierro el tema… por ahora.",
    "Bien. Entonces no hay nada de lo que hablar. Que sea verdad.",
  ],
  "jefe_sospecha_fia/jefe_denunciar_fia": [
    "Muy bien. Prepara a tus abogados. Y a tus mecánicos.",
    "Qué desfachatez. La guerra la habéis empezado vosotros.",
    "Hazlo. Y luego no vengas llorando cuando la FIA mire también lo tuyo.",
  ],
  "jefe_sospecha_fia/jefe_desmarcarse": [
    "Qué escurridizo. Ya veremos qué piensas cuando te toque a ti.",
    "No sabes nada, claro. Como siempre.",
    "Prefiero no insistir. Pero tomo nota.",
  ],
  "jefe_tension/jefe_alianza_si": [
    "Tregua, entonces. Pero que sea de verdad.",
    "De acuerdo. Café y borrón, aunque no se me olvida.",
    "Eso sí que no me lo esperaba. Aceptado, por ahora.",
  ],
  "jefe_tension/jefe_denunciar_fia": [
    "Así que guerra. Pues guerra.",
    "Perfecto. Ya te dije que en política no hay amigos.",
    "Lo sabía. Empieza a llamar a tus abogados.",
  ],
  "jefe_tension/jefe_desmarcarse": [
    "Indiferencia, ¿eh? Es lo que más duele.",
    "Vale. Cada uno por su lado, y que gane el menos torpe.",
    "Como quieras. Tú te lo pierdes.",
  ],
  jueves_exp_ambicioso: [
    "Eso es un titular. Ya veremos si el cronómetro opina igual.",
    "Valiente. Mañana te lo recuerdo con la parrilla delante.",
    "Me gusta el descaro. A tus pilotos igual les pesa.",
  ],
  jueves_exp_prudente: [
    "Respuesta sensata. Aburrida, pero sensata.",
    "Prudente… como todos. A ver si el domingo me desmientes.",
    "Poco jugoso, pero se nota que sabes lo que haces.",
  ],
  jueves_exp_esquivo: [
    "Vaya, qué escueto. Otro que me deja sin titular.",
    "Mucho misterio. A ver si se queda en eso.",
    "Anotado: no tienes nada que decir. Se nota.",
  ],
  jueves_duelo_igualdad: [
    "Igualdad total, ¿eh? Lo creeré cuando vea al segundo piloto ganando.",
    "Bonita teoría. La pista dirá si es verdad.",
  ],
  jueves_duelo_respaldo: [
    "Clarito y sin anestesia. El compañero ya se habrá enterado.",
    "Eso va a dar mucho que hablar en el otro lado del garaje.",
  ],
  jueves_duelo_pista: [
    "Que gane el mejor, claro. Qué manera de no mojarte.",
    "Cada uno a lo suyo, entendido. Que se arreglen entre ellos.",
  ],
  jueves_riv_picante: [
    "Eso va a escocer. Mañana lo cuento con tu nombre debajo.",
    "Les va a encantar leerlo. Se pondrán a la cola para contestarte.",
  ],
  jueves_riv_respeto: [
    "Educado. Muy educado. Pasamos a otra.",
    "Fino y diplomático. En el garaje de enfrente respirarán aliviados.",
  ],
  tec_arriesgar: [
    "Entendido, jefe. Lo montamos entero. Si sale mal, que conste que lo pediste tú.",
    "A por todas, pues. A los de pista les va a temblar el pulso, pero se ponen a ello.",
    "Eso quería oír. Reajusto el plan: salida agresiva a primera hora.",
  ],
  tec_validar: [
    "Buena decisión: datos primero. Monto la comparativa y te aviso con los números.",
    "Tanda de validación apuntada. Que las gomas no las pague yo.",
    "Así sí: medimos, comparamos, decidimos. Sin heroicidades.",
  ],
  tec_conservador: [
    "Prudente, jefe. A mí me vale, pero la competencia no va a esperar.",
    "Lo guardamos para otro día. Me quedo con la espinita.",
    "Seguro y sin sorpresas. Ya sabes lo que cuesta quedarse quieto.",
  ],
  rival_encender: [
    "¡Ja! Eso no se olvida. Veremos quién mira a quién mañana.",
    "Eso es echar leña al fuego. Me lo apunto.",
  ],
  rival_rebajar: [
    "No es mala idea. Pero mañana en pista no pienso aflojar.",
    "Vale. Que quede claro: no me he rendido, solo ahorro energía.",
  ],
  rival_tantear: [
    "Interesante… Ahora me va a dar que pensar toda la noche.",
    "Sin compromiso, ¿eh? Pero no lo descarto.",
    "Qué mal momento para tentarme. O qué bueno.",
  ],
  rival_cordial: [
    "Siempre tan correcto. Suerte, y que gane el mejor.",
    "Gracias. En pista no esperes lo mismo, eh.",
  ],
  rival_provocar: [
    "¿Ah, sí? Pues veremos quién ríe el domingo.",
    "Qué valiente. Cuando quieras, hablamos en la parrilla.",
    "Tomo nota. Y que sepas que yo también guardo memoria.",
  ],
  jefe_alianza_si: [
    "Muy bien. Nos entendemos. Pero no se te ocurra fallarme.",
    "Hecho. Y que conste que esto no ha pasado.",
    "Trato cerrado. Tu equipo y el mío, mano a mano. Por ahora.",
  ],
  jefe_denunciar_fia: [
    "Qué desfachatez. La guerra la habéis empezado vosotros.",
    "Muy bien. Prepara a tus abogados. Y a tus mecánicos.",
    "Esto no se me olvida. Has elegido el camino.",
  ],
  jefe_desmarcarse: [
    "Cobarde diplomacia. Ya veremos qué piensas cuando me necesites.",
    "Entendido. Desde hoy, cada uno por su lado.",
    "Mejor así: me ahorro un café.",
  ],
  per_titular: [
    "Eso es oro. Mañana abre portada.",
    "Lo apunto tal cual. Luego no me vengas con desmentidos.",
    "Eso sí que es un titular. Gracias.",
  ],
  per_templado: [
    "Correcto. Poco jugo, pero correcto.",
    "Gracias por la elegancia, aunque mi redactor jefe querrá más.",
    "Tomo nota. Sin sangre no hay portada, pero bueno.",
  ],
  per_sin_comentarios: [
    "Qué soso. Otra vez sin comentarios.",
    "Vaya. Habrá que inventar el titular.",
    "Si no hablas tú, hablaré yo por ti. Y no te va a gustar.",
  ],
  gala_rival_tregua: ["Brindemos por eso. Y vigila los espejos en marzo."],
  gala_rival_picar: ["Mucha confianza para alguien con el postre a medias."],
  gala_rival_tantear: ["Anotado. Dame tiempo y no se lo cuentes a mi jefe."],
  gala_rival_brindar: ["Salud. Eres de los que saben competir."],
  gala_rival_provocar: ["Ya veremos quién se ríe en marzo."],
  gala_jefe_alianza: ["Trato hecho. A ver si cumplimos los dos."],
  gala_jefe_dardo: ["Qué frase. Nadie dirá que no tienes carácter."],
  gala_jefe_cortes: ["Elegante, como siempre. Hasta marzo."],
  gala_piloto_prometer: ["Te tomo la palabra, jefe. Y te la recordaré en invierno."],
  gala_piloto_exigir: ["Mensaje recibido. Me pongo las pilas."],
  gala_piloto_brindar: ["Salud, jefe. Ha sido un gran año contigo."],
};

/** Réplica de tu piloto según su carácter (tiene prioridad sobre REPLICAS). */
export const REPLICAS_CARACTER: Record<string, Record<Caracter, string>> = {
  piloto_apoyar: {
    calmado: "Gracias. Con ese respaldo trabajo mejor.",
    quejica: "Menos mal. Ya empezaba a creer que me ignorabais.",
    volcanico: "¡Eso! ¡Con ese apoyo me como el mundo!",
    cerebral: "Apreciado. Tomo nota y ajusto mi enfoque con vuestra ayuda.",
    socarron: "Vaya, jefe, qué sensibilidad. Si lloro, que no salga en cámara.",
    novato: "Gracias, jefe. De verdad. Necesitaba oírlo.",
    autocritico: "Gracias. Intentaré no defraudarte, aunque a veces me cuesta.",
  },
  piloto_exigir: {
    calmado: "Entendido. No me gusta el tono, pero entiendo el mensaje.",
    quejica: "¡Ah, claro! ¡Ahora la culpa es mía! Qué cómodo.",
    volcanico: "¡Ahora sí! ¡Eso quería oír! Vais a ver de lo que soy capaz.",
    cerebral: "Si es lo que necesitáis, ajusto el ritmo. No es lo más racional, pero lo hago.",
    socarron: "Qué motivador, jefe. Me han entrado unas ganas de correr… hacia la puerta.",
    novato: "Vale, vale. Lo intentaré. Perdón por no ir más rápido.",
    autocritico: "Tienes razón. Me lo merezco. Voy a dar el máximo.",
  },
  piloto_calmar: {
    calmado: "Gracias. Necesitaba oírlo con esa calma.",
    quejica: "Qué fácil es decirlo desde el muro… pero vale, me calmo.",
    volcanico: "¿Calma? ¿Qué me estás pidiendo? Bueno… respiro, respiro.",
    cerebral: "Entendido. La varianza tiende a compensarse, sí. Me calmo.",
    socarron: "Calma, dice. Qué ironía: es lo único que no me falta.",
    novato: "Gracias por confiar en mí. Prometo no dar la lata.",
    autocritico: "Gracias. Aprecio que no me lo recrimines ahora.",
  },
};

/** Cuando dejas plantado al NPC, por tipo de encuentro. */
export const REPLICAS_IGNORAR: Record<string, string[]> = {
  invitado_vip: [
    "Se queda con la palabra en la boca. Tu patrocinador lo ha visto, y la prensa también.",
    "Te vas con prisas y el invitado se queda solo en la hospitality. Alguien ya lo está contando.",
  ],
  prensa_jueves: [
    "Dejas el atril y los periodistas murmuran. Mañana tendrán su propia versión.",
    "Te vas sin contestar y alguien ya está redactando lo que no has dicho.",
  ],
  aviso_tecnico: [
    "El director técnico se encoge de hombros: «Como quieras, pero luego no me eches la culpa».",
    "El ingeniero se guarda la tablet con cara de «lo sabía».",
  ],
  mi_piloto: [
    "Tu piloto resopla y se vuelve al box con cara larga.",
    "Tu piloto asiente sin ganas. Esto se lo apunta.",
  ],
  piloto_rival: [
    "El rival levanta una ceja y se marcha sin decir nada.",
    "El rival sonríe de lado: «Como quieras».",
  ],
  jefe_rival: [
    "El jefe rival sonríe sin ganas: «Ya hablaremos».",
    "El jefe rival se va murmurando algo que no pretende que oigas.",
  ],
  periodista: [
    "La periodista anota algo en su libreta. Seguro que no es nada bueno.",
    "El periodista se encoge de hombros: «Ya inventaré yo el titular».",
  ],
};

// ------------------------------------------------------------------ codas por momento del fin de semana

/**
 * Remate que se suma a lo que te dice tu piloto según en qué punto del fin de semana estáis.
 * Son neutras de ánimo (valen igual de enfadado que eufórico): hablan de la pista, no del humor.
 */
export const CODAS_MOMENTO: Record<string, string[]> = {
  jueves: [
    "Por cierto, he visto el circuito en el simulador y hay una curva que no me cuadra nada.",
    "Y ojo con el viento, que en el simulador no lo pillaba.",
    "Quiero salir pronto en la primera tanda, que se vea que vamos en serio.",
    "El asfalto de aquí me da mala espina. Lo he mirado a pie de pista y no me fío.",
  ],
  antes_libres: [
    "Quiero salir pronto en la primera tanda, que se vea que vamos en serio.",
    "Hoy me interesa más aprender del coche que hacer vuelta rápida. Que nadie me meta prisa.",
    "Ojo con las primeras vueltas: con la pista sucia hay que ir fino.",
    "Si me das luz verde, pruebo una trazada distinta en la chicane.",
  ],
  despues_libres: [
    "Las libres me han dejado dudas con el desgaste. Quiero ver los datos de sectores.",
    "Las gomas no me han dado lo que esperaba. Algo falla en el reglaje.",
    "El equilibrio cambió con el viento a mitad de tanda. Hay que revisarlo.",
    "En la tanda larga he notado el coche ir a peor. Eso mañana se paga.",
  ],
  antes_clasi: [
    "En la clasi quiero salir con gomas nuevas y sin tráfico. Sin sorpresas.",
    "Dame una vuelta limpia y verás lo que hago. Lo del tráfico, que lo arreglen en el muro.",
    "Mañana se corre con lo que hagamos hoy, así que no me temblará el pulso.",
  ],
  despues_clasi: [
    "Mañana va a ser una carrera de nervios con esta parrilla.",
    "He visto huecos que podemos aprovechar en la salida.",
    "Los de delante no están tan lejos como parece. Eso me da que pensar.",
  ],
  antes_carrera: [
    "En la salida tengo claro lo que quiero hacer. Confía en mí.",
    "Si hay lluvia a mitad de carrera, cuéntamelo pronto y no a última hora.",
    "Hoy voy a ir con la cabeza clara y el pie derecho decidido.",
  ],
  despues_carrera: [
    "Quiero ver la telemetría de la carrera, hay cosas que no entendí.",
    "El muro y yo tenemos que hablar de la estrategia con calma, pero no hoy.",
    "Algo me dice que lo de hoy va a salir en todos los resúmenes.",
    "Ahora, a descansar y a pensar en la siguiente.",
  ],
};

/**
 * Lo que dice tu piloto al salir de la clasificación (la del sprint), según dónde haya quedado:
 * pole, podio, zona media o atrás. Sin la posición se usan las frases neutras de CODAS_MOMENTO.
 */
export const CODAS_CLASI: Record<"pole" | "podio" | "medio" | "atras", string[]> = {
  pole: [
    "¡Pole! Mañana toca no tirarlo en la primera curva.",
    "Salir primero es un lujo, pero lo difícil es llegar primero a la curva uno. Cuento con tu cabeza fría.",
    "Esa vuelta ha salido redonda. Ahora hay que defender el sitio.",
  ],
  podio: [
    "Ahí delante se puede soñar. Con una buena salida, la cosa se pone interesante.",
    "Salgo en las primeras posiciones; mañana voy a por quien tenga delante desde la salida.",
    "Ha quedado muy cerca de lo máximo. Mañana toca apretar desde el primer metro.",
  ],
  medio: [
    "Se me ha escapado algo en la vuelta; veo huecos que podemos aprovechar en la salida.",
    "Con esta parrilla toca pelear con inteligencia: nada de cruzar los dedos.",
    "Los de delante no están tan lejos como parece. Eso me da que pensar.",
  ],
  atras: [
    "La clasificación me ha dejado un sabor raro: había más.",
    "Salgo atrás, así que toca remontar con paciencia y sin locuras.",
    "Mal día en la vuelta. Mañana lo compenso con estrategia y salida.",
  ],
};
