// Dibuja fotogramas del radar en segundo plano (Web Worker): la animación pide muchos (uno cada 15 s de reloj) y cada
// uno cuesta de 10 a 80 ms. Recibe el fotograma ya interpolado y devuelve sus bandas de color (un byte por píxel).
import { renderField, toBands } from "./radar";
import type { RadarJob } from "./radarAnim";

self.onmessage = (ev: MessageEvent<RadarJob>) => {
  const { key, frame, cx, cy, R, S } = ev.data;
  const bands = toBands(renderField(frame, cx, cy, R, S));
  (self as unknown as Worker).postMessage({ key, bands }, [bands.buffer]);
};
