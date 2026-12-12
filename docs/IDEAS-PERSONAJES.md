# Ideas para seguir mejorando los personajes del paddock

Punto de partida (diciembre de 2026, PR #193): cuerpos modulares CC0 de Quaternius, 13 clips básicos y 15 clips de
gestos hechos con Blender (`scripts/blender/gestos.py`), accesorios en el puño (paraguas, micro, réflex, móvil),
boca por sílabas y cabeceos al hablar y escuchar. Aquí se recoge lo que falta y lo que daría el salto de calidad,
ordenado de más a menos impacto.

## 1. Captura de movimiento en lugar de llaves a mano

Hoy cada gesto son unas pocas llaves con IK escritas en código: correctos, pero algo rígidos. Con captura de
movimiento real el salto de naturalidad es enorme.

- Buscar bibliotecas con licencia que permita meterlas en el repo: CMU Motion Capture (uso libre), las animaciones
  CC0 de Quaternius que aún no usamos y otras CC0 o CC-BY. Comprobar siempre la licencia y dejarla en
  `public/assets/LICENCIA-*.txt`.
- Pasarlas (retarget) al esqueleto modular en Blender y, encima, poner los accesorios con IK como ya hace
  `gestos.py`.
- Clips que más se notarían: andar con paraguas y con prisa, encogerse de hombros, señalar, reír, cruzar los
  brazos con peso, apoyarse en una barrera, consultar el reloj, dar la mano y abrazar (gala y podio).

## 2. Esqueleto con cara: visemas y expresiones

Las cabezas actuales no tienen huesos ni formas de la cara. La boca se hace moviendo vértices a mano (caras
procedurales) o bajando la mandíbula (cabezas con foto, sin interior oscuro).

- Cabezas con *shape keys* tipo ARKit o visemas (A, E, O, M/B/P, F/V…): boca que pronuncia, cejas, sonrisa,
  ceño, parpadeo de verdad.
- Opciones: generar cabezas con MakeHuman / MPFB dentro de Blender (CC0), o un sistema estilo Ready Player Me
  (revisar la licencia antes).
- Sincronizar los visemas con el texto del diálogo: de letras a visemas es sencillo y no hace falta audio.
- Expresiones según el encuentro: enfado si la charla va mal, sonrisa si va bien (el resultado del diálogo ya lo
  sabemos en `dialogos.ts`).

## 3. Mirada y colocación en las conversaciones

Hecho (diciembre de 2026):

- Turnos de palabra coordinados (`turnoCorrillo` en `gestos.ts`): en cada corrillo habla uno a la vez, nunca
  repite turno seguido, y los demás escuchan (y asienten). Quien habla mira a uno de los oyentes y cambia a mitad
  de turno.
- Charlas improvisadas: quien se para a hablar junto a gente parada (a menos de 2,4 m) charla con ella por turnos;
  si está solo y hay alguien parado a menos de 3,8 m, se acerca hasta 1,3 m en lugar de hablar al aire.
- Cabeza (`giroCabeza`, hasta ±1,15 rad) y algo de cuerpo (45 %) hacia quien habla. En los encuentros, el NPC
  mira al avatar y el avatar al NPC.
- Distancia de charla del abordaje: 1,4 m (antes 1,9 m).
- En `?paddock=prueba`, para revisar: `__pdk.conversaciones()` (grupos, quién habla y giro de cabeza frente a
  dónde queda el interlocutor), `__pdk.personas()` (rol, posición, clip y flash de cada uno) y
  `__pdk.mirarHacia(punto)` (gira la cámara a pie hacia un punto).

Falta:

- Que los ojos (iris) sigan al interlocutor: en las caras procedurales basta con mover los vértices del iris.
- En primera persona, que la cámara se acerque un poco al interlocutor.

## 4. Más gestos y accesorios

- Periodista que entrevista de verdad: que el micro apunte a la boca de quien tiene delante (hoy apunta al frente).
- ~~Flash del fotógrafo~~: hecho, flash de zapata en la réflex y destello en los cuatro disparos de
  `foto_disparar` (`destelloFlash`). Falta que apunte hacia algo interesante (coche, piloto).
- Cámara de TV con funda de lluvia y foco encendido de noche.
- Mecánicos con herramientas (pistola de tuercas, rueda), ingenieros con portátil, VIP con copa.
- Pilotos: casco en la mano o bajo el brazo, botella de agua, firmar autógrafos a los aficionados.
- Aficionados: banderas, gorras de su equipo, hacer fotos con el móvil, pedir autógrafos.
- Paraguas que se cierra y se abre al entrar y salir de los interiores.

## 5. Herramientas para revisar mejor

- Una página de prueba `?paddock=prueba&gestos=1` con todos los personajes en fila mostrando cada clip y cada
  accesorio, con botones para pasar de uno a otro. Hoy se revisa con un guion de Playwright fuera del repo.
- Grabar vídeo o GIF de unos segundos en vez de fotogramas sueltos: los tirones al mezclar clips, los pies que
  patinan y los tiempos raros solo se ven en movimiento.
- Llevar al repo el banco de capturas (`scripts/paddock/`). Playwright ya es dependencia de desarrollo
  (`npm install` y luego `npx playwright install chromium`, que trae también ffmpeg para grabar vídeo con
  `recordVideo`); falta pasar el guion al repo.
- Imágenes de cada clip en `docs/blender/` con `gestos.py --muestras`, como hace `construye.py` con las piezas.

## 6. Entorno de trabajo

- Hecho: Blender 5.3.1 instalado (winget) en `C:\Program Files\Blender Foundation\Blender 5.3`, en el PATH del
  usuario, con la RTX 4060 Ti disponible para Cycles y EEVEE. Los dos guiones admiten el separador `--`:
  `blender -b --python scripts/blender/gestos.py -- --muestras carpeta` y
  `blender -b --python scripts/blender/construye.py -- --solo paddock/interiores`. El módulo `bpy` de
  `requirements.txt` sigue sirviendo. Falta probar complementos de retarget para el punto 1.
- ~~`npm test` no encuentra los tests en Windows~~. Hecho: `npm test` usa `scripts/tests.mjs`, que hace la lista
  de `tests/*.test.ts` en Node (el comodín no se expande en cmd y Node 20 no admite comodines en `--test`).
- Reglas claras de qué activos se pueden leer y escribir (`.claude/settings.json`) para no tener que pedir permiso
  a mitad de tarea.

## 7. Rendimiento en el móvil

Más huesos, triángulos y clips cuestan fotogramas. Antes de meter caras con formas o mocap pesado:

- Medir en el móvil (q0, q1 y q2 con 40 personas) el coste de los gestos actuales.
- LOD de cara: visemas solo a menos de unos 6 m; de lejos, cabeza sin formas.
- Comprimir los clips (cuantizar con meshopt) si los `gestos_<sexo>.glb` crecen; ahora pesan unos 300 KB cada uno.
- Reducir la frecuencia de animación de la gente lejana todavía más, como ya se hace por distancia.

## 8. Mantenimiento

- Si se vuelve a ejecutar `scripts/prepara_personajes_modulares.py`, hay que ejecutar después
  `scripts/blender/gestos.py`: el primero rehace `ropa.json` y borra la sección `gestos`. Lo ideal es que el
  primero conserve esa sección o llame al segundo.
- Los clips de gestos se calculan sobre los clips base: si cambia `parado`, `andar` o `hablar`, hay que regenerar
  los gestos.
