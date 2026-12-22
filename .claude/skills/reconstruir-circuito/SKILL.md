---
name: reconstruir-circuito
description: Reconstruye y valida circuitos completos o tramos de Muro de Boxes con ortofotos, pianos, escapatorias, barreras y vistas 3D. Úsala también para reanudar un lote o auditar el entorno.
---

Trabaja desde la raíz de F1-manager y aplica AGENTS.md. Las instrucciones compartidas están en scripts/reconstruccion/OPERACION.md. Conserva el eje de simulación. El objetivo es una vuelta creíble desde el aire y a bordo.

- Si recibiste un lote, lee solo la sección Agente de la guía y comparativas-locales/ID/produccion/lote-N.md. Si falta la ficha, ejecuta `npm run circuito -- estado ID`. Respeta acuerdos.md y edita únicamente los perfiles asignados.
- Si supervisas una vuelta, empieza por `npm run circuito -- estado ID` y la sección Supervisor. Reutiliza el trabajo registrado. Prepara si faltan recursos. Reparte solo si está autorizado. En solitario, procesa los lotes en serie.
- Para un tramo aislado o dudas de formato, consulta solo las secciones necesarias de scripts/reconstruccion/DETALLE.md. Para barreras u objetos invasivos, usa scripts/reconstruccion/ENTORNO.md.
- Antes de cerrar, valida lo editado y registra resultados, incertidumbres y tokens observados o nd. No atribuyas a la IA tareas realizadas por los scripts. No envíes fotos ni informes fuera del equipo.
