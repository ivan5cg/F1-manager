const unidad = (x: number) => Math.min(1, Math.max(0, x));

// Tirón corto y retorno más lento de la leva. El signo selecciona la mano.
export function pulsacionLeva(salto: number, edad: number) {
  const t = unidad(edad < 0.045 ? edad / 0.045 : (0.18 - edad) / 0.135);
  return Math.sign(salto) * t * t * (3 - 2 * t);
}

export function cargaRueda(freno: number, balanceo: number, lado: number, velocidad: number) {
  return unidad(0.13 + 0.20 * unidad(velocidad) ** 2 + 0.55 * unidad(freno)
    + 0.34 * balanceo * Math.sign(lado));
}

// Canal W negativo reservado a carrera. Parte entera para carga y graining,
// fracción para la tierra. Las vistas estáticas mantienen W positivo.
export function estadoGoma(carga: number, grain: number, tierra: number) {
  return -(Math.round(unidad(carga) * 63) * 64 + Math.round(unidad(grain) * 63) + unidad(tierra) * 0.5);
}

export function avisoCoche(ala: number, pinchazo: boolean, desgaste: number) {
  if (pinchazo) return "PIN";
  if (ala > 0.004) return "ALA";
  return desgaste >= 0.85 ? "GOM" : "";
}
