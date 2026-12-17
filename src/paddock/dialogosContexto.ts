// Textos de los encuentros con contexto (PLAN-PADDOCK-GP.md, fase 3).
//
// Cada encuentro sale de un ancla de la crónica (src/sim/anclas.ts) y estos textos la cuentan con sus datos reales:
//  - APERTURAS: la primera frase de tu piloto, de un piloto rival o de un jefe rival («Lance me cortó la vuelta buena
//    ayer en la Q2»). Detrás va su línea de siempre, con su voz (dialogosPilotos.ts, dialogosJefes.ts).
//  - LINEAS_CONTEXTO: la línea entera del ingeniero (tanda larga, pieza, circuito) y del periodista (hilo o hecho), con
//    respuestas escritas a medida.
//  - RECUERDOS: lo que te recuerdan de un gran premio anterior según lo que respondiste («En Monza me dijiste...»).
//
// Huecos de los datos (MARCADORES_ANCLA): {cuando} («hoy», «ayer», «el viernes», «en Monza») y {Cuando} con
// mayúscula, {sesion}, {parte}, {puesto}, {parrilla}, {puestos}, {vuelta}, {segundos}, {causa}, {otro}, {compuesto},
// {deg}, {media}, {dif}, {vueltas}, {distancia}, {area}, {rinde}, {carreras}, {gp}, {podios}, {n}, {rasgo}, {mia},
// {prometido}, {anio}, {hasta}, {donde}. Con mayúscula inicial ({Causa}, {Rasgo}, {Lapieza}) salen con mayúscula.
// Y los de siempre: {piloto}, {companero}, {rival}, {equipo}, {circuito}, {pieza}.
//
// Reglas: nada de nombres de equipo fijos; las aperturas son una frase corta (detrás va la de la voz).
import type { Caracter } from "../sim/caracter";
import { per, tec, type Linea } from "./dialogosTextos";

export type BancoApertura = Partial<Record<Caracter, string[]>> & { _: string[] };

// ------------------------------------------------------------------ 1 · aperturas (tu piloto, piloto rival, jefe rival)

export const APERTURAS: Record<string, BancoApertura> = {
  // --- tu piloto: la clasificación
  ctx_molestado: {
    _: [
      "{Cuando} {otro} me cortó la vuelta buena en {sesion}; iba a la caza de una décima y me la encontré cruzada.",
      "Todavía tengo a {otro} metido en el retrovisor: me estorbó en {sesion} en plena vuelta rápida.",
      "Lo de {otro} en {sesion} no es normal: rodando lento por la trazada justo cuando yo venía lanzado.",
    ],
    volcanico: ["¡{Cuando} {otro} me arruinó la vuelta en {sesion}! Si los comisarios no lo ven, que me lo expliquen a mí."],
    quejica: ["¿Has visto lo de {otro} en {sesion}? ¡En medio de la trazada! Y luego el que pierde tres décimas soy yo."],
    calmado: ["No quiero hacer un drama, pero {otro} me estorbó en {sesion} y eso costó tiempo de verdad."],
    cerebral: ["He mirado la telemetría de {sesion}: el tramo detrás de {otro} me costó lo que faltó en la vuelta."],
    socarron: ["Dile a {otro} que el retrovisor también se usa en clasificación; {cuando} en {sesion} se le olvidó."],
  },
  ctx_bate_companero: {
    _: [
      "{Cuando} le saqué {distancia} a {otro} en {sesion}. Sé que en el garaje se ha notado.",
      "{distancia} por delante de {otro} en {sesion}: el coche por fin hace lo que le pido.",
      "En {sesion} batí a {otro} por {distancia} y quiero que eso cuente cuando haya que decidir.",
    ],
    volcanico: ["¡{distancia} a {otro} en {sesion}! Que nadie me venga ahora con órdenes de equipo."],
    cerebral: ["{distancia} sobre {otro} en {sesion}; casi todo sale de la frenada del último sector."],
    novato: ["¿Has visto? ¡{distancia} por delante de {otro} en {sesion}! Todavía me tiemblan las manos."],
    socarron: ["{distancia} a {otro} en {sesion}. No se lo restriegues mucho, que luego llora."],
  },
  ctx_batido_companero: {
    _: [
      "{otro} me sacó {distancia} en {sesion} y no termino de entender de dónde.",
      "{Cuando} me quedé a {distancia} de {otro} en {sesion}; con el mismo coche, eso me escuece.",
      "{distancia} por detrás de {otro} en {sesion}. Necesito ver sus datos y los míos juntos.",
    ],
    autocritico: ["{distancia} detrás de {otro} en {sesion}, y la culpa es mía: no supe encontrar el límite."],
    quejica: ["¿{distancia} me saca {otro} en {sesion}? Su coche y el mío no pueden ser iguales, es imposible."],
    volcanico: ["¡{distancia} con el mismo coche! Quiero saber qué lleva {otro} que no lleve yo."],
    calmado: ["{otro} estuvo mejor en {sesion}, {distancia}. Lo acepto, pero quiero cerrar ese hueco."],
  },
  ctx_eliminado: {
    _: [
      "{Cuando} me quedé fuera en {parte}; saldré {puesto}.º y eso aquí es empezar cuesta arriba.",
      "Eliminado en {parte}, {puesto}.º. No hay manera de sacar una vuelta limpia con este coche.",
      "Lo de {parte} me duele: {puesto}.º, y el coche daba para bastante más.",
    ],
    autocritico: ["Fuera en {parte}, {puesto}.º: me pasé de frenada en la vuelta que valía. Eso va a mi cuenta."],
    quejica: ["¡Fuera en {parte}! El {puesto}.º con este coche no me lo merezco, jefe."],
    novato: ["Me quedé fuera en {parte}... {puesto}.º. Pensaba que la vuelta era buena."],
  },
  ctx_pole: {
    _: [
      "{Cuando} hice la pole en {sesion}; la curva uno es para mí solo.",
      "¡La pole! {Sesion} ha salido redonda y quiero que la carrera sea igual.",
      "Pole en {sesion}. Ahora la parte difícil: que nadie me la quite en la salida.",
    ],
    volcanico: ["¡Pole en {sesion}! ¡Te dije que el coche tenía esa vuelta dentro!"],
    novato: ["¿Pole en {sesion}? ¿Yo? Todavía no me lo creo, jefe."],
    socarron: ["Pole en {sesion}. Ya puedes ir diciendo en la tele que lo teníais planeado."],
  },
  ctx_posicion_clasi: {
    _: [
      "Saldré {puesto}.º.",
      "{puesto}.º en la parrilla.",
      "Arranco {puesto}.º.",
    ],
  },

  // --- tu piloto: la carrera
  ctx_victoria: {
    _: [
      "{Cuando} ganamos {sesion}, jefe. Ganamos.",
      "¡Ganamos {sesion} {cuando}! Todavía tengo el champán en el pelo.",
      "Primero en {sesion}, {cuando}: lo que ha hecho este garaje es para enmarcarlo.",
    ],
    calmado: ["Ganar {sesion} {cuando}. Disfrútalo, que no pasa todas las semanas."],
    volcanico: ["¡Ganamos {sesion} {cuando}! ¡Que lo vea todo el paddock!"],
  },
  ctx_podio: {
    _: [
      "{Cuando} subí al podio, {puesto}.º. Eso es lo que este equipo se merece.",
      "{puesto}.º y podio {cuando}: el coche aguantó y yo también.",
      "Podio {cuando}, {puesto}.º. Pero ya sabes que no me conformo.",
    ],
    novato: ["¡{puesto}.º, podio {cuando}! Mi familia todavía está llorando."],
    socarron: ["{puesto}.º {cuando}. El trofeo es feo, pero me lo quedo."],
  },
  ctx_puntos: {
    _: [
      "{puesto}.º {cuando}: puntos, sí, pero el coche daba para algo más.",
      "{Cuando} acabé {puesto}.º. Sumar está bien; sumar poco, no tanto.",
    ],
    cerebral: ["{puesto}.º {cuando}. Hemos sumado lo que el ritmo permitía, ni más ni menos."],
  },
  ctx_fuera_puntos: {
    _: [
      "{puesto}.º {cuando}. Fuera de los puntos otra vez.",
      "{Cuando} acabé {puesto}.º, sin puntos. Así no avanzamos.",
    ],
    quejica: ["¡{puesto}.º! Con el ritmo que tenía, me sigue pareciendo una broma."],
    autocritico: ["{puesto}.º {cuando}. Me equivoqué en la salida y el resto de la carrera fue pagar ese error."],
  },
  ctx_abandono: {
    _: [
      "{Cuando} me quedé fuera en la vuelta {vuelta} por {causa}. Ni siquiera pude terminar.",
      "Vuelta {vuelta}, {causa}, y a casa. Llevaba un ritmo que daba para mucho.",
      "Todavía veo la vuelta {vuelta}: {causa} y se acabó la carrera.",
    ],
    volcanico: ["¡Vuelta {vuelta} y fuera por {causa}! ¿Sabes lo que es ver la carrera desde el muro?"],
    quejica: ["{Causa} en la vuelta {vuelta}. Siempre me toca a mí, siempre."],
    calmado: ["Lo de la vuelta {vuelta}, {causa}, pasa. Pero no puede pasar dos veces seguidas."],
    autocritico: ["La vuelta {vuelta} fue un desastre, {causa}. Si tuve parte de culpa, la asumo."],
  },
  ctx_remontada: {
    _: [
      "{Cuando} remonté {puestos} puestos, de {parrilla}.º a {puesto}.º. Eso es lo que pasa cuando el coche va bien.",
      "Salí {parrilla}.º y acabé {puesto}.º {cuando}: {puestos} adelantamientos que me supieron a gloria.",
    ],
    volcanico: ["¡{puestos} puestos para adelante {cuando}! ¡Y alguno por fuera!"],
    socarron: ["De {parrilla}.º a {puesto}.º {cuando}. Si la próxima me dejáis salir delante, os ahorro el sufrimiento."],
  },
  ctx_perdida: {
    _: [
      "{Cuando} salí {parrilla}.º y acabé {puesto}.º: {puestos} puestos perdidos, y no sé muy bien cómo.",
      "{puestos} puestos para atrás {cuando}. Eso no fue ritmo, eso fue otra cosa.",
    ],
    quejica: ["¡De {parrilla}.º a {puesto}.º {cuando}! Me pasaban como si fuera parado."],
    cerebral: ["De {parrilla}.º a {puesto}.º {cuando}: las gomas se cayeron diez vueltas antes de lo que decía el plan."],
  },
  ctx_toque: {
    _: [
      "{Cuando} me toqué con {otro} en la vuelta {vuelta}; ese tipo frena donde le da la gana.",
      "Lo de {otro} en la vuelta {vuelta}: me cerró la puerta cuando ya estaba dentro.",
    ],
    volcanico: ["¡{otro} me sacó de la pista en la vuelta {vuelta}! ¡La próxima no me aparto!"],
    calmado: ["El toque con {otro} en la vuelta {vuelta} fue un lance, pero los dos pudimos hacerlo mejor."],
    autocritico: ["Lo de {otro} en la vuelta {vuelta} fue culpa mía; lo vi tarde."],
  },
  ctx_toque_companero: {
    _: [
      "{Cuando} me toqué con {otro} en la vuelta {vuelta}. Con mi propio compañero, jefe.",
      "Lo de la vuelta {vuelta} con {otro} no puede volver a pasar, y no voy a ser yo el que se aparte siempre.",
    ],
    volcanico: ["¡{otro} me embistió en la vuelta {vuelta}! ¡Mi propio compañero!"],
    calmado: ["Lo de {otro} en la vuelta {vuelta}... Tenemos que hablarlo los tres, con calma."],
  },
  ctx_parada_lenta: {
    _: [
      "{Cuando} estuve {segundos} parado en boxes en la vuelta {vuelta}. Ahí se fue mi carrera.",
      "{segundos} en el cambio de ruedas de la vuelta {vuelta}. Los chicos lo saben, pero tenía que decirlo.",
    ],
    quejica: ["¡{segundos} parado en la vuelta {vuelta}! Me dio tiempo a pensar en mis vacaciones."],
    calmado: ["La parada de la vuelta {vuelta}, {segundos}, nos costó caro. Que no se repita."],
  },
  ctx_sancion: {
    _: [
      "{Cuando} me cayeron {segundos} de sanción {causa}. Muy duro.",
      "{segundos} de sanción {causa}: los comisarios ven lo que quieren ver.",
    ],
    volcanico: ["¡{segundos} {causa}! ¡Que vengan ellos a pilotar!"],
    autocritico: ["Los {segundos} {causa} me los gané yo solo. No hay más que hablar."],
  },

  // --- tu piloto: los hilos de la temporada
  ctx_pique_companeros: {
    _: [
      "Lo de {otro} y yo ya no es un secreto en el paddock.",
      "No te voy a mentir: con {otro} la cosa está tensa.",
      "Cada carrera con {otro} es una pelea, y no solo en pista.",
    ],
    volcanico: ["Si {otro} vuelve a cerrarme como la última vez, no respondo."],
    calmado: ["Respeto a {otro}, pero tenemos un problema y prefiero hablarlo antes de que explote."],
    socarron: ["{otro} y yo ya no compartimos ni el ascensor del hotel."],
  },
  ctx_pique_rival: {
    _: [
      "Ya sé que hablan de {otro} y de mí en todas las televisiones.",
      "{otro} y yo llevamos varias carreras buscándonos en pista.",
      "Lo de {otro} va en serio: cada vez que nos cruzamos, salta la chispa.",
    ],
    volcanico: ["{otro} me tiene ganas, y yo a él más."],
    cerebral: ["Con {otro} he visto un patrón: siempre defiende por dentro en la misma frenada."],
  },
  ctx_contrato: {
    _: [
      "Mi contrato acaba en {anio} y nadie me ha dicho nada todavía.",
      "Me preguntan en cada entrevista por {anio}. ¿Qué les digo?",
      "Mi agente me llama cada semana: el contrato termina en {anio} y quiere saber algo.",
    ],
    novato: ["Esto es nuevo para mí: mi contrato acaba en {anio} y no sé si debería preocuparme."],
    socarron: ["Mi contrato caduca en {anio}, como los yogures. ¿Lo renovamos antes de que huela?"],
  },
  ctx_promesa: {
    _: [
      "Sigo esperando {prometido}. Me lo prometiste tú.",
      "Me prometiste {prometido} y aquí sigo, esperando.",
      "No me he olvidado: me prometiste {prometido}.",
    ],
    quejica: ["¿Te acuerdas de que me prometiste {prometido}? Porque yo sí."],
  },
  ctx_promesa_rota: {
    _: [
      "{Cuando} me prometiste {prometido} y no llegó.",
      "Lo de {prometido} se quedó en palabras {cuando}.",
    ],
    volcanico: ["¡{Cuando} me prometiste {prometido}! ¿Qué valor tiene tu palabra?"],
    calmado: ["No te lo echo en cara, pero {cuando} hablamos de {prometido} y no se cumplió."],
  },
  ctx_racha_buena: {
    _: [
      "Ya van {n} carreras seguidas haciendo las cosas bien. Que no pare.",
      "{n} carreras seguidas haciendo lo que el coche promete; esto marcha.",
      "Llevamos {n} grandes premios cumpliendo, jefe. Hay buen ambiente en el garaje.",
    ],
    cerebral: ["{n} carreras seguidas por encima de lo que dice el nivel del coche. No es casualidad."],
  },
  ctx_racha_mala: {
    _: [
      "Van {n} carreras seguidas sin estar donde nos toca. Lo noto en el garaje.",
      "{n} carreras seguidas muy por debajo de lo que esperábamos. Algo no funciona.",
      "Llevamos {n} grandes premios arrastrándonos. Así no se puede seguir.",
    ],
    autocritico: ["{n} carreras sin estar donde toca. Yo también tengo que mirarme al espejo."],
    quejica: ["¡{n} carreras seguidas así! ¿Alguien en la fábrica lo está viendo?"],
  },
  ctx_gp_casa: {
    _: [
      "Se acerca el {gp}, el de casa. Tengo el móvil que echa humo.",
      "El {gp} es mi carrera de casa. Va a estar toda mi gente en la grada.",
      "En el {gp} juego en casa, y ya sabes lo que eso significa.",
    ],
    novato: ["¡El {gp} en casa! Mi madre ha comprado entradas para medio pueblo."],
    calmado: ["Correr el {gp} delante de los míos es especial, pero no quiero que me pese."],
  },
  ctx_primera_victoria: {
    _: [
      "Ya llevo {podios} podios. Esa victoria me la tengo que quitar de encima.",
      "Llevo {podios} podios y ni una victoria. La primera está ahí, la noto.",
      "{podios} podios ya. Me falta la que de verdad cuenta.",
    ],
    novato: ["{podios} podios y ninguna victoria... ¿Y si esta es la buena?"],
    volcanico: ["¡{podios} podios! Estoy harto de ver el escalón de arriba desde abajo."],
  },

  // --- piloto rival
  ctx_rival_molestado: {
    _: [
      "Ya sé lo que dice {otro} de {sesion}: que le estorbé. Yo iba en mi vuelta de preparación, no tenía adónde ir.",
      "Me han contado que {otro} está muy enfadado por lo de {sesion}. No le corté a propósito.",
    ],
    volcanico: ["¿{otro} se queja de {sesion}? ¡Que aprenda a buscar hueco en el tráfico!"],
    socarron: ["Dicen que {otro} me tiene en su lista negra por lo de {sesion}. Me hace ilusión estar en una lista."],
  },
  ctx_rival_toque: {
    _: [
      "Lo de la vuelta {vuelta} con {otro}: los dos queríamos la misma curva.",
      "Vengo por lo de la vuelta {vuelta}. {otro} se tiró desde muy lejos.",
    ],
    volcanico: ["¡{otro} me embistió en la vuelta {vuelta}! Dile que la próxima vez frene."],
    calmado: ["Quería hablar del toque con {otro} en la vuelta {vuelta}. No quiero que esto vaya a más."],
  },
  ctx_rival_pique: {
    _: [
      "Supongo que ya te ha contado {otro} lo nuestro.",
      "{otro} y yo llevamos demasiadas carreras así.",
      "Cada vez que veo el casco de {otro} en el retrovisor, sé que va a haber lío.",
    ],
    volcanico: ["Lo de {otro} y yo va a acabar mal si nadie lo para."],
    calmado: ["Esto con {otro} no me gusta: llevamos varias carreras rozándonos."],
  },
  ctx_rival_gana: {
    _: [
      "{Cuando} gané {sesion}. Supongo que lo viste desde tu muro.",
      "Todavía me dura {sesion} que gané {cuando}. ¿Venías a felicitarme?",
    ],
    socarron: ["¿Viste {sesion} {cuando}? El coche de delante era el mío."],
    novato: ["Todavía no me creo que ganara {sesion} {cuando}. ¿Tú sabes lo que se siente?"],
  },
  ctx_rival_pole: {
    _: [
      "{Cuando} hice la pole en {sesion}. En carrera te veo por el retrovisor.",
      "Mi pole en {sesion} ha sido de las buenas. Tu gente lo estaría mirando.",
    ],
  },
  ctx_rival_rumor: {
    _: [
      "En {donde} me hablaste de futuro. ¿Sigue en pie?",
      "Desde que hablamos en {donde}, mi agente no para de preguntar.",
    ],
    socarron: ["En {donde} me guiñaste un ojo detrás de los camiones. ¿Era un guiño de verdad?"],
  },

  // --- jefe rival
  ctx_jefe_mejora: {
    _: [
      "En {equipo} estrenamos un {mia} nuevo, y ya he visto a tus ingenieros con el teléfono en alto.",
      "Traemos un {mia} nuevo y parece que a tu garaje le interesa mucho.",
      "Nuestro {mia} nuevo funciona, y eso se nota en cómo nos miráis.",
    ],
  },
  ctx_jefe_copia: {
    _: [
      "{Mia} que estrenáis se parece demasiado a lo que llevamos en {equipo}.",
      "Felicidades por {mia}. Me ha recordado mucho a lo nuestro del año pasado.",
      "Mis ingenieros ya han mirado {mia} que estrenáis y tienen preguntas.",
    ],
  },
  ctx_jefe_denuncia: {
    _: [
      "{Cuando} mandaste a la FIA a mirar nuestro {mia}. En {equipo} no lo hemos olvidado.",
      "Lo de nuestro {mia} ante los comisarios {cuando} fue un golpe bajo.",
    ],
  },
  ctx_jefe_gana: {
    _: [
      "{Cuando} ganó {otro} en {sesion}. En {equipo} estamos de celebración.",
      "Imagino que viste lo de {otro} {cuando}. Ganar sienta bien.",
    ],
  },
  ctx_jefe_pole: {
    _: [
      "Pole de {otro} {cuando}. En {equipo} lo llevamos persiguiendo todo el año.",
      "{otro} en pole {cuando}; en carrera veremos quién se pone nervioso.",
    ],
  },
  ctx_jefe_pique: {
    _: [
      "Tenemos que hablar de {piloto} y {otro}, antes de que lo hagan los comisarios.",
      "Lo de tu {piloto} con nuestro {otro} se está pasando de la raya.",
      "En {equipo} estamos hartos de ver a {piloto} cerrándole la puerta a {otro}.",
    ],
  },
  ctx_jefe_mundial: {
    _: [
      "Entre {equipo} y vosotros hay {puntos} en el mundial de constructores.",
      "{equipo} va {lado} de vosotros en el mundial, a {puntos}. Esto se decide en los detalles.",
      "Mis accionistas miran una sola tabla, la del mundial, y ahí estamos a {puntos} de vosotros.",
    ],
  },
  ctx_jefe_guerra: {
    _: [
      "Ya sé lo que dices de {equipo} por ahí. Yo también tengo boca.",
      "Desde lo de la rueda de prensa, en {equipo} no se habla bien de vosotros.",
      "Lo nuestro ya es una guerra, y en {equipo} no perdemos guerras.",
    ],
  },
  ctx_jefe_alianza: {
    _: [
      "Nuestro pacto sigue en pie {hasta} carreras más.",
      "Nos quedan {hasta} carreras de acuerdo. Toca pensar en lo que viene después.",
    ],
  },
};

// ------------------------------------------------------------------ 2 · líneas enteras (ingeniero y periodista)

export const LINEAS_CONTEXTO: Record<string, Linea[]> = {
  // --- el ingeniero
  ctx_tanda_gasta: [
    tec(
      "La tanda larga de {piloto} con el {compuesto}: {deg} por vuelta en {vueltas} vueltas, la media de la parrilla está en {media}. Gastamos un {dif} más que los demás.",
      "«Da igual: el ritmo está ahí. Más carga y que {piloto} gestione el domingo.»",
      "«Otra tanda con menos caída de presión y comparamos con los mismos datos.»",
      "«Bajamos ángulo y cuidamos las gomas; el domingo se gana con ruedas.»",
    ),
    tec(
      "{deg} por vuelta en la tanda larga de {piloto}, contra {media} de media: con el {compuesto} vamos a tener que parar antes que los demás.",
      "«Si hay que parar antes, paramos. A cambio quiero ese ritmo a una vuelta.»",
      "«Probamos un ajuste de caída en la próxima tanda y miramos si baja la degradación.»",
      "«Reglaje de carrera ya: menos agresivo y una parada menos.»",
    ),
    tec(
      "Malas noticias de la tanda larga: el {compuesto} se nos cae un {dif} más rápido que al resto ({deg} por vuelta en {vueltas} vueltas).",
      "«Lo compensamos con estrategia. No quiero un coche lento para ahorrar goma.»",
      "«Hagamos el análisis vuelta a vuelta antes de tocar nada.»",
      "«Coche más suave atrás, aunque perdamos algo en clasificación.»",
    ),
  ],
  ctx_tanda_cuida: [
    tec(
      "Buenas noticias: en la tanda larga de {piloto} el {compuesto} solo cae {deg} por vuelta, cuando la media está en {media}. Gastamos un {dif} menos que los demás.",
      "«Pues lo aprovechamos: más agresivos con el reglaje y a por la clasificación.»",
      "«Lo confirmamos en otra tanda antes de cambiar la estrategia.»",
      "«Ni lo toquéis: con estas gomas el domingo es nuestro.»",
    ),
    tec(
      "{vueltas} vueltas de {piloto} con el {compuesto} y el neumático casi no se ha movido: {deg} por vuelta, frente a {media} de media.",
      "«Con ese margen podemos ir a una parada y apretar desde el principio.»",
      "«Repitámoslo con más combustible para estar seguros.»",
      "«Guardamos el margen: lo usaremos al final de la carrera.»",
    ),
  ],
  ctx_pieza_no_rinde: [
    tec(
      "{Lapieza} da el {rinde} de lo que prometía el túnel. Algo no correlaciona entre la fábrica y la pista.",
      "«La forzamos este fin de semana: quiero saber dónde está el límite.»",
      "«Sensores y parafina: hasta que no sepamos por qué, no tocamos nada más.»",
      "«Volvemos a la especificación anterior hasta que la fábrica lo entienda.»",
    ),
    tec(
      "Te lo digo sin rodeos: {lapieza} se queda en el {rinde} de lo esperado. Cuesta dinero y no da lo que debería.",
      "«Pues más agresivos con el reglaje para sacarle lo que tenga.»",
      "«Una tanda comparativa con la pieza vieja y decidimos con datos.»",
      "«Desmontadla. Prefiero lo que conozco.»",
    ),
  ],
  ctx_pieza_en_camino: [
    tec(
      "{Lapieza} llega dentro de {carreras} carreras. Hasta entonces tenemos que exprimir lo que hay.",
      "«Exprimámoslo: reglaje al límite mientras tanto.»",
      "«Usemos estos libres para preparar la correlación de la pieza nueva.»",
      "«Sin riesgos hasta que llegue; no quiero perder puntos tontos.»",
    ),
    tec(
      "La fábrica dice que {lapieza} llega en {carreras} carreras. ¿Cómo quieres que vivamos mientras tanto?",
      "«Al ataque con lo que tenemos.»",
      "«Probando cosas que nos sirvan para cuando llegue.»",
      "«Con calma: puntos seguros hasta que llegue.»",
    ),
  ],
  ctx_circuito_tec: [
    tec(
      "Lo que pide {circuito}, en una frase. {Rasgo}. Tenemos que decidir cómo encaramos el reglaje.",
      "«Reglaje agresivo desde el principio: aquí no hay tiempo para dudar.»",
      "«Probamos las dos direcciones en libres y elegimos con datos.»",
      "«Coche estable y fiable; aquí puntúa el que acaba.»",
    ),
    tec(
      "Repaso de {circuito} antes de rodar. {Rasgo}. ¿Por dónde quieres empezar?",
      "«Por el límite. Quiero saber cuánto da el coche aquí.»",
      "«Por la correlación: primero entender, luego apretar.»",
      "«Por lo seguro: un coche que no nos dé sustos.»",
    ),
    tec(
      "Lo que dice el simulador de {circuito}. {Rasgo}. Tenemos una base, pero habrá que confirmarla.",
      "«Confiamos en el simulador y vamos al límite desde la primera tanda.»",
      "«Confirmamos en pista paso a paso.»",
      "«Base conservadora y ya veremos.»",
    ),
  ],

  // --- el periodista: hechos de la sesión
  ctx_per_eliminado: [
    per(
      "{piloto} se queda fuera en {parte} y saldrá {puesto}.º. ¿Qué ha fallado?",
      "«En carrera remontamos. Que nadie cuente con nosotros fuera de los puntos.»",
      "«Faltó una vuelta limpia. Lo analizamos y a pensar en la carrera.»",
      "«Lo hablaremos dentro con los datos.»",
    ),
    per(
      "Eliminado en {parte}: {piloto} saldrá desde el {puesto}.º. ¿Problema del coche o del piloto?",
      "«Del coche no, y del piloto menos. En carrera se verá.»",
      "«Un poco de todo. Somos un equipo y fallamos juntos.»",
      "«Eso no lo voy a responder aquí.»",
    ),
  ],
  ctx_per_pole: [
    per(
      "Pole para {piloto} en {sesion}. ¿Esperabais este ritmo?",
      "«Lo esperábamos. Y en carrera vamos a por la victoria.»",
      "«Es un gran resultado, pero los puntos se dan en carrera.»",
      "«Disfrutamos ahora y luego hablamos.»",
    ),
    per(
      "{piloto} en pole: ¿es el coche o es el piloto?",
      "«Las dos cosas: tenemos el mejor paquete de la parrilla.»",
      "«Un buen trabajo de todos. No hay que hacer distinciones.»",
      "«Pregúntaselo a él.»",
    ),
  ],
  ctx_per_victoria: [
    per(
      "¡Victoria de {piloto}! ¿Cómo se vive desde el muro?",
      "«Es solo la primera de muchas. Que se preparen.»",
      "«Una alegría enorme para todo el equipo.»",
      "«Déjame disfrutarla un rato antes de hablar.»",
    ),
    per(
      "{piloto} gana {cuando}. ¿Cambia esto vuestras aspiraciones para el campeonato?",
      "«Totalmente. Vamos a por el título.»",
      "«Carrera a carrera, como siempre.»",
      "«Del campeonato hablaremos al final.»",
    ),
  ],
  ctx_per_podio: [
    per(
      "Podio para {piloto}, {puesto}.º. ¿Sabe a poco o a mucho?",
      "«A poco. Este equipo está para ganar.»",
      "«A lo que es: un buen resultado.»",
      "«Lo valoraremos mañana con calma.»",
    ),
    per(
      "{piloto}, {puesto}.º {cuando}. ¿Os veis peleando por la victoria pronto?",
      "«La próxima. Apúntalo.»",
      "«Estamos cerca, pero aún falta un paso.»",
      "«No hago predicciones.»",
    ),
  ],
  ctx_per_abandono: [
    per(
      "{piloto} abandona en la vuelta {vuelta} por {causa}. ¿Qué ha pasado?",
      "«Un golpe duro, pero volveremos más fuertes en la próxima.»",
      "«Estamos analizando los datos; mañana sabremos más.»",
      "«No hay nada que contar hasta que lo veamos dentro.»",
    ),
    per(
      "{Cuando}, abandono de {piloto} en la vuelta {vuelta} por {causa}. ¿Cuánto os ha costado?",
      "«Mucho, pero lo vamos a recuperar. Este equipo se levanta.»",
      "«Hay que entenderlo antes de sacar conclusiones.»",
      "«No voy a especular delante de los micrófonos.»",
    ),
  ],
  ctx_per_perdida: [
    per(
      "De {parrilla}.º a {puesto}.º {cuando}. ¿Fue la estrategia o el ritmo de {piloto}?",
      "«Ni una cosa ni otra: mala suerte. Volveremos a nuestro sitio.»",
      "«Un poco de las dos. Lo revisaremos todo.»",
      "«Pregúntame cuando tenga los datos.»",
    ),
    per(
      "{piloto} salió {parrilla}.º y acabó perdiendo {puestos} puestos. ¿Qué falló?",
      "«Hoy no salió, pero el coche tiene ritmo de sobra.»",
      "«Las gomas no fueron como esperábamos; hay que estudiarlo.»",
      "«Lo hablaremos en el debriefing.»",
    ),
  ],
  ctx_per_toque_companero: [
    per(
      "{piloto} y {companero} se tocan en la vuelta {vuelta}. ¿Habrá órdenes de equipo a partir de ahora?",
      "«Pueden pelear, pero esto no se repetirá. Lo garantizo.»",
      "«Lo hablaremos los tres juntos y seguiremos adelante.»",
      "«Eso se queda en casa.»",
    ),
    per(
      "Toque entre compañeros en la vuelta {vuelta}. ¿Quién tuvo la culpa?",
      "«Los dos sabían lo que había en juego. Habrá consecuencias.»",
      "«Un lance de carrera. Lo importante es aprender.»",
      "«No señalo a ninguno de mis pilotos en público.»",
    ),
  ],
  ctx_per_parada_lenta: [
    per(
      "Vuelta {vuelta}, {segundos} con {piloto} parado en el box. ¿Cuánto os ha costado?",
      "«Nada que no recuperemos. Mis mecánicos son los más rápidos del paddock.»",
      "«Algunos puestos. Ya lo estamos revisando con el equipo de boxes.»",
      "«Eso no lo voy a cuantificar.»",
    ),
    per(
      "{segundos} en la parada de {piloto} en la vuelta {vuelta}. ¿Qué pasó en el box?",
      "«Un mal día lo tiene cualquiera. Mis mecánicos son los mejores.»",
      "«Una tuerca que se resistió; lo revisaremos.»",
      "«Lo del box se habla en el box.»",
    ),
  ],
  ctx_per_sancion: [
    per(
      "{Cuando}, {segundos} para {piloto} {causa}. ¿Vais a recurrir?",
      "«Lo vamos a estudiar, y si hay que recurrir, recurriremos.»",
      "«Aceptamos la decisión y aprendemos.»",
      "«Eso lo decidiremos dentro.»",
    ),
    per(
      "{segundos} de sanción a {piloto} {causa}. ¿Justa o injusta?",
      "«Injusta. Y lo diremos donde haga falta.»",
      "«Los comisarios han decidido y lo respetamos.»",
      "«Sin comentarios sobre los comisarios.»",
    ),
  ],

  // --- fase 5: la zona mixta, después de la carrera
  ctx_per_remontada: [
    per(
      "¡{puestos} puestos para adelante! De {parrilla}.º a {puesto}.º. ¿Qué ha cambiado hoy?",
      "«Que por fin enseñamos lo que tenemos. Y esto es solo el principio.»",
      "«Una buena estrategia y un piloto inspirado. El equipo ha estado fino.»",
      "«Lo celebraremos dentro.»",
    ),
    per(
      "{piloto} salió {parrilla}.º y acabó {puesto}.º. ¿Os sabe a victoria?",
      "«A victoria no, pero a aviso para todos: aquí estamos.»",
      "«Nos sabe a buen trabajo. Con eso nos quedamos.»",
      "«Nos sabe a puntos.»",
    ),
  ],
  ctx_per_puntos: [
    per(
      "{piloto} acaba {puesto}.º. Puntos, pero ¿era esto lo que veníais a buscar?",
      "«No. Veníamos a por más y la próxima lo vamos a conseguir.»",
      "«Son puntos importantes. El campeonato se hace sumando.»",
      "«Lo valoraremos con calma.»",
    ),
    per(
      "{puesto}.º para {piloto}. ¿Satisfecho o con hambre?",
      "«Con hambre. Mucha.»",
      "«Satisfecho a medias: era lo que daba el coche hoy.»",
      "«Ni lo uno ni lo otro. Mañana lo analizamos.»",
    ),
  ],
  ctx_per_fuera_puntos: [
    per(
      "{piloto} acaba {puesto}.º, fuera de los puntos. ¿Qué ha fallado hoy?",
      "«Hoy no, pero la próxima vamos a estar donde nos corresponde.»",
      "«Nos ha faltado ritmo. Hay que trabajar.»",
      "«No es momento de analizar nada.»",
    ),
    per(
      "Otra carrera sin puntos para {piloto}, {puesto}.º. ¿Hay motivos para preocuparse?",
      "«Preocupados no; enfadados, sí. Y eso nos va a hacer mejores.»",
      "«Sabemos dónde estamos perdiendo y lo vamos a corregir.»",
      "«Eso lo hablaremos en casa.»",
    ),
  ],
  ctx_per_promesa_rota: [
    per(
      "El jueves hablasteis de {prometido} y no ha llegado. ¿Se precipitó el equipo?",
      "«No me arrepiento. Lo vamos a conseguir, aunque no haya sido hoy.»",
      "«Quizá fue demasiado. Hay que ser más prudentes.»",
      "«No voy a hablar de lo del jueves.»",
    ),
    per(
      "Prometisteis {prometido}. ¿Qué les dice a los aficionados que se lo creyeron?",
      "«Que sigan creyendo. La próxima es nuestra.»",
      "«Que lo sentimos y que trabajamos para darles una alegría.»",
      "«Nada que no sepan ya.»",
    ),
  ],
  // las preguntas de siempre de la antigua prensa 2D de antes de la carrera, ahora en la zona mixta
  zm_racha: [
    per(
      "Otra carrera sin puntos. ¿Peligra tu puesto?",
      "«Asumo la responsabilidad. Lo arreglaremos.»",
      "«Confío en este equipo y en mis pilotos.»",
      "«Con este coche no se puede hacer más.»",
    ),
    per(
      "Ya van varias carreras en blanco. ¿Te ha llamado la dirección?",
      "«Me llamo yo solo: esto lo arreglo yo.»",
      "«La dirección sabe que estamos trabajando bien.»",
      "«Eso queda entre ellos y yo.»",
    ),
  ],
  zm_favorito: [
    per(
      "¿Hay favoritismo hacia {piloto} en el equipo?",
      "«{piloto} es nuestro primer piloto.»",
      "«Los dos tienen las mismas opciones.»",
      "«Eso lo decide la pista, no yo.»",
    ),
    per(
      "Los números de {piloto} y {companero} están muy lejos. ¿Tenéis ya un número uno?",
      "«Sí: {piloto}. Y {companero} lo sabe.»",
      "«No. Los dos corren con las mismas armas.»",
      "«La tabla habla sola.»",
    ),
  ],
  zm_rival: [
    per(
      "{piloto} y {rival} no se pueden ni ver. ¿Pedirás calma?",
      "«Que sigan así: es bueno para el espectáculo.»",
      "«Hablaré con él para que no arriesgue.»",
      "«Eso lo arreglan ellos en pista.»",
    ),
    per(
      "Otra vez {piloto} con {rival} en pista. ¿Hasta dónde vas a dejar que llegue?",
      "«Hasta donde haga falta. {piloto} no se va a apartar.»",
      "«Le pediré cabeza. Los puntos son más importantes que los piques.»",
      "«No voy a meterme.»",
    ),
  ],
  zm_segundo: [
    per(
      "{piloto} no termina de arrancar. ¿Os preocupa?",
      "«Tiene que dar un paso adelante.»",
      "«Tiene todo nuestro apoyo.»",
      "«No voy a hablar de un piloto concreto.»",
    ),
    per(
      "¿Le queda paciencia al equipo con {piloto}?",
      "«La paciencia tiene un límite, y él lo sabe.»",
      "«Toda la del mundo. Va a llegar.»",
      "«Siguiente pregunta.»",
    ),
  ],
  zm_balance: [
    per(
      "Balance rápido del fin de semana en {circuito}, por favor.",
      "«Venimos a por más y nos vamos con ganas de más.»",
      "«Un fin de semana de trabajo; aprendemos y seguimos.»",
      "«El balance, mañana.»",
    ),
    per(
      "¿Qué se lleva el equipo de {circuito}?",
      "«La rabia de saber que podemos más.»",
      "«Datos y experiencia para las próximas.»",
      "«Nada que contar todavía.»",
    ),
  ],

  // --- el periodista: hilos de la temporada
  ctx_per_contrato: [
    per(
      "{piloto} acaba contrato en {anio} y no dice nada. ¿Os está haciendo esperar?",
      "«Nadie hace esperar a nadie. Firmará cuando toque, y aquí.»",
      "«Estamos hablando con calma. No hay prisa.»",
      "«No hay nada que contar.»",
    ),
    per(
      "El contrato de {piloto} acaba en {anio}. ¿Renovación a la vista?",
      "«{piloto} es parte del futuro de este equipo. No hay duda.»",
      "«Hablaremos cuando sea el momento.»",
      "«Los contratos son privados.»",
    ),
    per(
      "Se dice que a {piloto}, que termina contrato en {anio}, le han llamado de otros equipos. ¿Te preocupa?",
      "«Que llamen. {piloto} sabe dónde está su sitio.»",
      "«Es normal que un buen piloto interese.»",
      "«No comento rumores.»",
    ),
  ],
  ctx_per_promesa: [
    per(
      "Tú dijiste {prometido}. En el paddock hay quien ya lo da por imposible. ¿Qué les dices?",
      "«Que se sienten a mirar. Lo vamos a cumplir.»",
      "«Que trabajamos para cumplirlo, sin hacer ruido.»",
      "«Nada. Hablaremos el domingo por la noche.»",
    ),
    per(
      "Lo de {prometido} sigue en el aire. ¿Te arrepientes de haberlo dicho?",
      "«Ni un poco. Lo volvería a decir mañana.»",
      "«Lo dije convencido, y sigo convencido.»",
      "«No miro atrás.»",
    ),
    per(
      "Prometisteis {prometido}. ¿Lo vais a cumplir?",
      "«Por supuesto. Lo dijimos y lo haremos.»",
      "«Trabajamos para ello.»",
      "«Ya veremos el domingo.»",
    ),
  ],
  ctx_per_pieza_no_rinde: [
    per(
      "{Lapieza} se queda en el {rinde} de lo esperado. ¿Ha fallado la fábrica?",
      "«La fábrica no falla. En dos carreras lo veréis.»",
      "«La correlación no es perfecta, y lo estamos corrigiendo.»",
      "«Eso se habla en la fábrica, no aquí.»",
    ),
    per(
      "Dicen en el paddock que {lapieza} que estrenasteis solo rinde el {rinde} de lo esperado. ¿Es así?",
      "«Rinde lo que tiene que rendir, y pronto lo veréis.»",
      "«Hay cosas que entender. Es normal con piezas nuevas.»",
      "«No hablo de números internos.»",
    ),
  ],
  ctx_per_racha_buena: [
    per(
      "{n} carreras seguidas cumpliendo. ¿Cuál es el secreto?",
      "«Trabajo. Y ganas de callar bocas.»",
      "«Un buen equipo y paciencia.»",
      "«Si te lo cuento, deja de ser secreto.»",
    ),
    per(
      "Con {n} grandes premios seguidos por encima de lo esperado, ¿os podéis permitir soñar?",
      "«Soñar es gratis, y nosotros soñamos en grande.»",
      "«Con los pies en el suelo, pero sí.»",
      "«Prefiero no decirlo en voz alta.»",
    ),
    per(
      "{n} carreras seguidas por encima de lo esperado. ¿Dónde está el techo de este equipo?",
      "«No hay techo. Vamos a por más.»",
      "«Seguimos trabajando con los pies en el suelo.»",
      "«Mejor no tentar a la suerte.»",
    ),
  ],
  ctx_per_racha_mala: [
    per(
      "{n} carreras seguidas por debajo de lo esperado. ¿Está en peligro tu puesto?",
      "«Mi puesto está donde está. Vamos a darle la vuelta a esto.»",
      "«Es un mal momento y lo estamos analizando.»",
      "«Esa pregunta no la voy a contestar.»",
    ),
    per(
      "{n} grandes premios sin levantar cabeza. ¿Qué está fallando?",
      "«Nada que no podamos arreglar. Volveremos.»",
      "«Hay varias cosas y estamos con todas.»",
      "«Lo sabemos nosotros, y basta.»",
    ),
  ],
  ctx_per_pique_companeros: [
    per(
      "Se dice que {piloto} y {companero} ya no se hablan. ¿Es verdad?",
      "«Hablan en pista, que es donde tiene que hablar un piloto.»",
      "«Se respetan. No tienen por qué ser amigos.»",
      "«Lo que pase en el box se queda en el box.»",
    ),
    per(
      "{piloto} y {companero}: ¿hay un número uno en este equipo?",
      "«El que vaya más rápido. Así de simple.»",
      "«Los dos tienen las mismas oportunidades.»",
      "«Eso se queda dentro.»",
    ),
    per(
      "La relación entre {piloto} y {companero} parece rota. ¿Cómo la gestionas?",
      "«Que se piquen: así corren más rápido.»",
      "«Hablo con ellos. Somos un equipo.»",
      "«Lo de dentro se queda dentro.»",
    ),
  ],
  ctx_per_pique_rival: [
    per(
      "Lo de {piloto} con {rival} empieza a ser un clásico. ¿Hablarás con su equipo?",
      "«No hace falta. {piloto} sabe defenderse solo.»",
      "«Si hace falta, lo hablaré con su jefe con calma.»",
      "«No es asunto mío.»",
    ),
    per(
      "¿Crees que la FIA debería vigilar los duelos entre {piloto} y {rival}?",
      "«Que vigile a {rival}, que es el que se pasa.»",
      "«La FIA ya hace su trabajo; confiamos en ella.»",
      "«No opino sobre los comisarios.»",
    ),
    per(
      "{piloto} y {rival} llevan varias carreras peleándose en pista. ¿Te preocupa?",
      "«A {piloto} nadie le va a intimidar.»",
      "«Respeto a {rival}; que lo arreglen corriendo.»",
      "«Eso es cosa de ellos.»",
    ),
  ],
  ctx_per_gp_casa: [
    per(
      "{piloto} corre en casa en el {gp}. ¿Le vais a dar algo especial, un casco, una librea?",
      "«Le vamos a dar un coche para ganar.»",
      "«Algún detalle habrá, pero lo importante es la pista.»",
      "«Sorpresa.»",
    ),
    per(
      "Toda la grada del {gp} va a estar con {piloto}. ¿Puede pesarle?",
      "«A los grandes les crece la presión. Le va a ir de lujo.»",
      "«Lo hemos hablado: es un fin de semana más.»",
      "«Pregúntale a él.»",
    ),
    per(
      "El {gp} es la carrera de casa de {piloto}. ¿Hay presión extra?",
      "«Presión no: ganas. Va a ser un gran fin de semana.»",
      "«Es especial, pero lo trataremos como cualquier otro.»",
      "«Hablemos de la carrera cuando se corra.»",
    ),
  ],
  ctx_per_pique_jefe: [
    per(
      "Tu relación con el jefe de {contra} está por los suelos. ¿Se puede reconducir?",
      "«No la he roto yo. Si quieren hablar, que vengan con algo más que titulares.»",
      "«Con calma todo se arregla. Somos profesionales.»",
      "«Eso es entre él y yo.»",
    ),
    per(
      "Entre vosotros y {contra} ya no se disimula. ¿Os vais a hacer daño en la comisión?",
      "«Si nos buscan, nos encuentran. En la comisión y en pista.»",
      "«La comisión no es sitio para guerras personales.»",
      "«No voy a hablar de la comisión.»",
    ),
  ],
  ctx_per_primera_victoria: [
    per(
      "{podios} podios para {piloto} y la victoria se resiste. ¿Le falta algo?",
      "«Nada. La primera va a llegar, y luego vendrán más.»",
      "«Un poco de suerte, como a todos.»",
      "«Mejor no hablar de ello y que pase.»",
    ),
    per(
      "¿Es este el fin de semana de la primera victoria de {piloto}, después de {podios} podios?",
      "«Apúntalo: este fin de semana.»",
      "«Ojalá. Hay coche para intentarlo.»",
      "«No adelanto resultados.»",
    ),
    per(
      "{piloto} lleva {podios} podios sin ganar. ¿Cuándo llega la primera?",
      "«Pronto. Muy pronto.»",
      "«Cuando tenga que llegar. Estamos cerca.»",
      "«No pongo fechas.»",
    ),
  ],
};

// ------------------------------------------------------------------ 3 · lo que te recuerdan («en Monza me dijiste...»)

/** Por la respuesta que diste (claveTexto). {donde} es el circuito de entonces. */
export const RECUERDOS: Record<string, string[]> = {
  piloto_apoyar: ["En {donde} me dijiste que estabas conmigo.", "En {donde} me prometiste tu apoyo."],
  piloto_exigir: ["En {donde} me pediste más.", "En {donde} me dijiste que tenía que dar más."],
  piloto_calmar: ["En {donde} me pediste calma.", "En {donde} me dijiste que no le diera vueltas."],
  rival_encender: ["En {donde} me dijiste que no ibais a regalar nada.", "En {donde} echaste más leña al fuego."],
  rival_rebajar: ["En {donde} me pediste bajar el tono.", "En {donde} quedamos en dejarlo en pista."],
  rival_tantear: ["En {donde} me hablaste de futuro.", "En {donde} me dejaste caer que habría sitio para mí."],
  rival_cordial: ["En {donde} nos despedimos como amigos.", "En {donde} todo fue cordial."],
  rival_provocar: ["En {donde} me provocaste.", "En {donde} te pasaste de listo."],
  jefe_alianza_si: ["En {donde} quedamos en remar juntos.", "En {donde} me diste tu palabra."],
  jefe_denunciar_fia: ["En {donde} me amenazaste con la FIA.", "En {donde} elegiste la guerra."],
  jefe_desmarcarse: ["En {donde} me diste la espalda.", "En {donde} preferiste ir por libre."],
  per_titular: ["En {donde} nos diste titular.", "En {donde} nos dijiste que ibais a por todas."],
  per_templado: ["En {donde} nos pediste paciencia.", "En {donde} fuiste prudente."],
  per_sin_comentarios: ["En {donde} te fuiste sin contestar.", "En {donde} no quisiste hablar."],
  tec_arriesgar: ["En {donde} me pediste arriesgar.", "En {donde} quisiste ir al límite."],
  tec_validar: ["En {donde} preferiste validar antes de tocar nada.", "En {donde} me pediste datos antes de decidir."],
  tec_conservador: ["En {donde} elegiste ir sobre seguro.", "En {donde} preferiste no arriesgar."],
  // fase 4: la pregunta cruzada de la rueda de prensa del jueves
  cruz_replicar: ["En {donde} contestaste a otro jefe delante de todos.", "En {donde} entraste al trapo en la rueda de prensa."],
  cruz_matizar: ["En {donde} pusiste paz en la rueda de prensa.", "En {donde} fuiste muy diplomático con los otros jefes."],
  cruz_no_entrar: ["En {donde} no quisiste entrar en polémicas.", "En {donde} esquivaste la pregunta cruzada."],
};
