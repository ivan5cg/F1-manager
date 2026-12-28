import { benchCircuits } from "./banco";
// Ola 3: en semillas 1-2 (sin clasif) da 89.0, pero la media en 6 carreras (semillas 101-106) con umbral 1.17 sigue en 58.7.
benchCircuits([{ id: "lasvegas", pass: 89 }, { id: "bahrein", pass: 88.3, seeds: 6 }]);
