// El tiempo elegido por el jugador (gran premio suelto y campeonato a medida) en lugar del que había salido.
import type { GpWeather } from "./season";
import type { Scenario } from "./weather";
import type { WeekendState } from "./weekendInfo";

/** Cambia el tipo de día de cada jornada (las semillas de cada día se mantienen). */
export function applyDaysWeather(st: WeekendState, tiempo: GpWeather) {
  const plan: Record<Exclude<GpWeather, "clima">, Scenario> = { seco: "seco", variable: "chubascos", lluvia: "llovizna" };
  if (tiempo !== "clima") st.days.forEach((d) => (d.scenario = plan[tiempo]));
}
