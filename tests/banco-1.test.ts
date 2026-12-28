import { benchCircuits } from "./banco";
// Mónaco, semillas 1–6 antes del tráfico en boxes (fe63199): 4, 4, 38, 18, 7 y 11 pases.
benchCircuits([{ id: "monaco", pass: 13.67, seeds: 6 }, { id: "monza", pass: 76 }]);
