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

Orden recomendado: M1 → M2 → M3 son lo que más sube la sensación de «paddock real». El resto, por valor decreciente.

---

## M1 · La calle del paddock está vacía

**Problema.** Los interiores están llenos de detalle y la calle es un asfalto plano con pocos props y poca gente (10-12 personas visibles de 25-40).

**Qué hacer.**
- Añadir props de pit lane con `InstancedMesh`: carros de neumáticos, cables y mangueras en el suelo, cajas de herramientas, conos, vallas, carros de equipo.
- Vehículos de servicio (carritos eléctricos, scooters) parados o con rutas cortas.
- Prensa y TV con cámaras al hombro, fotógrafos, aficionados con acreditación al fondo.
- Detalle en el suelo: marcas de goma, manchas de aceite, charcos (con lluvia), parches de asfalto.
- Densidad ligada a `calidad` (q0/q1/q2) para no pasarse en móvil.

**Hecho cuando.** Una captura aérea del pit lane tiene, a ojo, el mismo nivel de detalle que el garaje propio, y el coste en draw calls sube menos de 30 sobre el actual (~250-290).

## M2 · El paddock no tiene identidad por circuito

**Problema.** Silverstone, Mónaco, Singapur y Arabia Saudí muestran el mismo pit lane; solo cambian cielo y vegetación. En Singapur apenas asoma una noria en una esquina.

**Qué hacer.**
- Un fondo reconocible por circuito en `data/paddock.json` (o junto a los datos del circuito): puerto con yates en Mónaco, skyline en Singapur, rascacielos y palmeras en Yeda, campo abierto en Silverstone, etc.
- Reutilizar las siluetas de `src/ui/landmarks.ts` si encajan; si no, bloques procedurales con paleta del circuito.
- Banderas, patrocinadores y vallas con la marca del GP (texto del `CIRCUITS[id]`).

**Hecho cuando.** Sin leer el título, se distingue Mónaco de Silverstone en una captura.

## M3 · Los garajes de los otros equipos son cajas muertas

**Problema.** Solo el garaje propio tiene coches y mecánicos. Los demás son huecos con cajas, y los rótulos de Cadillac y Haas casi no se leen.

**Qué hacer.**
- Un coche y 2-3 mecánicos en cada garaje ajeno, con LOD (instanciado o modelo simple lejos, el real cerca).
- Rótulos legibles (contraste, tamaño, orden) y que el equipo del jugador destaque.
- Animaciones de trabajo desfasadas para que no parezcan clones sincronizados.

**Hecho cuando.** Mirando el pit lane de lejos, cada garaje parece ocupado y el del jugador sigue destacando.

## M4 · La gente se parece demasiado

**Problema.** En vista aérea predominan camisa blanca y pantalón negro; los pilotos y jefes no se distinguen a distancia.

**Qué hacer.**
- Más variedad de ropa y colores en `atuendos.ts` (no solo por oficio: tonos, gorras, chalecos de prensa, acreditaciones).
- Marcador flotante discreto para pilotos y jefes (nombre o chapa con el color del equipo) visible a distancia.
- Variar altura y complexión dentro de un rango pequeño.

## M5 · Iluminación y sombras duras

**Problema.** De día las sombras son muy negras y planas; los paneles de pantalla del paddock se ven como huecos negros.

**Qué hacer.**
- Suavizar sombra (bias, radio, intensidad) y subir la luz ambiental o el rebote del suelo.
- Dar contenido a las pantallas de crono (textura canvas con la tabla de tiempos del momento) o una luz emisiva tenue.
- Probar oclusión ambiental falsa (sombras de contacto bajo coches y props) en lugar de AO real.

**Cuidado.** No perder rendimiento en q0/q1.

## M6 · Panel de FPS y calidad

**Problema.** El panel de depuración (FPS, MÍN, DRAWS, TRIS, calidad, carga, anim) ocupa una esquina entera, y con el diálogo abierto tapa la mitad de la barra superior en móvil.

**Qué hacer.**
- Plegado por defecto en producción; que solo aparezca con el botón FPS o con `?bench=1`.
- En móvil, que no se solape con la barra superior (se vio el título del paddock cortado como «P…»).
- Dejar la calidad (q0/q1/q2) como ajuste normal del juego y el resto como banco de pruebas.

## M7 · Cámara en tercera persona durante los encuentros

**Problema.** El personaje del jugador tapa media pantalla cuando se abre el diálogo, y la cámara queda muy pegada.

**Qué hacer.**
- Al abrir un diálogo, alejar y desplazar la cámara lateralmente para enmarcar a los dos interlocutores, con un travelling corto.
- Reservar la mitad inferior de la pantalla para el panel (en móvil el panel ya ocupa ~45 %).

## M8 · Rendimiento (pendiente de medir en móvil)

Ya anotado en `PENDIENTES.md` («Medir en el móvil»). Datos de esta revisión en software: ~250-290 draw calls y 150-245k triángulos.

**Qué hacer.**
- Medir en un móvil real con q0, q1, q2 y 40 personas.
- Instanciar los props repetidos (barriles, neumáticos, sillas, mesas) y fusionar geometría estática por zona.
- Revisar si las 240k de triángulos del garaje bajan con LOD de coches.

Hacerlo **antes** de M1 y M3, que añaden carga, para tener el presupuesto claro.

## M9 · Interfaz de diálogos (ya hecho el 10-12-2026)

Etiquetas de efecto planas bajo el texto de cada opción, sin reborde lateral ni degradado, línea del piloto fija y scroll solo en las opciones (`paddock.css`, clases `.pdk-dlg-*` y `.pdk-pill`).
Queda por decidir si las etiquetas deben ser solo texto de color sin fondo, y revisar el resto de paneles del paddock (`fueraTemporada.ts`, gala, mercado) con el mismo criterio plano. La píldora de `fueraTemporada.ts:236` usa otro estilo.

---

## Pautas para quien lo haga

- Seguir `AGENTS.md`: todo en español, simulación determinista (el paddock no debería tocar `src/sim/`), `npm run check` y el test que toque.
- No añadir modelos grandes: `.glb` con Draco y texturas en WebP o KTX2.
- Comprobar visualmente con las URLs de arriba, en desktop y en 412 px de ancho.
- Al terminar un bloque, quitarlo de este plan y anotarlo en `PENDIENTES.md` o en el plan que corresponda.
