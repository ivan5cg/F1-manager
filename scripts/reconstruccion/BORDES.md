# Bordes automáticos y anotación en metros

Flujo usado en Hungaroring. Los scripts miden las líneas blancas y los agentes solo anotan lo que hay fuera de ellas, en metro de vuelta y lateral, sin calcular píxeles. Todo se ejecuta desde la raíz después de `npm run circuito -- preparar ID`.

## 1. Encaje y bordes

```sh
python -B scripts/reconstruccion/bordes.py ID --encaje    # propone lat, lon, rot y scale
npm run circuito:preparar-vuelta -- ID                    # tras copiar la propuesta en datosCircuitosEditor.ts
python -B scripts/reconstruccion/bordes.py ID --aplicar   # escribe izq, der y uniones
```

- Comprueba el encaje antes de repartir. Si el centro medido se aleja del eje más de 2 m de media, corrige la georreferencia. Solo la usan el editor y la reconstrucción.
- `bordes.py` avisa de los cortes con poca confianza. Míralos en la foto y fíjalos en `guias-bordes-ID.json` como `[metro, izq, der]`, con `null` en el lado que quede libre. Suele fallar en boxes, bajo puentes y donde una escapatoria tiene el mismo tono que la pista.
- Si una curva mide más de 17 m sobre la normal y la foto lo confirma, declara `anchoMax` en ese tramo del manifiesto de la vuelta. No subas el límite general.

## 2. Anotaciones

```sh
python -B scripts/reconstruccion/capas.py ID regla            # foto enderezada con regla de metros
python -B scripts/reconstruccion/capas.py ID aplicar TRAMO    # escribe el perfil y dibuja la comprobación
python -B scripts/reconstruccion/capas.py ID casar            # une las defensas en las costuras
```

La fuente es `scripts/reconstruccion/capas/TRAMO.json` y el formato está en la cabecera de `capas.py`. No edites a mano en `data/tramos` las capas que escribe la herramienta. Después de `casar` hay que repetir `aplicar`. En el interior de una curva cerrada la regla repite la imagen: contrasta con `foto.png`.

## 3. Campos nuevos del perfil

| Campo | Efecto |
|---|---|
| `uniones` | Laterales `[izq, der]` medidos en las dos costuras. Evita saltos entre tramos. |
| `zonaSegura` | Área entre la calzada y la primera defensa. No se dibuja. Aleja árboles, torres y pantallas. La calcula `aplicar`. |
| `relieveSuave` | Reparte la altura del terreno entre tramos próximos con desnivel. Se declara en toda la vuelta y no cambia la cota junto a la pista. |

Los tres son opcionales. Sin ellos el resultado no cambia.

## 4. Comprobaciones

- `node --import tsx scripts/reconstruccion/zona-segura.mjs ID` lista los objetos entre la pista y la primera defensa, también sobre césped. `circuito:entorno` solo mira pista y escapatorias.
- `python -B scripts/reconstruccion/franjas.py ID` compara por color los 25 m de cada lado. Es orientativo: sombras, obras, gradas y árboles introducen error. Sirve para comparar el antes con el después, no como nota absoluta.
- `CIRCUITO_NAVEGADOR=chrome` hace que `capturar-vuelta`, `auditar-entorno` y `zona-segura` usen el Chrome instalado con la GPU, mucho más rápido. Usa el mismo navegador en las dos fases. En PowerShell: `$env:CIRCUITO_NAVEGADOR="chrome"`.
- `npm run circuito -- validar ID N` acepta el número de lote. Los lotes se pueden validar a la vez en procesos distintos.
