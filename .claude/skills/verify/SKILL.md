---
name: verify
description: Comprueba un cambio de Muro de Boxes usándolo de verdad, en el navegador y con la simulación. Úsala antes de subir un cambio que afecte a la interfaz, al 3D o a la carrera.
---

Funciona en un clon limpio y sin pantalla: `npm ci` y listo. Playwright y Chromium ya están en las sesiones en la nube.

| Qué ha cambiado | Cómo verlo |
|---|---|
| Interfaz o flujo del juego | `node scripts/probar-juego.mjs ID [vueltas]` juega un gran premio suelto desde el menú: simula las sesiones previas, pasa la reunión, corre y pide una parada. Deja capturas en `comparativas-locales/juego/` |
| Mapa 3D, boxes o trazado | `node scripts/reconstruccion/carrera-boxes.mjs ID --fotos` corre una carrera entera, sigue a cada coche y fotografía una parada |
| Un punto concreto de la pista | `/vuelta.html?circuito=ID&metro=N` con `npm run dev` (solo circuitos reconstruidos) |
| Simulación | `npx tsx scripts/finde.ts silverstone 42 --resumen`, dos veces: con la misma semilla tiene que salir igual |

Mira las capturas, no solo la salida: un fallo de dibujo no da error. Sin GPU cada imagen 3D tarda segundos; lanza las tandas largas en segundo plano.

Prueba también algo que deba fallar o el caso límite de lo que has tocado (otro circuito, lluvia, boxes a la izquierda). Enseña al usuario una captura o la salida.
