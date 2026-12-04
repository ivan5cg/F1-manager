// Voz propia de cada jefe de equipo rival (Bloque 5): hablan distinto un jefe frío y calculador, uno
// bruto, uno técnico y uno recién llegado. Complementa los bancos genéricos de dialogosTextos.ts.
//
// Se busca por apellido normalizado (el mercado dice «Fred Vasseur» y el código «Frédéric Vasseur»).
// Reglas como en dialogosPilotos.ts: nada de nombres de equipo fijos ({equipo} es el del propio jefe),
// {pieza} es masculino («el {pieza}»), y las frases son caricaturas de juego, no citas.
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
      "Seré breve, que el tiempo es dinero: un voto tuyo en la comisión y yo me acuerdo de ti en la siguiente. Los favores en {equipo} se pagan.",
      "«Trato hecho. Pero apunta bien: lo que me debes, también.»",
      "«No necesito tu favor. Y por cierto, tu {pieza} lo mirará hoy la FIA.»",
      "«Prefiero no deber nada a nadie. Ni a ti.»",
    )],
    sospecha: [jefe(
      "Qué curioso que miréis tanto mi {pieza}. En {equipo} lo vemos como un halago. Si vais más allá, lo vemos como una declaración de guerra.",
      "«Era curiosidad, nada más. Quedémonos con el halago.»",
      "«Pues declaración recibida. La FIA, hoy.»",
      "«Yo no miro nada. Qué cosas se inventa el paddock.»",
    )],
    tension: [jefe(
      "Entre tú y yo ya no hay sonrisas que valgan. Dime qué quieres y lo negociamos: o hacemos las paces, o nos hacemos daño. Con elegancia, eso sí.",
      "«Hagamos las paces. El daño no le interesa a ninguno.»",
      "«Daño, entonces. Con elegancia y con abogados.»",
      "«Ni paz ni daño: no me interesas tanto.»",
    )],
    galaTension: ["Qué bien suena la orquesta, ¿verdad? Casi tapa lo que pienso de ti. Hablemos con elegancia antes del postre: ¿paz o guerra el año que viene?"],
    galaBalance: ["Esta noche se brinda con los que pueden hacernos ganar o perder. Tú entras en la primera categoría. En {equipo} lo sabemos: hablemos del invierno."],
    r: {
      jefe_alianza_si: "Bien. Cuando el negocio es claro, me entiendo con cualquiera.",
      jefe_denunciar_fia: "Interesante movimiento. Lo recordaré, que conste.",
      jefe_desmarcarse: "Tu elección. Tendrá consecuencias, pero la respeto.",
      gala_jefe_alianza: "Un placer hacer negocios. Brindemos.",
      gala_jefe_dardo: "Qué ingenio. Lo guardaré para la próxima negociación.",
      gala_jefe_cortes: "Impecable. Buen invierno.",
    },
  },
  vasseur: {
    alianza: [jefe(
      "Escúchame, que es sencillo: en {equipo} necesitamos ganar en la comisión lo que no ganamos en pista. Si me ayudas hoy, te ayudo mañana.",
      "«Hoy por ti, mañana por mí. Cuenta conmigo.»",
      "«Quien necesita ganar en la comisión es que no gana en pista. Y tu {pieza}, a la FIA.»",
      "«Gracias, pero cada uno gana donde sabe. Yo me quedo en la pista.»",
    )],
    sospecha: [jefe(
      "Con calma, amigo: mi {pieza} es legal y lo sabes. Pero si montas un cirio, recuerda que en el paddock nadie sale limpio.",
      "«Con calma tú también. Aquí nadie monta nada.»",
      "«Lo sé: nadie sale limpio. Por eso hoy pido que la FIA lo mire todo.»",
      "«No monto cirios ni me los montan a mí. Seguimos.»",
    )],
    tension: [jefe(
      "Tú y yo no nos hacemos bien. No soy rencoroso, pero la prensa nos mira. Arreglemos esto con un café y sin cámaras.",
      "«Café ahora mismo. Y que cada uno cuente hasta diez.»",
      "«Café no. Mi respuesta la tiene la FIA.»",
      "«Sin café ni cámaras: ya hablaremos si hace falta.»",
    )],
    galaTension: ["Entre tú y yo, ya hay bastante fuego en esta fiesta sin la chimenea. ¿Tregua o seguimos tirándonos piedras el año que viene?"],
    galaBalance: ["Qué año más largo, ¿eh? En {equipo} tenemos tantas ganas de empezar de nuevo como de dormir. Pero antes, hablemos del invierno."],
    r: {
      jefe_alianza_si: "Perfecto, tranquilo. Nos entendemos.",
      jefe_denunciar_fia: "Si es lo que quieres, adelante. Pero recuerda esto.",
      jefe_desmarcarse: "Vale, tranquilo. No pasa nada… de momento.",
      gala_jefe_alianza: "Hecho. Un abrazo de los de verdad.",
      gala_jefe_dardo: "Tranquilo, hombre. Pero tomo nota.",
      gala_jefe_cortes: "Gracias. Y descansa, que lo necesitas.",
    },
  },
  mekies: {
    alianza: [jefe(
      "Estoy construyendo esto desde cero y necesito aliados. Si votas conmigo, {equipo} te debe una. Y yo pago mis deudas.",
      "«Hecho. Construyamos juntos esa comisión.»",
      "«Construye con otros. Y por cierto, tu {pieza} no me convence nada.»",
      "«Construye tú. Yo ya tengo mi obra.»",
    )],
    sospecha: [jefe(
      "No quiero problemas, pero he visto movimientos raros en torno a mi {pieza}. En {equipo} somos técnicos, no políticos. Entiende que me ponga nervioso.",
      "«Nervioso no te pongas. Era curiosidad, sin más.»",
      "«Pues nervioso vas a estar. La FIA, hoy.»",
      "«Mis movimientos son míos. Los tuyos, tú sabrás.»",
    )],
    tension: [jefe(
      "Llevamos demasiado tiempo en esta guerra fría. No me gusta ni a mí ni a mi equipo. Dime cómo la terminamos.",
      "«Terminémosla ahora: una mesa, un acuerdo.»",
      "«Se termina cuando uno de los dos pierda. Y no seré yo.»",
      "«No voy a decir cómo. Tampoco me corresponde.»",
    )],
    galaTension: ["Lo de las galas es lo más raro del paddock: nos abrazamos dos horas y mañana nos denunciamos. Pero hablemos claro: ¿paz o guerra?"],
    galaBalance: ["Buen año para aprender. En {equipo} hemos construido más de lo que parece, y ya sabes que me gusta rodearme de aliados."],
    r: {
      jefe_alianza_si: "Bien. Construimos algo serio, entonces.",
      jefe_denunciar_fia: "Entiendo. Cada uno con su estrategia.",
      jefe_desmarcarse: "De acuerdo. Pero la puerta queda abierta.",
      gala_jefe_alianza: "Un placer. Hasta enero.",
      gala_jefe_dardo: "Qué ironía. La recordaré.",
      gala_jefe_cortes: "Gracias. Que el invierno sea productivo.",
    },
  },
  stella: {
    alianza: [jefe(
      "En la vida y en las comisiones lo importante es el equilibrio. Si votamos juntos, {equipo} y tú encontramos uno. Si no, nadie gana.",
      "«Equilibrio, entonces. Cuenta con mi voto.»",
      "«Equilibrio no hay si uno esconde un {pieza} raro. La FIA lo verá hoy.»",
      "«El equilibrio lo busco yo solo, gracias.»",
    )],
    sospecha: [jefe(
      "Estas cosas, con calma. Mi {pieza} es legal y {equipo} lo ha demostrado. Si dudas, hablemos como adultos, no como niños con cámaras.",
      "«Adultos, de acuerdo. Cerramos aquí.»",
      "«Adultos, sí. Y los adultos van a la FIA.»",
      "«No dudo de nada. Cuestión cerrada.»",
    )],
    tension: [jefe(
      "Entre nosotros ha habido demasiada tensión. No soy de odiar, pero tampoco de olvidar. Busquemos un camino razonable.",
      "«Razonable: tregua y a empezar de nuevo.»",
      "«Razonable es que cada uno pague lo que hizo. Empiezo por la FIA.»",
      "«El camino lo marcamos solos. Cada uno, el suyo.»",
    )],
    galaTension: ["Una gala es buen momento para recordar que somos personas, no solo escuderías. ¿Podemos volver a empezar? Si no, lo entenderé."],
    galaBalance: ["Qué temporada tan larga y tan bonita. En {equipo} estamos agradecidos y también atentos. Hablemos del invierno con calma."],
    r: {
      jefe_alianza_si: "Perfecto. El equilibrio es lo que más importa.",
      jefe_denunciar_fia: "Lo entiendo. Cada decisión tiene su precio.",
      jefe_desmarcarse: "Respeto tu decisión. Que sea la mejor.",
      gala_jefe_alianza: "Con gusto. Que sea un buen invierno.",
      gala_jefe_dardo: "Interesante manera de decirlo.",
      gala_jefe_cortes: "Gracias. Hasta pronto.",
    },
  },
  newey: {
    alianza: [jefe(
      "De política entiendo poco. Entiendo de alerones. Si votas por lo que nos conviene a los dos, {equipo} te lo agradece con ingeniería.",
      "«Voto contigo. Y pasadme esos planos, que me interesan.»",
      "«De alerones sé yo también: tu {pieza} es un disparate legal. La FIA, hoy.»",
      "«Yo no entiendo de política ni quiero. Pregúntame de aerodinámica.»",
    )],
    sospecha: [jefe(
      "Mi {pieza} es lo mejor que he dibujado en años. Si crees que hay trampa, enséñame dónde: me gusta aprender de mis errores. Si no los hay, me ofendo.",
      "«Trampa ninguna. Lo admiro, no lo discuto.»",
      "«Dónde está la trampa te lo dirá la FIA. Y yo, de paso.»",
      "«Yo no discuto diseños ajenos. Que cada uno dibuje lo suyo.»",
    )],
    tension: [jefe(
      "No sé por qué estamos así. Yo solo quiero dibujar coches rápidos. Si hay que enfadarse, hazlo con alguien más hábil. ¿Paz?",
      "«Paz. Y si quieres, hablamos de aerodinámica.»",
      "«Paz, no. Y mi denuncia sigue en pie.»",
      "«Ni paz ni guerra. Yo también tengo cosas que dibujar.»",
    )],
    galaTension: ["No me gustan las galas ni las peleas. Pero tú y yo llevamos todo el año con ellas. ¿Podemos dejarlo esta noche?"],
    galaBalance: ["Qué año tan bonito para el diseño. En {equipo} hemos aprendido muchísimo. Y si quieres hablar de ingeniería, aquí estoy."],
    r: {
      jefe_alianza_si: "Estupendo. Entonces, a trabajar.",
      jefe_denunciar_fia: "Qué desagradable. Pero es legítimo.",
      jefe_desmarcarse: "Entendido. Yo sigo con mis dibujos.",
      gala_jefe_alianza: "Gracias. Que descanses.",
      gala_jefe_dardo: "Bueno, bueno. Cada uno es como es.",
      gala_jefe_cortes: "Un placer. Hasta pronto.",
    },
  },
  briatore: {
    alianza: [jefe(
      "Esto es un negocio y tú lo sabes. Si votas con {equipo}, yo cuido de ti. Si no, cada uno por su lado y a ver quién pasa más hambre.",
      "«Negocio cerrado. Tú cuidas de mí y yo de ti.»",
      "«Negocio no. Tu {pieza} huele raro y la FIA va a olerlo hoy.»",
      "«Cada uno por su lado. Yo no me muero de hambre.»",
    )],
    sospecha: [jefe(
      "¿Mi {pieza}? ¿En serio? Querido, he visto trampas de verdad y esto no es una. Si quieres ir a la FIA, vamos juntos y te presento a los comisarios.",
      "«Qué dices, hombre. Sin FIA ni nada: olvídalo.»",
      "«Vamos juntos, entonces. Y que nos presenten a todos.»",
      "«No voy a ningún lado. Tú tampoco, supongo.»",
    )],
    tension: [jefe(
      "Entre tú y yo hay mala sangre. En este negocio eso no es malo; lo malo es que se sepa. Arreglemos esto o hagámoslo bien público.",
      "«Arreglémoslo. Discreto y rápido.»",
      "«Hagámoslo público. Prefiero que se enteren.»",
      "«Ni arreglo ni público. Esto no es un espectáculo.»",
    )],
    galaTension: ["Qué bonito el esmoquin, qué guapos todos. Y tú y yo con mala sangre. ¿Hablamos o llamo al camarero para otra copa?"],
    galaBalance: ["Querido, esta noche se hacen negocios. En {equipo} estamos abiertos a todo: hablemos de invierno y de lo que quieras."],
    r: {
      jefe_alianza_si: "Perfecto. Siempre supe que eras listo.",
      jefe_denunciar_fia: "Qué valiente. Y qué poco práctico.",
      jefe_desmarcarse: "Tú te lo pierdes. Yo sigo con los negocios.",
      gala_jefe_alianza: "Un negocio es un negocio. Salud.",
      gala_jefe_dardo: "Me gustas. Pero no te pases.",
      gala_jefe_cortes: "Gracias, querido. Hasta pronto.",
    },
  },
  vowles: {
    alianza: [jefe(
      "Llevo años reconstruyendo {equipo} y he aprendido que sin aliados esto no se sostiene. Si votamos juntos, los dos ganamos. Los números lo dicen.",
      "«Los números no mienten. Votamos juntos.»",
      "«Los números también dicen que tu {pieza} es raro. La FIA, hoy.»",
      "«Reconstruye con otros. Yo ya tengo mi proceso.»",
    )],
    sospecha: [jefe(
      "He revisado los datos de mi {pieza} tres veces porque me temía esto. Es legal. Si dudas, tienes derecho a preguntar, pero con datos, no con cámaras.",
      "«Cero dudas. Cerramos el tema con datos.»",
      "«Datos tengo. Y se los voy a dar a la FIA.»",
      "«Mis datos son míos. Los tuyos, también.»",
    )],
    tension: [jefe(
      "Seré directo: nuestra relación es mala y los dos lo sabemos. Un proceso para arreglarla cuesta menos que uno para destruirla.",
      "«Arreglémosla. Proceso y calendario, de acuerdo.»",
      "«Destruirla me sale más barato. Empiezo por la FIA.»",
      "«Ni proceso ni calendario. Prefiero la indiferencia.»",
    )],
    galaTension: ["Sé que no es el sitio, pero el esmoquin no cambia los datos: este año nos hemos hecho daño. ¿Hablamos de cómo no repetirlo?"],
    galaBalance: ["Un año de proceso, errores y aprendizaje. En {equipo} estamos orgullosos y con ganas de más. Hablemos de invierno, con datos."],
    r: {
      jefe_alianza_si: "Excelente. Los datos nos dan la razón.",
      jefe_denunciar_fia: "Entiendo. Y lo registro.",
      jefe_desmarcarse: "Es tu derecho. Yo respeto el proceso de cada uno.",
      gala_jefe_alianza: "Con gusto. Y con datos.",
      gala_jefe_dardo: "Interesante. Lo registro.",
      gala_jefe_cortes: "Gracias. Que el invierno te dé buenos datos.",
    },
  },
  komatsu: {
    alianza: [jefe(
      "Soy franco: en {equipo} somos pequeños y necesitamos amigos. Si me apoyas en la comisión, te lo agradeceré siempre. Con hechos, no con palabras.",
      "«Te apoyo. Los pequeños también ganan.»",
      "«Honestidad con honestidad: tu {pieza} no me convence y la FIA lo verá.»",
      "«Gracias, pero prefiero no meterme. Que cada uno gane lo suyo.»",
    )],
    sospecha: [jefe(
      "Me incomoda hablar de esto, pero mi {pieza} está bien. Si crees que no, dilo con calma. No quiero pelear, pero tampoco callarme.",
      "«No lo pongo en duda. Quedamos tranquilos.»",
      "«Lo pongo en duda y lo digo claro: iré a la FIA.»",
      "«Prefiero no opinar. Cada uno con su pieza.»",
    )],
    tension: [jefe(
      "No me gusta estar mal con la gente. Si he hecho algo que te molestó, dímelo. Y si lo hiciste tú, también. Hablemos sin rencor.",
      "«Hablemos sin rencor. Empecemos de nuevo.»",
      "«Hay rencor y tengo motivos. La FIA lo decidirá.»",
      "«Sin rencor y sin charla. Cada uno por su lado.»",
    )],
    galaTension: ["No es fácil hablar de esto en una gala, pero hay que hacerlo. ¿Podemos cerrar el año en paz? Lo digo en serio."],
    galaBalance: ["Ha sido un año duro y bonito. En {equipo} estamos agradecidos. Y si hablamos del invierno, mejor con humildad."],
    r: {
      jefe_alianza_si: "Gracias. Lo valoro mucho.",
      jefe_denunciar_fia: "Lo entiendo. Aunque no me guste.",
      jefe_desmarcarse: "Está bien. Respeto tu decisión.",
      gala_jefe_alianza: "Gracias por tu sinceridad.",
      gala_jefe_dardo: "Lo tendré en cuenta.",
      gala_jefe_cortes: "Gracias. Descansa bien.",
    },
  },
  wheatley: {
    alianza: [jefe(
      "Yo vengo del taller, no de la política. Pero sé que sin amigos en la comisión {equipo} sufre. ¿Votamos juntos o seguimos remando cada uno en su barco?",
      "«Votamos juntos. Los del taller nos entendemos.»",
      "«Del taller vengo yo también: tu {pieza} no pasa mi mirada. La FIA, hoy.»",
      "«Cada uno en su barco. Yo remo bien solo.»",
    )],
    sospecha: [jefe(
      "Mi {pieza} está bien hecho, lo he visto con mis ojos. Si alguien dice lo contrario, que me lo diga a la cara en el taller, no en un pasillo.",
      "«Nadie dice nada. Te creo.»",
      "«Lo digo yo y lo dirá la FIA. En el taller y en el pasillo.»",
      "«No he dicho nada. Y no pienso decirlo.»",
    )],
    tension: [jefe(
      "A mí lo de la tensión me aburre. En el taller, si hay un problema, se arregla con una llave inglesa y a otra cosa. ¿Arreglamos esto o no?",
      "«Arreglémoslo con llave inglesa. Rápido.»",
      "«No se arregla con llaves. La FIA lo arreglará.»",
      "«A mí también me aburre. Por eso me voy.»",
    )],
    galaTension: ["Qué bien se está en una gala, qué bien. Pero nosotros hemos quedado mal todo el año. ¿Lo arreglamos o brindamos igual y a otra cosa?"],
    galaBalance: ["Un año de trabajo duro y poco brillo. En {equipo} tenemos ganas de volver al taller. Hablemos del invierno, sin florituras."],
    r: {
      jefe_alianza_si: "Perfecto. Eso se arregla con trabajo.",
      jefe_denunciar_fia: "Vale. Cada uno tira por su lado.",
      jefe_desmarcarse: "Allá tú. No me quita el sueño.",
      gala_jefe_alianza: "Hecho. A trabajar.",
      gala_jefe_dardo: "Buena réplica. Me gusta.",
      gala_jefe_cortes: "Gracias. A descansar.",
    },
  },
  permane: {
    alianza: [jefe(
      "Seamos prácticos: {equipo} y tú tenéis intereses comunes en la comisión. Si votamos juntos, nos ahorramos mucho lío. Es simple.",
      "«Práctico y sensato. Votamos juntos.»",
      "«Práctico sería que tu {pieza} pasara la inspección. Lo comprobará la FIA.»",
      "«Práctico es no meterme. Gracias.»",
    )],
    sospecha: [jefe(
      "Mi {pieza} cumple el reglamento al milímetro. Si dudas, mide tú mismo. Pero no montes un espectáculo, que a mí los espectáculos me dan alergia.",
      "«Mido y callo. Sin espectáculo.»",
      "«Mido, y si no cuadra, espectáculo habrá.»",
      "«No mido nada. Ni dudo.»",
    )],
    tension: [jefe(
      "No me gusta ir por ahí con mala cara. Si hay un problema entre nosotros, resolvámoslo como ingenieros: con datos y sin gritos.",
      "«Datos y sin gritos. De acuerdo.»",
      "«Datos y sin gritos, sí. Los datos los lleva la FIA.»",
      "«Prefiero no resolver nada. Cada uno a lo suyo.»",
    )],
    galaTension: ["No es mi estilo hablar de estas cosas aquí, pero si te soy franco, este año nos hemos hecho la vida imposible. ¿Lo dejamos?"],
    galaBalance: ["Un año de ingeniería y mucho café. En {equipo} estamos contentos. Si hablamos del invierno, con calma y sin dramas."],
    r: {
      jefe_alianza_si: "Sensato. Así se hacen las cosas.",
      jefe_denunciar_fia: "Vale. Lo tendré presente.",
      jefe_desmarcarse: "Entendido. Sin resentimientos.",
      gala_jefe_alianza: "Perfecto. Salud.",
      gala_jefe_dardo: "Interesante. Lo recuerdo.",
      gala_jefe_cortes: "Gracias. Hasta enero.",
    },
  },
  lowdon: {
    alianza: [jefe(
      "Somos nuevos y lo sabemos: necesitamos amigos en la comisión. Si votáis con {equipo}, os lo recordaremos siempre. Y los que empiezan recuerdan mucho.",
      "«Contad con mi voto. Los nuevos también cuentan.»",
      "«Los nuevos también tenemos ojos: tu {pieza} lo verá la FIA.»",
      "«Sois nuevos y os deseo suerte, pero no me meto.»",
    )],
    sospecha: [jefe(
      "Mi {pieza} es nuevo, sí, pero legal. No dejéis que los prejuicios contra los recién llegados os lleven a hacer tonterías. ¿Vamos bien?",
      "«Vamos bien. Cero prejuicios.»",
      "«Los prejuicios son vuestros. La FIA, hoy.»",
      "«Ni prejuicios ni comentarios. A lo mío.»",
    )],
    tension: [jefe(
      "Somos los nuevos y ya tenemos enemigos. Qué honor. En serio: si hemos hecho algo mal, decídmelo. Y si no, ¿por qué esa cara?",
      "«Cara no es. Arreglémoslo con calma.»",
      "«Cara sí, y por motivos. La FIA hablará.»",
      "«Cara buena o mala, da igual. Seguimos.»",
    )],
    galaTension: ["Mi primera gala y ya hay tensión. Qué bonito. Hablemos claro: ¿hacemos las paces o seguimos peleando hasta el final?"],
    galaBalance: ["Qué año para estrenarse. En {equipo} estamos agradecidos y con ganas. Hablemos del invierno: nos queda todo por hacer."],
    r: {
      jefe_alianza_si: "¡Genial! Los nuevos no olvidamos.",
      jefe_denunciar_fia: "Vaya. Aprendiendo a golpes, pero aprendiendo.",
      jefe_desmarcarse: "Entendido. Sin rencores.",
      gala_jefe_alianza: "¡Perfecto! Salud.",
      gala_jefe_dardo: "Qué carácter. Me gusta.",
      gala_jefe_cortes: "Gracias, y buen invierno.",
    },
  },
  horner: {
    alianza: [jefe(
      "Esto es política y se me da bien. Si me das tu voto, {equipo} y yo movemos esta comisión a nuestro favor. Si no, haré lo que haga falta igualmente.",
      "«Mueve la comisión. Tienes mi voto.»",
      "«Haz lo que quieras. Tu {pieza} irá a la FIA hoy.»",
      "«Políticas aparte, yo no me mojo.»",
    )],
    sospecha: [jefe(
      "¿Tienes algún problema con mi {pieza}? Llevo veinte años en esto y sé cómo se juega. Si quieres guerra, vamos a la FIA. Pero te advierto: voy a ganarla.",
      "«Ningún problema. Era curiosidad.»",
      "«Guerra, entonces. Y la ganaré yo.»",
      "«Yo no juego a esto. Que cada uno conserve lo suyo.»",
    )],
    tension: [jefe(
      "Los dos sabemos que esto no acaba bien. Te doy la oportunidad de salir con dignidad: dime qué quieres y lo negociamos. Si no, ya sabes cómo me comporto.",
      "«Salgamos con dignidad. Negociemos.»",
      "«Sé cómo te comportas. Prepárate tú también.»",
      "«Ni dignidad ni negociación. Pasa un buen día.»",
    )],
    galaTension: ["Qué fiesta más bonita para una guerra tan larga. Brindemos y hablemos claro: o enterramos el hacha, o seguimos mirándonos mal el año que viene."],
    galaBalance: ["Un año en el que he vuelto a demostrar cómo se juega esto. En {equipo} lo sabemos. Hablemos del invierno: hay mucho en juego."],
    r: {
      jefe_alianza_si: "Bien. Sabía que eras listo.",
      jefe_denunciar_fia: "Muy bien. Lo recordaré, créeme.",
      jefe_desmarcarse: "¿Cobarde o prudente? Ya lo veremos.",
      gala_jefe_alianza: "Un placer. Y que gane el mejor.",
      gala_jefe_dardo: "Qué ingenio. Cuidado con él.",
      gala_jefe_cortes: "Gracias. Hasta pronto, y que no sea tarde.",
    },
  },
  steiner: {
    alianza: [jefe(
      "Voy a hablarte claro, que es lo mío: en {equipo} no tenemos tiempo ni ganas de juegos. Vota con nosotros y se acabó. Sin discursos.",
      "«Claro y sin discursos. Voto contigo.»",
      "«Claro también: tu {pieza} es una vergüenza y la FIA lo sabrá hoy.»",
      "«Claro: no voto con nadie. Pasa buen día.»",
    )],
    sospecha: [jefe(
      "Mi {pieza} está bien. No sé qué te han dicho, pero si has venido a tocarme las narices, vas a perder el tiempo. Pregunta lo que quieras. Y rápido.",
      "«Nada que preguntar. Perdona el malentendido.»",
      "«Pregunto: ¿qué escondes? Y la FIA preguntará también.»",
      "«No tengo preguntas. Ni tiempo para las tuyas.»",
    )],
    tension: [jefe(
      "No me hagas perder el tiempo con mala cara. Si tienes algo que decirme, dilo ya. Y si no, deja de mirarme así cada vez que nos cruzamos.",
      "«Tengo algo que decirte: hagamos las paces.»",
      "«Tengo algo que decirte: la FIA va a oírte.»",
      "«No tengo nada que decirte. Sigue andando.»",
    )],
    galaTension: ["La gala está muy bonita, pero tú y yo sabemos cómo ha ido el año. ¿Hablamos claro o seguimos fingiendo sonrisas hasta el postre?"],
    galaBalance: ["Qué año. Sinceramente, no sé cómo hemos sobrevivido. En {equipo} estamos orgullosos. Hablemos del invierno y sin rodeos."],
    r: {
      jefe_alianza_si: "Perfecto. Así me gusta: claro y rápido.",
      jefe_denunciar_fia: "Muy bien. Haz lo que tengas que hacer.",
      jefe_desmarcarse: "Vale. No te molesto más.",
      gala_jefe_alianza: "Directo y sin rodeos. Bien.",
      gala_jefe_dardo: "Qué cara más dura. Me gusta.",
      gala_jefe_cortes: "Gracias. Y ahora a comer.",
    },
  },
  seidl: {
    alianza: [jefe(
      "Un enfoque sistemático: si coordinamos postura en la comisión, {equipo} y tú minimizamos riesgos. Es lo racional. Dime cuándo puedes sentarte a verlo.",
      "«Racional. Nos sentamos esta tarde.»",
      "«Racional sería revisar tu {pieza}. Lo hará la FIA.»",
      "«Racional es no comprometerse. Gracias.»",
    )],
    sospecha: [jefe(
      "Mi {pieza} cumple todos los requisitos y tengo la documentación. Si hay una duda, tratémosla por el procedimiento adecuado, no por rumores.",
      "«Sin dudas. Cerramos el procedimiento.»",
      "«Procedimiento adecuado: denuncia formal. Hoy.»",
      "«No tengo dudas ni procedimientos. Seguimos.»",
    )],
    tension: [jefe(
      "Esta situación es ineficiente para ambos. Propongo un protocolo para reducir la tensión: reunión, acta y revisión en dos semanas.",
      "«Protocolo aceptado. Reunión, acta y revisión.»",
      "«Protocolo denegado. La vía es la FIA.»",
      "«Protocolo innecesario. Prefiero el silencio.»",
    )],
    galaTension: ["Esta noche no es el momento procedimental, pero propongo una pausa en las hostilidades. Que no conste en acta, claro."],
    galaBalance: ["Un año metódico con resultados dispares. En {equipo} lo hemos documentado todo. Hablemos del invierno, con orden."],
    r: {
      jefe_alianza_si: "Muy bien. Quedamos de acuerdo.",
      jefe_denunciar_fia: "Entendido. Lo documento.",
      jefe_desmarcarse: "Comprendo. Anotado.",
      gala_jefe_alianza: "Bien. Procedamos.",
      gala_jefe_dardo: "Interesante. Queda documentado.",
      gala_jefe_cortes: "Gracias. Que descanse.",
    },
  },
  szafnauer: {
    alianza: [jefe(
      "Aquí todo es business, así que voy al grano: tu voto me interesa. {equipo} puede devolverte el favor en la comisión. Dime tu precio.",
      "«Mi precio: lealtad. Trato hecho.»",
      "«Mi precio es la FIA mirando tu {pieza}.»",
      "«No estoy en venta. Qué pesado.»",
    )],
    sospecha: [jefe(
      "Mi {pieza} es legal, y estoy harto de que cualquiera con un móvil me acuse en el paddock. Si tienes pruebas, enséñamelas. Si no, déjame trabajar.",
      "«Pruebas no tengo. Te dejo trabajar.»",
      "«Pruebas tengo, y las enseñará la FIA.»",
      "«No tengo pruebas ni interés. Pasa.»",
    )],
    tension: [jefe(
      "Tú y yo tenemos mala relación y es malo para el negocio. Vamos a solucionarlo o vamos a seguir perdiendo tiempo. Tú decides.",
      "«Solucionémoslo. El negocio primero.»",
      "«Seguimos perdiendo tiempo, pues. La FIA decidirá.»",
      "«Yo decido no decidir. Buen día.»",
    )],
    galaTension: ["Qué fiesta más bonita para un negocio tan feo. Tú y yo, mal. ¿Hablamos o seguimos perdiendo dinero?"],
    galaBalance: ["Un año de negocio y de lecciones. En {equipo} estamos abiertos a lo que sea. Hablemos de invierno y de números."],
    r: {
      jefe_alianza_si: "Perfecto. Un buen trato es un buen trato.",
      jefe_denunciar_fia: "Vaya. Qué poco profesional.",
      jefe_desmarcarse: "Tu pérdida.",
      gala_jefe_alianza: "Un trato es un trato. Salud.",
      gala_jefe_dardo: "Qué descaro. Me gusta, pero ojo.",
      gala_jefe_cortes: "Gracias. A seguir con el negocio.",
    },
  },
  capito: {
    alianza: [jefe(
      "Escucha, chaval: llevo mucho en este circo y sé que sin amigos no se sobrevive. Vota con {equipo} y no te arrepentirás. Si no, ya te acordarás.",
      "«No me arrepentiré. Votamos juntos.»",
      "«Chaval lo serás tú. Tu {pieza} lo mirará la FIA hoy.»",
      "«No me asustas. Pasa buen día.»",
    )],
    sospecha: [jefe(
      "Mi {pieza} está perfecto y lo sabes. Si hay un listillo diciendo lo contrario, que venga y lo diga aquí. Y que traiga un martillo, por si acaso.",
      "«Listillo no soy. Era una duda, sin más.»",
      "«Listillo soy, y lo digo en la FIA. Sin martillo.»",
      "«No digo nada. Ni traigo martillo.»",
    )],
    tension: [jefe(
      "Llevamos todo el año mirándonos mal. A mi edad ya no tengo ganas de eso. Arreglamos esto con una cerveza o lo dejamos como está. Tú dices.",
      "«Cerveza. Y cada uno paga la suya.»",
      "«Lo dejamos como está. La FIA hará lo demás.»",
      "«Ni cerveza ni nada. Que te vaya bien.»",
    )],
    galaTension: ["Qué bien se come aquí, qué bien. Pero tú y yo tenemos una cuenta pendiente. ¿La pagamos esta noche o dejamos que se acumulen intereses?"],
    galaBalance: ["Otro año más en este circo. En {equipo} seguimos de pie. Hablemos del invierno con un buen vino delante."],
    r: {
      jefe_alianza_si: "Así se habla. Un trato es un trato.",
      jefe_denunciar_fia: "Como quieras, chaval. Pero luego no llores.",
      jefe_desmarcarse: "Tú sabrás. A mí me da igual.",
      gala_jefe_alianza: "Con gusto. Salud.",
      gala_jefe_dardo: "Qué carácter. Eso me gusta.",
      gala_jefe_cortes: "Gracias. A comer, que se enfría.",
    },
  },
  oakes: {
    alianza: [jefe(
      "Soy el más joven de la mesa y lo sé. Pero tengo ideas y ganas, y {equipo} necesita aliados. Si me apoyas ahora, cuando llegue alto no lo olvidaré.",
      "«Te apoyo. Que se note que apuestas por los jóvenes.»",
      "«Joven o no, tu {pieza} irá a la FIA hoy.»",
      "«Joven o no, no me meto. Suerte.»",
    )],
    sospecha: [jefe(
      "Mi {pieza} es legal. He pasado tres noches sin dormir comprobándolo. Si crees lo contrario, hablemos. Pero no me juzgues por la edad.",
      "«Cero juicio. Cerremos el tema.»",
      "«No juzgo la edad: juzgo la pieza. Y la FIA también.»",
      "«No juzgo a nadie. Ni quiero líos.»",
    )],
    tension: [jefe(
      "Sé que he pisado callos, y quizá me he pasado. Pero soy joven y estoy aprendiendo. ¿Podemos empezar de cero? Me importa más el futuro que el pasado.",
      "«Empecemos de cero. A los jóvenes se les perdona.»",
      "«Aprende a golpes. La FIA te lo enseñará.»",
      "«Ni de cero ni de uno. Cada uno a lo suyo.»",
    )],
    galaTension: ["Mi primera gala y ya hay mal rollo. Qué mal comienzo. ¿Podemos empezar de nuevo antes de que sirvan el postre?"],
    galaBalance: ["Qué año tan intenso. En {equipo} hemos aprendido muchísimo. Hablemos del invierno: tengo mil ideas y ganas de compartirlas."],
    r: {
      jefe_alianza_si: "¡Genial! No lo olvidaré.",
      jefe_denunciar_fia: "Vaya. Es una lección dura, pero es lección.",
      jefe_desmarcarse: "Vale. Sin rencores, de verdad.",
      gala_jefe_alianza: "¡Genial! Brindemos por los que empiezan.",
      gala_jefe_dardo: "Qué respuesta. Aprenderé de ella.",
      gala_jefe_cortes: "Gracias. Buen invierno.",
    },
  },
};
