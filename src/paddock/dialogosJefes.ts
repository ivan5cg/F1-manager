// Voz propia de cada jefe de equipo rival (Bloque 5): humor político, pullas de paddock y
// estilo personal (auriculares rotos, Excel, focksmash, lápiz de diseño, papá rules...).
//
// Se busca por apellido normalizado (ej. «Fred Vasseur» y «Frédéric Vasseur» → «vasseur»).
// Reglas: nada de nombres de equipo fijos ({equipo} es el del propio jefe), {pieza} es masculino.
import { jefe, type Linea } from "./dialogosTextos";

export interface VozJefe {
  /** Te propone una alianza. */
  alianza: Linea[];
  /** Sospecha o acusación por una pieza. */
  sospecha: Linea[];
  /** Relación fría o tensa. */
  tension: Linea[];
  /** Gala: la relación está tensa. */
  galaTension: Linea[];
  /** Gala: buen año, tantea el invierno. */
  galaBalance: Linea[];
  /** Réplicas, neutras de tema (valen para alianza, tregua o desescalada). */
  r: Record<
    "jefe_alianza_si" | "jefe_denunciar_fia" | "jefe_desmarcarse" | "gala_jefe_alianza" | "gala_jefe_dardo" | "gala_jefe_cortes",
    string
  >;
}

/** Tema de encuentro → campo de la voz del jefe. */
export const TEMA_VOZ_JEFE: Record<string, keyof Omit<VozJefe, "r">> = {
  jefe_alianza: "alianza",
  jefe_sospecha_fia: "sospecha",
  jefe_tension: "tension",
  gala_jefe_tension: "galaTension",
  gala_jefe_balance: "galaBalance",
};

/** «Fred Vasseur» y «Frédéric Vasseur» → «vasseur». */
export function claveJefe(nombre: string): string {
  const limpio = nombre.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  return limpio.split(/\s+/).pop() ?? limpio;
}

export const VOCES_JEFES: Record<string, VozJefe> = {
  wolff: {
    alianza: [jefe(
      "Tengo el diagrama impreso aquí delante, así que iré al grano: vota con {equipo} en la comisión de motores y yo te cubro las espaldas cuando toque.",
      "«Trato hecho. Pero guárdate los emails impresos, que nos entendemos de palabra.»",
      "«Ahorra papel: tu {pieza} huele raro y hoy mismo se lo mando por correo a la FIA.»",
      "«Prefiero votar por libre antes que entrar en tus juegos de despacho.»",
    )],
    sospecha: [jefe(
      "He visto a tu gente fotografiando nuestro {pieza}. ¡No, hombre, no, así no se juega! En {equipo} todo está en regla, ¿o quieres guerra de comunicados?",
      "«Tranquilo, suelta los auriculares. Solo mirábamos, cerramos el tema aquí.»",
      "«Guerra de comunicados, pues. Hoy mismo pido directiva técnica sobre ese {pieza}.»",
      "«Mis mecánicos miran donde quieren. Cada cual a su garaje.»",
    )],
    tension: [jefe(
      "Entre tú y yo ya hemos roto más auriculares que en cinco temporadas. O pactamos una tregua con elegancia o nos vemos en cada reunión de comisarios.",
      "«Tregua con elegancia. Menos gritos por radio y más respeto en el pit lane.»",
      "«Comisarios, entonces. Y ve preparando las pruebas de tu {pieza}.»",
      "«Ni tregua ni café con pan negro. No me haces falta para nada.»",
    )],
    galaTension: ["Suena bien la orquesta, casi tapa los dardos que nos tiramos todo el año. ¿Firmamos paz elegante antes del postre o preparamos los emails para marzo?"],
    galaBalance: ["Aquí nos sentamos los que movemos la parrilla. En {equipo} ya miramos el reglamento nuevo: hablemos del invierno antes de que abra el mercado."],
    r: {
      jefe_alianza_si: "Bien. Cuando los intereses se alinean, todo fluye como un reloj.",
      jefe_denunciar_fia: "Lo tengo todo impreso y guardado. Ya nos veremos en la siguiente comisión.",
      jefe_desmarcarse: "Tu decisión. No esperes favores cuando cambie el viento.",
      gala_jefe_alianza: "Impecable. Un placer hacer negocios con adultos.",
      gala_jefe_dardo: "Qué agudeza. Se la mandaré por correo a los comisarios en marzo.",
      gala_jefe_cortes: "Brindemos pues. Buen invierno.",
    },
  },
  vasseur: {
    alianza: [jefe(
      "Escúchame, mon ami: en {equipo} preferimos ganar en pista, pero si la prensa nos tiene fritos, al menos votemos juntos en la comisión y nos reímos un rato.",
      "«Votamos juntos, claro. Que bastante circo montan ya los periodistas.»",
      "«Menos chistes y más regla: tu {pieza} va directo a revisión de la FIA.»",
      "«Gracias, pero hoy prefiero mantenerme al margen de vuestras votaciones.»",
    )],
    sospecha: [jefe(
      "¿En serio sospecháis de nuestro {pieza}? Por favor, si hasta mis ingenieros preguntan «we are checking» antes de tocar un tornillo. Es totalmente legal.",
      "«Vale, me has hecho reír. Lo dejamos en anécdota de paddock.»",
      "«Pues que compruebe la FIA también. Hoy presento la consulta formal.»",
      "«Que cada uno compruebe lo suyo en su box. Seguimos.»",
    )],
    tension: [jefe(
      "Llevamos tres carreras lanzándonos puyas como si estuviéramos en una telenovela. Un café rápido sin micrófonos y dejamos de hacer el ridículo, ¿qué dices?",
      "«Venga ese café. Sin cámaras y bajando la temperatura.»",
      "«Café ninguno. Mi respuesta va con sello oficial de la FIA.»",
      "«No hace falta café. Cada uno en su muro y tan contentos.»",
    )],
    galaTension: ["Con este esmoquin parezco casi serio, ¿eh? Dejemos las pullas de este año atrás, que bastante tenemos ya con sobrevivir al invierno."],
    galaBalance: ["Otro año sin dormir en {equipo} y aquí seguimos enteros. Antes de volver a la fábrica, ¿coordinamos postura para los test?"],
    r: {
      jefe_alianza_si: "Parfait. Al menos en algo nos ponemos de acuerdo sin líos.",
      jefe_denunciar_fia: "Si te divierte gastar papel en la FIA, adelante. Yo me tomo otro espresso.",
      jefe_desmarcarse: "Tranquilo, no me ofendo. Cada uno rema su barco.",
      gala_jefe_alianza: "Hecho. Sin drama, como me gusta.",
      gala_jefe_dardo: "Qué chispa tienes con dos copas. Me la apunto.",
      gala_jefe_cortes: "Gracias, y duerme un poco este invierno.",
    },
  },
  mekies: {
    alianza: [jefe(
      "Estoy reordenando {equipo} pieza a pieza y necesito votos serios en la mesa técnica. Si me apoyas hoy en la comisión, te devuelvo el favor con creces.",
      "«Cuenta con ello. A los dos nos conviene estabilidad técnica.»",
      "«Estabilidad ninguna mientras montes ese {pieza}. Lo verá la FIA hoy.»",
      "«Suerte con la reconstrucción, pero mi voto va por libre.»",
    )],
    sospecha: [jefe(
      "Me llegan fotos de tus cámaras apuntando a nuestro {pieza}. En {equipo} trabajamos dentro del reglamento; si dudas, ven a hablar conmigo antes de filtrar nada.",
      "«Cero filtraciones, era simple curiosidad de ingeniería. Tema cerrado.»",
      "«No filtro nada: voy directamente a los comisarios con la protesta.»",
      "«Yo no mando cámaras a ningún lado. Mírate a tu propio entorno.»",
    )],
    tension: [jefe(
      "Esta tensión continua desgasta a nuestros ingenieros y alimenta a los tabloides. ¿Nos sentamos a pactar unas líneas rojas claras?",
      "«Sentémonos. Líneas rojas claras y a competir solo en pista.»",
      "«La única línea roja es vuestro {pieza} ilegal. Habla con la FIA.»",
      "«No tengo nada que pactar contigo. Nos vemos en los cronos.»",
    )],
    galaTension: ["Qué surrealista es esta gala: hace dos domingos nos mirábamos fatal en el muro y hoy compartimos mesa. ¿Enterramos el hacha?"],
    galaBalance: ["Hemos dado un paso sólido en {equipo} y me gusta tener interlocutores serios. ¿Hablamos de estrategia común para la comisión de invierno?"],
    r: {
      jefe_alianza_si: "Excelente. Seriedad técnica por encima del ruido.",
      jefe_denunciar_fia: "Entendido. Dejaremos que hablen los planos en los despachos.",
      jefe_desmarcarse: "Respetable. La puerta sigue abierta si cambias de idea.",
      gala_jefe_alianza: "Un placer. Nos vemos en las reuniones de enero.",
      gala_jefe_dardo: "Qué fina la ironía. La tendré presente.",
      gala_jefe_cortes: "Igualmente. Buen descanso tras este maratón.",
    },
  },
  stella: {
    alianza: [jefe(
      "En {equipo} creemos en la competencia justa y en reglas claras para todos. Si coordinamos postura hoy en la comisión, evitamos cambios absurdos a mitad de año.",
      "«De acuerdo. Reglas claras y pacto sensato en la comisión.»",
      "«Hablas de reglas claras con ese {pieza} tan al límite… hoy lo revisa la FIA.»",
      "«Prefiero votar según nuestros propios datos sin compromisos.»",
    )],
    sospecha: [jefe(
      "Me sorprende oír insinuaciones sobre nuestro {pieza}. En {equipo} aplicamos nuestras propias reglas internas con rigor; si hay dudas técnicas, hablemos con calma.",
      "«Mis disculpas si sonó mal. Confío en vuestro criterio técnico.»",
      "«Que decida la FIA con calma y con calibradores delante.»",
      "«No he insinuado nada en público. Seguimos a lo nuestro.»",
    )],
    tension: [jefe(
      "Este cruce de declaraciones no beneficia al campeonato. Como ingenieros, deberíamos resolver nuestras diferencias con respeto y método.",
      "«Tienes razón. Borrón y cuenta nueva desde este fin de semana.»",
      "«El método dice que vuestro coche pasa del límite. La FIA decidirá.»",
      "«Cada escudería marca su tono. Yo me centro en mi garaje.»",
    )],
    galaTension: ["Fuera del ruido del pit lane todo se ve más claro. Ha habido tensión este año; prefiero cerrar la página con deportividad antes de enero."],
    galaBalance: ["Ha sido una temporada exigente y muy instructiva en {equipo}. Si quieres alinear prioridades para los test de pretemporada, hablemos."],
    r: {
      jefe_alianza_si: "Perfecto. La estabilidad técnica nos ayuda a todos.",
      jefe_denunciar_fia: "Lo respeto. Los hechos técnicos hablarán por sí solos.",
      jefe_desmarcarse: "Comprendo tu postura. Suerte en pista.",
      gala_jefe_alianza: "Excelente. Que sea un invierno constructivo.",
      gala_jefe_dardo: "Una observación interesante. La meditaré.",
      gala_jefe_cortes: "Gracias. Nos vemos en los test.",
    },
  },
  newey: {
    alianza: [jefe(
      "A mí la política me da dolor de cabeza, pero los directivos de {equipo} me piden que te pida el voto en la comisión. Si nos ayudas a frenar ese cambio absurdo de suelo, te debo una.",
      "«Por ti, maestro, voto lo que haga falta. Pero luego enséñame ese alerón.»",
      "«Te respeto como diseñador, pero ese {pieza} se pasa tres pueblos. Va a la FIA.»",
      "«Ni yo quiero política ni tú la disfrutas. Cada uno con su libreta.»",
    )],
    sospecha: [jefe(
      "Ese {pieza} lo dibujé yo a lápiz y está exactamente en la coma del reglamento, ni un milímetro fuera. Si quieres te explico la física, pero no me mandes inspectores.",
      "«Si lo dibujaste a lápiz, me callo y tomo apuntes. Olvida la protesta.»",
      "«Pues explícaselo a los comisarios de la FIA con tu libreta delante.»",
      "«Yo solo miro mis propios bocetos. Suerte con los tuyos.»",
    )],
    tension: [jefe(
      "Lleváis semanas metiéndoos con nuestros diseños en prensa en lugar de dibujar un coche mejor. ¿Dejamos los micrófonos y volvemos al túnel de viento?",
      "«Tienes toda la razón. Tregua y a hablar solo en la pista.»",
      "«Volveremos al túnel cuando la FIA aclare lo vuestro.»",
      "«Tú a tus lápices y yo a los míos. Adiós.»",
    )],
    galaTension: ["Odio los esmóquines y odio las guerras políticas. Por favor, dime que el año que viene nos peleamos solo con aerodinámica."],
    galaBalance: ["Este reglamento da mucho juego para dibujar soluciones limpias. En {equipo} estamos ilusionados; ojalá los despachos no estropeen el invierno."],
    r: {
      jefe_alianza_si: "Estupendo. Ahora si me disculpas, vuelvo a revisar un boceto.",
      jefe_denunciar_fia: "Qué pérdida de tiempo tan aburrida. Pero adelante.",
      jefe_desmarcarse: "Perfecto, menos reuniones para mí.",
      gala_jefe_alianza: "Genial. Menos política y más curvas rápidas.",
      gala_jefe_dardo: "Qué comentario tan de despacho. En marzo hablamos con el crono.",
      gala_jefe_cortes: "Buenas noches. Me esperan unos planos en casa.",
    },
  },
  briatore: {
    alianza: [jefe(
      "Escúchame bien, cariño: esto es un negocio, no una guardería. Si votas con {equipo} en la comisión, yo me acuerdo de los amigos. Si no, búscate la vida.",
      "«Trato cerrado, Flavio. Más vale tenerte de socio que enfrente.»",
      "«No hago negocios contigo mientras escondas ese {pieza}. Va directo a la FIA.»",
      "«Me busco la vida solito perfectamente, gracias.»",
    )],
    sospecha: [jefe(
      "¿Que nuestro {pieza} es ilegal? Por favor, he visto piruetas de verdad en este paddock y esto es un juego de niños. ¿Seguro que quieres llamar a la FIA?",
      "«Vale, vale, falsa alarma. Mejor nos tomamos un café y olvidamos el tema.»",
      "«Segurísimo. Hoy mismo presento la denuncia y que revisen hasta los tornillos.»",
      "«No quiero nada contigo ni con tus trucos. Sigue andando.»",
    )],
    tension: [jefe(
      "Nos llevamos fatal y todo el paddock se ríe viéndonos en el documental. O hacemos un pacto de caballeros o nos sacamos los ojos delante de las cámaras.",
      "«Pacto discreto y sin teatro para la tele. Aceptado.»",
      "«Saca las palomitas, porque hoy te mando a la FIA encima.»",
      "«Que disfruten las cámaras. Yo no pacto contigo.»",
    )],
    galaTension: ["Qué guapo estás con esmoquin para llevar todo el año poniéndome a parir. ¿Hacemos negocio para el año que viene o seguimos de morros?"],
    galaBalance: ["Aquí se cierran los mejores fichajes y los mejores votos, entre copa y copa. En {equipo} estamos listos para mover el mercado contigo."],
    r: {
      jefe_alianza_si: "Bravo. Sabía que tenías olfato para los negocios.",
      jefe_denunciar_fia: "Qué ingenuo eres. Prepárate para cuando te devuelva la jugada.",
      jefe_desmarcarse: "Tú sabrás. El tren pasa una sola vez.",
      gala_jefe_alianza: "Chin chin. Así se hacen las cosas grandes.",
      gala_jefe_dardo: "Tienes carácter, me gusta. Lástima que te vayas a estrellar.",
      gala_jefe_cortes: "Un placer, querido. Cuida tus contratos este invierno.",
    },
  },
  vowles: {
    alianza: [jefe(
      "He metido todos los escenarios en una hoja de cálculo y es obvio: si {equipo} y vosotros votáis juntos hoy, ambos reducimos el riesgo regulatorio un cuarenta por ciento.",
      "«Si tu Excel lo dice, cuenta con mi voto. Vamos juntos.»",
      "«Mi Excel dice que tu {pieza} no cumple la norma. Lo comprueba la FIA hoy.»",
      "«Gracias por el análisis, pero votaremos por nuestra cuenta.»",
    )],
    sospecha: [jefe(
      "James al aparato: hemos validado ese {pieza} con tres simulaciones distintas antes de traerlo. Es cien por cien legal, te puedo enseñar los márgenes.",
      "«Visto así, cero dudas. Guardamos los papeles y a correr.»",
      "«Enséñaselos mejor al delegado técnico de la FIA esta tarde.»",
      "«No necesito ver tus hojas. Cada equipo responde por su coche.»",
    )],
    tension: [jefe(
      "Nuestra relación está en números rojos y la eficiencia operativa cae cuando peleamos en prensa. Propongo un plan de desescalada en tres fases.",
      "«Acepto el plan. Empecemos por dejar de lanzarnos dardos.»",
      "«Mi única fase es la protesta formal ante los comisarios hoy mismo.»",
      "«Guárdate la presentación. Seguiremos como hasta ahora.»",
    )],
    galaTension: ["Los datos dicen que este año nos hemos hecho perder tiempo mutuamente. ¿Reiniciamos el contador para la pretemporada?"],
    galaBalance: ["Ha sido un año de proceso constante en {equipo}. Si quieres alinear prioridades para las pruebas de Barcelona, agendamos llamada."],
    r: {
      jefe_alianza_si: "Excelente. La sinergia ya está registrada en el plan.",
      jefe_denunciar_fia: "Comprendido. Ajustaré las proyecciones ante una revisión.",
      jefe_desmarcarse: "Respeto tu criterio. Seguimos nuestra hoja de ruta.",
      gala_jefe_alianza: "Fantástico. Te mando invitación de calendario en enero.",
      gala_jefe_dardo: "Anotado en la columna de observaciones.",
      gala_jefe_cortes: "Gracias. Que tengas una pretemporada eficiente.",
    },
  },
  komatsu: {
    alianza: [jefe(
      "No tenemos el presupuesto de los gigantes, así que en {equipo} valoramos los pactos de verdad. Si nos echas una mano en esta votación, no se nos olvida.",
      "«Hecho. Entre equipos trabajadores nos cubrimos las espaldas.»",
      "«Presupuesto justo o no, ese {pieza} es dudoso. La FIA lo mirará hoy.»",
      "«Lo siento, Ayao, pero en esta prefiero votar por libre.»",
    )],
    sospecha: [jefe(
      "Nuestro {pieza} es sencillo pero legal, aquí no nos sobra dinero para inventos raros. Si tienes una duda, pregúntame directo antes de ir a comisarios.",
      "«Te creo. Perdona el malentendido, seguimos en pista.»",
      "«Lo siento, pero tengo que pedir aclaración a la FIA.»",
      "«Yo no he dicho nada. Sigue trabajando tranquilo.»",
    )],
    tension: [jefe(
      "No me gustan las guerras de micrófonos ni los malos rollos en el paddock. Si nos hemos pisado, pido disculpas y seguimos compitiendo limpio.",
      "«Disculpas aceptadas por ambas partes. A competir limpio.»",
      "«Las disculpas no tapan lo de tu {pieza}. Hablará la FIA.»",
      "«Cada uno a su garaje y sin más historia.»",
    )],
    galaTension: ["Prefiero dormir tranquilo sabiendo que cerramos el año sin rencores. ¿Nos damos la mano de verdad esta noche?"],
    galaBalance: ["En {equipo} hemos sudado cada punto de este año. Si necesitas aliados honestos para las votaciones de invierno, aquí estamos."],
    r: {
      jefe_alianza_si: "Muchas gracias. Cumpliré mi parte sin dudarlo.",
      jefe_denunciar_fia: "Qué lástima, pero tenemos todo en orden para enseñarlo.",
      jefe_desmarcarse: "Lo entiendo perfectamente. Buena suerte.",
      gala_jefe_alianza: "Un abrazo. Así da gusto trabajar.",
      gala_jefe_dardo: "Tomo nota. Nos vemos en el crono.",
      gala_jefe_cortes: "Gracias de verdad. Buen invierno.",
    },
  },
  wheatley: {
    alianza: [jefe(
      "Vengo de dirigir operaciones en el pit lane durante décadas y sé cuándo conviene unir fuerzas. Si votas con {equipo}, te ahorras más de un dolor de cabeza reglamentario.",
      "«Con tu experiencia en reglamento, me fío. Votamos juntos.»",
      "«Precisamente porque conoces el reglamento, sabes que ese {pieza} va al límite. A la FIA.»",
      "«Gracias por el consejo, pero prefiero remar solo.»",
    )],
    sospecha: [jefe(
      "Me conozco el reglamento deportivo y técnico de memoria, así que ni intentes pillar a {equipo} con ese {pieza}. Está atado y bien atado.",
      "«Conociéndote, seguro que tienes hasta los planos sellados. Tema cerrado.»",
      "«Pues vamos a ver qué opinan los comisarios cuando lo midan hoy.»",
      "«Ni lo intento ni me preocupa. Suerte el domingo.»",
    )],
    tension: [jefe(
      "A mí los líos de pasillo me quitan tiempo para preparar las paradas. ¿Cerramos esta tontería ahora mismo como profesionales?",
      "«Cerrado. Más foco en el pit lane y menos ruido.»",
      "«Lo cerramos cuando la FIA revise vuestro coche.»",
      "«Cada cual a sus paradas. Nos vemos en carrera.»",
    )],
    galaTension: ["Llevamos todo el año mirándonos de reojo cuando pasábamos por el pit lane. ¿Lo dejamos en tablas por esta noche?"],
    galaBalance: ["Un año de ajustes milimétricos en {equipo}. En invierno toca preparar la operativa del año próximo; hablemos de votaciones."],
    r: {
      jefe_alianza_si: "Perfecto. Operativa limpia y voto asegurado.",
      jefe_denunciar_fia: "Adelante, tengo el reglamento subrayado en la carpeta.",
      jefe_desmarcarse: "De acuerdo. Cada uno por su calle.",
      gala_jefe_alianza: "Hecho. Hasta los test.",
      gala_jefe_dardo: "Buen golpe. A ver si aguantas el ritmo en marzo.",
      gala_jefe_cortes: "Gracias. Disfruta del descanso.",
    },
  },
  permane: {
    alianza: [jefe(
      "Seamos prácticos, que esto va de décimas: a {equipo} y a vosotros os interesa exactamente el mismo resultado en la comisión. ¿Votamos juntos y acabamos en dos minutos?",
      "«Dos minutos y trato hecho. Sin discursos.»",
      "«En dos minutos presento también la revisión de tu {pieza} ante la FIA.»",
      "«Prefiero no comprometer nuestro voto esta vez.»",
    )],
    sospecha: [jefe(
      "He visto cientos de inspecciones técnicas y nuestro {pieza} pasa todas con margen. Si quieres perder la tarde en el camión de la FIA, tú mismo.",
      "«Me ahorro la tarde, entonces. Cerramos el asunto.»",
      "«Pues nos vemos en el camión de la FIA esta misma tarde.»",
      "«Ni pierdo la tarde ni hablo de más. Buen fin de semana.»",
    )],
    tension: [jefe(
      "Esto de ponerse caras largas cada jueves ya cansa. A lo práctico: ¿tregua de una vez o seguimos gastando energía en tonterías?",
      "«Tregua práctica. A pensar en el cronómetro.»",
      "«Seguimos, y empezando por una visita a los comisarios.»",
      "«No gasto más energía ni en contestarte.»",
    )],
    galaTension: ["Me sobran los brindis falsos: nos hemos dado estopa todo el año. ¿Limpiamos la pizarra antes de marzo o no?"],
    galaBalance: ["Otro año en el muro sacando agua de las piedras en {equipo}. Si te interesa coordinar votos en invierno, ya sabes dónde estoy."],
    r: {
      jefe_alianza_si: "Sensato y rápido. Así me gusta.",
      jefe_denunciar_fia: "Tú verás. Nos vemos en la verificación.",
      jefe_desmarcarse: "Entendido. Sin rencores.",
      gala_jefe_alianza: "Perfecto. Al lío en enero.",
      gala_jefe_dardo: "Directo, bien. Me lo guardo.",
      gala_jefe_cortes: "Gracias. Buen invierno.",
    },
  },
  lowdon: {
    alianza: [jefe(
      "En {equipo} acabamos de llegar al baile, pero tenemos buena memoria. Si nos echas un cable en esta votación, cuando estemos arriba nos acordaremos de los primeros amigos.",
      "«Bienvenido al club. Cuentas con mi voto esta vez.»",
      "«Aquí los nuevos pagan derecho de piso: tu {pieza} lo mirará la FIA hoy.»",
      "«Suerte en el debut, pero este voto es nuestro.»",
    )],
    sospecha: [jefe(
      "Que seamos el proyecto nuevo no significa que hagamos trampas. Nuestro {pieza} está revisado milímetro a milímetro; deja los prejuicios para la prensa.",
      "«Tienes razón, cero prejuicios. Suerte en pista.»",
      "«No son prejuicios: es una consulta formal ante la FIA.»",
      "«Yo no tengo prejuicios ni tiempo que perder. Adiós.»",
    )],
    tension: [jefe(
      "No llevamos ni un año entero aquí y ya nos miráis como si os hubiéramos robado el café. ¿Arreglamos esto como gente normal?",
      "«Vale, bienvenida oficial sin malos rollos.»",
      "«Los malos rollos los arreglará la FIA revisando vuestro coche.»",
      "«Acostúmbrate: esto es el paddock de Fórmula 1.»",
    )],
    galaTension: ["Primera gala y ya tenemos medio garaje cruzado. ¿Firmamos paz antes de que acabe la cena o seguimos el año que viene?"],
    galaBalance: ["Sobrevivimos al estreno en {equipo} y ya miramos al próximo coche. Si quieres aliados sin mochilas viejas, cuenta con nosotros."],
    r: {
      jefe_alianza_si: "¡Genial! Los nuevos pagamos siempre nuestras deudas.",
      jefe_denunciar_fia: "Vaya bienvenida al circo. Tomamos nota.",
      jefe_desmarcarse: "Sin problema, lo entendemos.",
      gala_jefe_alianza: "Brindemos por ello. Hasta enero.",
      gala_jefe_dardo: "Duro, pero justo en este paddock.",
      gala_jefe_cortes: "Gracias por el trato. Buen invierno.",
    },
  },
  horner: {
    alianza: [jefe(
      "Te voy a ser honesto: en política del paddock llevo ventaja a casi todos. Si {equipo} y vosotros vais de la mano en la comisión, movemos la votación donde queramos.",
      "«Más vale tenerte de aliado en la comisión. Tienes mi voto.»",
      "«Mueve lo que quieras, pero hoy le enseño tu {pieza} a la FIA.»",
      "«No entro en tus juegos de despacho, Christian.»",
    )],
    sospecha: [jefe(
      "¿Problemas con nuestro {pieza}? Por favor, si los rivales llevan años llorando porque no saben copiar lo que dibujamos. Si quieres guerra en la FIA, tráete casco.",
      "«Falsa alarma, no hace falta sacar el casco hoy.»",
      "«Casco puesto y denuncia redactada. Nos vemos en comisarios.»",
      "«No lloro ni copio. Hablamos en la pista el domingo.»",
    )],
    tension: [jefe(
      "Cambia tu maldito coche en vez de quejarte de nosotros en todas las entrevistas. Aunque si quieres bajar las armas un par de carreras, te escucho.",
      "«Bajemos los micrófonos los dos y que corran los pilotos.»",
      "«Mi coche está bien; el que tiene que cambiar el suyo eres tú tras la FIA.»",
      "«Sigue dando titulares para la tele. Yo paso.»",
    )],
    galaTension: ["Qué temporada para los guionistas de televisión, ¿verdad? O firmamos tregua con una copa o seguimos dándoles material en marzo."],
    galaBalance: ["Otro año demostrando que en {equipo} sabemos jugar tanto en pista como en despachos. ¿Hablamos de alianzas antes del invierno?"],
    r: {
      jefe_alianza_si: "Listo. Sabía que entendías cómo funciona este negocio.",
      jefe_denunciar_fia: "Qué atrevido. Prepárate para la réplica en tres frentes.",
      jefe_desmarcarse: "Tu elección. Pero la oportunidad no vuelve.",
      gala_jefe_alianza: "Brindemos por los que saben jugar.",
      gala_jefe_dardo: "Buen titular. Te va a salir caro en marzo.",
      gala_jefe_cortes: "Felices fiestas. Y vigila tus alerones.",
    },
  },
  steiner: {
    alianza: [jefe(
      "No me hagas perder el tiempo con diplomacia barata: en {equipo} necesitamos tu voto para no parecer unos aficionados en la comisión. ¿Sí o no?",
      "«Sí, claro y directo. Tienes mi voto.»",
      "«No, y además tu {pieza} es un escándalo que va a mirar la FIA.»",
      "«Ni sí ni no: no me metas en tus líos.»",
    )],
    sospecha: [jefe(
      "Si vuelves a mandar a tus fotógrafos a mi puerta voy a reventar la maldita puerta del garaje. El {pieza} es legal, ¿entendido?",
      "«Tranquilo, deja la puerta entera. Olvidamos el tema.»",
      "«Pues ve llamando al carpintero, porque la FIA lo va a revisar hoy.»",
      "«No me grites en el pasillo. Sigue tu camino.»",
    )],
    tension: [jefe(
      "Estoy harto de cruzarme contigo y ver esa cara de pocos amigos. O nos decimos cuatro verdades ahora y nos reímos o me dejas en paz.",
      "«Venga, cuatro verdades, una risa y borrón.»",
      "«Mi verdad va firmada y directa a los comisarios.»",
      "«Te dejo en paz encantado.»",
    )],
    galaTension: ["¿Me pongo este traje ridículo para aguantar tus indirectas hasta los postres? Hablamos claro ahora o llamo a otro camarero."],
    galaBalance: ["No sé ni cómo hemos acabado el año sin romper otra puerta en {equipo}. Antes de volver al lío, ¿coordinamos votos?"],
    r: {
      jefe_alianza_si: "Joder, así da gusto. Sin rollos ni discursos.",
      jefe_denunciar_fia: "Haz lo que te dé la gana, no tengo nada que esconder.",
      jefe_desmarcarse: "Vale, pues a otra cosa.",
      gala_jefe_alianza: "Perfecto. Ahora pasa el vino.",
      gala_jefe_dardo: "Vaya huevos tienes. Me cae bien y todo.",
      gala_jefe_cortes: "Gracias. Y a comer, que se enfría.",
    },
  },
  seidl: {
    alianza: [jefe(
      "Desde un punto de vista puramente racional, si {equipo} y tu escudería alineamos el voto mañana, reducimos la varianza reglamentaria. ¿Te parece lógico?",
      "«Totalmente lógico. Coordinamos el voto.»",
      "«Lo racional es que la FIA revise ese {pieza} fuera de norma.»",
      "«Prefiero mantener independencia de voto, gracias.»",
    )],
    sospecha: [jefe(
      "Cada milímetro de nuestro {pieza} está documentado y auditado internamente. Si quieres iniciar un trámite FIA, adelante con el protocolo.",
      "«No hace falta protocolo. Queda aclarado.»",
      "«Iniciamos protocolo FIA esta misma tarde.»",
      "«Sin comentarios ni trámites. Seguimos.»",
    )],
    tension: [jefe(
      "Esta hostilidad es ineficiente y nos cuesta tiempo de ingeniería. Propongo cerrar un protocolo de convivencia profesional ahora mismo.",
      "«Aceptado. Dejemos las fricciones fuera del trabajo.»",
      "«La eficiencia pasa por que la FIA inspeccione vuestro coche.»",
      "«No necesito protocolos contigo. Adiós.»",
    )],
    galaTension: ["Aunque esta cena sea protocolaria, preferiría resolver nuestras diferencias técnicas antes de empezar los test."],
    galaBalance: ["Un año de ejecución ordenada en {equipo}. Podemos coordinar posturas de cara a la comisión invernal si te encaja."],
    r: {
      jefe_alianza_si: "Muy bien. Queda formalizado.",
      jefe_denunciar_fia: "Entendido. Activamos la respuesta técnica.",
      jefe_desmarcarse: "Comprendido. Anoto tu postura.",
      gala_jefe_alianza: "De acuerdo. Procedamos en enero.",
      gala_jefe_dardo: "Observación registrada.",
      gala_jefe_cortes: "Gracias. Buen descanso.",
    },
  },
  szafnauer: {
    alianza: [jefe(
      "En este paddock todo es intercambio: tú me das tu voto en la comisión de motores y {equipo} te devuelve el favor cuando toque votar techos de gasto.",
      "«Intercambio justo. Tienes nuestro voto.»",
      "«Nada de intercambios: tu {pieza} va a comisarios hoy mismo.»",
      "«Mi voto no entra en trueques.»",
    )],
    sospecha: [jefe(
      "Llevo veinte años en fábricas de F1 y sé cómo pasa una pieza la inspección. Nuestro {pieza} es legal, deja de escuchar cotilleos de pasillo.",
      "«Tienes razón, son habladurías. Lo dejamos correr.»",
      "«No son habladurías: la FIA lo comprobará hoy.»",
      "«Ni cotilleos ni explicaciones. Seguimos.»",
    )],
    tension: [jefe(
      "Esta pelea pública nos cuesta credibilidad ante los patrocinadores de los dos equipos. ¿Firmamos paz y miramos por el negocio?",
      "«Por el negocio y por el deporte: paz firmada.»",
      "«El negocio mejora cuando la FIA frena piezas dudosas.»",
      "«Preocúpate de tus patrocinadores, que de los míos ya cuido yo.»",
    )],
    galaTension: ["Mala relación significa mal negocio, y esta noche hay demasiados socios mirando. ¿Bajamos el tono?"],
    galaBalance: ["Año de ajustes duros y mucho aprendizaje en {equipo}. Hablemos de números y alianzas antes del parón."],
    r: {
      jefe_alianza_si: "Estupendo. Un acuerdo limpio.",
      jefe_denunciar_fia: "Qué pérdida de tiempo y dinero.",
      jefe_desmarcarse: "Tú sabrás qué te conviene.",
      gala_jefe_alianza: "Trato cerrado. Salud.",
      gala_jefe_dardo: "Qué puntería tienes para buscar lío.",
      gala_jefe_cortes: "Gracias. A seguir trabajando.",
    },
  },
  capito: {
    alianza: [jefe(
      "Escucha, chaval: he visto nacer y caer equipos enteros y sé que sin aliados no aguantas dos inviernos. Vota con {equipo} y nos ayudamos.",
      "«Vale, veterano. Votamos juntos esta vez.»",
      "«Veterano o no, ese {pieza} lo va a mirar la FIA hoy.»",
      "«Me arreglo muy bien por mi cuenta, gracias.»",
    )],
    sospecha: [jefe(
      "Nuestro {pieza} es duro como un coche de rally y legal como una misa. Si algún listillo dice lo contrario, que venga a medirlo delante de mí.",
      "«Ningún listillo, era solo curiosidad. Seguimos.»",
      "«Lo medirán los comisarios de la FIA esta tarde.»",
      "«No mido nada ni discuto. Pasa buen día.»",
    )],
    tension: [jefe(
      "A mi edad no estoy para teatrillos de patio de colegio. ¿Lo arreglamos con una cerveza fría o seguimos haciendo el tonto?",
      "«Una cerveza y olvidamos las tonterías.»",
      "«Sin cervezas: que hable el delegado técnico de la FIA.»",
      "«Guárdate la cerveza. Cada uno en su box.»",
    )],
    galaTension: ["Qué cena más elegante para llevar todo el año gruñéndonos. ¿Pagamos la cuenta en paz esta noche?"],
    galaBalance: ["Otro año peleando con uñas y dientes en {equipo}. Brindemos y miremos dónde nos conviene votar en enero."],
    r: {
      jefe_alianza_si: "Así me gusta. Palabra cumplida.",
      jefe_denunciar_fia: "Tú sabrás, pero luego no te quejes si vuelve el bumerán.",
      jefe_desmarcarse: "Como quieras, no me quita el sueño.",
      gala_jefe_alianza: "Hecho. Salud.",
      gala_jefe_dardo: "Me gusta la gente con nervio, aunque sea contra mí.",
      gala_jefe_cortes: "Gracias. A disfrutar de la cena.",
    },
  },
  oakes: {
    alianza: [jefe(
      "Soy el jefe más joven de esta sala y todos me miran por encima del hombro, pero {equipo} tiene hambre. ¿Votamos juntos y les damos una sorpresa?",
      "«Me gusta tu empuje. Votamos juntos esta vez.»",
      "«Hambre sí, pero ese {pieza} va muy pasado. Lo verá la FIA.»",
      "«Suerte abriéndote camino, pero hoy voto por libre.»",
    )],
    sospecha: [jefe(
      "Hemos revisado ese {pieza} tres noches seguidas para no dar ni una excusa a los tiburones del paddock. Si dudas, míralo, pero no nos ataques por ser jóvenes.",
      "«Respeto el curro que hay detrás. Olvida la protesta.»",
      "«No es por edad: es por reglamento. La FIA decidirá.»",
      "«No ataco a nadie. Cada uno hace su trabajo.»",
    )],
    tension: [jefe(
      "Quizá he entrado demasiado fuerte en algunas reuniones, pero quiero competir en pista y no en los pasillos. ¿Empezamos de cero?",
      "«Borrón y cuenta nueva. A dar guerra en pista.»",
      "«Empezaremos de cero cuando la FIA aclare vuestro coche.»",
      "«Ya aprenderás cómo funciona esto solo. Suerte.»",
    )],
    galaTension: ["Qué bautizo de fuego en mi primera temporada aquí… ¿hacemos borrón antes de la pretemporada?"],
    galaBalance: ["Hemos aprendido a marchas forzadas en {equipo} y ya tenemos mil ideas para el coche nuevo. ¿Hablamos del invierno?"],
    r: {
      jefe_alianza_si: "¡Genial! No olvidamos a los que confían desde el principio.",
      jefe_denunciar_fia: "Dura lección de bienvenida, pero aguantaremos el examen.",
      jefe_desmarcarse: "Entendido, sin rencor.",
      gala_jefe_alianza: "¡Perfecto! Brindemos por dar guerra en marzo.",
      gala_jefe_dardo: "Directo al mentón. Tomo nota.",
      gala_jefe_cortes: "Gracias. Buen parón hasta Barcelona.",
    },
  },
};
