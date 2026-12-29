// Textos de las decisiones del paddock (src/sim/decisiones.ts), por claveTexto: lo que contestas, lo que te recuerdan
// en un gran premio posterior y la voz con la que te replican. Solo datos.
//
// Huecos: los de siempre ({piloto}, {companero}, {rival}, {circuito}...). Reglas: nada de nombres de equipo fijos; la
// respuesta dice lo que vas a hacer, para que se entienda la decisión sin mirar la pastilla.
import type { Caracter } from "../sim/caracter";
import type { FamiliaDecision } from "../sim/decisiones";

/** Cada decisión: sus dos maneras de decirla, el recuerdo (en boca de tu piloto o de la prensa) y la réplica de la que hereda la voz del que escucha. */
interface TextoDecision { t: [string, string]; rec: string; voz: string }
const d = (a: string, b: string, rec: string, voz: string): TextoDecision => ({ t: [a, b], rec, voz });
const AP = "piloto_apoyar", EX = "piloto_exigir", CA = "piloto_calmar";
const TI = "per_titular", TE = "per_templado", SI = "per_sin_comentarios";

export const DECISIONES: Record<string, TextoDecision> = {
  // ---------------------------------------------------------------- tu piloto
  dec_protesta_publica: d("«Lo voy a decir delante de las cámaras: eso no se le hace a {piloto}.»", "«Salgo ahora mismo a denunciarlo ante la prensa. Que se enteren todos.»", "En {donde} diste la cara por mí ante las cámaras.", AP),
  dec_protesta_privado: d("«Hablo con su equipo a puerta cerrada y lo zanjamos.»", "«Sin ruido. Llamo a su jefe y que no se repita.»", "En {donde} lo arreglaste a puerta cerrada.", CA),
  dec_protesta_verdad: d("«He visto la repetición. Tú también pudiste evitarlo.»", "«Los dos os metisteis en ese lío. Mira tu parte.»", "En {donde} me dijiste que yo también tuve mi parte de culpa.", EX),
  dec_comp_razon: d("«Tienes razón tú. Se lo voy a decir a {companero}.»", "«Esto es cosa de {companero}, y se lo voy a dejar claro.»", "En {donde} te pusiste de mi lado contra {companero}.", AP),
  dec_comp_asumir: d("«La culpa es mía: no dejé claras las reglas. Lo diré fuera.»", "«Esto lo asumo yo. Ni tú ni {companero} vais a cargar con ello.»", "En {donde} cargaste tú con lo nuestro.", CA),
  dec_comp_regla: d("«Se acabó: el próximo que toque al otro se queda sin estrategia propia.»", "«Regla nueva para los dos: entre vosotros, ni un riesgo.»", "En {donde} nos pusiste una regla a {companero} y a mí.", EX),
  dec_duelo_prioridad: d("«Tú primero. En carrera tendrás la prioridad, te doy mi palabra.»", "«Este gran premio la estrategia buena es la tuya. Prometido.»", "En {donde} me prometiste la prioridad.", AP),
  dec_duelo_libres: d("«Libres los dos. Si eres más rápido, demuéstralo en pista.»", "«No voy a elegir yo. Que decida la pista entre {companero} y tú.»", "En {donde} nos dejaste pelear a {companero} y a mí.", EX),
  dec_duelo_equipo: d("«Me da igual quién vaya delante: quiero los puntos de los dos coches.»", "«Aquí se corre para el equipo. {companero} y tú, juntos.»", "En {donde} me dijiste que primero va el equipo.", CA),
  dec_error_asumir: d("«No te dimos lo que necesitabas. Y así lo voy a contar fuera.»", "«Esta la pago yo ante la prensa. Tú, a lo tuyo.»", "En {donde} diste la cara por mi mala sesión.", AP),
  dec_error_verdad: d("«Los datos dicen que perdiste tú el tiempo. Vamos a repasarlo curva a curva.»", "«No fue el coche. Siéntate con los ingenieros y lo miramos vuelta a vuelta.»", "En {donde} me enseñaste los datos sin adornos.", EX),
  dec_error_calma: d("«Un mal día lo tiene cualquiera. Olvídalo y descansa.»", "«Ya está. No le des más vueltas, que la próxima empieza de cero.»", "En {donde} me dijiste que pasara página.", CA),
  dec_racha_mejora: d("«Hay piezas nuevas en camino. En tres carreras tendrás otro coche, te lo prometo.»", "«La fábrica trabaja para ti. Antes de tres carreras lo vas a notar. Mi palabra.»", "En {donde} me prometiste un coche mejor.", AP),
  dec_racha_reto: d("«De las rachas se sale apretando. Quiero verte pelear cada puesto.»", "«Nadie te va a regalar nada. Rompe tú la racha.»", "En {donde} me pediste que rompiera yo la racha.", EX),
  dec_racha_calma: d("«Quítate el peso de encima. Ya llegará.»", "«Olvida la tabla. Carrera a carrera.»", "En {donde} me dijiste que me olvidara de la tabla.", CA),
  dec_coche_asumir: d("«Te hemos fallado nosotros, y voy a decirlo en público.»", "«Hoy el equipo no ha estado a tu altura. Lo asumo yo.»", "En {donde} reconociste que me habíais fallado.", AP),
  dec_coche_garaje: d("«Los mecánicos se dejan la piel. No voy a señalar a nadie.»", "«Ganamos juntos y fallamos juntos: el garaje no se toca.»", "En {donde} defendiste a los mecánicos antes que a mí.", EX),
  dec_coche_fiabilidad: d("«Primero, acabar: iremos con el coche más protegido.»", "«Bajamos el ritmo del coche hasta estar seguros de que aguanta.»", "En {donde} me dijiste que lo primero era acabar.", CA),
  dec_exito_publico: d("«Esto es tuyo, y voy a decirlo delante de todos.»", "«Hoy el mérito es de {piloto}. Que lo oiga todo el paddock.»", "En {donde} me pusiste por las nubes.", AP),
  dec_exito_reparto: d("«Gran trabajo. Ahora da las gracias al garaje y a {companero}.»", "«Esto es de todos: de ti, de {companero} y de cada mecánico.»", "En {donde} me recordaste que esto es de todos.", CA),
  dec_exito_liston: d("«No me conformo. La próxima, otra vez arriba, y lo prometo.»", "«Esto ya es lo mínimo. En la próxima lo repetimos, mi palabra.»", "En {donde} dijiste que eso era lo mínimo.", EX),
  dec_contrato_ya: d("«El año que viene sigues aquí. Cuenta con ello.»", "«No quiero a otro en ese coche. Renuevas.»", "En {donde} me aseguraste que seguiría aquí.", AP),
  dec_contrato_resultados: d("«Depende de ti. Dame resultados y hablamos.»", "«El contrato se gana en pista. Te quedan carreras para convencerme.»", "En {donde} me dijiste que me ganara el contrato en pista.", EX),
  dec_contrato_verdad: d("«Aún no lo sé, y prefiero decírtelo a la cara.»", "«No te voy a engañar: todavía no hay una decisión.»", "En {donde} me dijiste que aún no sabías qué hacer conmigo.", CA),
  dec_prom_ratificar: d("«Lo dije y lo repito: lo vamos a cumplir.»", "«Mi palabra sigue en pie. Si fallo, me lo echas en cara.»", "En {donde} me repetiste tu promesa.", AP),
  dec_prom_rebajar: d("«Me precipité. No te lo puedo asegurar.»", "«Olvida lo que dije: no estamos para prometer eso.»", "En {donde} te echaste atrás con lo prometido.", CA),
  dec_prom_reto: d("«Yo pongo mi parte. El resto depende de ti.»", "«La promesa se cumple entre los dos: aprieta.»", "En {donde} me dijiste que cumplirlo también dependía de mí.", EX),
  dec_rota_perdon: d("«Te fallé. Lo siento, y lo diré donde haga falta.»", "«No tengo excusa: no cumplí.»", "En {donde} me pediste perdón.", AP),
  dec_rota_compensar: d("«Te lo compenso: en la próxima carrera tienes la prioridad.»", "«Te debo una y la pago ya: la estrategia buena será la tuya.»", "En {donde} me dijiste que me lo ibas a compensar.", AP),
  dec_rota_verdad: d("«Lo intenté y no salió. Las carreras son así.»", "«No dependía solo de mí, y lo sabes.»", "En {donde} me dijiste que las carreras son así.", EX),
  dec_casa_prioridad: d("«En tu casa mandas tú: tendrás la prioridad. Prometido.»", "«Este fin de semana corremos para ti.»", "En {donde} me dijiste que en mi casa mandaba yo.", AP),
  dec_casa_calma: d("«Nada de actos ni compromisos. Te quito de encima a todo el mundo.»", "«Es una carrera más. Te cancelo la agenda y a dormir.»", "En {donde} me quitaste a todo el mundo de encima.", CA),
  dec_casa_fiesta: d("«Vamos a llenar la grada: firmas, fotos y todo lo que pidan.»", "«Es tu casa. Quiero verte con la afición toda la semana.»", "En {donde} me llenaste la semana de actos.", EX),
  dec_pique_encender: d("«Ni un paso atrás con {rival}. Yo te cubro.»", "«Que se aparte {rival}. Tú sigue apretando.»", "En {donde} me dijiste que no me apartara de {rival}.", AP),
  dec_pique_enfriar: d("«Déjalo ya. {rival} no vale un abandono.»", "«Con {rival}, cabeza: prefiero tus puntos a tu orgullo.»", "En {donde} me pediste que dejara en paz a {rival}.", EX),
  dec_pique_jefe: d("«Hablo yo con el jefe de {rival} y lo cerramos.»", "«Déjamelo a mí: esto se arregla entre jefes.»", "En {donde} ibas a hablar tú con el jefe de {rival}.", CA),
  dec_irse_prioridad: d("«Quédate. A partir de ya, el equipo corre para ti.»", "«No quiero perderte. En la próxima tienes la prioridad, prometido.»", "En {donde} me dijiste que el equipo correría para mí.", AP),
  dec_irse_contrato: d("«Tienes un contrato y lo vas a cumplir.»", "«De aquí no se va nadie antes de tiempo. A trabajar.»", "En {donde} me recordaste mi contrato.", EX),
  dec_irse_aceptar: d("«De acuerdo. Acabamos el año bien y cada uno por su lado.»", "«Si es lo que quieres, no te voy a retener.»", "En {donde} quedamos en separarnos a final de año.", CA),
  // ---------------------------------------------------------------- la prensa
  prn_culpa_piloto: d("«{piloto} tiene que dar más. Así no nos vale.»", "«Pregúntenle a él. El coche estaba para otra cosa.»", "En {donde} señalaste a {piloto} ante la prensa.", TI),
  prn_culpa_coche: d("«Esto es cosa nuestra, no suya. El coche no da más.»", "«{piloto} hizo lo que pudo con lo que le dimos.»", "En {donde} reconociste que el problema era el coche.", TE),
  prn_culpa_yo: d("«El responsable soy yo. La próxima será distinta, lo prometo.»", "«Apúntenme a mí. Y apunten que en la próxima respondemos.»", "En {donde} diste la cara y prometiste reaccionar.", TI),
  prn_exito_piloto: d("«Lo de {piloto} está al alcance de muy pocos.»", "«Hoy la diferencia ha sido {piloto}.»", "En {donde} te deshiciste en elogios a {piloto}.", TI),
  prn_exito_equipo: d("«Es trabajo de toda la fábrica y de los dos pilotos.»", "«Aquí nadie gana solo. Enhorabuena a todos.»", "En {donde} repartiste los elogios.", TE),
  prn_exito_prometer: d("«Y esto es el principio. En la próxima, más. Se lo prometo.»", "«Apunten la fecha: en la próxima volvemos a estar ahí. Palabra.»", "En {donde} prometiste más para la siguiente.", TI),
  prn_comp_lider: d("«{piloto} es el número uno. Ya está dicho.»", "«Cuando haya que elegir, elegiremos a {piloto}.»", "En {donde} nombraste número uno a {piloto}.", TI),
  prn_comp_iguales: d("«Mismo coche y mismas opciones para {piloto} y {companero}.»", "«Aquí no hay número uno, ni lo va a haber.»", "En {donde} dijiste que {piloto} y {companero} eran iguales.", TE),
  prn_comp_casa: d("«Eso se habla dentro. No van a sacar nada más de mí.»", "«Los asuntos de casa se quedan en casa.»", "En {donde} no quisiste hablar de {piloto} y {companero}.", SI),
  prn_pique_fuego: d("«{piloto} no se va a apartar. Que tome nota {rival}.»", "«Si {rival} quiere guerra, aquí estamos.»", "En {donde} echaste leña al duelo con {rival}.", TI),
  prn_pique_respeto: d("«{rival} es un gran piloto. Los dos se pasaron un poco.»", "«Respeto máximo a {rival}. Le pediré calma a {piloto}.»", "En {donde} hablaste con respeto de {rival}.", TE),
  prn_pique_comisarios: d("«Que lo miren los comisarios. Hay imágenes de sobra.»", "«No es cosa mía: alguien debería sancionar a {rival}.»", "En {donde} pediste que los comisarios miraran a {rival}.", SI),
  prn_contrato_si: d("«{piloto} sigue. No hay nada más que hablar.»", "«Contamos con {piloto} para el año que viene.»", "En {donde} confirmaste a {piloto}.", TI),
  prn_contrato_espera: d("«Lo decidiremos con los resultados en la mano.»", "«Queda temporada. {piloto} sabe lo que tiene que hacer.»", "En {donde} dejaste en el aire a {piloto}.", TE),
  prn_contrato_puerta: d("«Hay muchos pilotos que querrían ese asiento.»", "«Estamos mirando el mercado. Es nuestra obligación.»", "En {donde} abriste la puerta a cambiar a {piloto}.", TI),
  prn_prom_mantener: d("«Lo mantengo. Y si no sale, vengan a buscarme.»", "«Palabra por palabra: lo vamos a cumplir.»", "En {donde} mantuviste tu promesa ante la prensa.", TI),
  prn_prom_rebajar: d("«Fui demasiado optimista. Olviden lo que dije.»", "«Hoy no lo prometería. Rectificar es de sabios.»", "En {donde} rectificaste lo que habías prometido.", TE),
  prn_prom_pista: d("«Hablaremos después de la carrera.»", "«Ya lo verán el domingo.»", "En {donde} no quisiste repetir tu promesa.", SI),
  prn_rota_repetir: d("«Lo repito: en la próxima lo tienen.»", "«Llega tarde, pero llega. En la próxima cumplimos.»", "En {donde} volviste a prometer lo que no habías cumplido.", TI),
  prn_rota_perdon: d("«No cumplí. Pido perdón a los pilotos y a la afición.»", "«Me equivoqué al prometerlo. Lo siento.»", "En {donde} pediste perdón a la afición.", TE),
  prn_rota_todos: d("«Fallamos todos, también los pilotos.»", "«Cada uno sabe lo que pudo hacer mejor. {piloto}, también.»", "En {donde} repartiste las culpas.", TI),
  prn_casa_prometer: d("«Esta afición se va a ir contenta. Lo prometo.»", "«En casa de {piloto} no venimos a pasear. Prometido.»", "En {donde} prometiste una alegría a la afición de {piloto}.", TI),
  prn_casa_presion: d("«Es una carrera más. Déjenlo tranquilo, por favor.»", "«Hoy no hay entrevistas con {piloto}. Decisión mía.»", "En {donde} quitaste presión a {piloto}.", SI),
  prn_casa_aficion: d("«{piloto} estará con la afición toda la tarde. Se lo merecen.»", "«Hay sorpresas para la grada. Pásense a vernos.»", "En {donde} sacaste a {piloto} a saludar a su afición.", TE),
  prn_jefe_ataque: d("«Cuando él deje de llorar, hablaremos.»", "«Yo gano carreras; él, titulares.»", "En {donde} atacaste a otro jefe ante la prensa.", TI),
  prn_jefe_paz: d("«Le debo un café. Esto se nos ha ido de las manos.»", "«Lo respeto más de lo que parece. Hablaré con él.»", "En {donde} tendiste la mano al otro jefe.", TE),
  prn_jefe_pista: d("«A mí me interesan mis pilotos. Lo demás, en la pista.»", "«Mis pilotos no corren contra un jefe. Siguiente.»", "En {donde} no quisiste entrar en la guerra de jefes.", SI),
  prn_irse_quiero: d("«Quiero a {piloto} aquí, y voy a hacer lo posible.»", "«Sin {piloto} este equipo es peor. Punto.»", "En {donde} dijiste que querías retener a {piloto}.", TE),
  prn_irse_contrato: d("«{piloto} tiene un contrato y lo va a cumplir.»", "«Aquí se viene a correr, no a poner caras.»", "En {donde} recordaste a todos el contrato de {piloto}.", TI),
  prn_irse_casa: d("«Lo hablaré con él. Con ustedes, no.»", "«Eso es entre {piloto} y yo.»", "En {donde} no quisiste hablar del malestar de {piloto}.", SI),
};

/** Lo que te pide tu piloto cuando algo ha ido mal o está en el aire, detrás de contarte lo que ha pasado. */
export const PREGUNTAS_PILOTO: Partial<Record<FamiliaDecision, string[]>> = {
  protesta: ["¿Vas a decir algo o me lo trago yo?", "¿Qué piensas hacer?", "Quiero saber si estás conmigo en esto."],
  companeros: ["¿De qué lado estás?", "O lo arreglas tú o lo arreglamos nosotros en pista.", "Alguien tiene que poner orden aquí.", "¿Vas a hablar con {companero} o sigo tragando?", "Esto no puede seguir así. ¿Qué vas a hacer?"],
  duelo: ["¿Quién va a tener la estrategia buena?", "¿Eso cambia algo para la carrera?", "Dime cómo vamos a correr {companero} y yo."],
  error: ["Dime qué has visto tú.", "¿Qué vas a contar ahí fuera?", "Sé sincero conmigo: ¿he sido yo?"],
  racha: ["¿Cuándo va a cambiar esto?", "¿Qué vamos a hacer distinto?"],
  coche: ["¿Quién responde de esto?", "Yo hice mi parte. ¿Y ahora qué?", "¿Cómo sé que no va a volver a pasar?"],
  contrato: ["¿Cuentas conmigo?", "Necesito saber dónde voy a estar el año que viene.", "Mi representante no para de llamar. ¿Qué le digo?", "No quiero enterarme por la prensa: ¿sigo o no?", "¿Has pensado ya en el año que viene?"],
  promesa: ["¿Sigue en pie?", "¿Puedo contar con ello?"],
  promesa_rota: ["¿Qué vale tu palabra?", "¿Qué me dices ahora?"],
  casa: ["¿Cómo quieres que llevemos esta semana?", "Todo el mundo quiere algo de mí. ¿Qué hacemos?"],
  pique: ["¿Le paro los pies o lo dejo pasar?", "¿Hasta dónde me dejas llegar?", "La próxima vez, ¿me aparto o no?", "¿Me vas a cubrir si vuelve a pasar?"],
  irse: ["Dame una razón para quedarme.", "Prefiero decírtelo yo antes de que lo leas."],
};

/** Cómo recibe tu piloto algo que no quería oír, según su carácter (dos o tres puntos o más de moral perdidos). */
export const REACCION_MAL: Record<Caracter, string[]> = {
  volcanico: ["¡Increíble! ¿Y tú eres el que me tiene que defender?", "Muy bien. Ya veo lo que hay. No esperes que me calle."],
  quejica: ["Claro, como siempre: la culpa, para mí.", "Sabía que ibas a decir eso. Lo sabía."],
  socarron: ["Vaya, qué detalle. Me lo apunto para el libro.", "Con amigos así, ¿quién necesita rivales?"],
  cerebral: ["No estoy de acuerdo, y puedo demostrártelo con datos.", "Es un error. Lo vas a ver tú mismo."],
  novato: ["Ah. Vale. Pensaba que… nada, déjalo.", "Entendido. Intentaré que no se me note."],
  autocritico: ["Ya me lo había dicho yo antes. Pero duele igual.", "Supongo que tienes razón. Como siempre que voy mal."],
  calmado: ["Prefería otra respuesta. La acepto, pero no la comparto.", "De acuerdo. Lo recordaré."],
};
