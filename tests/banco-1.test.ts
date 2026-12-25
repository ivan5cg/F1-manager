import { benchCircuits } from "./banco";
// Ola 3: en semillas 1-2 (sin clasif) da 5.5, pero la media en 6 carreras (semillas 101-106) con umbral 0.91 sigue en 21.8 (8.8 con clasif).
benchCircuits([{ id: "monaco", pass: 6 }, { id: "monza", pass: 76 }]);
