// Voz propia de cada piloto del paddock (Bloque 5). Complementa los bancos por carácter de
// dialogosTextos.ts: cada piloto suena a sí mismo con guiños reales, humor de paddock y jerga 2026.
//
// Reglas al añadir o editar una voz:
//  - nunca nombres de equipo fijos (los pilotos cambian de equipo): usa {equipo};
//  - en `pique`, {piloto} es TU piloto; en `tanteo`, {equipo} es el equipo del propio NPC;
//  - sin citas literales ni difamación: humor de pista, memes del paddock y tono realista.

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
      "He preparado un PowerPoint de catorce diapositivas con las décimas que perdemos en cada sector. ¿Lo vemos ahora o lo mando por correo?",
      "Doy la cara por el equipo en cada micrófono, jefe, pero si el mapa de energía falla otra vez, me quedo sin argumentos.",
    ],
    motivado: ["La previsión da cielo despejado, pero yo ya he notado una gota en la visera. El plan sale clavado al milímetro, créeme."],
    peticion: ["Pásame la hoja de cálculo de degradación antes de salir. Y dile al muro que vigile los track limits del de delante."],
    euforia: ["Simplemente impecable. Que alguien guarde esta telemetría en una carpeta con candado y me la mande en PDF."],
    balance: ["Fin de semana por debajo del modelo. Tengo tres gráficos que explican por qué, y en ninguno fallo yo."],
    pique: ["La maniobra de {piloto} fue ilegal en tres artículos del reglamento. Lo tengo capturado frame a frame para los comisarios."],
    tanteo: ["Como representante de los pilotos miro cada contrato con lupa. En {equipo} estoy bien, pero enseña los números."],
    r: {
      piloto_apoyar: "Perfecto. Lo anoto en el acta y actualizo el guion del fin de semana.",
      piloto_exigir: "Recibido. Traduzco esa exigencia a tres décimas en el sector dos.",
      piloto_calmar: "Razonable. Respiro hondo, reviso los sectores y seguimos el plan.",
      rival_tantear: "Mándame la propuesta en un PDF bien maquetado y la estudio el martes.",
      rival_provocar: "Encantador. Lo añado a mi carpeta de incidentes por revisar en curva uno.",
    },
  },
  "Kimi Antonelli": {
    molesto: [
      "Mamma mia, jefe, entre el peso de la prensa y que el coche bota como una coctelera, parece que corro con una mochila de piedras.",
      "No quiero parecer un crío llorando por radio, pero si algo no funciona, prefiero que me lo digáis claro antes de salir.",
    ],
    motivado: ["¡Cada vuelta entiendo mejor el despliegue eléctrico! Si me dejáis tirar sin tráfico, os vais a reír."],
    peticion: ["¿Puedo quedarme esta noche con los ingenieros viendo la frenada de mi compañero? Quiero copiarle hasta cómo suelta el embrague."],
    euforia: ["¡Mamma mia, qué locura! ¡Que alguien llame a Bolonia, que hoy no duerme ni el perro!"],
    balance: ["Apuré demasiado en la frenada sucia y me llevé el susto del mes. Lección pagada, jefe, no vuelve a pasar."],
    pique: ["{piloto} piensa que por tener veinte años menos voy a levantar el pie en el vértice. Pues va listo."],
    tanteo: ["¿Hablar con otro equipo ahora? Si se entera mi jefe me quita las llaves del simulador… pero oye, cuenta."],
    r: {
      piloto_apoyar: "¡Grazie, jefe! Con eso salgo a pista con dos décimas extra en el bolsillo.",
      piloto_exigir: "¡Vale, vale! Apretamos los dientes y lo saco en la siguiente tanda.",
      piloto_calmar: "Ok, respiro. Hasta los campeones la liaron en sus primeros años, ¿no?",
      rival_tantear: "Uf… me pones nervioso. Me lo apunto sin que nadie mire.",
      rival_provocar: "Muy valiente. A ver si aguantas cuando te meta el morro por fuera.",
    },
  },
  "Charles Leclerc": {
    molesto: [
      "Por radio me decís «we are checking» y aquí sigo esperando desde hace tres carreras. ¿Hay plan real o improvisamos sobre la marcha?",
      "O soy un completo idiota o este coche tiene alergia al agarre. No contestes, jefe, ya sé que hoy es lo segundo.",
    ],
    motivado: ["¡Este coche muerde el vértice como me gusta! Dame aire limpio en Q3 y te regalo una pole de póster."],
    peticion: ["Quiero un tren delantero afilado y que nadie en el muro invente estrategias raras con la lluvia. ¿Trato hecho?"],
    euforia: ["¡FORZA! ¡Por fin sale todo de cara y sin ningún susto en el pit lane! ¡Qué liberación!"],
    balance: ["Me pasé de valiente buscando la décima que no existía. Duele más que quedarse sin puntos, te lo juro."],
    pique: ["{piloto} me echó fuera como si estuviera solo en la pista. En la próxima frenada le devuelvo la visita sin intermitente."],
    tanteo: ["Mi corazón siempre tira hacia {equipo}, pero un piloto también quiere ganar los domingos sin sufrir milagros."],
    r: {
      piloto_apoyar: "Gracias, jefe. Cuando remamos todos juntos, me como la pista.",
      piloto_exigir: "¡Vale! ¡Me lo merezco! Hoy dejo el alerón en la última décima.",
      piloto_calmar: "Sí, calma… respiro, cuento hasta tres y me olvido de la radio.",
      rival_tantear: "Mmm… suena demasiado bien para decirlo en voz alta en este pasillo.",
      rival_provocar: "Perfecto. En la frenada de la curva uno te explico mi punto de vista.",
    },
  },
  "Lewis Hamilton": {
    molesto: [
      "Os digo por radio que mis gomas han muerto de verdad y no me hacéis caso. Llevo demasiados títulos para que no me escuchéis.",
      "La energía del garaje está rara y el coche no acompaña. Necesito soluciones reales, no frases bonitas para el documental.",
    ],
    motivado: ["El mejor público del mundo está ahí fuera y el coche responde. Sigo teniendo el mismo hambre que el primer día."],
    peticion: ["Déjame trabajar hasta tarde con el ingeniero de pista ajustando la entrega eléctrica. Ahí hay dos décimas escondidas."],
    euforia: ["Esto va por toda la gente de fábrica que no ha dormido esta semana. ¡Seguimos subiendo juntos!"],
    balance: ["Días peores he remontado. Me quedo con lo positivo, reseteo la cabeza y mañana vuelvo más fuerte."],
    pique: ["{piloto} tiene manos, pero se olvidó de dejar el espacio reglamentario. Me lo apunto con calma y con memoria larga."],
    tanteo: ["He estado en los garajes más grandes de este deporte y sé oler un proyecto ganador. Cuéntame qué tenéis."],
    r: {
      piloto_apoyar: "Lo valoro mucho, de verdad. Así da gusto pelear.",
      piloto_exigir: "Entendido. La presión siempre me ha hecho ir más rápido.",
      piloto_calmar: "Tienes razón. Cabeza fría, confianza y vuelta a empezar.",
      rival_tantear: "Suena ambicioso, pero a estas alturas solo firmo por proyectos que ganen.",
      rival_provocar: "Llevo veinte años oyendo provocaciones. Siempre contesto con el crono.",
    },
  },
  "Max Verstappen": {
    molesto: [
      "Este coche bota, subvira y encima me pedís que ahorre batería en plena recta. Si no lo arregláis, me vuelvo a mi simulador.",
      "Me da igual el espectáculo y las cámaras: si el coche es inconducible, yo no voy a sonreír para quedar bien.",
    ],
    motivado: ["Hoy el coche va sobre raíles. Simplemente encantador. Que los demás se peleen por el segundo puesto."],
    peticion: ["Quítame ala, dame punta y, por favor, dejad de hablarme por radio en mitad de las curvas rápidas."],
    euforia: ["Simplemente precioso. Coche perfecto, cero dramas y para casa a echar una carrera de resistencia en el ordenador."],
    balance: ["Estuve dos horas peleándome con el volante como si fuera un camión. Un domingo para tirar a la basura."],
    pique: ["{piloto} se cree muy listo cerrando tarde. Yo no levanto el pie nunca; ya decidirá él si quiere acabar la carrera."],
    tanteo: ["A mí me dan igual los discursos de marketing. Solo quiero saber si tenéis el coche más rápido o no."],
    r: {
      piloto_apoyar: "Bien. Es lo lógico, pero se agradece que estés ahí.",
      piloto_exigir: "No me hace falta que me aprietes: yo siempre voy a fondo.",
      piloto_calmar: "Estoy calmadísimo. Así que déjame conducir y ya está.",
      rival_tantear: "Al grano: ¿tenéis motor y aero para ganar el año que viene o es humo?",
      rival_provocar: "Qué risa. En la primera curva vemos quién frena más tarde.",
    },
  },
  "Isack Hadjar": {
    molesto: [
      "Llevo toda la semana dándole vueltas al error del otro día y siento que en el box nadie me dice qué esperan de mí.",
      "Dime la verdad, jefe: ¿estoy aquí para pelear arriba o para hacer bulto mientras miráis a otro?",
    ],
    motivado: ["J'ai faim, jefe. Tengo el cuchillo entre los dientes y este trazado me viene como un guante."],
    peticion: ["¿Puedo ver la telemetría de frenada del coche de referencia? Si pillo ese truco, bajo tres décimas hoy mismo."],
    euforia: ["¡C'est fou! Perdón por gritar por la radio, ¡casi me quedo sin voz antes de la vuelta de honor!"],
    balance: ["Me calenté demasiado pronto y pagué la factura. Prometo usar la cabeza antes que el corazón la próxima vez."],
    pique: ["{piloto} me trató como si fuera un doblado más. Se va a acordar de mi número en el retrovisor."],
    tanteo: ["Respeto a {equipo}, pero tengo veinte años y cero ganas de esperar en la cola. ¿Qué tenéis sobre la mesa?"],
    r: {
      piloto_apoyar: "Merci, jefe. Con ese voto de confianza salgo a morder.",
      piloto_exigir: "D'accord. Sin excusas, me lo como hoy mismo.",
      piloto_calmar: "Oui, oui… respiro hondo y bajo las pulsaciones.",
      rival_tantear: "Interesante… pero si lo oye mi ingeniero me mata.",
      rival_provocar: "Muy gracioso. Ya veremos si sigues riendo cuando te quite las pegatinas.",
    },
  },
  "Lando Norris": {
    molesto: [
      "Normalmente me echo toda la culpa yo y hago un chiste, pero hoy el coche no frena ni con ancla. Así no hay quien salga en streaming.",
      "Me paso el jueves diciendo que hay reglas limpias entre compañeros y luego en pista parece el Salvaje Oeste.",
    ],
    motivado: ["Me siento rápido, fino y hasta con ganas de salir en Drive to Survive sin cara de funeral. Hoy volamos."],
    peticion: ["Dame dos vueltas limpias para meter en temperatura las gomas delanteras y no me metas presión por radio en la salida."],
    euforia: ["¡SÍ! ¡Y sin perder la posición en la primera vuelta! Que alguien lo grabe antes de que me despierte."],
    balance: ["Otra salida regulera y puntos tirados al cubo. Voy a encerrarme en el motorhome a darme cabezazos contra la pared."],
    pique: ["{piloto} es rapidísimo hasta que se le apaga la luz en la frenada y me usa de guardarraíl."],
    tanteo: ["En {equipo} estoy muy cómodo, ¿eh? Lo digo alto por si hay micros escondidos… pero sigue hablando, que soy todo oídos."],
    r: {
      piloto_apoyar: "Gracias, jefe. Ya me estaba dando yo bastante caña frente al espejo.",
      piloto_exigir: "Tienes razón. Menos bromas y más clavar el vértice.",
      piloto_calmar: "Vale, vale, respiro. Otra vez parezco un meme por radio, qué desastre.",
      rival_tantear: "Uf, qué tentación… pero hablemos bajito que aquí hay cámaras hasta en las macetas.",
      rival_provocar: "Claro, campeón. Cuando te pase por fuera te saludo con la mano.",
    },
  },
  "Oscar Piastri": {
    molesto: [
      "No voy a montar un drama por la radio, porque no es mi estilo. Pero este fin de semana hemos dejado mucho ritmo en el garaje.",
      "Si vamos a aplicar reglas internas en pista, que valgan para los dos lados del box. Solo pido eso.",
    ],
    motivado: ["Todo en orden. El coche va fino, la cabeza fría y cero ruido. Mal día para el que salga delante."],
    peticion: ["Dejadme gestionar la degradación en silencio y avisadme solo cuando toque apretar para el undercut."],
    euforia: ["Buen domingo. Muy buen domingo. Voy a celebrarlo tomándome un té tranquilo antes de volver al hotel."],
    balance: ["No fue nuestro fin de semana. Sin excusas: analizo mis sectores y nos vemos en el siguiente."],
    pique: ["{piloto} cruzó la línea y lo sabe perfectamente. No hace falta gritar por radio; en pista ajustamos cuentas."],
    tanteo: ["No me cierro a nada. En {equipo} estoy bien, pero siempre escucho una oferta inteligente."],
    r: {
      piloto_apoyar: "Gracias. Se agradece la claridad sin rodeos.",
      piloto_exigir: "Entendido. Me pongo a ello ahora mismo.",
      piloto_calmar: "Estoy tranquilo. A veces hasta demasiado.",
      rival_tantear: "Interesante. Mándaselo a mi representante y lo vemos sin prisas.",
      rival_provocar: "Anotado. Nos vemos en la frenada de la curva tres.",
    },
  },
  "Liam Lawson": {
    molesto: [
      "Me han subido y bajado de asiento más veces que un ascensor averiado. Dime qué quieres de mí hoy y deja de mirar al filial.",
      "Estoy harto de leer que tengo el asiento en el aire cada martes. Dame un coche estable y se callan todos.",
    ],
    motivado: ["Cuando no tienes nada que perder y todo por demostrar, frenas diez metros más tarde que el resto. Hoy toca."],
    peticion: ["Déjame arriesgar en el primer intento de clasi aunque roce el muro. Conservar aquí no da puntos."],
    euforia: ["¡Para todos los tertulianos que me daban por jubilado en abril! ¡Toma resultado!"],
    balance: ["Carrera fea y sin ritmo, pero al menos traje el chasis entero. Algo es algo."],
    pique: ["{piloto} me enseñó el dedo al pasar y luego lloró por radio. En pista no hago amigos, hago hueco."],
    tanteo: ["Solo busco un equipo que no me tenga con el contrato semanal. ¿Vosotros apostáis en serio o solo miráis?"],
    r: {
      piloto_apoyar: "Gracias, jefe. No estoy acostumbrado a este respaldo y vale oro.",
      piloto_exigir: "¡Así me gusta! Presión de la buena, vamos.",
      piloto_calmar: "Vale, bajo un punto el cuchillo. Solo un punto.",
      rival_tantear: "Me interesa mucho. Hablemos cuando se apaguen los focos.",
      rival_provocar: "Mucho pico y poca frenada. Nos vemos en la salida.",
    },
  },
  "Arvid Lindblad": {
    molesto: [
      "Ya sé que soy el benjamín de la parrilla, pero la telemetría no entiende de edad y el tren trasero no aguanta.",
      "No me tratéis entre algodones cuando fallo ni me vendáis como el nuevo mesías cuando sale una vuelta buena.",
    ],
    motivado: ["¡Siento que el coche flota sobre los pianos! Cada vuelta encuentro dos metros más donde frenar."],
    peticion: ["¿Me dejáis hacer una tanda extra con el mapa de clasificación? Quiero pillarle el punto a la aerodinámica activa."],
    euforia: ["¡No me lo creo! ¡Hace dos años veía esto en la tele antes del colegio y míranos ahora!"],
    balance: ["Pagué la novatada en la gestión de batería, lo admito. Pero a la próxima ya no me pillan."],
    pique: ["{piloto} me intentó intimidar por veteranía. Buena jugada, pero no pienso apartarme ni un centímetro."],
    tanteo: ["Todavía estoy flipando con estar aquí, pero si un equipo serio pregunta por mí, claro que escucho."],
    r: {
      piloto_apoyar: "¡Gracias! Me hace sentir parte del equipo de verdad.",
      piloto_exigir: "Entendido. Apretamos al máximo desde la vuelta uno.",
      piloto_calmar: "Ok, respiro. Paso a paso, sin quemar etapas.",
      rival_tantear: "¿En serio? ¡Guau! Lo hablamos con calma fuera de cámaras.",
      rival_provocar: "Muy elegante. A ver si dices lo mismo cuando te haga el exterior.",
    },
  },
  "Pierre Gasly": {
    molesto: [
      "Llevo meses poniendo buena cara frente a los micros para proteger al equipo, pero la paciencia también se desgasta.",
      "Si tenemos un plan técnico real, quiero verlo en papel; si estamos dando palos de ciego, prefiero saberlo ya.",
    ],
    motivado: ["El coche tiene un agarre delicioso en curva rápida. Hoy salgo a morder desde la Q1."],
    peticion: ["Necesito estabilidad atrás en las frenadas fuertes; si el eje trasero baila, pierdo toda la confianza."],
    euforia: ["¡Qué domingo más bonito! Después de tanto remar contra corriente, esto sabe a gloria."],
    balance: ["Hoy no daba para más. Lo exprimimos hasta el último vatio, aunque no se viera en la tabla."],
    pique: ["{piloto} se pasó tres pueblos defendiendo la posición. Que no se sorprenda cuando le devuelva el recado."],
    tanteo: ["En {equipo} me valoran, pero tengo ambición de podios regulares. Dime qué proyecto tenéis."],
    r: {
      piloto_apoyar: "Merci. Saber que el jefe me cubre cambia mucho el fin de semana.",
      piloto_exigir: "D'accord. Sin quejas, vamos a por esa vuelta.",
      piloto_calmar: "Oui, tranquilo. Cabeza fría y pie a fondo.",
      rival_tantear: "Podría encajar muy bien. Hablemos con discreción.",
      rival_provocar: "Muy bien. El domingo hablamos donde importa, sin micrófonos.",
    },
  },
  "Franco Colapinto": {
    molesto: [
      "Che, jefe, no quiero sonar malagradecido, pero nos estamos comiendo todos los palos y el coche no tracciona ni en bajada.",
      "Me piden que sonría en veinte entrevistas mientras rompemos fondo plano en cada piano. Así está bravo, eh.",
    ],
    motivado: ["¡Estoy re manija, jefe! Dame pista libre y te clavo una vuelta que salen chispas hasta en las rectas."],
    peticion: ["¿Me prestás al ingeniero de datos diez minutos para pulir la salida de curva lenta? Ahí está el queso."],
    euforia: ["¡VAMOS CARAJO! ¡Qué locura hermosa! ¡Hoy no me baja nadie del podio ni con grúa!"],
    balance: ["Hoy no salió una, che, pero me voy con la frente alta y mil ganas de revancha el domingo que viene."],
    pique: ["{piloto} me cerró la puerta con llave y candado. Todo bien, pero en la próxima me la cobro con intereses."],
    tanteo: ["En {equipo} me tratan de diez, pero si hay un proyecto serio para pelear arriba, nos sentamos a tomar unos mates."],
    r: {
      piloto_apoyar: "¡Gracias, jefe! Me das una polenta terrible para salir a pista.",
      piloto_exigir: "Dale, tenés razón. Me pongo las pilas y no te fallo.",
      piloto_calmar: "Tenés razón, respiro hondo y bajamos un cambio. Todo bajo control.",
      rival_tantear: "Mirá vos… me gusta la idea, che. Lo charlamos lejos de las cámaras.",
      rival_provocar: "¿Ah sí? Guardate el chiste para cuando me veas por el espejo.",
    },
  },
  "Esteban Ocon": {
    molesto: [
      "He analizado los últimos tres fines de semana y el problema no está en mi pedal del freno. Mirad el muro antes de señalarme.",
      "Me caen sanciones de cinco segundos hasta por respirar en el pit lane, y encima el coche no corre en recta.",
    ],
    motivado: ["Todo está medido: batería, gomas y ventanas de undercut. Hoy no fallamos."],
    peticion: ["Quiero tener voz en la ventana de parada; prefiero adelantar el pit y rodar en aire limpio."],
    euforia: ["Nadie apostaba un euro por nosotros esta mañana y mira dónde estamos. Así se responde."],
    balance: ["Se escapó por dos décimas en la salida de boxes. Lo reviso al detalle esta noche y a otra cosa."],
    pique: ["{piloto} y yo tenemos historial, y si vuelve a meterme el coche así, me va a dar igual la sanción."],
    tanteo: ["No firmo por promesas ni sonrisas. Enséñame el organigrama técnico y hablamos de contrato."],
    r: {
      piloto_apoyar: "Gracias. Se agradece que el equipo escuche los datos.",
      piloto_exigir: "Entendido. Lo paso a ritmo en pista.",
      piloto_calmar: "Tienes razón. Cero distracciones y a ejecutar.",
      rival_tantear: "Interesante. Ponemos las cifras sobre la mesa y lo hablamos.",
      rival_provocar: "Lo anoto. Mis respuestas siempre van con el casco puesto.",
    },
  },
  "Oliver Bearman": {
    molesto: [
      "Seré de los nuevos, pero no me chupo el dedo: sé cuándo me dais largas desde el muro. Habladme claro.",
      "Si el coche rompe, mala suerte; pero si nos liamos solos en las paradas, eso sí que quema.",
    ],
    motivado: ["¡Dame pista seca y alerón descargado! Hoy me siento capaz de adelantar hasta en el túnel."],
    peticion: ["Déjame atacar a fondo las primeras cinco vueltas; si se gastan las gomas, ya las gestiono luego."],
    euforia: ["¡Brutal, jefe! ¡Esto es mil veces mejor que verlo desde el muro de reserva!"],
    balance: ["Me pasé de frenada en la última chicane por ansias. Ya me estoy riendo yo solo de la tontería."],
    pique: ["{piloto} me pegó un susto bonito en la recta. Se lo devuelvo en la siguiente, con mucha educación."],
    tanteo: ["Estoy bien en {equipo}, pero si hay asiento libre y coche rápido, no le tengo miedo a ningún reto."],
    r: {
      piloto_apoyar: "Cheers, jefe. Eso me da alas para la clasificación.",
      piloto_exigir: "Right. Sin excusas, salgo a por la vuelta.",
      piloto_calmar: "Ok, ok, bajo revoluciones. Todo controlado.",
      rival_tantear: "Vaya, no me esperaba esa llamada. Sigue contando.",
      rival_provocar: "Cuando quieras, sin cámaras y a una vuelta.",
    },
  },
  "Nico Hülkenberg": {
    molesto: [
      "Llevo más grandes premios a la espalda que muchos ingenieros del box y sé cuándo un coche no da para puntos. Hoy toca sufrir.",
      "Si me volvéis a dejar diez vueltas fuera con las gomas en los alambres, me bajo a empujar.",
    ],
    motivado: ["Coche equilibrado, veteranía al volante y cero tonterías. Hoy pescamos puntos gordos."],
    peticion: ["Solo pido estrategia sensata y no regalar posiciones en boxes; de la vuelta rápida en Q2 me encargo yo."],
    euforia: ["¡Por fin! Tantos años peleando en la zona media y qué bien sienta cuando el champán toca de cerca."],
    balance: ["Otro domingo picando piedra para nada. Ducha fría, cena tranquila y a pensar en el siguiente."],
    pique: ["{piloto} tuvo suerte de que yo ya sea un veterano zen, porque hace diez años acabamos los dos en la grava."],
    tanteo: ["He visto proyectos prometer el oro y cerrar a los dos años. Convénceme de que el vuestro es de verdad."],
    r: {
      piloto_apoyar: "Gracias. A mi edad ya no necesito discursos, pero esto se agradece.",
      piloto_exigir: "Entendido. Sin dramas.",
      piloto_calmar: "Tranquilo estoy desde 2010, jefe.",
      rival_tantear: "Mmm. Mándame algo concreto y lo miro con calma.",
      rival_provocar: "Qué majo. Nos vemos en la primera chicane.",
    },
  },
  "Gabriel Bortoleto": {
    molesto: [
      "Eu não sou de reclamar por radio, jefe, pero llevamos demasiadas carreras perdiendo en el pit wall.",
      "Me prometisteis pasos adelante con la evolución y el coche sigue igual de nervioso. Dime cuándo llega el cambio.",
    ],
    motivado: ["¡Tengo una confianza increíble en las curvas rápidas! Suelta el freno y verás qué tiempazo."],
    peticion: ["Quiero más carga delante aunque el culo se mueva un poco; sé domarlo y ganamos en el segundo sector."],
    euforia: ["¡Olha só o que fizemos! ¡Qué locura, jefe! ¡Esto va directo para todo Brasil!"],
    balance: ["Faltó ritmo en tanda larga y nos pasaron fácil. Pero estoy absorbiendo todo como una esponja."],
    pique: ["{piloto} intentó pasarme por encima pensando que iba a levantar. Le salió el tiro por la culata."],
    tanteo: ["Estoy agradecido a {equipo}, pero quiero ganar carreras, no solo aprender. Cuéntame vuestro plan."],
    r: {
      piloto_apoyar: "Obrigado, jefe. Con ese respaldo voy sin miedo.",
      piloto_exigir: "Beleza. Voy a exprimir cada milímetro.",
      piloto_calmar: "Tá bom. Respiro y a por el siguiente intento.",
      rival_tantear: "Interesante… cuéntame más cuando no haya fotógrafos.",
      rival_provocar: "¿En serio? En pista vemos quién frena más tarde.",
    },
  },
  "Carlos Sainz": {
    molesto: [
      "Llevo media carrera cantando la estrategia por radio mientras en el muro me decís que sigamos con el plan B. Dejad de inventar, por favor.",
      "Soy el tipo más tranquilo del paddock, pero si perdemos puntos por descoordinación, me vais a oír sin filtros.",
    ],
    motivado: ["Operador suave activado. El coche va dulce, tengo la cabeza en sitio y huelo a podio."],
    peticion: ["Quiero una reunión técnica de veinte minutos antes de los libres y que escuchéis mi lectura del graining."],
    euforia: ["Smooth operator! Esto no es suerte: es trabajo de chinos desde el jueves y una estrategia clavada."],
    balance: ["Se escaparon puntos tontos por un detalle de ventana de parada. Lo arreglamos hoy en el debriefing."],
    pique: ["{piloto} jugó muy sucio en la defensa. Yo corro limpio, pero también sé cerrar la puerta si se pone tonto."],
    tanteo: ["Tengo asiento en {equipo}, sí, pero siempre escucho a quien tenga un proyecto serio y sin líos internos."],
    r: {
      piloto_apoyar: "Gracias, jefe. Cuando estamos alineados, somos imparables.",
      piloto_exigir: "Mensaje recibido. Y además lo hago pensando con cabeza.",
      piloto_calmar: "Tranquilo, tranquilo. Ya sabes que no pierdo los papeles.",
      rival_tantear: "Me interesa escucharlo con detalles técnicos encima de la mesa.",
      rival_provocar: "No hace falta calentar el micro. Nos vemos en la pista.",
    },
  },
  "Alexander Albon": {
    molesto: [
      "Siempre pongo buena cara para las redes sociales, jefe, pero el coche hoy parece un pato mareado en curva rápida.",
      "Me dejo la vida sacando décimas de donde no hay; ayudadme un poco con el balance o me quedo sin espalda.",
    ],
    motivado: ["¡Qué ambiente brutal hay en el box! Con este agarre me atrevo hasta con un adelantamiento por fuera en la chicane."],
    peticion: ["Sacadme a clasificar en hueco limpio, aunque sea el primero del pit lane. Con tráfico tiro la vuelta."],
    euforia: ["¡Increíble! ¡Y luego dicen que no se puede pelear arriba con inteligencia! ¡Qué equipazo!"],
    balance: ["No salió, pero bueno: al menos mis gatos en casa me siguen queriendo igual. A por la siguiente."],
    pique: ["{piloto} me apretó con cero modales en la recta. Se lo devolveré con mi mejor sonrisa en el adelantamiento."],
    tanteo: ["En {equipo} estoy encantado, pero un buen café y una charla sobre el futuro nunca se rechazan."],
    r: {
      piloto_apoyar: "¡Gracias! Me subes el ánimo al instante.",
      piloto_exigir: "Recibido. Toca sacar la magia del sábado.",
      piloto_calmar: "Todo bien, respiro y sonriendo seguimos.",
      rival_tantear: "Vaya, eso sí que es interesante. Cuéntame sin prisa.",
      rival_provocar: "Todo bien, amigo. Nos vemos en la frenada.",
    },
  },
  "Fernando Alonso": {
    molesto: [
      "Veinte años escuchando que «el año que viene llega la buena» y aquí seguimos con un coche de GP2 en las rectas.",
      "Si alguien en la fábrica duda de si queda velocidad aquí, que se suba al simulador conmigo y miramos los tiempos.",
    ],
    motivado: ["Hoy funciona El Plan y hasta el café del motorhome sabe mejor. Ojo con nosotros este domingo, que huelo la 33."],
    peticion: ["No me toquéis el mapa motor sin avisarme y ponedme en pista lejos de los trenes de DRS. Del resto me encargo yo."],
    euforia: ["¿Veis? ¡Magia de la vieja escuela! Que alguien traiga las sillas de camping para celebrar esto al sol."],
    balance: ["He sobrevivido a motores peores y muros más despistados. Lo analizamos con calma y a seguir mordiendo."],
    pique: ["{piloto} acaba de descubrir cómo se defiende por el exterior. Yo ya patenté esa trazada cuando él iba en triciclo."],
    tanteo: ["He firmado contratos en la mitad del pit lane. Si tenéis un coche rápido de verdad y cero tonterías, habla."],
    r: {
      piloto_apoyar: "Así se trabaja, jefe. Con oficio y sin vender humo.",
      piloto_exigir: "Después de veinte años aquí, la exigencia me la pongo yo solo.",
      piloto_calmar: "Estoy más tranquilo que un martes en Oviedo, no te preocupes.",
      rival_tantear: "Suena bien, pero a mí me convences con datos del túnel, no con café.",
      rival_provocar: "Qué gracioso el chaval. Te doy una clase gratis en la primera curva.",
    },
  },
  "Lance Stroll": {
    molesto: [
      "El coche no entra en el vértice ni pidiéndolo por favor. ¿Cómo quieres que gane décimas si me paso la vuelta corrigiendo?",
      "Sé que en internet me dan palos cada domingo, pero hoy la culpa no es mía: este equilibrio es imposible.",
    ],
    motivado: ["Hoy me siento fino y en lluvia o caos suelo pescar grande. Si hay lío, estoy listo."],
    peticion: ["Dadme más tracción atrás a la salida de curva lenta y os prometo no mirar ni un retrovisor."],
    euforia: ["Hoy el coche, la salida y la estrategia han salido de libro. ¡Así da gusto callar bocas!"],
    balance: ["El coche se fue de morro todo el stint y yo tampoco estuve fino. Toca agachar la cabeza y mejorar."],
    pique: ["{piloto} tuvo toda la suerte del mundo con el safety car. En igualdad de condiciones le paso por encima."],
    tanteo: ["En {equipo} estoy en casa, pero si alguien viene con un proyecto serio y respeto, lo escucho."],
    r: {
      piloto_apoyar: "Gracias. De verdad que hacía falta oírlo.",
      piloto_exigir: "Entendido. Toca apretar los dientes.",
      piloto_calmar: "Estoy tranquilo. A lo mío y sin leer redes.",
      rival_tantear: "Podría ser. Lo vemos con calma fuera del paddock.",
      rival_provocar: "Ya veremos quién ríe cuando baje la bandera a cuadros.",
    },
  },
  "Sergio Pérez": {
    molesto: [
      "Siempre me toca hacer de ministro de defensa para salvarle los muebles al equipo, pero cuando pido cambios me dais largas.",
      "Me tienen el coche hecho un flan atrás y encima la prensa me jubila cada tres carreras. Ya estuvo bueno, jefe.",
    ],
    motivado: ["¡Híjole, qué buen balance trae el coche hoy! Con estas gomas aguanto cuarenta vueltas defendiendo como muro."],
    peticion: ["Déjame estirar el primer stint a mi ritmo: cuidar neumáticos es lo mío y ahí remontamos media parrilla."],
    euforia: ["¡Ándale, qué carrerón! ¡Para que vean que el viejo lobo todavía muerde cuando el coche acompaña!"],
    balance: ["Hoy no se dio, jefe, pero ni me rajo ni bajo los brazos. A trabajar el doble para la próxima."],
    pique: ["{piloto} quiso pasar donde no cabía ni una bicicleta. Ya le tocará comerse mi alerón trasero diez vueltas."],
    tanteo: ["Estoy a gusto en {equipo}, mi amigo, pero sé perfectamente lo que aporto en puntos y patrocinio. Platica."],
    r: {
      piloto_apoyar: "Gracias, jefe. Eso vale muchísimo más que cualquier titular.",
      piloto_exigir: "Va, sin problema. Hoy salgo con el cuchillo puesto.",
      piloto_calmar: "Tranquilo estoy, mi amigo. Aquí seguimos al pie del cañón.",
      rival_tantear: "Suena muy bien, amigo. Lo platicamos sin prisas ni cámaras.",
      rival_provocar: "Híjole, qué bravo saliste. En la pista nos medimos el domingo.",
    },
  },
  "Valtteri Bottas": {
    molesto: [
      "No gasto saliva en tonterías, pero cuando hablo es porque el coche es un desastre. Y hoy lo es.",
      "He visto demasiadas paradas de diez segundos en mi vida para repetir otra aquí. Arreglad las pistolas.",
    ],
    motivado: ["Dos cafés cargados, cero estrés y el coche estable. Hoy hago vuelta rápida y me voy a rodar en bici."],
    peticion: ["Mandadme a una tanda larga limpia sin mensajes inútiles por radio. Luego os doy el informe perfecto."],
    euforia: ["Eso ha estado… muy bien. En Finlandia esto cuenta como fiesta nacional."],
    balance: ["Domingo duro. Sauna, café y a otra cosa la semana que viene."],
    pique: ["{piloto} me cerró sin mirar. No grito por radio, pero tengo buena memoria en la frenada."],
    tanteo: ["En {equipo} estoy cómodo, pero aprendí hace años a no casarme con nadie en Fórmula 1. Habla."],
    r: {
      piloto_apoyar: "Gracias. Se agradece la confianza.",
      piloto_exigir: "Entendido. Cero dramas, voy a por ello.",
      piloto_calmar: "Estoy más calmado que un lago congelado en enero.",
      rival_tantear: "Mmm. Mándame los términos por correo y lo miro después de entrenar.",
      rival_provocar: "Vale. Nos vemos en la pista.",
    },
  },
};
