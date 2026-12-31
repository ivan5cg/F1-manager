# Pendientes

Lista viva de lo que queda por hacer. Lo que no aparece aquí está hecho (o es una decisión tomada).
Cuando algo se termine, quítalo de aquí y anótalo en el plan correspondiente.

## Simulación en pista y fin de semana

- [ ] [Plan de realismo en pista](docs/PLAN-REALISMO-EN-PISTA.md): los nueve bloques están hechos. Queda:
      medir en el móvil el coste por paso y la fluidez con el duelo y toda la parrilla; y medir con fines de semana completos
      el error de la ventana de parada tras los libres orientados a preguntas (bloque 9).
- [ ] **Banco de circuitos más estable** (`tests/banco-*.test.ts`): con 2 semillas, cualquier cambio que mueva el azar de una
      carrera (una parada en otro sitio) saca el resultado del margen de ±35 % aunque la media no cambie. Baréin, tras el bloque 5:
      145 de media en las semillas 1-3 y 103 en las 1-6. Más semillas, o referencias de 6 y un margen acorde.
      Hungaroring y Baréin ya van con 6 (28-12-2026, `seeds` en su ficha); faltan los demás.

## 3D · Calidad HD en móvil

- [ ] [Plan HD para el Xiaomi 15T Pro](docs/PLAN-HD-15T-PRO.md). Piloto de Spa y Mónaco terminado, con el rendimiento dado por bueno. Monza y Spielberg, añadidos (25-12-2026): falta medirlos en el teléfono. Para otro circuito con máscara de bosque basta una línea en `src/ui/map3d/hd/circuitos.ts` y revisarlo (por superficie de bosque: Nürburgring y Estambul). También: medir en el móvil lo que tarda en abrirse el 3D (6 s en Spa y 10 en Mónaco el 25-12-2026, antes de guardar la distancia a las defensas) y, si hace falta, seguir acortándolo.

## 3D · Relieve DTM (`PLAN-OVERTURE-DTM.md`, sección 3)

- [ ] **DTM de los circuitos que faltan** (15 hechos, ver el plan):
      - Spa (Valonia, sin WCS), Nürburgring (Renania-Palatinado: desde un PC sí responde, y `dgm1-nurburgring.vrt` ya lee el modelo de 1 m) y Melbourne (ELVIS, 403 del WAF):
        basta con dejar `dtm-<id>.tif` en la caché, con su `.json` al lado. Piden descargas a mano en cada portal.
      - Interlagos: el LIDAR de 2017 está abierto en AWS y sirve. `rejilla_ept` de `scripts/reconstruccion/peraltes.py` lo descarga (clases 2 y 20);
        falta llevarlo a `scripts/dtm.py` y pasar `relieve.py`. Ver `docs/RECONSTRUCCION-INTERLAGOS.md`.

## 3D · Editor de circuitos y piezas de Blender (`PLAN-EDITOR-CIRCUITOS.md`)

Decidido el 15 de diciembre de 2026: se ajusta a mano el circuito procedural actual con un editor y se colocan piezas de Blender en el mapa.
Sustituye al plan de circuitos compilados en GLB (`PLAN-MAPAS-3D.md`), abandonado: ver la sección 1 del plan nuevo.

- [ ] **Fase 2 · Anchos y pit-lane de la simulación**: editar `ancho` (y `boxes.entrada`/`salida`) y recalibrar con `scripts/calibra.ts`.
- [ ] **Fase 3 · Piezas de Blender en el mapa**: colocar piezas del kit desde el editor y piezas nuevas para barreras y vallas (`CONTRATO-RECURSOS.md`).
- Fases 0 y 1 hechas (PRs #233 a #235). La fase 4 la sustituye la reconstrucción sobre ortofoto, abajo.

## 3D · Circuitos reconstruidos sobre ortofoto (`scripts/reconstruccion/GUIA.md`)

Hechos: Monza, Barcelona, Hungaroring, Zandvoort, Spa, Suzuka, Red Bull Ring, Baréin, Silverstone, Austin, Lusail, Interlagos, Estambul, Portimão, Shanghái, Montreal, Miami, Mónaco, Yeda, México, Yas Marina, Melbourne, Bakú, Madrid, Singapur, Las Vegas, Sepang, Imola, Mugello, Fuji y Nürburgring. Con estos están los 31. Se ven con `?tramos=ID`.
- [ ] **Repasar Madrid con la ortofoto de 2026** cuando el IGN la publique, durante 2027: se ha hecho sobre una foto de las obras (`docs/RECONSTRUCCION-MADRID.md`).
- Los 31 están activados para todos (`ACTIVADOS`, en `src/ui/map3d/reconstruidos.ts`) y se apagan en Ajustes → «Circuitos detallados». Iván dio por buena la fluidez en su móvil el 31-12-2026: los siete últimos (Barcelona, Zandvoort, Sepang, Imola, Mugello, Fuji y Nürburgring), Yeda, Lusail, México, Melbourne y Spa con lluvia.
### Qué hace falta de Iván

Los vídeos: una vuelta entera a bordo, de meta a meta y a velocidad normal, grabada a pantalla completa (1080p, horizontal, sin controles ni subtítulos) y adjuntada a la conversación. Si no cabe, en trozos. Se usan para medir y no se suben al repositorio.

**Para terminar el calendario**

| Circuito | Qué falta | Qué se necesita de Iván |
|---|---|---|
| Madrid | Nada para jugarlo. Se puede afinar | La ortofoto de 2026, cuando salga. Se busca sola |

**Para mejorar los hechos, por orden de utilidad**

| Circuito | Qué se necesita de Iván | Para qué |
|---|---|---|
| Portimão | Crear una cuenta en `cdd.dgterritorio.gov.pt`, bajar el modelo de alturas de 0,5 m de la zona del autódromo y adjuntarlo | Relieve y peraltes |

**De los demás no hace falta nada**: Spa, Baréin, Interlagos, Suzuka, Red Bull Ring, Monza, Hungaroring, Austin, Lusail, Shanghái, Montreal y Yas Marina. Lo que les falta es trabajo nuestro o depende de datos que aún no se han publicado.

### Lo que cambia resultados, por orden

De uno en uno y en una PR aparte. Después de cada uno: `pole.ts` con varias semillas, `carrera.ts` y las carreras en 3D.
- [ ] **Líneas de meta**: la real está antes que la del juego en México (unos 200 m), Bakú (165), Miami (130), Melbourne (75) y Mónaco (60). Son medidas del cronómetro del vídeo, aproximadas. Mover una obliga a mover todos los metros del circuito: tramos, pianos, defensas, boxes, garajes, puentes, gradas y nombres de curvas. No hay herramienta; `recentrar.ts` ya recoloca casi todo eso y es el punto de partida. En Yeda falta confirmar cuál es la buena.
- [ ] **Garajes que no están donde los reales (`FILA_GARAJES`)**: Yeda (empiezan unos 200 m antes), México (110), Austin (100, aunque el dibujo visual `pitBoxVisual` ya se ha acercado en parte), Yas Marina (70) y Melbourne (40).
- [ ] **Adelantamientos sin recalibrar tras corregir el circuito**: Melbourne, Shanghái, México y Bakú. Por carrera (18 carreras los dos primeros, 6 los otros): 27, 87, 54 y 62. `calibra.ts` busca el dato del circuito por 2,4: 62, 115, 72 y 91. La calibración del 24-12-2026 (#352) solo cubrió Austin, Sepang, Spa, Spielberg, Portimão y Baréin.

### Por circuito y por tema

- [ ] **Barreras automáticas**: es lo que más trabajo manual da. El LIDAR de 0,5 m no las distingue (probado en Zandvoort).
- [ ] **Relieve de Bakú, Lusail, Shanghái, Singapur y Yas Marina**: sigue saliendo de un satélite que mide edificios. El modelo mundial de `relieve-eje.ts` también los confunde con suelo, así que hace falta LIDAR. Salvo Bakú, son casi llanos; el de Bakú está corregido a mano en parte.
- [ ] **Suzuka**: la grava añadida a la salida de la segunda curva si una foto fechada la confirma.
- [ ] **Boxes en 3D en el móvil**: medir la fluidez en un teléfono de verdad con varias paradas a la vez, y revisar las repeticiones.
- [ ] **Coches encima unos de otros**: en clasificación quedan 16 solapes en los 31 circuitos (semilla 42), casi todos en la maniobra del garaje. En carrera la simulación solapa coches 1 s por gran premio, en adelantamientos; quitarlo obliga a recalibrar los adelantamientos.
- [ ] **Decorado con tramos**: en el juego normal, la pasarela de Yas Marina en 3137 m no cabe y no se dibuja.
- [ ] **Baréin**: peraltes (el modelo de alturas de 1 m del SLRB es de pago), y contrastar el eje con otra fuente entre las curvas 11 y 13.
- [ ] **Lusail**: peraltes (falta un modelo de alturas abierto).
- [ ] **Estambul**: peraltes (falta un modelo de alturas abierto de 1 m), rehacer paddock, gradas y servicios con una foto posterior a la reforma de 2027 (la del catastro turco tampoco responde desde España).
- [ ] **Interlagos**: las obras de 2026, con una foto posterior; y el puente peatonal de 296 m, que pisaría los garajes del juego.
- [ ] **Portimão**: peraltes y relieve. El modelo de alturas de 0,5 m (CC BY 4.0) se baja con cuenta en `cdd.dgterritorio.gov.pt`.
- [ ] **Shanghái**: peraltes (falta un modelo de alturas abierto de 1 m); la tribuna E de 2026, con una foto posterior; y en el juego normal el pabellón del Loto que pisa la grava de la curva 1.
- [ ] **Montreal**: las gradas de la horquilla no están en su sitio en el juego normal: en el real caerían al agua, porque el río del juego está más cerca.
- [ ] **Miami**: la pasarela de 119 m; la meta, que en el vídeo está unos 130 m antes que en el juego (moverla cambia los resultados); y el sitio de las gradas.
- [ ] **Mónaco**:
      - La meta, que en el vídeo está unos 60 m antes que en el juego. Moverla cambia los resultados.
      - Peraltes: el LIDAR de 1 m del IGN no sirve, por los muros y los edificios, y el motor no los admite con `escalones`.
      - Mirar las casas que ha ganado con la regla de edificios de Yeda: van detrás de las defensas, pero solo se han visto algunas zonas.
      - Decorado: la grande de Tabac no cabe junto a boxes; y el agua empieza lejos de la pista, con casas en el muelle. A bordo es lo que más canta de los 31: del túnel a la Rascasse (2000–2300 y 2640 m) hay edificios altos pegados a la valla donde deberían verse el puerto y los yates, y un talud gris liso al otro lado.
- [ ] **Yeda**:
      - Boxes: los garajes empiezan unos 200 m antes que los reales.
      - Decorado: los dos edificios que cruzan la pista (603–637 con 4130–4164 m, y 4380–4418 m), y el pórtico fino de 210 m, que cae en boxes.
      - Con una foto del gran premio montado: las gradas y muros provisionales, el sitio de la grada de 5585–5735 m, que es estimado, y los accesos que se han cerrado con un muro recto (`docs/RECONSTRUCCION-YEDA.md`, «Estimado»).
      - Confirmar la línea de meta: en la foto hay dos, en 6112 y 177 m, y en el juego está en 0 m.
      - Peralte de la curva 13, sin medir: falta un modelo de alturas abierto de 1 m.
- [ ] **México**:
      - La meta, que en el vídeo está unos 200 m antes que en el juego. Moverla cambia los resultados.
      - Decorado: el edificio de boxes empieza unos 110 m antes que el real.
- [ ] **Yas Marina**:
      - Boxes: el carril del juego se une a la pista en 445 m y el real, en 620; los garajes empiezan unos 70 m antes que los reales.
      - Decorado: jardines, puerto y aparcamientos fuera de las defensas; y el pórtico de 3137 m, que no cabe en el circuito normal.
- [ ] **Melbourne**:
      - La meta, que en el vídeo está unos 75 m antes que en el juego. Moverla cambia los resultados.
      - Boxes: los garajes empiezan unos 40 m antes que los reales y acaban unos 165 después (`pitBoxVisual` ajustado parcialmente).
      - Decorado: en el juego normal, las gravas y escapatorias no siguen la forma real.
- [ ] **Bakú**:
      - La meta, que en el vídeo está unos 165 m antes que en el juego. Moverla cambia los resultados.
      - Relieve: LIDAR abierto, si aparece. Fuera de la subida del castillo se ha rehecho a mano.
      - La grada de 4958–5068 m no cabe.
- [ ] **Sepang** (`docs/RECONSTRUCCION-SEPANG.md`): peraltes (falta un modelo de alturas abierto de 1 m); las obras de septiembre de 2026, con una foto posterior; el color de los pianos, que en la foto no parece rojo; y los adelantamientos, 70,6 por carrera para un objetivo de 45.
- [ ] **Imola** (`docs/RECONSTRUCCION-IMOLA.md`): el ancho de la simulación, 13 m frente a los 10,9 reales (cambia los resultados); la entrada y la salida de boxes, antes que las reales; y los bolardos de las chicanes, que el motor no dibuja en los tramos.
- [ ] **Mugello** (`docs/RECONSTRUCCION-MUGELLO.md`): el ancho de la simulación, 13 m frente a los 10,8 reales (cambia los resultados); la entrada a boxes, que cruza el cebreado entre 4860 y 4900 m; y dos señales dentro de la calle de boxes, en 239 m.
- [ ] **Fuji** (`docs/RECONSTRUCCION-FUJI.md`): el carril de boxes, que cruza el muro real en 0–58, 4140–4222 y 4472–4512 m; la salida de boxes, a 0,01 s del límite que admite su test; y los adelantamientos, 56,4 por carrera para un objetivo de 40.
- [ ] **Nürburgring** (`docs/RECONSTRUCCION-NURBURGRING.md`): la entrada y la salida de boxes de la simulación (4475 y 250 m) no coinciden con el dibujo (unos 4364 y 357); dos señales dentro de la calle de boxes, en 200 m; y la carretera B258, que pasa por debajo y no se dibuja.
- [ ] **Tirones de los coches dibujados**: arreglado lo gordo el 31-12-2026 (los que se metían en boxes sin parar, los que iban 100 m por detrás de su sitio y el temblor al pelear; −60 % en los 31). Quedan los empujones de lado al ponerse dos en paralelo (`paralelos.ts`: limitarlos a lo bruto hace que se pisen; habría que anticiparlos) y algún punto fijo donde el borde medido tiene un quiebro (Singapur, 1700 m). Se mide con `saltos.mjs ID`. Solo es dibujo.
- [ ] **Puentes en voladizo**: el motor exige sitio también en el extremo sin pilar, y en Shanghái ha habido que alargarlos hasta 5 m para que se dibujen en el juego normal.
- [ ] **Hungaroring**: rehacer la zona de boxes con una foto posterior a las obras.
- [ ] **Monza, Lesmo 1**: barrera a 1 m de la línea (2382–2435 m), por contrastar con la foto.
- [ ] **Herramientas de Monza sin uso** (`corregir`, `continuidad`, `geometria`, `semantica`, `exteriores`, `lote`, `superficies`, `transferir`…): decidir si se borran.

## Neumáticos 2027 (`src/sim/tyres.ts`, sección del README «Neumáticos»)

La gama de 2027 está hecha con suposiciones, a falta de la homologación. Cuando haya datos:
- [ ] **Nominaciones reales de 2027**: hoy cada circuito lleva la terna de 2026, salvo el C6 de blando (C4-C5-C6) en Mónaco, Bakú, Las Vegas, Singapur y Hungaroring.
- [ ] **Valores del C6** (agarre, ventana, graining) con las primeras carreras.
- [ ] **Intermedio cálido**: sus valores (óptima, desgaste, agarre con mucha agua) y qué circuitos lo llevan (hoy, donde la máxima media llega a 28 °C).
- [ ] **Recalibrar `DESGASTE_2027`** con las paradas y las tandas reales de 2027 (hoy, objetivo de diseño: ~1,85 paradas). Con ellas, volver a poner en `scripts/realismo.ts` un rango de paradas medido.

## Paddock · jugabilidad (`docs/archivo/PLAN-PADDOCK-JUGABILIDAD.md`, plan terminado)

J1 a J7 hechos (encuentros que te abordan, primera persona, viaje rápido, paddock compacto, charlas y espionaje, mercado e invitados VIP).
- [ ] **Ajustes tras probarlo en el móvil**: distancias y tiempos de los abordajes, sensibilidad al mirar y, si marea, el giro a saltos de 30° (no hecho).

## Paddock · el gran premio en el paddock (`PLAN-PADDOCK-GP.md`)

Decidido el 17 de diciembre de 2026: escenas fijas del fin de semana y encuentros con contexto.
Fase 1 hecha el 17-12-2026 (reunión de estrategia) y rehecha el 28-12-2026 como una sola pantalla, sin escena 3D.
Fase 2 hecha el 17-12-2026 (crónica: hechos de sesión, hilos de temporada, circuito y mundo de fuera; ver el plan).
Fase 3 hecha el 17-12-2026 (encuentros con contexto: cada charla anclada a un hecho o a un hilo; ver el plan).
Fase 4 hecha el 17-12-2026 (rueda de prensa del jueves en panel con 2 jefes rivales; ver el plan).
- [ ] **Fase 4 · Fluidez en el móvil** de la rueda de prensa en 3D (`?rueda=prueba`).
Fase 5 hecha el 17-12-2026 (zona mixta y debrief después de la carrera; pieza de Blender `escenas/zona_mixta` añadida el 18-12-2026; ver el plan).
Fase 6 hecha el 18-12-2026 (la fábrica entre carreras con vistas fijas por zona y nave de Blender `escenas/fabrica`; ver el plan).
- [ ] **Fase 5–6 · Fluidez en el móvil** de la zona mixta (`?trascarrera=prueba`) y la fábrica (`?fabrica=prueba`) en q2.

## Paddock · revisión (`docs/PLAN-PADDOCK-REVISION.md`)

M1 a M8 hechos el 10-12-2026 (en el móvil, q2 con 40 personas: 60-67 FPS, mínimo 60).
- [ ] **Medir en el móvil el paddock montado desde el menú**: tiempos en Ajustes, y si el menú o los resultados dan tirones mientras se monta.
- [ ] **Medir en el móvil la mejora visual V1-V4** (q2 y q3 con 40 personas, de día y de noche con lluvia).

## Jugabilidad · tanda 3, aparcada (`ANALISIS-JUGABILIDAD.md`, prioridad 3)

Tandas 1 y 2 hechas (15-12-2026). La 3 se aparca por decisión del dueño (15-12-2026). Mueve resultados de temporada: al retomarla, recalibrar con temporadas completas.
- [ ] **Unidades de potencia en «Equipo real»**: quitar el `if (s.equipo)` de `src/ui/salas/comun.ts` y comprobar que las averías por motor gastado no disparan los abandonos de la IA.
- [ ] **Economía ligera** del presupuesto de desarrollo:
      - ±4 M según la posición en constructores;
      - ±2 M de patrocinadores según la reputación con la prensa;
      - 0,3-1 M menos por accidente fuerte;
      - un objetivo anual sin directiva: puesto final frente al esperado por el coche (`rendimiento.ts`).
      Revisar el suelo de 15 M de «Crear equipo». Los salarios, fuera del presupuesto en «Equipo real», como el techo de gasto real.
- [ ] **Pistas del garaje con sentido**: ruido en `rendimiento.ts` para los rivales (±0,15 s, menos según avanza la temporada); asomarse a su garaje lo reduce.
- [ ] **Paddock «Automático»** por defecto: el 3D solo con encuentros pendientes (jueves, antes de la carrera, gala) y el resto en 2D.
- [ ] **Una sola rueda de prensa**, la del jueves, también en 2D (hoja en la sala de Prensa); el plantón vale para los dos modos.
- [ ] Restos de la tanda 2:
      - reglajes entre tandas de libres y más peso a los compromisos (mueve resultados);
      - *graining* visto por los mecánicos en el selector de neumáticos;
      - modo de parada en las estimaciones del muro.

## Opcional (no bloquea nada)

- [ ] **Paddock · personajes más naturales** (`docs/IDEAS-PERSONAJES.md`): captura de movimiento, caras con visemas y expresiones, más gestos y accesorios, y una página para revisarlos. Hechos los turnos de palabra, la mirada (cabeza y ojos) en las charlas, el micro hacia la boca y el plano subjetivo en primera persona.
- [ ] **Hitos 3D reales** (`docs/archivo/PLAN-3D-UX.md`): sustituir las siluetas procedurales de `src/ui/landmarks.ts` por `.glb` generados en Colab, si se quiere.

## Ya cerrado

- 3D · Circuitos compilados en GLB (`PLAN-MAPAS-3D.md` y `CONTRATO-CIRCUITOS-3D.md`): abandonado el 15-12-2026 tras el piloto de Monza (PRs #208 a #227; #216, #228, #229 y #230 cerrados sin fusionar). El código queda inactivo en el repo. Motivo y lo que se conserva en `PLAN-EDITOR-CIRCUITOS.md`, sección 1.

- Paddock · personajes nuevos con ropa (`docs/archivo/PLAN-PERSONAJES.md`): P1 a P6 hechos y medido en el móvil (q0, q1 y q2 con 40 personas) el 10-12-2026, todo bien.
- Auditoría 3D de 24 circuitos (`docs/archivo/PLAN-AUDITORIA-3D.md`): marcada como hecha.
- 3D · Blender, bloque 2: el centro de medios y el motorhome del equipo del centro (zona de la FIA al final del paddock, ver `docs/archivo/PLAN-BLENDER.md`).
- Mejoras de carrera (`docs/archivo/PLAN-MEJORAS.md`, Bloque 6, «Lo que mejoraría después»): las ocho estaban hechas con el Bloque 7.
  Comprobado con una simulación en diciembre de 2026.
- Calendario: los 31 circuitos están en el juego (Yeda, Portimão, Estambul, Imola, Nürburgring, Mugello y Fuji incluidos),
  con el calendario oficial en 2027 y rotación desde 2028 en `src/ui/nextSeason.ts`. Comprobado en diciembre de 2026.
- Contratos reales de 2026: se quedan como estimación (decisión tomada).
- Varias pestañas abiertas: solo juega una a la vez (`src/ui/pestanas.ts`, ver `docs/archivo/PLAN-MEJORAS.md`, 1.1).
- Paddock · variantes de Mónaco y Las Vegas (bloque 10): descartadas (diciembre de 2026). Todos los circuitos usan el paddock genérico.
- 3D · Relieve DTM de Fuji (DEM5A del GSI): desnivel de la pista de 51,2 m (terrarium) a 37,1 m. Ver `PLAN-OVERTURE-DTM.md`, sección 3.
- Paddock · personajes v2 (`PLAN-PERSONAJES-V2.md`): fases 1 a 6 hechas el 18–19 de diciembre de 2026 (base humana MPFB2 hombre/mujer en 2 LODs HI/LO, ropa PBR CC0, proyección facial de 4 hitos para pilotos/jefes/prensa, 21 clips mocap+IK de CMU, integración con LOD dinámico en `GestorPersonajes` y 8 shape keys faciales con parpadeo, visemas A/E/O/M/F y expresiones).
