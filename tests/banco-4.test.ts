import { benchCircuits } from "./banco";
// Las Vegas, semillas 1–6 antes del tráfico en boxes (fe63199): 58, 64, 56, 63, 53 y 51 pases.
benchCircuits([{ id: "lasvegas", pass: 57.5, seeds: 6 }, { id: "bahrein", pass: 88.3, seeds: 6 }]);
