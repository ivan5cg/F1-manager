# Reconstruir un circuito sobre ortofoto

Objetivo: que cada curva se reconozca desde el aire y a bordo, y que una carrera entera pase sin tocar nada. No hace falta perseguir diferencias que solo se ven ampliando la foto. El eje y la simulación no se tocan.

Todo se ejecuta desde la raíz, con los paquetes de `requirements-circuitos.txt`. En Windows, `python -X utf8 -B` en lugar de `python3 -B`. Las fotos y capturas quedan en `comparativas-locales/`, fuera de git: parte de las fuentes no permite redistribuirlas.

## Flujo

| Paso | Orden | Resultado |
|---|---|---|
| Fuente | `python3 -B scripts/reconstruccion/foto.py --fuentes ID` | Si hay foto accesible |
| Manifiesto | `npm run circuito -- plan ID` | Propuesta de tramos. Guárdala en `data/tramos/vueltas/ID.json` con los nombres de las curvas |
| Preparar | `npm run circuito -- preparar ID` | Perfiles vacíos, fotos y encaje propuesto |
| Encaje | `python3 -B scripts/reconstruccion/bordes.py ID --encaje --guardar` | Georreferencia corregida |
| Encaje y guías, con asfalto oscuro | `python3 -B scripts/reconstruccion/lineas.py ID encaje` y `… guias` | Encaje por los peores cortes, y guías de los dos bordes |
| Bordes | `python3 -B scripts/reconstruccion/bordes.py ID --aplicar --forzar` | `izq`, `der` y costuras en los perfiles |
| Examinar | `npm run circuito -- examinar ID` | Lo que hay que corregir en los datos del juego antes de anotar. Pásalo también antes de medir los bordes |
| Borrador | `python3 -B scripts/reconstruccion/borrador.py ID` | Pianos y gravas propuestos, y `dudas.png` |
| Regla | `python3 -B scripts/reconstruccion/capas.py ID regla` y `… hoja TRAMO TRAMO` | Foto enderezada para anotar |
| Anotar | `python3 -B scripts/reconstruccion/capas.py ID pixeles FICHERO.json` | `capas/TRAMO.json` |
| Anotar lo ancho | `python3 -B scripts/reconstruccion/planta.py ID ver NOMBRE DESDE HASTA` y `… planta.py ID aplicar FICHERO.json` | Recorte de la foto en planta, y `capas/TRAMO.json` desde sus píxeles |
| Leer puntos de toda la vuelta | `python3 -B scripts/reconstruccion/planta.py ID cuadricula` | Recortes ampliados con regla, y `planta-indice.png` |
| Pianos y franjas | `… lineas.py ID pianos` y `… lineas.py ID franjas FICHERO.json` | Textos para el fichero de `colores.py` |
| Cerrar | `python3 -B scripts/reconstruccion/cierres.py ID FICHERO.json` | Huecos entre defensas, en unos segundos |
| Anotar por color | `python3 -B scripts/reconstruccion/colores.py ID FICHERO.json --ver` | `capas/TRAMO.json`, con las defensas calcadas y las superficies por color |
| Montar | `… capas.py ID casar` y `… capas.py ID aplicar` | Perfiles completos y `regla-anotada.png` |
| Validar | `npm run circuito -- validar ID` | Paso, costuras y anchuras |
| Comprobar | `npm run circuito -- comprobar ID` | Carrera entera con paradas y objetos invasores |
| Informe | `npm run circuito -- medidas ID` | Tabla para `docs/RECONSTRUCCION-ID.md` |

`estado ID` dice por dónde va. Cada script explica sus opciones en la cabecera.

## Lo que no se deduce del código

**Foto.** Las fuentes están en `fuentes.json`. Las oficiales de cada país suelen ser mejores que Esri (0,5 m) y más nuevas. Esri puede dar un vuelo distinto en cada zoom, y su servicio `identify` dice la fecha. Fija una edición con año si el servicio la ofrece, para poder repetir la medida. Comprueba la variante del trazado y si hay obras.

**Encaje.** `--encaje` reduce la desviación media. Mira también la máxima: si el eje se aparta varios metros en una curva, reparte el error antes de guardar. `lineas.py encaje` descarta los cortes con el eje pegado a una línea, que pueden ser los peores (Estambul): compara el resultado con los bordes ya revisados. Cuenta con el ancho: en Baréin convino dejar más error en la curva 4, que mide 31 m, y menos donde la pista es estrecha.

**Foto deformada.** Si el eje no centra ni con el mejor encaje y hay mucho desnivel, puede ser la foto: compárala con un LIDAR que lleve color. `rectifica` en `fuentes.json` la corrige, y `bordes.py ID --aplicar --forzar --exactas` usa las guías tal cual (Interlagos).

**Bordes.** El detector falla en silencio en cuatro sitios, así que mira ahí `hoja.png` y fija guías en `guias-bordes-ID.json` como `[metro, izq, der]` (`null` deja libre un lado):
- Un muro claro junto a la línea: se va al muro.
- Pianos anchos de bloques: se va al centro del bloque. `lineas.py ID guias` lo lleva al canto interior (Lusail).
- Entradas de boxes y escapatorias del mismo tono que la pista.
- Horquillas: el eje ataja por dentro y el ancho sobre la normal crece (La Source, 25 m). Declara `anchoMax` en ese tramo del manifiesto cuando la foto lo confirme. Si el eje gira más cerrado que la línea de dentro, cálcala en planta con `bordes` en el fichero de `colores.py` (Shanghái).

**Borrador.** Acierta con los pianos (en 14 tramos nuevos de Spa encontró 36 de 37, y 41 de 49 propuestos eran correctos) y orienta con las gravas (13 de 16, y 13 de 24). Las escapatorias casi siempre van a dudas. Aprende de los tramos ya revisados: corrige dos o tres variados, quítales `"borrador":true` y repite. Lo que dejes sin anotar en un tramo revisado lo aprende como «resto».

**Anotar.** Lee los puntos directamente en `hoja.png`, sin convertir a metros. `b` es la línea blanca. Separa las superficies unos 20 cm de las defensas para que no cuenten como contacto. La pintura se anota de abajo arriba: cada pieza recorta las anteriores. En el interior de una curva cerrada la regla repite la imagen; contrasta con `foto.png`. La hoja llega a 43 m por lado. Para escapatorias más anchas usa `planta.py`, que también admite los píxeles de la hoja: sustituye los tramos que toca, así que pon en su fichero todo lo de esos tramos. Con `--contraste` enseña el satélite de Esri, para ver obras posteriores a la foto.

**Por color.** Si el asfalto, la arena y la pintura se separan bien (Baréin), calca solo defensas, cierres y pianos y deja las superficies a `colores.py`. Mira `colores.png`: si el relleno se escapa, falta un cierre: búscalo antes con `cierres.py`, que tarda mucho menos. Separa los cierres un metro de la calzada: si la pisan, el relleno se escapa al otro lado y `cierres.py` no lo ve (Estambul). En el desierto el borrador no vale para las gravas. Si las escapatorias pasan de los 70 m (Lusail), sube `alcance`: las teselas que falten se descargan solas. Con hierba (Silverstone), ponla en la capa `fondo`, que se clasifica pero no se dibuja, y quita las motas con `islas`. Bajo nubes y sombras el color engaña: usa `forzadas`. Con dibujos pintados (Austin), usa `finas` y `alisar`. Con los muros a un metro de la línea (Yeda), usa `hueco` y `estrecho`, o la franja de asfalto desaparece.

**Nubes.** `parches` en `fuentes.json` las tapa con otra fuente (Silverstone). Si es más antigua, lee los bordes en la foto principal.

**Boxes.** El carril del juego puede ir por otro sitio que el real. `comprobar` corre una carrera y avisa si algún coche toca una defensa. Si ocurre, acorta la defensa, no el carril.

**Examinar antes de anotar.** Si `examinar` pide mover el eje o la entrada a boxes, hazlo antes de anotar: cambia los metros de vuelta y habría que volver a medir. Mover la entrada (`boxes.entrada` en `data/circuitos/ID.json`, metros antes de meta) cambia los resultados, igual que el eje.

**Boca del carril.** `boxes.boca` son los metros antes de `boxes.entrada` en los que el carril ya va separado de la pista. Con bandera roja, la simulación manda a dar otra vuelta a quien está en ese trozo. Si mueves la entrada o el carril, `control.mjs ID` dice si ya no casan; con `--json` da la medida. Ponle 3 m más. Si mide 0, no se pone. **Ponerlo cambia los resultados** de las carreras con bandera roja en las que hay alguien en ese trozo; sin roja, ninguno. Si a un circuito le falta, `control-base.json` lo puede apuntar con su medida. Al mover la meta no se toca: se cuenta desde la entrada, y `trasladar-meta.ts` la lleva con ella. Pasa después el control, porque la entrada se redondea al metro.

**Control de los 31.** `node scripts/reconstruccion/control.mjs todos` busca en el juego normal terreno sobre el asfalto, muros dentro de la pista, decorado en medio de la calle de boxes y entradas a boxes con un muro delante. Se ejecuta en cada PR y falla con lo que no esté en `control-base.json`. Si arreglas algo de esa lista, quítalo de ella (`control.mjs ID --escribe`). No la uses para callar un fallo nuevo.

**Peraltes.** Con un modelo de alturas de 0,5 a 5 m en `fuentes.json` (con 5 m, error p95 de 0,5°), `peraltes.py ID --aplicar` los escribe en `data/visuales/ID.json`. Una nube de puntos EPT también vale (Interlagos). Si las curvas no llegan a 3°, prueba `--minimo 2` (Red Bull Ring). Afectan también al juego normal.

**Árboles.** Si el motor siembra árboles donde en la foto no los hay, declara `noTreeZones` en `data/visuales/ID.json`: `[s0, s1, lado, metros desde el eje]`, con lado 1 a la derecha, -1 a la izquierda y 0 en los dos. Afecta también al juego normal.

**Puentes y gradas.** Compara `bridges` y las gradas de `data/visuales/ID.json` con la foto. También afectan al juego normal, así que cuéntalo en la PR. El motor descarta sin avisar los que no le caben, y solo pone automáticos si declaras menos de tres: comprueba cuáles se dibujan con `?tramos` y sin él (Austin).

**Paso superior.** Con `overpass` en `data/visuales/ID.json` (Suzuka), los tramos a menos de 60 m del cruce van a la altura del tablero y el terreno a la de abajo. Deja sin defensa el hueco bajo el puente.

**Corregir el eje.** Si el centro de la calzada se aparta más de 3 m del eje en buena parte de la vuelta, `npx tsx scripts/reconstruccion/recentrar.ts ID` dice cuánto y, con `--aplicar`, lleva el eje al centro y recoloca tramos, decorado, anotaciones y georreferencia. **Cambia los resultados de ese circuito.** Después: calibra la pole (`scripts/auditoria/calibra-pole.mjs 1-8 ID --escribe`), compara los adelantamientos con los de antes (`scripts/carrera.ts`, 40 carreras) y, si se van, usa `scripts/calibra.ts`; y repasa boxes con `carrera-boxes.mjs`. En un circuito nuevo, hazlo en cuanto estén los bordes y antes de anotar lo demás. Comprueba también por qué lado de cada chicane pasa el eje: si va por la pista equivocada, `recentrar.ts ID --variante FICHERO` cambia solo ese trozo (Nürburgring).

**Mover la meta.** Mide primero: `medir-meta.py ID CLASIFICACION CARRERA` la sitúa con la telemetría de OpenF1 (± 6 m) y dice dónde se para la parrilla. Contrástalo con la línea pintada en la foto y con la distancia oficial: vueltas × longitud − distancia de carrera es lo que separa la salida de la meta. Si no casan, no la muevas. Después, `npx tsx scripts/reconstruccion/trasladar-meta.ts ID METROS` informa de cuánto cambiaría todo y, con `--aplicar`, renumera trazado, tramos, boxes, garajes, decorado y anotaciones sin mover el eje. Con `--salida-fija` la parrilla y el pórtico se quedan donde están (`salida` en `data/circuitos/ID.json`); con `--salida=M`, la línea de salida va a M metros de la meta nueva (Bakú, donde la del juego no era ninguna de las dos). La pole parada no está en la línea: en la telemetría sale de 5 m por delante (México) a 1 m por detrás (Zandvoort). Y vueltas × longitud − distancia tiene ± 25 m de margen, porque la longitud está redondeada al metro. Las visas de la FIA (F1, F2 y F3) dan la separación («Start line offset»), pero puede no casar con la pintura (Miami). Con METROS negativo la meta se adelanta (Mónaco). Si el eje tiene pocos puntos, la herramienta lo escribe cada 3 m y añade `suavizado`, para que la curvatura y la física no cambien (Yeda). `rejilla`, que también escribe, son los metros de la meta al punto desde el que se cuentan los minisectores: gracias a él, las frenadas donde se adelanta, las rectas del Modo X, los puntos de detección y las líneas de sector siguen en su sitio de la pista. Si la meta cae dentro de un minisector, lo parte en dos trozos que cuentan como uno; la herramienta se para si alguna zona se corre. No lo borres ni lo pongas a mano. El tramo por el que pasa la meta se parte en dos y nace `ID-00` o, si se adelanta, uno más al final: revisa los títulos. Hay metros escritos a mano fuera de los datos: los de `scripts/duelo.ts` y algún test (`grep -rn ID scripts tests`). Las partidas a medias se pasan solas a la meta nueva, y los que estén en la parrilla, a su casilla, porque guardan dónde estaba (`src/sim/origen.ts`). Las de antes del 31-12-2026 no lo guardan: añade a `META_ANTES` el punto que da el informe si el circuito aún no está. **Cambia los resultados de ese circuito**: mide la pole con varias semillas, los adelantamientos y las carreras en 3D antes y después, como al corregir el eje.

**Eje con pocos puntos al mover la meta.** `trasladar-meta.ts` lo escribe cada 3 m y añade `suavizado` (metros) a `data/circuitos/ID.json`, para que la curvatura y la física no cambien. Si cambian, se para. Un circuito nuevo que pase por aquí va también en `tests/trasladar-meta.test.ts`, con sus datos originales en `tests/originales-meta/`.

**Pilares medidos.** Si un puente está en curva, en boxes o cruza en oblicuo, mide los pilares en la foto y decláralos: `right` y `left`, en metros desde el eje a lo largo del tablero; `angle`, los grados que se adelanta el lado derecho; y `cantilever`, el lado que acaba en voladizo. Así se dibuja donde se dice, sin buscar sitio. En el juego normal se descarta si un pilar pisa la pista ensanchada de las vistas aéreas, y en desarrollo sale un aviso en la consola. Lo mismo pasa con el extremo en voladizo, aunque no lleve pilar: con pista de 13 m tiene que acabar a 12,6 m del eje o más (Shanghái). Un puente de carretera lleva además `width`, los metros de fondo de la calzada.

**Voladizos.** Un voladizo declarado ya no se alarga para caber: su extremo queda donde se mide en la foto. Si el primer intento no cabe, el reintento solo mira los pilares, porque el tablero va por encima de la pista; por eso la cota de 12,6 m del párrafo anterior no obliga al extremo: si queda más cerca del eje, se dibuja tal cual (Shanghái recupera así sus ocho pórticos). Solo cambia el dibujo; la simulación no se toca.

**Gradas.** Las de OSM salen solas. Las que falten van en `straightStands` (rectas: metro frente a su centro, lado, separación del asfalto, largo, fondo y giro) o en `grandstands` (siguen la curva). Las que sobren se quitan con `noStandZones`: `[s0, s1, lado]`.

**Hierba seca.** Si la hierba y la grava se confunden, contrasta con la de Esri. Si ahí está verde, declárala en `fuentes.json` con otra clave, llévala a la foto principal con `rectifica` (admite `dx` y `dy` por nudo) y pon `"hierba":"CLAVE"` en el fichero de `colores.py` (Portimão). Dos fotos no suelen casar con un solo desplazamiento: mídelo en toda la vuelta.

**Alturas de la pista.** Mira de dónde sale `relieve` en `data/circuitos/ID.json`: el de «terrarium» es de satélite y cuenta árboles y edificios. `npx tsx scripts/reconstruccion/relieve-eje.ts ID` lo compara con el suelo y, con `--aplicar`, lo cambia (Spa: hasta 10 m de error). Usa `suelo` o `alturas` de `fuentes.json`; sin LIDAR, `--mundial`, que en ciudades no vale. Una fuente nacional también puede fallar: en Imola, TINITALY se iba 14 m y la delató el modelo mundial. Un modelo del suelo quita los puentes: donde la pista cruza por encima de una carretera sale un hoyo (Nürburgring, 7 m). La herramienta avisa; decláralo en `pasosInferiores` y recorre la vuelta a bordo. Solo es dibujo, pero lo ven todos los jugadores: pasa después `control.mjs`.

**Relieve.** Pon `"relieveSuave":true` en todos los perfiles si hay tramos próximos con desnivel.

**Calles pegadas a distinta altura.** `relieveSuave` no basta si dos tramos pasan a menos de 36 m con más de 1 m de desnivel: el terreno de uno levanta el otro (horquilla de Mónaco). Pon `"escalones":true` en todos los perfiles. No admite peraltes. Las costuras, fuera de los tramos paralelos: el ancho se mediría contra el de enfrente.

**Agua junto a la pista.** La malla de relieve de los tramos es rectangular y tapa el río o el lago. Pon `"orilla":true` en todos los perfiles y baja donde el entorno marca agua (Montreal). Míralo desde arriba: si hay mucho desnivel deja un pliegue, y por eso Interlagos no lo lleva.

**Dos fotos.** Si una tiene mejor detalle y la otra la configuración de carrera, mide el desfase entre las dos en toda la vuelta, lleva la segunda a la primera con `rectifica` y declara la otra como `contraste` (Montreal: la aérea sin hojas enseña los bordes que tapan los árboles).

## Al terminar

- Mira cada curva en `/vuelta.html?circuito=ID&metro=N`, aérea y a bordo. Sin GPU, cada toma tarda unos segundos: lánzalas en segundo plano.
- Escribe `docs/RECONSTRUCCION-ID.md` con las medidas y lo que quede estimado o sin comprobar.
- Añade el circuito a `muestras.npz` con `borrador.py aprender`, que conserva los demás circuitos.

Los contactos de `comprobar` con pocos puntos suelen ser roces de una defensa con el borde de una superficie. El alcance y los límites de esa medida están en [ENTORNO.md](ENTORNO.md).

Monza y Barcelona se hicieron con un flujo anterior, dibujando en píxeles. Sus guías están en `docs/archivo/reconstruccion/`.

## Herramientas de Monza sin uso

Decisión del 31-12-2026: **retirarlas**, en una PR aparte que borre también sus comandos de `package.json`. Esta decisión no borra código.

Ninguna de estas herramientas aparece en el flujo de la tabla de arriba, ni en `scripts/check.sh`, ni en los tests de `npm test`. Comprobado con `grep` sobre todo el repositorio, fuera de `docs/archivo/` y de `PENDIENTES.md`: solo se citan entre ellas, en su propio comando de `package.json` o en esta guía. No se han ejecutado en esta revisión: sus salidas van a `comparativas-locales/`, que no está en git.

| Herramienta | Archivos | Quién la usa | Decisión |
|---|---|---|---|
| `corregir` | `corregir.mjs`, `corregir.py` | `corregir.py` lo importan `continuidad`, `exteriores`, `geometria`, `lote` y `semantica`. Su comando no lo llama nadie | Retirar con la familia |
| `continuidad` | `continuidad.mjs`, `.py`, `.html` | Solo su comando | Retirar |
| `geometria` | `geometria.mjs`, `.py`, `.html` | Solo su comando. Su `.py` importa `semantica.py` | Retirar |
| `semantica` | `semantica.mjs`, `.py`, `.html` | `geometria.py` y `transferir.py`, que también se retiran | Retirar |
| `transferir` | `transferir.py` | Nadie. Aplicaba el clasificador de Monza a otro circuito. Ningún comando actual lo llama | Retirar |
| `exteriores` | `exteriores.mjs`, `.py`, `.html` | Solo su comando, y `docs/archivo/reconstruccion/AJUSTE.md` | Retirar |
| `lote` | `lote.mjs`, `lote.py`, y `publicar-lote.mjs` con `panel-lote.html` (`circuito:panel-lote`) | Solo sus comandos. Escribe en `comparativas-locales/monza-ajuste/` | Retirar |
| `superficies` | `superficies.mjs` | Solo su comando | Retirar |

Las que son de Monza leen `src/ui/map3d/monza.ts` o sus datos (`guias-monza.json`, el id `monza` por defecto, o `monza-ajuste/` en `comparativas-locales/`). `corregir.py` y `semantica.py` no leen Monza: los usan las demás de la lista.

**Se quedan**: `evaluar.ts` y `anchura.ts`, que usa `tests/reconstruccion.test.ts`; `registro.ts`, que usa `tests/percances-3d.test.ts` e importa `src/ui/map3d/monza.ts`; y `src/ui/map3d/monza.ts`, que usa el juego.

Retirar el código no borra las salidas locales de `comparativas-locales/`: no están en git y se quedan donde están. El código sigue en el historial: `f957bd4` (21-12-2026) lo añadió y `fa9a890` (25-12-2026) lo modificó.
