# Pendientes

Lista viva de lo que queda por hacer. Lo que no aparece aquí está hecho (o es una decisión tomada).
Cuando algo se termine, quítalo de aquí y anótalo en el plan correspondiente.

## Simulación en pista y fin de semana

- [ ] [Plan de realismo en pista](docs/PLAN-REALISMO-EN-PISTA.md): los nueve bloques están hechos. Queda:
      medir en el móvil el coste por paso y la fluidez con el duelo y toda la parrilla; revisar los cinco circuitos que con el duelo
      no llegan a su objetivo de adelantamientos ni con el umbral al mínimo (Austin, Spa, Sepang, Spielberg y Portimão); y medir con fines de semana completos
      el error de la ventana de parada tras los libres orientados a preguntas (bloque 9).
- [ ] **Banco de circuitos más estable** (`tests/banco-*.test.ts`): con 2 semillas, cualquier cambio que mueva el azar de una
      carrera (una parada en otro sitio) saca el resultado del margen de ±35 % aunque la media no cambie. Baréin, tras el bloque 5:
      145 de media en las semillas 1-3 y 103 en las 1-6. Más semillas, o referencias de 6 y un margen acorde.

## 3D · Relieve DTM (`PLAN-OVERTURE-DTM.md`, sección 3)

- [ ] **DTM de los circuitos que faltan** (14 hechos, ver el plan):
      - Silverstone: la descarga de DEFRA está en `scripts/dtm.py`, pero su WCS devuelve 429 a GetCoverage desde la nube
        y también desde el PC (diciembre de 2026: con peticiones de 200 × 200 m y tras esperar 20 minutos; GetCapabilities sí responde).
        Alternativa: bajar a mano las teselas de 5 km del portal de descarga de la Environment Agency (LIDAR Composite DTM 1 m)
        y dejar `dtm-silverstone.tif` en la caché, con su `.json`; después `relieve.py` y `entorno.py --solo-relieve`.
      - Spa (Valonia, sin WCS), Nürburgring (Renania-Palatinado) y Melbourne (ELVIS, 403 del WAF):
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

Hechos: Monza, Barcelona, Hungaroring, Zandvoort, Spa, Suzuka, Red Bull Ring, Baréin, Silverstone, Austin, Lusail, Interlagos, Estambul, Portimão, Shanghái, Montreal, Miami, Mónaco, Yeda, México, Yas Marina, Melbourne y Bakú. Se ven con `?tramos=ID`.
- [ ] **Resto de circuitos**, una PR por circuito. Primero los del calendario de 2027 (`completa2027` en `data/calendario.json`), ordenados según lo que se ve en la foto (diciembre de 2026):
      1. Madrid: se hace ya, con lo que hay (decidido por Iván el 24-12-2026). La foto lo enseña en obras, pero hay ficha oficial de cada curva, un plano y una vuelta a bordo. Ver `docs/REFERENCIAS-MADRID.md`. Se repasa con la ortofoto de 2026 cuando el IGN la publique, durante 2027.
      2. Las Vegas y Singapur: la foto actual muestra la calle sin muros ni pianos, y las tomas antiguas con el circuito montado solo cubren una parte (`docs/REFERENCIAS-URBANOS.md`). Falta el vídeo a bordo (abajo).
      3. Fuera del calendario de 2027, al final: Fuji, Imola, Mugello, Nürburgring y Sepang.
- [ ] **Activar para todos los jugadores** los que se vayan terminando: los ya activados están en `ACTIVADOS` (`src/ui/map3d/reconstruidos.ts`) y se apagan en Ajustes → «Circuitos detallados». Faltan Barcelona y Zandvoort, hechos y fuera del calendario; Zandvoort tiene un pino que invade la calle de boxes, a unos 380 m de recorrido.
### Qué hace falta de Iván

Los vídeos: una vuelta entera a bordo, de meta a meta y a velocidad normal, grabada a pantalla completa (1080p, horizontal, sin controles ni subtítulos) y adjuntada a la conversación. Si no cabe, en trozos. Se usan para medir y no se suben al repositorio.

**Para terminar el calendario**

| Circuito | Qué falta | Qué se necesita de Iván |
|---|---|---|
| Las Vegas | Todo. La foto solo enseña los boxes y la curva 1 | **Vídeo a bordo de 2025 o 2026.** Sin él, casi todos los muros serían inventados |
| Singapur | Todo. La foto montada es de 2022, con el último sector antiguo | **Vídeo a bordo de 2023 o posterior** |
| Madrid | Reconstruirlo. La vuelta a bordo de 2026 ya está leída en `docs/REFERENCIAS-MADRID.md` | Nada más por ahora. Adjuntar `madrid_fotogramas_2026.zip` a la conversación que lo reconstruya |

**Para mejorar los hechos, por orden de utilidad**

| Circuito | Qué se necesita de Iván | Para qué |
|---|---|---|
| Miami | Vídeo a bordo de 2025 o 2026 | Muros y defensas estimados |
| Bakú | Vídeo a bordo, de cualquier año reciente | Pianos, cierre de las escapatorias y muros del centro |
| Melbourne | Vídeo a bordo de 2022 o posterior | Muros de la orilla del lago (1960–4060 m) y pianos de las curvas 5, 8 y 9 |
| Mónaco | Vídeo a bordo reciente | Muros y pianos de Tabac a la Piscina, que salen de una foto de 2014 o anterior |
| Yeda | Vídeo a bordo reciente, y decir si convencen los colores planos de las escapatorias | Muros provisionales y accesos cerrados a ojo |
| México | Vídeo a bordo de 2025 o 2026 | Si la escapatoria de las curvas 8 y 9 sigue pintada |
| Portimão | Crear una cuenta en `cdd.dgterritorio.gov.pt`, bajar el modelo de alturas de 0,5 m de la zona del autódromo y adjuntarlo | Relieve y peraltes |
| Silverstone | Bajar a mano el «LIDAR Composite DTM 1 m» del portal de la Environment Agency y adjuntarlo (ver «Relieve DTM») | Relieve y peraltes |
| Estambul | Abrir en un navegador la ortofoto del catastro (`ortofotoapi0.tkgm.gov.tr`) y decir si carga | Confirmar el dibujo con una foto mejor |

**En el móvil**, que no se puede probar desde la nube: fluidez de una carrera con lluvia en Spa, y de Yeda, Lusail, México y Melbourne, que son los que más cargan. Si alguno va a tirones, decir el modelo de teléfono.

**De los demás no hace falta nada**: Spa, Baréin, Interlagos, Suzuka, Red Bull Ring, Monza, Hungaroring, Austin, Lusail, Shanghái, Montreal y Yas Marina. Lo que les falta es trabajo nuestro o depende de datos que aún no se han publicado.

### Por circuito y por tema

- [ ] **Barreras automáticas**: es lo que más trabajo manual da. El LIDAR de 0,5 m no las distingue (probado en Zandvoort).
- [ ] **Zandvoort**: anotar la hierba junto a la pista.
- [ ] **Spa**: peraltes. Las alturas de Valonia (`suelo` en `fuentes.json`) se leen punto a punto, y `peraltes.py` aún no sabe usarlas así.
- [ ] **Relieve de Bakú, Lusail, Shanghái, Singapur y Yas Marina**: sigue saliendo de un satélite que mide edificios. El modelo mundial de `relieve-eje.ts` también los confunde con suelo, así que hace falta LIDAR. Salvo Bakú, son casi llanos; el de Bakú está corregido a mano en parte.
- [ ] **Relieve de 1 m para Nürburgring y Silverstone**: usan el modelo mundial de 30 m. Hay LIDAR abierto, pero el servidor de Renania (`geobasis-rlp.de`) corta la conexión y el inglés responde 429. Para Portimão hace falta cuenta (abajo).
- [ ] **Suzuka**: peraltes, y la grava añadida a la salida de la segunda curva si una foto fechada la confirma.
- [ ] **Boxes en 3D en el móvil**: medir la fluidez en un teléfono de verdad con varias paradas a la vez, y revisar las repeticiones.
- [ ] **Coches encima unos de otros**: en clasificación quedan 16 solapes en los 31 circuitos (semilla 42), casi todos en la maniobra del garaje. En carrera la simulación solapa coches 1 s por gran premio, en adelantamientos; quitarlo obliga a recalibrar los adelantamientos.
- [ ] **Bandera roja al pasar por la entrada a boxes**: un coche que en ese instante va a fondo por la entrada salta de golpe y toca el muro. Visto en Bakú y en Hungaroring con la semilla 7, también en el circuito normal; en las otras semillas probadas no ocurre.
- [ ] **Decorado con tramos**: en el juego normal, ocho circuitos tienen algún puente declarado que no cabe, en varios porque choca con otro tramo de pista.
- [ ] **Baréin**: peraltes (el modelo de alturas de 1 m del SLRB es de pago), y contrastar el eje con otra fuente entre las curvas 11 y 13.
- [ ] **Silverstone**: peraltes (la descarga de alturas de la Environment Agency devuelve 429; ver «Relieve DTM»), y la grada de fuera de Club, que falta.
- [ ] **Austin**: el edificio de boxes, que empieza unos 100 m antes que el real y pisa el interior de la curva 20.
- [ ] **Lusail**: peraltes (falta un modelo de alturas abierto), y las gradas de fuera de las curvas 1 a 3, que faltan.
- [ ] **Estambul**: peraltes (falta un modelo de alturas abierto de 1 m), rehacer paddock, gradas y servicios con una foto posterior a la reforma de 2027, y probar desde un navegador la ortofoto del catastro (`ortofotoapi0.tkgm.gov.tr`, corta la conexión desde la nube). En el juego normal sobra la grava de las curvas 1, 4, 7, 8, 9 y 12, falta la grada de fuera de la curva 4 y sobra la del interior de la 11.
- [ ] **Interlagos**: las obras de 2026, con una foto posterior; el puente peatonal de 296 m, que pisaría los garajes del juego; y la grada de fuera de la curva 3, que falta.
- [ ] **Portimão**: peraltes y relieve. El modelo de alturas de 0,5 m (CC BY 4.0) se baja con cuenta en `cdd.dgterritorio.gov.pt`. En el juego normal faltan gravas en las curvas 4, 7, 10, 12 y 15, las gradas de fuera de las curvas 8, 9 a 11, 14 y 15, y las de las curvas 1 a 3 pisan la grava real.
- [ ] **Shanghái**: decidir si se lleva el eje al centro con `recentrar.ts` (se aparta más de 3 m en el 3 % de la vuelta y 5,5 m a la salida de la horquilla; cambia sus resultados); peraltes (falta un modelo de alturas abierto de 1 m); y la tribuna E de 2026, con una foto posterior. En el juego normal falta grava en las curvas 1 a 4 y sobra la de 5050–5130 m, la tribuna principal y los garajes empiezan unos 200 m antes que los reales, y el pabellón del Loto pisa la grava de la curva 1.
- [ ] **Montreal**: peraltes (hay LIDAR de 1 m de Canadá, el del relieve); el puente de la Concorde (1915–1947 m), que se dibuja como un pórtico; y el muro de boxes del juego, que llega 65 m más allá del real y pisa la zona roja de la salida. En el juego normal sobran la grava de las curvas 2 y 10 y la escapatoria de fuera de la 2, y las gradas de la horquilla no están en su sitio.
- [ ] **Miami**: perfeccionarlo con una vuelta a bordo (decidido por Iván el 23-12-2026), sobre todo los muros estimados. Además, rehacer el 36 % de las defensas y colocar las gradas con una foto del gran premio montado, que en enero de 2025 no lo estaba; los viaductos de la autopista sobre las curvas 15 y 16, que el juego no dibuja; la salida de boxes, que en la realidad rodea la curva 1 por dentro; la pasarela de 119 m; y el estadio, que en el juego está fuera del trazado y no dentro.
- [ ] **Mónaco**:
      - Una foto aérea con el circuito montado posterior a 2015, si aparece, para confirmar los muros y pianos de Tabac a la Piscina (los de ahora salen de una de 2014 o anterior).
      - Carril de boxes: el del juego corta la isla de Noghes y el interior de Santa Devota, y por eso faltan ahí el muro y los bloques reales.
      - Peraltes (hay LIDAR de 1 m del IGN, el del relieve).
      - Mirar las casas que ha ganado con la regla de edificios de Yeda: van detrás de las defensas, pero solo se han visto algunas zonas.
      - Decorado: la grada principal, que en la foto no existe; la grande de Tabac, que no cabe junto a boxes; cuatro pasarelas (67, 274, 3088 y 3229 m) que caen sobre boxes o su carril; y el agua, que empieza lejos de la pista, con casas en el muelle.
      - Los nombres de las curvas del editor (`datosCircuitosEditor.ts`) van desplazados: Portier está en 1570 m y la curva, en 1470.
- [ ] **Yeda**:
      - Confirmar con Iván si los nueve colores planos de las escapatorias convencen.
      - Boxes: el carril del juego sale a la pista en 325 m y el real en 478–505 m, tras rodear la primera curva por dentro. Por eso faltan el muro que separa la salida (230–330 m) y la valla de fuera de la entrada. Los garajes empiezan unos 200 m antes que los reales.
      - Decorado: los dos edificios que cruzan la pista (603–637 con 4130–4164 m, y 4380–4418 m), los viaductos de 5849 y 5973 m, y los pórticos finos de 210, 3325, 3922, 4687 y 5738 m.
      - Con una foto del gran premio montado: las gradas y muros provisionales, el sitio de la grada de 5585–5735 m, que es estimado, y los accesos que se han cerrado con un muro recto (`docs/RECONSTRUCCION-YEDA.md`, «Estimado»).
      - Confirmar la línea de meta: en la foto hay dos, en 6112 y 177 m, y en el juego está en 0 m.
      - Peralte de la curva 13, sin medir: falta un modelo de alturas abierto de 1 m.
- [ ] **México**:
      - Foto posterior a 2021 sin festival montado: en la de 2025, la escapatoria izquierda de las curvas 8 y 9 ya no parece pintada.
      - Decorado: el estadio del juego es un campo de béisbol a la derecha de la curva 13 y falta la grada norte del Foro Sol; sobran las dos gradas de dentro de las curvas 2 y 3; el edificio de boxes empieza unos 110 m antes que el real; y el viaducto de 686 m no se dibuja.
      - Adelantamientos: 72 por carrera con el eje corregido (58 antes) y un objetivo de 30. Entra en la calibración general, al acabar los circuitos.
- [ ] **Yas Marina**:
      - Boxes: el carril del juego se une a la pista en 445 m y el real, en 620; y los garajes empiezan unos 70 m antes que los reales.
      - Decorado: jardines, puerto y aparcamientos fuera de las defensas; el puente de carretera de 2768 m, que se dibuja como un pórtico; y el pórtico de 3137 m, que no cabe en el circuito normal.
- [ ] **Melbourne**:
      - Una foto con el circuito montado del todo, si aparece: los muros de 1960 a 4060 m son estimados, y faltan los pianos de las curvas 5, 8 y 9.
      - Boxes: la entrada real está hacia 4700 m, antes de la curva 14, y la del juego en 4838. Moverla cambia los resultados. Los garajes empiezan unos 40 m antes que los reales y acaban unos 165 después.
      - Decorado: las gradas de la orilla del lago y de la curva 9, por contrastar; y en el juego normal, las gravas y escapatorias, que no siguen la forma real.
      - Peraltes (falta un modelo de alturas abierto de 1 m).
- [ ] **Bakú**:
      - Una foto o un vídeo a bordo del gran premio: los pianos, el cierre de las escapatorias y parte de los muros del centro son estimados.
      - Relieve: LIDAR abierto, si aparece. Fuera de la subida del castillo se ha rehecho a mano.
      - Adelantamientos: 68 por carrera con el eje corregido (54 antes) y un objetivo de 38. Entra en la calibración general, al acabar los circuitos.
      - Boxes: el carril del juego sale unos 170 m antes que el real, y faltan los muros que cruzaría. La grada de 4958–5068 m no cabe.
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
Fase 1 hecha el 17-12-2026 (reunión de estrategia en el hospitality; ver el plan).
- [ ] **Fase 1 · Fluidez en el móvil** de la reunión en 3D (`?reunion=prueba`).
Fase 2 hecha el 17-12-2026 (crónica: hechos de sesión, hilos de temporada, circuito y mundo de fuera; ver el plan).
Fase 3 hecha el 17-12-2026 (encuentros con contexto: cada charla anclada a un hecho o a un hilo; ver el plan).
- [ ] **Fase 3 · Probar en una temporada de verdad** cuántas charlas salen por momento y si el periodista repite preguntas en hilos largos (`npx tsx scripts/encuentros.ts`).
Fase 4 hecha el 17-12-2026 (rueda de prensa del jueves en panel con 2 jefes rivales; ver el plan).
- [ ] **Fase 4 · Fluidez en el móvil** de la rueda de prensa en 3D (`?rueda=prueba`).
Fase 5 hecha el 17-12-2026 (zona mixta y debrief después de la carrera; pieza de Blender `escenas/zona_mixta` añadida el 18-12-2026; ver el plan).
Fase 6 hecha el 18-12-2026 (la fábrica entre carreras con vistas fijas por zona y nave de Blender `escenas/fabrica`; ver el plan).
- [ ] **Fase 5–6 · Fluidez en el móvil** de la zona mixta (`?trascarrera=prueba`) y la fábrica (`?fabrica=prueba`) en q2.

## Paddock · revisión (`docs/PLAN-PADDOCK-REVISION.md`)

M1 a M8 hechos el 10-12-2026 (en el móvil, q2 con 40 personas: 60-67 FPS, mínimo 60).
- [ ] **Encender los personajes v2 para todos** (`src/paddock/gente.ts`) cuando Iván dé por buenas las posturas. En su móvil el rendimiento es excelente (24-12-2026). De momento, en la web salen los antiguos y `?gente=nueva` enciende los nuevos en ese dispositivo.
- [ ] **Medir en el móvil la mejora visual V1-V4** (q2 y q3 con 40 personas, de día y de noche con lluvia).
- [ ] **Estilo plano** en `fueraTemporada.ts`, gala y mercado (resto de M9).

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
