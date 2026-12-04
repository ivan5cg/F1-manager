// Voz propia de cada piloto del paddock (Bloque 5). Complementa los bancos por carácter de
// dialogosTextos.ts: dos pilotos "cerebrales" ya no suenan igual, cada uno tiene sus muletillas,
// su idioma de fondo y sus manías. Solo datos; la mezcla con el resto la hace dialogos.ts.
//
// Las frases son caricaturas de juego, no citas. Reglas al añadir una voz:
//  - nunca nombres de equipo fijos (los pilotos cambian de equipo): usa {equipo};
//  - en `pique`, {piloto} es TU piloto; en `tanteo`, {equipo} es el equipo del propio NPC;
//  - sin datos personales ni polémicas reales: humor de pista y de paddock.

export interface VozPiloto {
  /** Tu piloto con la moral por los suelos. */
  molesto: string[];
  /** Tu piloto en racha. */
  motivado: string[];
  /** Tu piloto con una petición de pista. */
  peticion: string[];
  /** Tu piloto tras un gran resultado. */
  euforia: string[];
  /** Tu piloto tras un mal resultado. */
  balance: string[];
  /** Piloto rival con cuentas pendientes con el tuyo. */
  pique: string[];
  /** Piloto rival que te tantea (o a quien tanteas). */
  tanteo: string[];
  /** Cómo replica a tus respuestas, por claveTexto. */
  r: Record<"piloto_apoyar" | "piloto_exigir" | "piloto_calmar" | "rival_tantear" | "rival_provocar", string>;
}

/** Tema de encuentro → campo de la voz que lo cubre. */
export const TEMA_VOZ: Record<string, keyof Omit<VozPiloto, "r">> = {
  mi_piloto_molesto: "molesto",
  mi_piloto_motivado: "motivado",
  mi_piloto_peticion: "peticion",
  mi_piloto_euforia: "euforia",
  mi_piloto_balance: "balance",
  rival_pique: "pique",
  rival_tanteo: "tanteo",
};

export const VOCES: Record<string, VozPiloto> = {
  "George Russell": {
    molesto: [
      "Llevo un informe con cada vuelta donde perdemos tiempo y ya no sé a quién mandárselo.",
      "Soy el primero en dar la cara por el equipo, jefe, pero necesito que el equipo la dé por mí.",
    ],
    motivado: ["Tengo el plan del fin de semana apuntado al minuto. Si seguimos el guion, esto sale redondo."],
    peticion: ["Mándame el análisis de sectores antes de salir, por favor. Prefiero decidir con números que con sensaciones."],
    euforia: ["Ejecutado según lo planificado. Que alguien apunte la hora, que esto hay que enmarcarlo."],
    balance: ["Fin de semana por debajo de lo calculado. Tengo tres puntos de mejora y el primero no es mío."],
    pique: ["He repasado el vídeo de {piloto} cerrándome la puerta. Lo mando a los comisarios, y si no, ya sabes cómo lo arreglo yo."],
    tanteo: ["Mi trabajo en {equipo} es hacer que esto funcione. Pero escuchar es gratis. Habla."],
    r: {
      piloto_apoyar: "Gracias. Con ese respaldo me sobra tiempo para ordenar el resto.",
      piloto_exigir: "Entendido. Lo traduzco a un objetivo medible y lo cumplo.",
      piloto_calmar: "Tiene sentido. Respiro, reviso los datos y sigo.",
      rival_tantear: "Interesante. Mándame los números por escrito y lo estudio con calma.",
      rival_provocar: "Qué simpático. Lo apunto en la lista de cosas que repasaré en pista.",
    },
  },
  "Kimi Antonelli": {
    molesto: [
      "No quiero sonar quejica, pero me siento muy pequeño cuando todo sale mal. Necesito que alguien me diga que va a ir bien.",
      "Mamma mia, jefe, ¡otra carrera así y me quedo sin uñas!",
    ],
    motivado: ["¡Cada vuelta me siento más rápido! Si me soltáis, os traigo una sorpresa."],
    peticion: ["¿Puedo sentarme con mi compañero a ver la telemetría? Quiero copiarle hasta la respiración."],
    euforia: ["¡No me lo puedo creer! ¡Llamad a casa, que mi madre no se lo va a creer!"],
    balance: ["Me equivoqué en la primera curva y lo he pagado. Juro que no vuelve a pasar. Casi."],
    pique: ["{piloto} piensa que por ser joven me puede cerrar el paso. Pues no. Que aprenda."],
    tanteo: ["¿Yo? ¿Hablar con otro equipo? Mi jefe me mata… pero si es una oferta de verdad, escucho."],
    r: {
      piloto_apoyar: "¡Grazie, jefe! Con esto me siento diez centímetros más alto.",
      piloto_exigir: "¡Sí, sí, lo hago! Perdona, voy a ir más rápido.",
      piloto_calmar: "Ok, respiro. Una carrera mala no es el fin del mundo, ¿verdad?",
      rival_tantear: "Uf… no sé qué decir. Me lo apunto, ¿vale?",
      rival_provocar: "Eh… vale. ¡Pero te paso yo a ti en la próxima, ya verás!",
    },
  },
  "Charles Leclerc": {
    molesto: [
      "¡Soy un idiota o es que el coche no es bueno! No me digas nada, que lo sé: es un poco de las dos.",
      "Dime la verdad: ¿vamos en serio a por el título o solo estamos para las fotos?",
    ],
    motivado: ["¡Amo este coche! Dame pista libre y hago magia, jefe."],
    peticion: ["Necesito un tren delantero que muerda. Si lo tengo, la pole es mía y lo sabes."],
    euforia: ["¡Forza! ¡Esto es por todos los que creen aunque salga mal diez veces!"],
    balance: ["Me pasé de frenada por querer demasiado. Duele más que perder, jefe."],
    pique: ["{piloto} me ha tocado y se ha quedado tan fresco. ¡Se lo devuelvo con intereses y en la frenada!"],
    tanteo: ["{equipo} es mi vida… pero quien dice que no sueña con ganar, miente."],
    r: {
      piloto_apoyar: "Gracias, jefe. Con vosotros, hasta el infierno. Y pasándolo bien.",
      piloto_exigir: "¡Vale! ¡Me lo merezco! ¡Hoy lo doy todo!",
      piloto_calmar: "Calma, calma… sí. Respira, Charles, respira.",
      rival_tantear: "Mmm… Me gusta cómo suena. Pero no se lo digas a mi jefe.",
      rival_provocar: "¿Ah, sí? Pues en la primera curva te lo cuento a mi manera.",
    },
  },
  "Lewis Hamilton": {
    molesto: [
      "Llevo mucho tiempo en esto y sé cuándo algo no funciona. Y ahora mismo, no funciona.",
      "Siempre he levantado la voz por lo justo. Esto no lo es. Necesito cambios, no promesas.",
    ],
    motivado: ["Sigo teniendo hambre, jefe. Y lo mejor es que tú lo sabes."],
    peticion: ["Déjame trabajar con los ingenieros hasta tarde. Quiero afinar cada detalle del equilibrio."],
    euforia: ["Esto es por los que nunca dejaron de creer. Gracias, equipo. Esto es de todos."],
    balance: ["No ha salido. Pero he vivido días peores y siempre he vuelto. Esta vez también."],
    pique: ["He visto de todo en pista, y {piloto} acaba de ganarse un sitio en mi memoria. Lo digo con respeto. Y con ganas."],
    tanteo: ["He estado en muchos garajes y sé reconocer un proyecto serio. Cuéntame qué tenéis."],
    r: {
      piloto_apoyar: "Gracias. Aprecio mucho que me lo digas así.",
      piloto_exigir: "Mensaje recibido. Siempre he respondido mejor al reto que a la comodidad.",
      piloto_calmar: "Tienes razón. Respiro, confío y trabajo.",
      rival_tantear: "Interesante. Pero tendréis que ofrecerme algo más que palabras.",
      rival_provocar: "Lo he oído mil veces. Y siempre lo he respondido en pista.",
    },
  },
  "Max Verstappen": {
    molesto: [
      "El coche es impredecible y me da igual lo que digan los gráficos. Esto no se puede conducir así.",
      "Te lo digo claro y sin adornos: o lo arregláis o empiezo a mirar otras cosas.",
    ],
    motivado: ["Hoy el coche va como yo quiero. Pobres los demás."],
    peticion: ["Menos alerón, más tracción y que me dejéis en paz con los mensajes por radio."],
    euforia: ["Esto es lo que pasa cuando me dais un coche que no pelea contra mí."],
    balance: ["Esto no ha sido una carrera, ha sido una discusión con el coche. Y ha ganado él."],
    pique: ["{piloto} cree que puede jugar conmigo. Yo no juego. Yo me llevo la posición."],
    tanteo: ["No me interesan los discursos. Me interesa un coche que gane. ¿Lo tenéis o no?"],
    r: {
      piloto_apoyar: "Bien. Era lo mínimo, pero lo agradezco.",
      piloto_exigir: "Ya lo sé. No hace falta que me lo recuerdes.",
      piloto_calmar: "Estoy tranquilo. Estoy muy tranquilo. No me hables más.",
      rival_tantear: "Habla claro: ¿cuántos coches ganadores tenéis?",
      rival_provocar: "Qué gracioso. Ya veremos quién se ríe después de la primera curva.",
    },
  },
  "Isack Hadjar": {
    molesto: [
      "Llevo toda la semana sin dormir pensando en esto, y siento que nadie me escucha.",
      "Dime la verdad, jefe: ¿me ves como futuro o como relleno?",
    ],
    motivado: ["J'ai faim, jefe. Hambre de verdad. Dame un coche decente y te traigo un podio."],
    peticion: ["¿Puedo ver las onboards de los mejores? Quiero entender cómo frenan."],
    euforia: ["¡C'est incroyable! Perdón, me ha salido en francés. ¡Qué locura de día!"],
    balance: ["Ha sido una lección cara, jefe, pero la he aprendido. Lo prometo."],
    pique: ["{piloto} me ha apretado como si no existiera. Pues existo, y se va a enterar."],
    tanteo: ["Me gusta el proyecto de {equipo}, pero soy joven y tengo hambre. Quiero oír lo que ofrecéis."],
    r: {
      piloto_apoyar: "Merci, jefe. Necesitaba oírlo.",
      piloto_exigir: "D'accord. Voy a darlo todo. Ni una excusa.",
      piloto_calmar: "Oui, oui. Respiro. Todo está bien.",
      rival_tantear: "Hmm… quizá. Pero no digas nada por ahí.",
      rival_provocar: "Je ne comprends pas… bueno, sí te entiendo. Ya hablamos en pista.",
    },
  },
  "Lando Norris": {
    molesto: [
      "Seguro que soy yo el problema. Pero si sumo todo lo que ha pasado, ya empiezo a dudar de quién.",
      "Me paso la vida diciendo que es culpa mía. Hoy te toca a ti oír lo que no te va a gustar.",
    ],
    motivado: ["Me siento ágil, rápido y hasta guapo. Y eso, créeme, no pasa a menudo."],
    peticion: ["Necesito un par de vueltas de margen en las primeras curvas. No me exijas perfección antes de calentar."],
    euforia: ["¡Lo hemos hecho! ¿De verdad que no he fallado nada? Perdón, necesito comprobarlo dos veces."],
    balance: ["He tirado puntos por la ventana. Otra vez. Voy a mirarme al espejo y decirme cosas feas."],
    pique: ["{piloto} es un genio cuando no se le cruzan los cables. Lástima que sea justo cuando me cruzo yo."],
    tanteo: ["Estoy muy a gusto en {equipo}, ¿eh? Lo digo por si hay micrófonos. Pero cuéntame, que soy curioso."],
    r: {
      piloto_apoyar: "Gracias, de verdad. Ya me estaba castigando bastante yo solo.",
      piloto_exigir: "Tienes razón. Qué desastre soy. Voy a mejorar.",
      piloto_calmar: "Ok, ok. Respiro. Otra vez me tiene que calmar el jefe, qué vergüenza.",
      rival_tantear: "Uf, no sé… Pero suena bien. Lo hablamos con calma.",
      rival_provocar: "Vale, vale. Cuando me pases, avísame y me hago a un lado… ¡Mentira!",
    },
  },
  "Oscar Piastri": {
    molesto: [
      "No me gusta hablar de esto, pero hay cosas que no están bien. Y quiero que se arreglen.",
      "Voy a ser directo: si no cambiamos algo, esto no va a ir a ningún lado.",
    ],
    motivado: ["Todo en orden. Tranquilo, enfocado. Mala noticia para los de delante."],
    peticion: ["Mi única petición: que me dejéis pensar solo en conducir. Lo demás, que lo resuelva el muro."],
    euforia: ["Buen día. Muy buen día. No voy a decir mucho más, pero estoy muy contento."],
    balance: ["Fin de semana por debajo de lo esperado. Sin dramas, pero tomo nota de todo."],
    pique: ["{piloto} ha cruzado un límite. No voy a decir cuál, pero en pista lo sabrá."],
    tanteo: ["Estoy bien en {equipo}, pero no me cierro a escuchar. Habla."],
    r: {
      piloto_apoyar: "Gracias. Me viene bien oírlo.",
      piloto_exigir: "Ok. Sin problema. Me pongo a ello.",
      piloto_calmar: "Estoy tranquilo. Pero gracias.",
      rival_tantear: "Interesante. Mándame las condiciones por escrito.",
      rival_provocar: "Vale. Lo tendré en cuenta.",
    },
  },
  "Liam Lawson": {
    molesto: [
      "Me han bajado y subido tantas veces que ya no sé dónde estoy. Dime qué quieres de mí, jefe, y lo hago.",
      "Estoy harto de que se hable de mí como si fuera un problema. Dadme un coche y veréis.",
    ],
    motivado: ["No tengo nada que perder. Eso me hace peligroso. Y hoy me siento muy peligroso."],
    peticion: ["Dadme libertad en la primera tanda. Quiero probar cosas, aunque salga mal."],
    euforia: ["¡A los que dudaban! ¡Esto es por vosotros! ¡Y por mí, que me lo merecía!"],
    balance: ["Otra carrera de las mías. Lo importante es que no me han echado todavía."],
    pique: ["{piloto} me ha cerrado como si no me conociera. Me va a conocer."],
    tanteo: ["Yo quiero un volante en el que confíen en mí. ¿Es lo que ofrecéis en vuestro garaje?"],
    r: {
      piloto_apoyar: "Gracias. No estoy acostumbrado, pero se agradece.",
      piloto_exigir: "¡Eso quería! ¡Ahora sí!",
      piloto_calmar: "Calma. Sí. Voy a intentar no hacer ninguna locura. Intentar.",
      rival_tantear: "Uf. Me gusta que me tengan en cuenta. Dime más.",
      rival_provocar: "¿Ah, sí? Ven a la parrilla y lo hablamos.",
    },
  },
  "Arvid Lindblad": {
    molesto: [
      "Sé que soy el más joven, pero también sé cuándo algo va mal. ¿Me escucháis o no?",
      "No quiero que me tratéis como a un niño. Dime la verdad y la asumo.",
    ],
    motivado: ["¡Estoy flotando! Cada vuelta me siento más rápido. ¡Esto es lo mejor del mundo!"],
    peticion: ["¿Puedo hacer una tanda extra? Quiero conocer mejor el límite del coche."],
    euforia: ["¡No me lo creo! ¡Mira lo que ha pasado!"],
    balance: ["Me ha faltado experiencia, lo sé. Pero estoy aprendiendo a velocidad de rayo."],
    pique: ["{piloto} me ha dado una lección de pista. La devolveré en cuanto pueda, con educación."],
    tanteo: ["Aún estoy descubriendo todo esto, pero me encanta que alguien piense en mí. Cuéntame."],
    r: {
      piloto_apoyar: "¡Gracias! Me hace sentir parte de verdad.",
      piloto_exigir: "Vale, vale. A tope. Voy a dar el cien por cien.",
      piloto_calmar: "Ok. Respiro. Sigo aprendiendo, ¿verdad?",
      rival_tantear: "¡Anda! ¿En serio? Apunto lo que me digas.",
      rival_provocar: "Eso no ha sido muy amable. Pero te voy a pasar igual.",
    },
  },
  "Pierre Gasly": {
    molesto: [
      "Llevo mucho tiempo aguantando con buena cara. Pero la cara tiene un límite, jefe.",
      "Si hay un plan, quiero saberlo. Si no lo hay, dímelo también. Prefiero la verdad.",
    ],
    motivado: ["El coche tiene un punto de agarre que me encanta. Hoy tiro con todo."],
    peticion: ["Necesito más estabilidad en frenada. Con eso pierdo menos tiempo y me siento más cómodo."],
    euforia: ["Este resultado me sabe a ganas de seguir, jefe. Hemos remado juntos."],
    balance: ["Hoy no tocaba. Pero hemos dado el máximo y eso, de momento, es lo que cuenta."],
    pique: ["{piloto} ha apretado más de lo necesario. En pista tendrá su respuesta, sin dramas."],
    tanteo: ["Estoy cómodo en {equipo}, pero siempre escucho. Soy práctico: dime qué proponéis."],
    r: {
      piloto_apoyar: "Merci. Me tranquiliza saber que cuento con vosotros.",
      piloto_exigir: "D'accord. Lo hago. Sin quejarme.",
      piloto_calmar: "Oui. Estoy tranquilo. Lo sabes.",
      rival_tantear: "Podría ser interesante. Hablemos en privado.",
      rival_provocar: "Tranquilo. Ya veremos quién sonríe el domingo.",
    },
  },
  "Franco Colapinto": {
    molesto: [
      "Che, jefe, no quiero sonar desagradecido, pero estamos perdiendo demasiado. ¿Qué hacemos?",
      "Me estoy comiendo todo el garrón del equipo y encima me piden sonrisa. Así no.",
    ],
    motivado: ["¡Estoy a mil, jefe! ¡Dame el coche y te regalo una vuelta que no te la olvidás!"],
    peticion: ["¿Podés prestarme un ingeniero para repasar la frenada? Quiero entender dónde pierdo."],
    euforia: ["¡Vamos, carajo! ¡Esto es por toda Argentina y por el equipo!"],
    balance: ["Hoy no salió. Pero me voy con la cabeza alta y con ganas de revancha."],
    pique: ["{piloto} me cerró la puerta y se la voy a hacer pagar. Con respeto, pero se la hago pagar."],
    tanteo: ["Estoy contento en {equipo}, ¿eh? Pero si me proponés algo serio, lo escucho. Dale."],
    r: {
      piloto_apoyar: "¡Gracias, jefe! Me das una fuerza bárbara.",
      piloto_exigir: "Ok, ok. Me pongo las pilas, ¡no te voy a fallar!",
      piloto_calmar: "Tenés razón. Respiro y sigo. Todo bien.",
      rival_tantear: "Mirá vos… Me gusta cómo suena. Charlamos con tiempo.",
      rival_provocar: "¿Ah, sí? Ya vas a ver en la pista, che.",
    },
  },
  "Esteban Ocon": {
    molesto: [
      "Llevo demasiado tiempo callado. Tengo cosas que decir y no te van a gustar, pero tienen razón.",
      "He analizado qué falla y la respuesta está más arriba en el organigrama que en mi volante.",
    ],
    motivado: ["Todo cuadra: el coche, el ritmo, la estrategia. Hoy rindo."],
    peticion: ["Pido acceso a la simulación de carrera antes de la tanda larga. Con datos mejor; sin datos, peor."],
    euforia: ["Cada decisión ha salido bien y nadie lo esperaba. Mejor así."],
    balance: ["Se nos ha escapado por un detalle estratégico. Tomo nota y lo reviso sin emociones."],
    pique: ["{piloto} y yo hemos tenido demasiados roces. Si no se corrigen, los corrijo yo."],
    tanteo: ["Me interesa saber qué estructura tenéis. No me conformo con una sonrisa y un contrato."],
    r: {
      piloto_apoyar: "Gracias. Aprecio que me escuchéis.",
      piloto_exigir: "Entendido. Lo traduzco a datos y lo cumplo.",
      piloto_calmar: "Es razonable. Me calmo y reviso el plan.",
      rival_tantear: "Interesante. Detallemos números y condiciones.",
      rival_provocar: "Lo registro. Respondo en pista, no en el pasillo.",
    },
  },
  "Oliver Bearman": {
    molesto: [
      "Soy joven pero no tonto: sé cuándo me estáis dando largas. ¿Qué pasa?",
      "Si falla el coche, que falle. Pero si falla la comunicación, eso sí que no.",
    ],
    motivado: ["¡Dame el coche y que se aparten! Hoy me siento imparable."],
    peticion: ["Quiero arriesgar más en las primeras vueltas. Si sale mal, la culpa es mía."],
    euforia: ["¡Hemos hecho historia, jefe! Bueno, al menos para mí."],
    balance: ["Me he pasado de frenada. Lo sé. Ya me estoy riendo yo solo."],
    pique: ["{piloto} me ha dado un susto. Voy a devolvérselo, con una sonrisa."],
    tanteo: ["Estoy bien en {equipo}, pero si hay oferta, la escucho. Yo no tengo miedo a nada."],
    r: {
      piloto_apoyar: "Cheers, jefe. Eso me da un empujón.",
      piloto_exigir: "Right. Sin excusas. Dale.",
      piloto_calmar: "Ok, ok. Calma. Respiro.",
      rival_tantear: "Ahora me has puesto nervioso. Pero sigue hablando.",
      rival_provocar: "Cuando quieras, en pista y sin cámaras.",
    },
  },
  "Nico Hülkenberg": {
    molesto: [
      "Llevo muchos años en esto y rara vez me quejo. Pero hoy sí: así no se puede.",
      "Estoy harto de pelear por puntos con un coche que no da. ¿Qué hay de nuevo?",
    ],
    motivado: ["Coche listo, cabeza fría. Hoy se trabaja bien."],
    peticion: ["Que me dejen comer algo decente antes de salir. Todo lo demás, funciona."],
    euforia: ["Por fin. Tantos años y aún me sorprende lo bien que sienta."],
    balance: ["Un día más en la oficina. Mañana, mejor."],
    pique: ["{piloto} me ha dado un susto y tiene suerte de que yo sea educado. Hoy."],
    tanteo: ["He visto muchos proyectos nacer y morir. Cuéntame por qué el vuestro es distinto."],
    r: {
      piloto_apoyar: "Gracias. Se agradece.",
      piloto_exigir: "Vale. Sin discutir.",
      piloto_calmar: "Estoy tranquilo. Siempre lo estoy.",
      rival_tantear: "Mmm. Veremos. Envíame algo serio.",
      rival_provocar: "Qué simpático. Nos vemos en pista.",
    },
  },
  "Gabriel Bortoleto": {
    molesto: [
      "Eu não sou de reclamar, jefe, pero ya son muchos fines de semana así.",
      "Me dijeron que esto iba a ser distinto. Pues dime cuándo.",
    ],
    motivado: ["¡Estoy con una confianza que me asusta! Dejadme y os traigo un resultado."],
    peticion: ["Quiero un coche más afilado en curva rápida. Con eso, yo me encargo del resto."],
    euforia: ["¡Olha o que fizemos! Perdón, me emociono. ¡Esto es increíble!"],
    balance: ["Hoy faltó un poco de todo. Pero estoy aprendiendo rápido, jefe."],
    pique: ["{piloto} me ha intentado pasar por fuera. Me parece muy bien. Que lo intente otra vez."],
    tanteo: ["Estoy contento en {equipo}, pero tengo ambición. Si hay algo mejor, quiero saberlo."],
    r: {
      piloto_apoyar: "Obrigado, jefe. Con esto me siento fuerte.",
      piloto_exigir: "Beleza. Voy a por todas.",
      piloto_calmar: "Tá bom. Respiro y sigo.",
      rival_tantear: "Interesante… Cuéntame más, pero en privado.",
      rival_provocar: "¿Ah, sí? Vamos a ver quién se ríe al final.",
    },
  },
  "Carlos Sainz": {
    molesto: [
      "Llevo toda mi carrera arreglando lo que otros estropean. Esta vez necesito que lo arreglen ellos.",
      "Soy un tío tranquilo, pero me estáis dando motivos. Y los números están conmigo.",
    ],
    motivado: ["Operador suave en modo ON. Si me dais un coche decente, os lo devuelvo ganando."],
    peticion: ["Pido una reunión de ingeniería de veinte minutos. Con eso arreglo la mitad de lo que falla."],
    euforia: ["Lo que se ve no es suerte: es el trabajo de todo el fin de semana. Y lo digo sin sacar pecho. Casi."],
    balance: ["Se nos ha escapado por detalles que se podían evitar. Los revisamos hoy mismo."],
    pique: ["{piloto} ha jugado sucio. Yo no juego sucio, pero sé hacerlo si hace falta."],
    tanteo: ["Tengo contrato, pero no tengo prisa. Escucho a quien me ofrezca un proyecto de verdad."],
    r: {
      piloto_apoyar: "Gracias, jefe. Eso me da muchísima calma.",
      piloto_exigir: "Entendido. Hecho. Y además lo hago bien.",
      piloto_calmar: "Sí, sí, tranquilo. Controlado.",
      rival_tantear: "Interesante. Pasadme los detalles y lo estudio con calma.",
      rival_provocar: "Mira, no hace falta calentarse. Ya hablamos en pista.",
    },
  },
  "Alexander Albon": {
    molesto: [
      "Siempre sonrío, pero hoy no tengo ganas. Dime que vamos a mejorar y vuelvo a sonreír.",
      "Me paso la vida sacando oro de un coche que no da. Necesito algo más.",
    ],
    motivado: ["¡Qué buen rollo hay hoy en el garaje! Dame un coche así y hago milagros."],
    peticion: ["Si puedo hacer una tanda sin tráfico, saco mucho más. Por favor."],
    euforia: ["¡Esto es lo que se siente! ¡Qué gente más buena la de este equipo!"],
    balance: ["No ha salido, pero hay que tomárselo con humor. La semana que viene, otra cosa."],
    pique: ["{piloto} me ha apretado con poca educación. Tranquilo, que lo recordaré con una sonrisa."],
    tanteo: ["Estoy muy a gusto en {equipo}, pero siempre doy una oportunidad a una buena charla."],
    r: {
      piloto_apoyar: "¡Gracias! Se agradece un montón.",
      piloto_exigir: "Ok, ok. A por ello.",
      piloto_calmar: "Tranquilo, no pasa nada. Respiro.",
      rival_tantear: "Vaya, esto sí que no me lo esperaba. Cuéntame.",
      rival_provocar: "Todo bien. Nos vemos en pista, amigo.",
    },
  },
  "Fernando Alonso": {
    molesto: [
      "Llevo veinte años oyendo «el año que viene». Ya no me lo creo, jefe, ni con acento.",
      "Esto no es un problema de piloto. Si alguien lo duda, que se suba y lo pruebe.",
    ],
    motivado: ["Hoy el coche me habla y el viejo se siente joven. Cuidado."],
    peticion: ["Que no me cambien nada sin avisarme. Y que me traigan un buen café, que la edad no perdona."],
    euforia: ["¿Veis? Se puede ganar con experiencia y con cabeza. Ahora, que alguien me pase el café."],
    balance: ["He visto cosas peores. Mañana lo analizamos con el café de siempre."],
    pique: ["{piloto} aún tiene mucho que aprender. Yo ya lo aprendí hace veinte años."],
    tanteo: ["He estado en más equipos que muchos en su cumpleaños. Ahora cuéntame qué tenéis tú."],
    r: {
      piloto_apoyar: "Gracias, jefe. Se nota quién tiene oficio.",
      piloto_exigir: "Con veinte años de oficio, eso me lo sé yo.",
      piloto_calmar: "No me hace falta que me calmes. Pero gracias.",
      rival_tantear: "Mmm… Interesante. Dame algo concreto y lo pienso.",
      rival_provocar: "Qué gracioso. Te lo diré yo en la pista.",
    },
  },
  "Lance Stroll": {
    molesto: [
      "El coche no gira y me piden que gire. Dime tú cómo se hace eso, jefe.",
      "Sé que no soy el favorito de nadie, pero tengo razón: así no se puede.",
    ],
    motivado: ["Hoy me siento fino. Si el coche aguanta, hay sorpresa."],
    peticion: ["Necesito más agarre atrás. Con eso, el coche deja de tener vida propia."],
    euforia: ["Hoy el coche y yo hemos estado de acuerdo. Qué raro. Qué bonito."],
    balance: ["El coche no me ha dado lo que pedía. Y yo tampoco he dado lo que debía. Hay que mejorar los dos."],
    pique: ["{piloto} ha tenido suerte. La próxima vez no tendrá tanta."],
    tanteo: ["Estoy bien en {equipo}, pero si me tratan mejor en otro sitio, escucho."],
    r: {
      piloto_apoyar: "Gracias. Lo necesitaba.",
      piloto_exigir: "Ok. Me pondré a ello.",
      piloto_calmar: "Estoy tranquilo. Gracias.",
      rival_tantear: "Podría ser. Hablemos.",
      rival_provocar: "Ya veremos quién tiene la última palabra.",
    },
  },
  "Sergio Pérez": {
    molesto: [
      "Llevo toda la vida tirando del equipo cuando pintan bastos. Hoy necesito que tiren de mí.",
      "Siempre me han dicho «Checo, aguanta». Ya aguanté. Ahora toca arreglar.",
    ],
    motivado: ["¡Híjole, qué buen día! Con este coche me como a cualquiera, jefe."],
    peticion: ["Déjame gestionar las gomas a mi manera. Es mi especialidad y lo sabes."],
    euforia: ["¡Ándale! ¡Esto es lo que sabemos hacer! ¡Que viva el equipo!"],
    balance: ["Hoy no fue. Pero aguantamos, jefe, que para eso estamos."],
    pique: ["{piloto} me ha cerrado con mucha confianza. Ya le tocará aguantar a él."],
    tanteo: ["Estoy muy a gusto en {equipo}. Pero no le cierro la puerta a nadie, mi amigo. Platica."],
    r: {
      piloto_apoyar: "Gracias, jefe. Eso vale más que mil mensajes.",
      piloto_exigir: "Va. Me pongo las pilas.",
      piloto_calmar: "Tranquilo, tranquilo. Aquí sigo.",
      rival_tantear: "Interesante, mi amigo. Platicamos con calma.",
      rival_provocar: "Híjole, qué valiente. Nos vemos en la pista.",
    },
  },
  "Valtteri Bottas": {
    molesto: [
      "Sé estar callado. Pero cuando hablo es porque algo va muy mal. Y hoy hablo.",
      "Ya he pasado por esto. No quiero volver a pasar por esto.",
    ],
    motivado: ["Hoy todo cuadra. Sin ruido, sin dramas. Y a ganar."],
    peticion: ["Quiero mi tanda larga sin interrupciones. Después hablamos de lo que haga falta."],
    euforia: ["Eso ha sido… muy bueno. No suelo decir esto, pero estoy contento."],
    balance: ["Dura carrera. Respiramos, mejoramos y a la siguiente."],
    pique: ["{piloto} ha hecho algo que no me ha gustado. Lo hablaremos. En pista."],
    tanteo: ["Estoy bien en {equipo}, pero he aprendido a no cerrar puertas. Habla."],
    r: {
      piloto_apoyar: "Gracias. Lo valoro.",
      piloto_exigir: "Entendido. Sin problema.",
      piloto_calmar: "Estoy tranquilo. En Finlandia esto sería un día de sol.",
      rival_tantear: "Mmm. Interesante. Envíame los detalles.",
      rival_provocar: "Ya. Lo veremos.",
    },
  },
};
