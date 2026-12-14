# Plan: revisión del paddock 3D (10-12-2026)

Revisión hecha jugando `?paddock=prueba` en Chromium (WebGL por software, 1280×720 y 412×880) con vista aérea, tercera y primera persona, garaje, terraza del hospitality, noche con lluvia y un encuentro con piloto. Sin errores de consola.
Los FPS que marcó el panel (10-19) no son representativos: eran de render por software. Hay que medir en móvil real.

Lo que se ve bien y no hay que tocar: interiores (garaje y hospitality), libreas por equipo, cielos y clima, textos de los encuentros, controles táctiles.

URLs de prueba útiles:

```
/?paddock=prueba&circuito=silverstone&q=2                           vista aérea
/?paddock=prueba&circuito=arabia&q=0&modo=tercera&encuentros=1      encuentro con piloto
/?paddock=prueba&circuito=monaco&q=2&modo=primera&hora=tarde        primera persona
/?paddock=prueba&circuito=singapur&hora=noche&lluvia=true           noche y lluvia
/?paddock=prueba&interior=garaje   (también hospitality_terraza, oficina_tecnica, sala_prensa, direccion_carrera)
```

Ficheros principales: `src/paddock/escena.ts` (escena), `entorno.ts` (suelo, vegetación, cielo, líneas), `mundo.ts` (garajes y edificios), `personajes.ts` y `atuendos.ts` (gente), `interiores.ts`, `prueba.ts` (diálogos y banco de pruebas), `paddock.css` (interfaz).

Quedan: medir en móvil (M8), la gente de prensa y aficionados (M1) y el estilo plano del resto de paneles (M9).

---

## Hecho (10-12-2026, rama `claude/lucid-davinci-dv8d52`)

- **M1 · Calle del paddock**: `calle.ts` (plan determinista) y `calle3d.ts` (un `InstancedMesh` por tipo): maletas con el color del equipo, carros, cables, conos, scooters, palets, vallas y ~90 marcas de suelo (goma, manchas, parches). Las puertas de los garajes quedan libres y el A* sigue llegando a todas (`tests/paddock-calle.test.ts`). Densidad de marcas ligada a la calidad.
- **M2 · Identidad por circuito**: `fondo.ts` y `fondo3d.ts`. Skyline con ventanas que se encienden de noche, puerto y yates en Mónaco, mar en Yeda, casinos en Las Vegas, montes, y lonas «GP de … · 2026» en los muros del recinto (`tests/paddock-fondo.test.ts`).
- **M3 · Garajes ajenos**: `garajes3d.ts`, un monoplaza instanciado por plaza y 1-2 mecánicos con dos posturas y balanceo desfasado (5 draws en total). Rótulos más grandes con contorno; el del jugador, con fondo del color del equipo y marco blanco.
- **M4 · Gente**: polos y camisas de jefe con más tonos y altura y complexión variables por figurante. El rombo flotante sobre pilotos y jefes se probó y se quitó: parecía de los Sims y repetía las etiquetas con nombre.
- **M5 · Luz**: sombra más suave y algo más de luz ambiente de día, pantallas de crono con GP, hora, próxima sesión, pista y orden de constructores, y sombras de contacto bajo objetos de la calle y monoplazas.
- **M6 · Panel de FPS**: solo con el botón FPS o `?bench=1`; el botón «Roles» pasa al panel; barra superior compacta a 412 px; el panel se oculta con un diálogo abierto.
- **M7 · Cámara en los encuentros**: encuadre de los dos interlocutores según el aspecto de pantalla y proyección desplazada (`setViewOffset`) para dejar libre la zona del panel; en horizontal el panel va a la derecha.
- **M8 (parte)**: fusión de las submallas de color liso de cada pieza instanciada (`mundo.ts`, `fusionarSubmallas`). Silverstone q2 a 1280×720: de 279 a 247 draws; con M1-M5, 270. Medidor: `node scripts/paddock/draws.cjs "<url>" ancho alto puerto`.

**Resto de M1 (hecho)**: la mitad de los periodistas llevan cámara de TV al hombro (la otra mitad, micrófono; los fotógrafos ya llevaban réflex) y hay un aficionado por equipo (rol `aficionado`) con la camiseta o sudadera de su equipo, gorra y pase verde de invitado, que pasea por delante de los garajes, la plaza y el quiosco. Salen con la carga alta (25-40 personas).

## Mejora visual V1-V4 (10-12-2026)

Tras medir en el móvil (60 FPS con q2 y 40 personas), salto de calidad visual sin tocar la simulación:

- **V1 · Posprocesado** (`post3d.ts`): en q2, búfer HDR con resplandor y gradación de color (curva suave, tinte por hora y clima, viñeta ligera); en q3, nuevo nivel, además oclusión ambiental GTAO a media resolución. La calidad 3 de Ajustes llega al paddock. Si el móvil no admite el búfer HDR, se desactiva solo; si baja de 28 FPS, la calidad baja sola.
- **V2 · Suelo** (`suelo3d.ts`): textura macro de todo el recinto pintada por zonas de `data/paddock.json` (pit lane con boxes, losas y rejilla delante de los garajes, losas de piedra en plaza y acceso, rodadas, parches, grietas y registros en el paseo, plazas pintadas bajo los camiones, suciedad junto a los muros) y árido en relieve que se repite cada 4 m.
- **Noche** (`noche3d.ts`): la luz del cielo HDR iluminaba de noche como una tarde. Ahora baja, los focos del estadio iluminan de verdad y cada farola tiene halo y charco de luz cálida en el suelo.
- **V3 · Garajes** (`garajesDetalle3d.ts`): monitores con telemetría en movimiento, tira LED del color del equipo en el dintel y luces del techo encendidas también de día.
- **V4 · Cielo** (`cielo3d.ts`): capa de nubes que se mueve con el viento y cambia de color con la hora y el clima.

Queda medir en el móvil el coste de q2 y q3 con estos cambios.

Detalles y vida (`detalles3d.ts`, una llamada de dibujo por tipo):
- **D1**: coche de exposición del equipo del jugador en una peana giratoria con anillo LED y placa, tras los torniquetes.
- **D2**: banderas de los equipos ondeando con el viento a ambos lados del acceso (onda en el sombreador de vértices).
- **D3**: tres carritos eléctricos que recorren el carril de servicio y frenan si el jugador se les cruza.
- **D4**: arco de entrada con el nombre del GP sobre los torniquetes, y césped con textura fuera del recinto.

## M8 · Rendimiento (medido en móvil el 10-12-2026)

Medido en el móvil del autor (Android, PWA instalada) en Arabia Saudí, calidad q2 y carga de 40 personas: **60-67 FPS, mínimo 60**, 301-325 draws, 390-450k triángulos y 26 MB de memoria. Va sobrado; no hace falta bajar nada.
Las cifras salen con el botón FPS: en partida, con Ajustes → «Mostrar rendimiento del 3D» (o `?bench=1`, que se recuerda hasta `?bench=0`).

Queda, solo si un móvil más modesto no llega: LOD de los coches del garaje propio y bajar la densidad de la calle en q0.

## M9 · Interfaz de diálogos (ya hecho el 10-12-2026)

Etiquetas de efecto planas bajo el texto de cada opción, sin reborde lateral ni degradado, línea del piloto fija y scroll solo en las opciones (`paddock.css`, clases `.pdk-dlg-*` y `.pdk-pill`).
Queda por decidir si las etiquetas deben ser solo texto de color sin fondo, y revisar el resto de paneles del paddock (`fueraTemporada.ts`, gala, mercado) con el mismo criterio plano. La píldora de `fueraTemporada.ts:236` usa otro estilo.

---

## Pautas para quien lo haga

- Seguir `AGENTS.md`: todo en español, simulación determinista (el paddock no debería tocar `src/sim/`), `npm run check` y el test que toque.
- No añadir modelos grandes: `.glb` con Draco y texturas en WebP o KTX2.
- Comprobar visualmente con las URLs de arriba, en desktop y en 412 px de ancho.
- Al terminar un bloque, quitarlo de este plan y anotarlo en `PENDIENTES.md` o en el plan que corresponda.
