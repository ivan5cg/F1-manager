// Diálogos del paddock (Bloque 5): textos originales en español con la personalidad
// del carácter de cada piloto (caracter.ts, en la línea de voces.ts), variantes según
// tus resultados recientes y control de no repetición durante el fin de semana.
import type { Caracter } from "../sim/caracter";
import type { Encuentro, OpcionEncuentro, ResultadoEncuentro } from "../sim/encuentros";

export interface OpcionDialogo {
  id: string;
  texto: string;
  tono: OpcionEncuentro["tono"];
  pista: string;
}

export interface DialogoResuelto {
  clave: string;
  titulo: string;
  subtitulo: string;
  linea: string;
  opciones: OpcionDialogo[];
  textoIgnorar: string;
}

const apellido = (nombre?: string) => (nombre ? nombre.split(" ").slice(1).join(" ") || nombre : "tu piloto");

function interpolar(tpl: string, enc: Encuentro): string {
  return tpl
    .replace(/\{quien\}/g, enc.quien)
    .replace(/\{equipo\}/g, enc.equipoNombre ?? "el equipo")
    .replace(/\{piloto\}/g, apellido(enc.contexto.pilotoPropio))
    .replace(/\{rival\}/g, apellido(enc.contexto.pilotoRival))
    .replace(/\{pieza\}/g, enc.contexto.pieza ?? "la evolución")
    .replace(/\{pos\}/g, enc.contexto.posicionReciente ? `P${enc.contexto.posicionReciente}` : "la última carrera");
}

// ------------------------------------------------------------------ bancos de líneas por tema y carácter

const LINEAS_TEMA: Record<string, string[]> = {
  jueves_expectativas: [
    "Arranca el fin de semana y el paddock os mira de cerca. ¿Cuál es el objetivo real para el domingo?",
    "Tras lo visto en {pos}, ¿venís aquí a atacar desde el viernes o a salvar los muebles?",
    "Los aficionados esperan un paso adelante este fin de semana. ¿Qué les puedes prometer hoy?",
    "En el paddock se comenta que este trazado se os da bien. ¿Firmáis el resultado de {pos} o queréis más?",
  ],
  jueves_duelo_interno: [
    "Se habla mucho del pulso dentro del garaje con {piloto}. ¿Hay libertad total para pelear en pista?",
    "¿Habrá órdenes de equipo si los dos coches se encuentran rueda con rueda el domingo?",
    "Algunos analistas dicen que el garaje se inclina hacia {piloto}. ¿Cómo gestionáis ese equilibrio?",
    "Con la igualdad que hay este año, ¿quién lleva la voz cantante en el desarrollo del coche?",
  ],
  jueves_rivales: [
    "Vuestros rivales directos traen piezas nuevas esta semana. ¿Os preocupa quedaros atrás?",
    "En el pit lane varios jefes de equipo han lanzado indirectas sobre vuestro ritmo. ¿Algo que responder?",
    "¿A qué equipo señalas como el rival a batir en este circuito?",
    "La lucha en la zona media está al rojo vivo. ¿Dónde marcáis la diferencia frente al resto?",
  ],
  jueves_evoluciones: [
    "Hemos visto cajas nuevas entrando en vuestro garaje esta mañana. ¿Cuánto esperáis ganar?",
    "¿El paquete que estrenáis aquí es un cambio de rumbo o solo un ajuste para este trazado?",
    "¿Llegan a tiempo las evoluciones para cambiar la foto del mundial?",
    "Los mecánicos han trabajado hasta tarde en el coche. ¿Qué habéis tocado exactamente?",
  ],
  tecnico_paquete: [
    "Jefe, ya tenemos montada la evolución de {pieza}. En simulación pinta bien, pero hace falta decidir cuánto arriesgamos en libres.",
    "El paquete de {pieza} está listo para pista. Podemos exprimirlo desde la primera salida o validarlo paso a paso.",
    "Los datos de fábrica sobre {pieza} son prometedores, aunque en pista real puede comportarse distinto con este asfalto.",
    "Tenemos luz verde con {pieza}. Dime si quieres ir agresivo con el mapa de reglajes o priorizar correlación.",
  ],
  tecnico_tunel: [
    "Acaba de entrar el informe del túnel de viento sobre {pieza}. Hay una ganancia clara, pero exige comprometer la altura.",
    "En el túnel hemos encontrado algo interesante en {pieza}. Si lo probamos hoy, {piloto} tendrá que hacer una tanda de sensores.",
    "Los últimos números del túnel confirman la dirección de {pieza}. ¿Damos prioridad al ritmo de clasificación o al desgaste?",
    "El equipo de aerodinámica pide tu visto bueno para probar la configuración nueva de {pieza} este fin de semana.",
  ],
  tecnico_reglaje: [
    "El viento y la temperatura del asfalto han cambiado respecto al simulador. Necesitamos marcar la línea de trabajo para {piloto}.",
    "Los ingenieros de pista están divididos entre cargar más ala o proteger la velocidad punta. ¿Qué enfoque prefieres?",
    "La degradación trasera puede ser clave aquí. ¿Preparamos el coche pensando ya en el domingo o buscamos pole el sábado?",
    "Antes de sacar los coches, conviene fijar si vamos agresivos con la altura o dejamos margen contra el desgaste.",
  ],
  jefe_alianza: [
    "Un minuto en privado: la semana que viene se vota el borrador técnico en la comisión. Si vamos juntos con {equipo}, nos conviene a los dos.",
    "Entre nosotros, los equipos grandes quieren apretar con la normativa. ¿Podemos contar con vuestro apoyo desde {equipo}?",
    "Te veo centrado este fin de semana. En {equipo} creemos que podríamos coordinar postura ante la FIA en la próxima reunión.",
    "Antes de que nos vean los periodistas: si nos cubrimos las espaldas en la votación de neumáticos, todos salimos ganando.",
  ],
  jefe_sospecha_fia: [
    "He visto a tus ingenieros haciendo demasiadas fotos a nuestro {pieza} en {equipo}. Si tenéis dudas, id a la FIA.",
    "En el paddock corre el rumor de que miráis de reojo el {pieza} de {equipo}. Todo es legal, pero tú sabrás qué quieres hacer.",
    "Qué curioso, {equipo} mejora unas décimas y de repente todo el mundo pregunta por nuestro {pieza}. ¿Vais a protestar?",
    "No nos ha hecho gracia oír comentarios sobre el {pieza} de {equipo}. Mejor hablamos claro aquí que en los despachos.",
  ],
  jefe_tension: [
    "Desde la última carrera la relación con {equipo} está bastante fría. ¿Vamos a seguir tirándonos dardos en prensa?",
    "En {equipo} no hemos olvidado lo de {pos}. Si quieres rebajar la tensión, hoy es buen momento.",
    "Cada vez que nos cruzamos en el paddock hay chispas con {equipo}. ¿Tregua o seguimos en guerra?",
    "Sabes perfectamente que lo de vuestro {pieza} está al límite. Si empezamos a denunciar, aquí perdemos todos.",
  ],
  prensa_post_carrera: [
    "Carrera terminada y el paddock echa humo. ¿Qué valoración haces del resultado de hoy?",
    "Con el sudor todavía frío, ¿te vas satisfecho con cómo ha gestionado el muro la carrera?",
    "Mañana todas las portadas hablarán de lo que ha pasado en pista. ¿Qué titular pondrías tú?",
    "¿Sabe a victoria o a oportunidad perdida este fin de semana?",
  ],
  prensa_clasi: [
    "La parrilla ya empieza a tomar forma. ¿Tenéis ritmo de carrera para remontar o defender mañana?",
    "¿Os ha sorprendido el rendimiento de los rivales a una vuelta?",
    "Se comenta en el muro que la estrategia de neumáticos mañana será una lotería. ¿Qué ves tú?",
    "Un titular rápido para la edición de mañana antes de que cierren el parque cerrado.",
  ],
  prensa_rumor: [
    "Nos llega un rumor de mercado que implica a vuestro garaje. ¿Algo que confirmar o desmentir?",
    "En el paddock dicen que habéis estado hablando con varios agentes esta semana. ¿Se mueven fichas?",
    "Varios fotógrafos te han visto charlando con rivales en la plaza. ¿Pura cortesía o hay negociación?",
    "¿Está cerrada vuestra alineación o todavía puede haber sorpresas antes de final de año?",
  ],
  gala_jefe_tension: [
    "Bonita fiesta, pero en {equipo} seguimos acordándonos de los roces de esta temporada. ¿Dejamos el hacha enterrada antes del invierno?",
    "Entre brindis y fotos, toca hablar claro: este año ha habido demasiadas chispas con {equipo}. ¿Tregua o repetimos el año que viene?",
    "Se acaba el campeonato y todavía nos miramos de reojo desde {equipo}. Tú dirás si cerramos el año en paz.",
    "Con el esmoquin puesto todos sonreímos, pero en {equipo} sabemos lo duro que ha sido el pulso. ¿Qué tono quieres para la próxima temporada?",
  ],
  gala_jefe_balance: [
    "Buen año para cerrar con una copa. En {equipo} estamos mirando ya las votaciones de invierno: si vamos de la mano, salimos ganando.",
    "Qué noche más larga… Antes de que abra el mercado, en {equipo} queríamos tantear si podemos remar juntos en la próxima comisión.",
    "Enhorabuena por sobrevivir a otra temporada entera. Desde {equipo} creemos que nos conviene coordinarnos antes de los test de Barcelona.",
    "Entre mesa y mesa se arreglan más cosas que en las reuniones de la FIA. ¿Cómo ves el invierno desde vuestro garaje?",
  ],
};

// Líneas específicas con carácter para tu piloto y pilotos rivales (estilo voces.ts)
const LINEAS_CARACTER: Record<string, Partial<Record<Caracter, string[]>> & { _: string[] }> = {
  mi_piloto_molesto: {
    _: ["Jefe, tenemos que hablar. Últimamente siento que no estamos sacando lo que toca."],
    calmado: ["No me gusta levantar la voz, pero las últimas carreras han sido duras. Necesito saber cuál es el plan.", "Confío en el equipo, pero llevo dos fines de semana remando contracorriente."],
    quejica: ["¡Es que así no se puede! Todo sale cruz últimamente y siempre me toca a mí pagar el pato.", "Necesito un coche que responda de verdad, no excusas cada domingo."],
    volcanico: ["¡Estoy harto de regalar puntos! Si no cambiamos algo hoy mismo, vamos a explotar.", "Me hierve la sangre viendo a los demás pasar por delante mientras perdemos décimas tontas."],
    cerebral: ["He revisado los datos de las últimas rondas y estamos perdiendo en los detalles. Hay que reajustar prioridades.", "Si analizamos fríamente la estrategia reciente, me han faltado herramientas para pelear."],
    socarron: ["Bueno, jefe, ¿hoy toca sufrir otra vez o nos han traído por fin un coche de carreras?", "A este paso me voy a hacer experto en mirar alerones traseros ajenos. Algo habrá que hacer."],
    novato: ["Oye, sé que todavía estoy aprendiendo, pero me siento un poco solo cuando las cosas se tuercen...", "No quiero sonar mal, pero necesito notar que el equipo sigue confiando en mí."],
    autocritico: ["Sé que parte de los errores han sido míos, pero estoy bloqueado y necesito un empujón del muro.", "Llevo toda la semana dándole vueltas a mis fallos. ¿Seguimos remando juntos?"],
  },
  mi_piloto_motivado: {
    _: ["El coche se siente vivo y yo estoy al cien por cien. Vamos a por todas este fin de semana."],
    calmado: ["Muy buenas sensaciones en el simulador. Si hacemos nuestro trabajo limpio, podemos pescar algo grande.", "Todo está en su sitio. Me siento muy cómodo con el equipo ahora mismo."],
    quejica: ["Por una vez parece que todo funciona como debería. A ver si no lo estropeamos en boxes.", "El coche va bien, ¡pero no os relajéis que los de detrás vienen fuerte!"],
    volcanico: ["¡Tengo unas ganas tremendas de salir a pista! Hoy me como el asfalto, jefe.", "¡Estamos enchufadísimos! Dame pista libre y te traigo un resultado enorme."],
    cerebral: ["El equilibrio está justo en la ventana buena. Si clavamos la degradación, el domingo es nuestro.", "Los números cuadran y el ambiente en el garaje es excelente. Buen momento para apretar."],
    socarron: ["Mira qué cara de felicidad tengo hoy, jefe. Aprovecha para sacarme una foto antes de que llueva.", "El coche gira donde yo le digo. Eso ya es noticia, así que vamos a disfrutarlo."],
    novato: ["¡Qué pasada cómo se siente el equipo esta semana! Estoy aprendiendo muchísimo y con ganas de dar la sorpresa.", "Cada vuelta me encuentro más suelto. ¡Gracias por la confianza!"],
    autocritico: ["Por fin siento que estoy devolviendo al equipo el trabajo que merece. No voy a bajar la guardia.", "He pulido los fallos de la última carrera y llego con la cabeza muy limpia."],
  },
  mi_piloto_peticion: {
    _: [
      "Quería comentarte un par de cosas del coche antes de salir a pista.",
      "Antes de la próxima tanda, me gustaría alinear contigo el plan de reglajes y neumáticos.",
      "Tengo un par de ideas para afinar el equilibrio del coche en las curvas clave.",
    ],
    calmado: ["Si podemos priorizar una tanda larga limpia, creo que nos va a dar mucha tranquilidad para el domingo."],
    quejica: ["Necesito que el tren delantero muerda más en curva lenta, si no me paso media vuelta peleando con el volante."],
    volcanico: ["Quiero un coche agresivo para clasificación. En carrera ya me encargo yo de defenderlo a cuchillo."],
    cerebral: ["He estado viendo el perfil de desgaste del año pasado: nos conviene guardar un juego medio nuevo para el domingo."],
    socarron: ["Un favor sencillo: que en la parada no se nos olvide apretar ninguna tuerca, que luego da mucho juego en la tele."],
    novato: ["¿Podemos repasar juntos la referencia de frenada y el plan de neumáticos? Quiero ir seguro desde la primera vuelta."],
    autocritico: ["Quiero trabajar especialmente las salidas este fin de semana; sé que ahí dejé puntos sobre la mesa."],
  },
  mi_piloto_euforia: {
    _: ["¡Qué fin de semana hemos firmado! Todo el garaje se lo merece."],
    calmado: ["Gran trabajo de todos. Así es como se construyen los campeonatos, sin hacer ruido y sumando fuerte."],
    volcanico: ["¡¡SÍ!! ¡Esto es por lo que estamos aquí! ¡El paddock entero sabe quién manda hoy!"],
    socarron: ["No ha estado mal para un domingo cualquiera, ¿no? Invitas tú en el hospitality."],
    novato: ["¡Todavía estoy temblando! Jamás olvidaré este resultado con el equipo."],
    cerebral: ["Ejecución impecable de principio a fin. Hemos leído la carrera mejor que nadie."],
    autocritico: ["Esta vez sí que no he fallado. Qué alivio y qué orgullo por todo el equipo."],
    quejica: ["¡Por fin nos sale una redonda! Cuando el coche y el muro van a una, no nos para nadie."],
  },
  mi_piloto_balance: {
    _: ["Toca pasar página, sacar conclusiones de lo de hoy y preparar la siguiente."],
    calmado: ["No siempre sale todo de cara. Analizamos los datos con calma y volvemos más fuertes."],
    volcanico: ["Me da rabia dejar puntos en la pista, pero en la próxima nos desquitamos seguro."],
    socarron: ["Bueno, al menos hemos traído el coche entero al garaje. Algo es algo."],
    cerebral: ["Tenemos material de sobra en la telemetría para corregir el punto débil antes de la próxima ronda."],
    autocritico: ["Pude haber sacado un par de puestos más. Me lo apunto para la siguiente."],
    novato: ["Ha sido duro, pero siento que hoy he aprendido más que en tres libres juntos."],
    quejica: ["Hemos sufrido demasiado con las gomas. Hay que darle una vuelta seria antes de la próxima."],
  },
  rival_pique: {
    _: [
      "Dile a {piloto} que la próxima vez mire los espejos antes de cerrar así.",
      "Lo de la última carrera con {piloto} no se me olvida; en pista hablamos.",
      "Si {piloto} vuelve a apretarme contra la línea blanca, no voy a levantar.",
    ],
    calmado: ["Respeto mucho a {piloto}, pero en la última carrera se pasó de optimista. En pista nos volveremos a ver."],
    quejica: ["¡Es increíble lo que le dejan hacer a {piloto}! Si vuelvo a verlo cerrarme así, no voy a levantar el pie."],
    volcanico: ["¡Avisa a {piloto} de que esta vez no me aparto! Ya está bien de jugar al límite conmigo."],
    cerebral: ["Vuestra defensa contra mí en {equipo} estuvo muy cerca del reglamento. Esta semana vendré preparado."],
    socarron: ["Bonito duelo con {piloto}, oye. Casi me deja sin pintura en el pontón, pero se agradece el detalle."],
    novato: ["No quiero líos con {piloto}, pero en pista no pienso regalar ni un metro a nadie."],
    autocritico: ["Nos tocamos los dos y quizá yo también apuré demasiado, pero con {piloto} siempre saltan chispas."],
  },
  rival_tanteo: {
    _: [
      "¿Qué tal va todo por vuestro garaje? Me han hablado muy bien del proyecto que estáis montando.",
      "Curioso ver cómo está creciendo vuestro equipo este año; da que pensar para el futuro.",
      "Siempre merece la pena charlar un minuto contigo en el paddock, nunca se sabe qué trae el año que viene.",
    ],
    calmado: ["Siempre da gusto charlar con gente seria del paddock. En {equipo} estoy bien, pero en Fórmula 1 nunca se cierra ninguna puerta."],
    quejica: ["A veces en {equipo} no me escuchan tanto como deberían... Se agradece ver equipos que empujan de verdad."],
    volcanico: ["Yo solo quiero un coche que me deje pelear arriba. Si algún día tenéis sitio y ambición, ya sabes dónde encontrarme."],
    cerebral: ["He seguido vuestra curva de desarrollo este año: muy inteligente. Interesante ver hasta dónde llegáis la próxima temporada."],
    socarron: ["¿Vienes a saludar o a enseñarme un contrato debajo de la servilleta? Que aquí las paredes oyen."],
    novato: ["¡Hola! Admiro mucho cómo trabajáis. Ojalá algún día pueda probar un proyecto tan sólido como el vuestro."],
    autocritico: ["Estoy centrado en mejorar en {equipo}, pero nunca viene mal saber qué planes tenéis para el futuro."],
  },
  gala_mi_piloto_molesto: {
    _: ["Qué larga se me ha hecho esta temporada, jefe. Antes de pensar en el año que viene necesito saber si vamos a dar un salto de verdad."],
    calmado: ["Hoy toca sonreír por el equipo, pero el año ha sido muy duro. Necesito sentir que en invierno vamos a corregir el rumbo."],
    quejica: ["Mucha gala y mucho brindis, pero hemos sufrido demasiado en pista. O cambia el coche en invierno o el año que viene lo pasamos fatal."],
    volcanico: ["Me cuesta celebrar nada después de un año así. ¡Dame un coche con el que morder desde la primera carrera!"],
    cerebral: ["He repasado los números de todo el año: nos han faltado herramientas en los momentos clave. ¿Cuál es el plan de invierno?"],
    socarron: ["Al menos esta noche no hay que mirar el desgaste de las gomas… aunque ya toca hablar en serio del coche del año que viene."],
    novato: ["Ha sido un año complicado para aprender, jefe. Solo necesito saber que seguís confiando en mí para la próxima temporada."],
    autocritico: ["Sé que no ha sido mi mejor temporada, pero me voy con la espina clavada. ¿Arrancamos de cero en invierno?"],
  },
  gala_mi_piloto_euforia: {
    _: ["¡Qué noche y qué temporada hemos cerrado, jefe! Así da gusto ponerse el traje y brindar con toda la mesa."],
    calmado: ["Orgulloso de lo que hemos construido este año. Si mantenemos esta línea en invierno, el que viene será aún mejor."],
    quejica: ["¡Por fin una gala en la que no nos toca mirar desde el fondo! No bajemos el ritmo ahora que hemos encontrado el camino."],
    volcanico: ["¡Esta temporada ha sido brutal! Ya estoy contando los días para subirme al coche nuevo y volver a dar guerra."],
    cerebral: ["Todo el trabajo del año se ha notado en la pista. Tenemos una base magnífica para exprimir el desarrollo de invierno."],
    socarron: ["Mira qué bien nos sienta el esmoquin cuando salen los resultados. Esta ronda la paga el muro, ¿no?"],
    novato: ["¡Todavía no me creo el año que hemos hecho! Gracias por confiar en mí desde el primer día, jefe."],
    autocritico: ["Siento que he crecido muchísimo esta temporada. Qué alivio cerrar el año con tan buenas sensaciones."],
  },
  gala_mi_piloto_balance: {
    _: ["Se acaba el año, jefe. Momento de respirar un poco y decidir dónde apretamos en invierno."],
    calmado: ["Temporada de aprendizaje y momentos buenos. Si acertamos con el coche nuevo, podemos dar un paso claro."],
    quejica: ["Hemos tenido días buenos y otros para olvidar. Ojalá el invierno nos traiga un poco más de estabilidad."],
    volcanico: ["Me quedo con hambre de más. En cuanto abran el túnel de viento, quiero estar arriba desde Australia."],
    cerebral: ["Buen cierre de ciclo. Si pulimos la degradación y la clasificación en invierno, el salto va a ser evidente."],
    socarron: ["Otra temporada a la espalda y seguimos todos con ganas de pelea. ¿Qué nos tienes preparado para el mercado?"],
    novato: ["Qué experiencia ver toda la parrilla reunida aquí. Tengo mil ganas de empezar la pretemporada en Barcelona."],
    autocritico: ["Me llevo deberes apuntados para el invierno, pero estoy contento de cómo hemos trabajado juntos."],
  },
  gala_rival_pique: {
    _: ["Vaya año de roces con {piloto}. Hoy vamos de gala, pero en la primera curva de la temporada que viene nos acordaremos."],
    calmado: ["Con el traje puesto todo se ve más tranquilo, pero los duelos con {piloto} este año han sido al límite. Que siga la pelea limpia."],
    quejica: ["Dile a {piloto} que esta noche no hace falta cerrarme el paso para llegar a la barra. ¡Menudo añito me ha dado!"],
    volcanico: ["¡Aquí todo el mundo sonríe, pero lo de {piloto} este año no se olvida! El año que viene voy a ir el doble de fuerte."],
    cerebral: ["Interesante temporada contra {piloto}. He tomado buena nota de vuestros puntos débiles para la próxima."],
    socarron: ["Qué raro ver a vuestro equipo sin el casco puesto y sin intentar sacarme de la trazada. ¿Brindamos por la tregua?"],
    novato: ["He aprendido mucho peleando rueda con rueda contra {piloto}, aunque alguna vez nos faltó pintura."],
    autocritico: ["Nos hemos dado estopa todo el año con {piloto}, y yo también puse de mi parte. Al menos hemos dado espectáculo."],
  },
  gala_rival_mercado: {
    _: ["Buenas noches, jefe. Antes de que abra el mercado mañana… siempre interesa saber qué planes tiene vuestro equipo."],
    calmado: ["Enhorabuena por la temporada. En {equipo} estoy a gusto, pero una charla tranquila en la gala nunca sobra."],
    quejica: ["A veces miro vuestro garaje y pienso que ahí sí que empujáis en la dirección correcta. Qué ganas de ver cómo se mueve el mercado."],
    volcanico: ["Yo solo pienso en ganar. Si vuestro coche del año que viene da la talla, nunca se sabe dónde acaba cada uno."],
    cerebral: ["Me ha llamado la atención vuestra evolución durante el año. Si buscáis ambición para el proyecto, podemos hablar."],
    socarron: ["Aprovecha que mi jefe está mirando al escenario… ¿vienes a brindar o a hablar de asientos para el año que viene?"],
    novato: ["¡Qué noche increíble! Me encantaría saber cómo trabajáis en vuestro equipo; desde fuera tenéis muy buena pinta."],
    autocritico: ["Quiero dar un paso adelante la temporada que viene, sea en {equipo} o donde toque. Un placer coincidir aquí."],
  },
};

// Textos de las opciones de respuesta por claveTexto
const TEXTOS_OPCION: Record<string, string> = {
  jueves_exp_ambicioso: "«Venimos a pelear arriba desde el viernes. No nos escondemos.»",
  jueves_exp_prudente: "«Paso a paso: primero entender las gomas y luego sumar todo lo posible.»",
  jueves_exp_esquivo: "«Hablar el jueves no da puntos. Ya contestará el cronómetro.»",
  jueves_duelo_igualdad: "«Los dos pilotos tienen exactamente el mismo material y libertad para competir.»",
  jueves_duelo_respaldo: "«{piloto} está tirando del carro y hoy nuestra prioridad es respaldarle.»",
  jueves_duelo_pista: "«La pista pondrá a cada uno en su sitio, siempre pensando en el equipo.»",
  jueves_riv_picante: "«Algunos rivales hablan mucho en prensa porque en pista nos ven demasiado cerca.»",
  jueves_riv_respeto: "«Respetamos a toda la parrilla, pero nos centramos en nuestro trabajo.»",
  tec_arriesgar: "«Vamos a por todas: montamos la configuración agresiva desde ya.»",
  tec_validar: "«Prioridad a la correlación en libres: medimos bien y decidimos el sábado.»",
  tec_conservador: "«Mejor no comprometer la fiabilidad ni el equilibrio que ya conocemos.»",
  piloto_apoyar: "«Tienes todo mi respaldo. Vamos a ajustar el plan para que te sientas cómodo.»",
  piloto_exigir: "«Te necesito al límite este fin de semana: menos dudas y a exprimir el coche.»",
  piloto_calmar: "«Cabeza fría. La temporada es larga y confío en tu criterio en pista.»",
  rival_encender: "«Si no aguantas la presión rueda con rueda con {piloto}, el problema es tuyo.»",
  rival_rebajar: "«Son lances de carrera. Seguro que este fin de semana vemos un duelo limpio.»",
  rival_tantear: "«Dejando la pista aparte… ¿cómo ves tu futuro el año que viene? Aquí tendrías sitio.»",
  rival_cordial: "«Mucha suerte este fin de semana, salvo cuando te cruces con nuestros coches.»",
  rival_provocar: "«Disfruta mientras puedas: en dos carreras os pasamos por encima.»",
  jefe_alianza_si: "«Trato hecho. Coordinamos postura y nos apoyamos en la comisión.»",
  jefe_denunciar_fia: "«De acuerdo nada: vamos a pedir a la FIA que revise ese {pieza} hoy mismo.»",
  jefe_desmarcarse: "«Preferimos votar por libre y mantenernos al margen de guerras políticas.»",
  per_titular: "«Apunta esto: este fin de semana vamos a dar mucho que hablar en pista.»",
  per_templado: "«Estamos centrados en la estrategia y en sacar el máximo de cada tanda.»",
  per_sin_comentarios: "«Ahora mismo no puedo entretenerme, sin comentarios.»",
  gala_rival_tregua: "«Hoy se brinda y punto. En la próxima temporada, duelo limpio en pista.»",
  gala_rival_picar: "«Si te escuece lo de {piloto}, prepárate: el año que viene vamos a apretar todavía más.»",
  gala_rival_tantear: "«Dejemos los roces atrás… mañana abre el mercado y en nuestro garaje encajarías muy bien.»",
  gala_rival_brindar: "«Gran temporada por tu parte. Brindo por volver a vernos peleando arriba.»",
  gala_rival_provocar: "«Disfruta la cena: en cuanto salgamos de Barcelona te tocará mirar nuestros escapes.»",
  gala_jefe_alianza: "«Trato hecho. Coordinamos postura este invierno y nos apoyamos en las votaciones.»",
  gala_jefe_dardo: "«En {equipo} habláis mucho en las galas, pero donde hay que hablar es en la pista.»",
  gala_jefe_cortes: "«Buen cierre de campeonato. Que paséis un buen invierno y nos vemos en los test.»",
  gala_piloto_prometer: "«Vamos a volcar todo el invierno en darte un coche mejor. Cuento contigo a tope.»",
  gala_piloto_exigir: "«Disfruta la noche, pero en marzo te quiero al cien por cien y sin excusas.»",
  gala_piloto_brindar: "«Gracias por el trabajo de todo el año. Brindemos hoy y mañana empezamos con la próxima.»",
};

const TITULO_TIPO: Record<Encuentro["tipo"], string> = {
  prensa_jueves: "Rueda de prensa · Jueves",
  aviso_tecnico: "Aviso técnico",
  mi_piloto: "Tu piloto",
  piloto_rival: "Piloto rival",
  jefe_rival: "Jefe de equipo rival",
  periodista: "Prensa del paddock",
};

function pistaEfecto(op: OpcionEncuentro): string {
  const parts: string[] = [];
  if (op.efecto.moral) {
    const vals = Object.values(op.efecto.moral);
    const suma = vals.reduce((a, b) => a + b, 0);
    if (suma > 0) parts.push("moral ↑");
    else if (suma < 0) parts.push("moral ↓");
  }
  if (op.efecto.repPrensa) parts.push(op.efecto.repPrensa > 0 ? "prensa ↑" : "prensa ↓");
  if (op.efecto.repRival) parts.push(op.efecto.repRival.delta > 0 ? "relación ↑" : "relación ↓");
  if (op.efecto.rival) parts.push(op.efecto.rival.k > 0 ? "rivalidad ↑" : "rivalidad ↓");
  if (op.accionEspecial === "tantear_fichaje") parts.push("mercado");
  if (op.accionEspecial === "denuncia_fia") parts.push("revisión FIA");
  if (op.accionEspecial === "alianza") parts.push("alianza");
  return parts.join(" · ");
}

/**
 * Resuelve los textos originales en español de un encuentro sin repetir frases usadas
 * durante el mismo fin de semana (`usados`).
 */
export function resolverDialogo(enc: Encuentro, usados?: Set<string>): DialogoResuelto {
  let pool: string[] | undefined;
  const bancoCar = LINEAS_CARACTER[enc.tema];
  if (bancoCar) {
    const propias = enc.caracter ? bancoCar[enc.caracter] : undefined;
    pool = propias?.length ? [...propias, ...bancoCar._] : [...bancoCar._];
  } else {
    pool = LINEAS_TEMA[enc.tema] ?? ["Tenemos un momento para hablar antes de la siguiente sesión."];
  }

  // Elegir una variante no usada aún en este fin de semana
  let idxElegido = enc.variante % pool.length;
  let clave = `${enc.tema}:${enc.caracter ?? "_"}:${idxElegido}`;
  if (usados) {
    for (let k = 0; k < pool.length; k++) {
      const candIdx = (enc.variante + k) % pool.length;
      const candKey = `${enc.tema}:${enc.caracter ?? "_"}:${candIdx}`;
      if (!usados.has(candKey)) {
        idxElegido = candIdx;
        clave = candKey;
        break;
      }
    }
    usados.add(clave);
  }

  const linea = interpolar(pool[idxElegido], enc);
  const opciones: OpcionDialogo[] = enc.opciones.map((op) => ({
    id: op.id,
    texto: interpolar(TEXTOS_OPCION[op.claveTexto] ?? "Responder", enc),
    tono: op.tono,
    pista: pistaEfecto(op),
  }));

  const textoIgnorar =
    enc.tipo === "prensa_jueves"
      ? "Salir sin contestar (baja la reputación con la prensa)"
      : enc.tipo === "mi_piloto"
        ? "«Ahora no puedo, hablamos luego» (baja un poco su moral)"
        : "Seguir tu camino (ignorar)";

  return {
    clave,
    titulo: `${enc.icono} ${enc.quien}`,
    subtitulo: enc.equipoNombre ? `${TITULO_TIPO[enc.tipo]} · ${enc.equipoNombre}` : TITULO_TIPO[enc.tipo],
    linea,
    opciones,
    textoIgnorar,
  };
}

/** Texto narrativo corto tras aplicar una respuesta o una denuncia FIA. */
export function textoResultadoDialogo(enc: Encuentro, res: ResultadoEncuentro): string {
  if (res.ignorado) {
    return enc.tipo === "prensa_jueves"
      ? `Dejas el atril sin contestar. ${res.resumen}.`
      : `Dejas pasar la charla con ${enc.quien}. ${res.resumen}.`;
  }
  if (res.denuncia) {
    const veredicto =
      res.denuncia.resultado === "aclaracion_tecnica"
        ? `La FIA emite una aclaración técnica sobre el ${res.denuncia.pieza} de ${res.denuncia.equipoObjetivo}.`
        : res.denuncia.resultado === "advertencia"
          ? `La FIA toma nota y lanza una advertencia a ${res.denuncia.equipoObjetivo}.`
          : `La FIA desestima la protesta contra ${res.denuncia.equipoObjetivo}: todo en regla.`;
    return `${veredicto} (${res.resumen})`;
  }
  return `${enc.quien} toma nota · ${res.resumen}`;
}
