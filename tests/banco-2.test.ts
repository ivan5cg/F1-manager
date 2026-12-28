import { benchCircuits } from "./banco";
// Hungaroring: 52 hasta el bloque 2 de balanceo (25-12-2026), que baja los adelantamientos a propósito.
benchCircuits([{ id: "hungaroring", pass: 45.3, seeds: 6 }, { id: "silverstone", pass: 75 }]);
