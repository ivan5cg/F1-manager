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

## 3D · Calidad HD en móvil

- [ ] [Plan HD para el Xiaomi 15T Pro](docs/PLAN-HD-15T-PRO.md). Piloto de Spa y Mónaco terminado, con el rendimiento dado por bueno. Monza y Spielberg, añadidos (25-12-2026): falta medirlos en el teléfono. Para otro circuito con máscara de bosque basta una línea en `src/ui/map3d/hd/circuitos.ts` y revisarlo (por superficie de bosque: Nürburgring y Estambul). También: medir en el móvil lo que tarda en abrirse el 3D (6 s en Spa y 10 en Mónaco el 25-12-2026, antes de guardar la distancia a las defensas) y, si hace falta, seguir acortándolo.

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

Hechos: Monza, Barcelona, Hungaroring, Zandvoort, Spa, Suzuka, Red Bull Ring, Baréin, Silverstone, Austin, Lusail, Interlagos, Estambul, Portimão, Shanghái, Montreal, Miami, Mónaco, Yeda, México, Yas Marina, Melbourne, Bakú, Madrid, Singapur y Las Vegas. Se ven con `?tramos=ID`.
- [ ] **Resto de circuitos**, una PR por circuito: Fuji, Imola, Mugello, Nürburgring y Sepang, fuera del calendario. Para Fuji, el GSI tiene alturas de 1 m (`dem1a_png`, zoom 17). Los del calendario de 2027 (`completa2027` en `data/calendario.json`) están todos hechos.
- [ ] **Repasar Madrid con la ortofoto de 2026** cuando el IGN la publique, durante 2027: se ha hecho sobre una foto de las obras (`docs/RECONSTRUCCION-MADRID.md`).
- [ ] **Activar para todos los jugadores** los que se vayan terminando: los ya activados están en `ACTIVADOS` (`src/ui/map3d/reconstruidos.ts`) y se apagan en Ajustes → «Circuitos detallados». Están todos los del calendario de 2027. Faltan Barcelona y Zandvoort, hechos y fuera del calendario.
### Qué hace falta de Iván

Los vídeos: una vuelta entera a bordo, de meta a meta y a velocidad normal, grabada a pantalla completa (1080p, horizontal, sin controles ni subtítulos) y adjuntada a la conversación. Si no cabe, en trozos. Se usan para medir y no se suben al repositorio.

**Para terminar el calendario**

| Circuito | Qué falta | Qué se necesita de Iván |
|---|---|---|
| Madrid | Nada para jugarlo. Se puede afinar | La ortofoto de 2026, cuando salga. Se busca sola |

**Para mejorar los hechos, por orden de utilidad**

| Circuito | Qué se necesita de Iván | Para qué |
|---|---|---|
| Yeda | Decir si convencen los colores planos de las escapatorias | En la realidad llevan dibujos encima |
| Portimão | Crear una cuenta en `cdd.dgterritorio.gov.pt`, bajar el modelo de alturas de 0,5 m de la zona del autódromo y adjuntarlo | Relieve y peraltes |
| Silverstone | Bajar a mano el «LIDAR Composite DTM 1 m» del portal de la Environment Agency y adjuntarlo (ver «Relieve DTM») | Relieve y peraltes |
| Estambul | Abrir en un navegador la ortofoto del catastro (`ortofotoapi0.tkgm.gov.tr`) y decir si carga | Confirmar el dibujo con una foto mejor |

**En el móvil**, que no se puede probar desde la nube: fluidez de una carrera con lluvia en Spa, y de Yeda, Lusail, México y Melbourne, que son los que más cargan. Si alguno va a tirones, decir el modelo de teléfono.

**De los demás no hace falta nada**: Spa, Baréin, Interlagos, Suzuka, Red Bull Ring, Monza, Hungaroring, Austin, Lusail, Shanghái, Montreal y Yas Marina. Lo que les falta es trabajo nuestro o depende de datos que aún no se han publicado.

### Lo que cambia resultados, por orden

De uno en uno y en una PR aparte. Después de cada uno: `pole.ts` con varias semillas, `carrera.ts` y las carreras en 3D.
- [ ] **Líneas de meta**: la real está antes que la del juego en México (unos 200 m), Bakú (165), Miami (130), Melbourne (75) y Mónaco (60). Son medidas del cronómetro del vídeo, aproximadas. Mover una obliga a mover todos los metros del circuito: tramos, pianos, defensas, boxes, garajes, puentes, gradas y nombres de curvas. No hay herramienta; `recentrar.ts` ya recoloca casi todo eso y es el punto de partida. En Yeda falta confirmar cuál es la buena.
- [ ] **Salidas de boxes**: Melbourne (real hacia 100 m, juego 260) y Yas Marina (620 y 445). En Yeda y Miami la real rodea la primera curva por dentro: el motor tiene que admitir antes un carril que no vaya paralelo a la pista.
- [ ] **Entrada a boxes de Bakú**: el carril del juego sale unos 170 m antes que el real.
- [ ] **Garajes que no están donde los reales**: Shanghái y Yeda (empiezan unos 200 m antes), México (110), Austin (100), Yas Marina (70) y Melbourne (40).
- [ ] **Adelantamientos sin recalibrar tras corregir el circuito**: Melbourne, Shanghái, México y Bakú. Por carrera (18 carreras los dos primeros, 6 los otros): 27, 87, 54 y 62. `calibra.ts` busca el dato del circuito por 2,4: 62, 115, 72 y 91. La calibración del 24-12-2026 (#352) solo cubrió Austin, Sepang, Spa, Spielberg, Portimão y Baréin.

### Por circuito y por tema

- [ ] **Barreras automáticas**: es lo que más trabajo manual da. El LIDAR de 0,5 m no las distingue (probado en Zandvoort).
- [ ] **Relieve de Bakú, Lusail, Shanghái, Singapur y Yas Marina**: sigue saliendo de un satélite que mide edificios. El modelo mundial de `relieve-eje.ts` también los confunde con suelo, así que hace falta LIDAR. Salvo Bakú, son casi llanos; el de Bakú está corregido a mano en parte.
- [ ] **Relieve de 1 m para Nürburgring y Silverstone**: usan el modelo mundial de 30 m. Hay LIDAR abierto, pero el servidor de Renania (`geobasis-rlp.de`) corta la conexión y el inglés responde 429. Para Portimão hace falta cuenta (abajo).
- [ ] **Suzuka**: la grava añadida a la salida de la segunda curva si una foto fechada la confirma.
- [ ] **Boxes en 3D en el móvil**: medir la fluidez en un teléfono de verdad con varias paradas a la vez, y revisar las repeticiones.
- [ ] **Coches encima unos de otros**: en clasificación quedan 16 solapes en los 31 circuitos (semilla 42), casi todos en la maniobra del garaje. En carrera la simulación solapa coches 1 s por gran premio, en adelantamientos; quitarlo obliga a recalibrar los adelantamientos.
- [ ] **Decorado con tramos**: en el juego normal, la pasarela de Yas Marina en 3137 m no cabe y no se dibuja.
- [ ] **Baréin**: peraltes (el modelo de alturas de 1 m del SLRB es de pago), y contrastar el eje con otra fuente entre las curvas 11 y 13.
- [ ] **Silverstone**: peraltes (la descarga de alturas de la Environment Agency devuelve 429; ver «Relieve DTM»).
- [ ] **Austin**: el edificio de boxes, que empieza unos 100 m antes que el real y pisa el interior de la curva 20.
- [ ] **Lusail**: peraltes (falta un modelo de alturas abierto).
- [ ] **Estambul**: peraltes (falta un modelo de alturas abierto de 1 m), rehacer paddock, gradas y servicios con una foto posterior a la reforma de 2027, y probar desde un navegador la ortofoto del catastro (`ortofotoapi0.tkgm.gov.tr`, corta la conexión desde la nube). En el juego normal sobra la grava de las curvas 1, 4, 7, 8, 9 y 12.
- [ ] **Interlagos**: las obras de 2026, con una foto posterior; y el puente peatonal de 296 m, que pisaría los garajes del juego.
- [ ] **Portimão**: peraltes y relieve. El modelo de alturas de 0,5 m (CC BY 4.0) se baja con cuenta en `cdd.dgterritorio.gov.pt`. En el juego normal faltan gravas en las curvas 4, 7, 10, 12 y 15.
- [ ] **Shanghái**: peraltes (falta un modelo de alturas abierto de 1 m); y la tribuna E de 2026, con una foto posterior. En el juego normal falta grava en las curvas 1 a 4 y sobra la de 5050–5130 m, la tribuna principal y los garajes empiezan unos 200 m antes que los reales, y el pabellón del Loto pisa la grava de la curva 1.
- [ ] **Montreal**: el muro de boxes del juego, que llega 65 m más allá del real y pisa la zona roja de la salida. En el juego normal sobran la grava de las curvas 2 y 10 y la escapatoria de fuera de la 2, y las gradas de la horquilla no están en su sitio: en el real caerían al agua, porque el río del juego está más cerca.
- [ ] **Miami**: la salida de boxes, que en la realidad rodea la curva 1 por dentro; la pasarela de 119 m; la meta, que en el vídeo está unos 130 m antes que en el juego (moverla cambia los resultados); y el sitio de las gradas.
- [ ] **Mónaco**:
      - La meta, que en el vídeo está unos 60 m antes que en el juego. Moverla cambia los resultados.
      - Carril de boxes: el del juego corta la isla de Noghes y el interior de Santa Devota, y por eso faltan ahí el muro y los bloques reales.
      - Peraltes: el LIDAR de 1 m del IGN no sirve, por los muros y los edificios, y el motor no los admite con `escalones`.
      - Mirar las casas que ha ganado con la regla de edificios de Yeda: van detrás de las defensas, pero solo se han visto algunas zonas.
      - Decorado: la grada principal, que en la foto no existe; la grande de Tabac, que no cabe junto a boxes; y el agua, que empieza lejos de la pista, con casas en el muelle.
      - Los nombres de las curvas del editor (`datosCircuitosEditor.ts`) van desplazados: Portier está en 1570 m y la curva, en 1470.
- [ ] **Yeda**:
      - Confirmar con Iván si los nueve colores planos de las escapatorias convencen.
      - Boxes: el carril del juego se une a la pista en 325 m y el real en 478–505, tras rodear la primera curva por dentro. Un carril paralelo a la pista no cabe ahí. Por eso faltan el muro que separa la salida (230–330 m) y la valla de fuera de la entrada. Los garajes empiezan unos 200 m antes que los reales.
      - Decorado: los dos edificios que cruzan la pista (603–637 con 4130–4164 m, y 4380–4418 m), y el pórtico fino de 210 m, que cae en boxes.
      - Con una foto del gran premio montado: las gradas y muros provisionales, el sitio de la grada de 5585–5735 m, que es estimado, y los accesos que se han cerrado con un muro recto (`docs/RECONSTRUCCION-YEDA.md`, «Estimado»).
      - Confirmar la línea de meta: en la foto hay dos, en 6112 y 177 m, y en el juego está en 0 m.
      - Peralte de la curva 13, sin medir: falta un modelo de alturas abierto de 1 m.
- [ ] **México**:
      - La meta, que en el vídeo está unos 200 m antes que en el juego. Moverla cambia los resultados.
      - Decorado: el edificio de boxes empieza unos 110 m antes que el real.
- [ ] **Yas Marina**:
      - Boxes: el carril del juego se une a la pista en 445 m y el real, en 620; y los garajes empiezan unos 70 m antes que los reales.
      - Decorado: jardines, puerto y aparcamientos fuera de las defensas; y el pórtico de 3137 m, que no cabe en el circuito normal.
- [ ] **Melbourne**:
      - La meta, que en el vídeo está unos 75 m antes que en el juego. Moverla cambia los resultados.
      - Boxes: el carril real se une a la pista hacia 100 m y el del juego, a unos 260. Los garajes empiezan unos 40 m antes que los reales y acaban unos 165 después.
      - Decorado: en el juego normal, las gravas y escapatorias, que no siguen la forma real.
- [ ] **Bakú**:
      - La meta, que en el vídeo está unos 165 m antes que en el juego. Moverla cambia los resultados.
      - Relieve: LIDAR abierto, si aparece. Fuera de la subida del castillo se ha rehecho a mano.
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
