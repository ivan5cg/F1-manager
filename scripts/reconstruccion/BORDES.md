# Bordes automáticos y anotación en metros

Flujo usado en Hungaroring, Zandvoort y Spa. Los scripts miden las líneas blancas y los agentes solo anotan lo que hay fuera de ellas, en metro de vuelta y lateral, sin calcular píxeles. Todo se ejecuta desde la raíz después de `npm run circuito -- preparar ID`.

## 0. Fuente de la foto

`foto.py` usa Esri salvo en los circuitos de su tabla `FUENTES`, que llevan la ortofoto oficial del país. Es preferible cuando existe: PDOK da 8 cm en los Países Bajos, frente a los 50 cm de Esri en Hungaroring. Spa usa la ortofoto de Valonia de primavera de 2026 (SPW), que se descarga por recuadros. Fija una edición con año y no la «actual», para que la medida se pueda repetir. Si la red bloquea una fuente, busca otra oficial permitida antes de seguir.

## 1. Encaje y bordes

```sh
python -B scripts/reconstruccion/bordes.py ID --encaje    # propone lat, lon, rot y scale
npm run circuito:preparar-vuelta -- ID                    # tras copiar la propuesta en datosCircuitosEditor.ts
python -B scripts/reconstruccion/bordes.py ID --aplicar   # escribe izq, der y uniones
```

- Comprueba el encaje antes de repartir. Si el centro medido se aleja del eje más de 2 m de media, corrige la georreferencia. Solo la usan el editor y la reconstrucción.
- `bordes.py` avisa de los cortes con poca confianza. Míralos en la foto y fíjalos en `guias-bordes-ID.json` como `[metro, izq, der]`, con `null` en el lado que quede libre. Suele fallar en boxes, bajo puentes y donde una escapatoria tiene el mismo tono que la pista.
- En los pianos anchos de bloques el detector se va al centro del bloque, y en las curvas peraltadas la sombra del muro tapa la línea. Los cortes no salen como dudosos: mira `regla.png` en todos los pianos y peraltes y fija ahí las guías.
- Si una curva mide más de 17 m sobre la normal y la foto lo confirma, declara `anchoMax` en ese tramo del manifiesto de la vuelta. No subas el límite general.

## 2. Borrador automático

```sh
python -B scripts/reconstruccion/borrador.py ID         # propone gravas, escapatorias claras y pianos
python -B scripts/reconstruccion/borrador.py ID medir   # solo circuitos incluidos en muestras.npz
python -B scripts/reconstruccion/borrador.py aprender zandvoort spa   # rehace muestras.npz, con las fotos en local
```

1. Lanza el comando después de `bordes.py`. Escribe `capas/TRAMO.json` con `"borrador":true` en los tramos sin anotar.
2. Corrige dos o tres tramos variados contra `regla.png`, completos, con sus escapatorias, y quita la marca `borrador`. Lo que quede sin anotar se aprende como «resto».
3. Repite el comando. Aprende de los tramos revisados y rehace los que siguen en borrador, sin tocar los demás.
4. Revisa `comparativas-locales/ID/dudas.png`: bordes con poca confianza y piezas inseguras. «Sin poner» indica que no se ha incluido.

| Prueba, siempre sin el tramo medido | Gravas: encuentra / acierta | Pianos: encuentra / acierta |
|---|---|---|
| Spa, aprendiendo solo de Zandvoort | 59 % / 84 % | 100 % / 62 % |
| Spa, con otros dos tramos suyos | 85 % / 89 % | 91 % / 70 % |
| Zandvoort, con sus otros nueve tramos y tres de Spa | 88 % / 67 % | 80 % / 86 % |

Las gravas se miden en superficie y los pianos en longitud. Son cifras tomadas con tres tramos de Spa anotados. Después, en los otros 14, encontró 36 de 37 pianos y 13 de 16 gravas, y fueron correctos 41 de 49 pianos y 13 de 24 gravas propuestas. `muestras.npz` incluye ya las dos vueltas completas. Las escapatorias aciertan entre el 39 y el 66 % y por eso casi todas van a dudas. Las defensas y los viales siguen a mano. La hoja de dudas no garantiza que no falte nada: mira también la regla de cada tramo.

## 3. Anotaciones

```sh
python -B scripts/reconstruccion/capas.py ID regla            # foto enderezada con regla de metros
python -B scripts/reconstruccion/capas.py ID aplicar TRAMO    # escribe el perfil y dibuja la comprobación
python -B scripts/reconstruccion/capas.py ID casar            # une las defensas en las costuras
```

La fuente es `scripts/reconstruccion/capas/TRAMO.json` y el formato está en la cabecera de `capas.py`. No edites a mano en `data/tramos` las capas que escribe la herramienta. Después de `casar` hay que repetir `aplicar`. En el interior de una curva cerrada la regla repite la imagen: contrasta con `foto.png`.

## 4. Campos nuevos del perfil

| Campo | Efecto |
|---|---|
| `uniones` | Laterales `[izq, der]` medidos en las dos costuras. Evita saltos entre tramos. |
| `zonaSegura` | Área entre la calzada y la primera defensa. No se dibuja. Aleja árboles, torres y pantallas. La calcula `aplicar`. |
| `relieveSuave` | Reparte la altura del terreno entre tramos próximos con desnivel. Se declara en toda la vuelta y no cambia la cota junto a la pista. |

Los tres son opcionales. Sin ellos el resultado no cambia.

`pintura` en `capas/TRAMO.json` dibuja escapatorias de color. Cada pieza recorta las anteriores, así que se anotan de abajo arriba.

En `capas/TRAMO.json`, cada piano admite un quinto valor opcional con el largo del bloque en metros (1,5 si falta).

Los peraltes se miden con `peraltes.py ID --aplicar` donde hay un modelo de alturas de 0,5 m (de momento, solo Zandvoort). No se anotan: salen de `bankings` en `data/visuales/ID.json`. La malla de los tramos sigue la misma cota que los coches, la mantiene hasta 7 m por fuera de la calzada y la devuelve al terreno a 24 m del eje.

## 5. Comprobaciones

- `node scripts/reconstruccion/carrera-boxes.mjs ID [semilla] [--fotos]` corre una carrera entera en el mapa 3D con los tramos y sigue a cada coche. Avisa si toca una defensa, si da un salto en boxes o si se dibuja fuera de la calzada. Tarda medio minuto y sirve en todos los circuitos. Pásalo siempre: el carril del juego puede cruzar por otro sitio que el real. Con `--fotos` captura una parada en `comparativas-locales/ID/carrera/`.
- `node --import tsx scripts/reconstruccion/carril-boxes.mjs ID` hace solo la comprobación de defensas, y solo donde el carril es el real.
- `node --import tsx scripts/reconstruccion/zona-segura.mjs ID` lista los objetos entre la pista y la primera defensa, también sobre césped. `circuito:entorno` solo mira pista y escapatorias.
- `python -B scripts/reconstruccion/franjas.py ID` compara por color los 25 m de cada lado. Es orientativo: sombras, obras, gradas y árboles introducen error. Sirve para comparar el antes con el después, no como nota absoluta.
- `CIRCUITO_NAVEGADOR=chrome` hace que `capturar-vuelta`, `auditar-entorno` y `zona-segura` usen el Chrome instalado con la GPU, mucho más rápido. Usa el mismo navegador en las dos fases. En PowerShell: `$env:CIRCUITO_NAVEGADOR="chrome"`.
- `npm run circuito -- validar ID N` acepta el número de lote. Los lotes se pueden validar a la vez en procesos distintos.
