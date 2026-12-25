// Manzanas decorativas en metros. Las calles se pintan exclusivamente en el terreno.
const ANCHO = 64, FONDO = 88;

/** Dirección dominante de las fachadas, considerando equivalentes los giros de 90 grados.
 * Desplaza cada familia de calles hacia los huecos entre edificios. Solo al montar la escena. */
export function ejesBarrio(edificios: readonly number[][]) {
  let x = 0, z = 0;
  for (const [, , , , , , giro] of edificios) {
    x += Math.cos(4 * giro);
    z += Math.sin(4 * giro);
  }
  const angulo = Math.atan2(z, x) / 4;
  const c = Math.cos(angulo), s = Math.sin(angulo);
  const norte = new Float32Array(ANCHO / 2), este = new Float32Array(FONDO / 2);
  function penaliza(coste: Float32Array, centro: number, radio: number) {
    const periodo = 2 * coste.length;
    centro -= Math.floor(centro / periodo) * periodo;
    for (let i = 0; i < coste.length; i++) {
      const d = Math.abs(i * 2 - centro);
      coste[i] += Math.max(0, Math.min(8, radio + 6 - Math.min(d, periodo - d)));
    }
  }
  for (const [px, , pz, w, , d, giro] of edificios) {
    const a = Math.abs(Math.cos(giro - angulo)), b = Math.abs(Math.sin(giro - angulo));
    penaliza(norte, px * c - pz * s, (w * a + d * b) / 2);
    penaliza(este, px * s + pz * c, (w * b + d * a) / 2);
  }
  const hueco = (coste: Float32Array) => 2 * coste.indexOf(Math.min(...coste));
  return [c, s, hueco(norte), hueco(este)] as const;
}

// La máscara ya reserva la pista y las bases de los edificios. Las juntas y la
// pintura se filtran por tamaño de píxel para que no parpadeen en la vista general.
export const SUELO_URBANO = `
  vec2 barrio = mat2(uEjes.x, uEjes.y, -uEjes.y, uEjes.x) * vTX - uEjes.zw;
  const vec2 periodo = vec2(${ANCHO}.0, ${FONDO}.0);
  float aa = clamp(0.55 * max(fwidth(barrio.x), fwidth(barrio.y)), 0.055, 2.5);
  float detalle = 1.0 - smoothstep(0.25, 1.5, aa);
  // Las transversales desembocan en la avenida. Algunos cruces son en T.
  float fila = floor(barrio.y / periodo.y);
  barrio.x += 21.0 * floor(mod(fila, 4.0) * 0.5);
  vec2 manzana = floor(barrio / periodo);
  float estilo = h21(manzana + 12.6);
  vec2 local = barrio - periodo * manzana;
  vec2 d = min(local, periodo - local);
  float libre = (1.0 - smoothstep(0.01, 0.061, apoyo)) * smoothstep(0.5, 2.8, vWY - uCosta);
  // El viario se pierde en la periferia y en los taludes, igual que los setos.
  float periferia = max(abs(vTX.x), abs(vTX.y)) * uEscalaContacto;
  float llano = (1.0 - smoothstep(0.025, 0.14, vSlope)) * (1.0 - smoothstep(0.43, 0.57, periferia));
  float vial = libre * llano;
  vec2 bordes = d - vec2(3.35, 4.1);
  float borde = min(bordes.x, bordes.y);
  float calle = vial * (1.0 - smoothstep(-aa, aa, borde));
  float acera = vial * (1.0 - smoothstep(2.4 - aa, 2.4 + aa, borde));
  vec3 piedra = mix(vec3(0.63, 0.65, 0.66), vec3(1.12, 1.02, 0.87), mancha);
  piedra *= 1.0 + 0.25 * acera;
  float jardin = libre * mix(1.0, smoothstep(2.6 - aa, 3.1 + aa, borde), llano) *
    smoothstep(0.39, 0.72, zona * 0.40 + t2.r * 0.37 + estilo * 0.23 + min(0.32, vSlope * 3.0));
  vec3 hojas = mix(vec3(0.14, 0.31, 0.11), vec3(0.57, 0.78, 0.29), 0.65 * t2.r + 0.35 * tMix);
  vec3 asfalto = vec3(0.33, 0.37, 0.41);
  vec3 extra = vec3(0.0);
  // La calidad baja conserva las superficies grandes. Esta rama es uniforme en toda la pantalla.
  if (uHiQ > 0.5) {
    vec2 losa = abs(fract(barrio / vec2(2.0, 1.35)) - 0.5) * vec2(2.0, 1.35);
    float junta = 1.0 - smoothstep(0.0, aa + 0.035, min(losa.x, losa.y));
    piedra *= 1.0 - 0.19 * detalle * junta;
    float sendero = abs(local.x - 32.0 + (local.y - 44.0) * (estilo - 0.5));
    hojas *= (0.68 + 0.64 * t1.r) * (1.0 - 0.42 * llano * (1.0 - smoothstep(3.4, 5.5, borde)));
    jardin *= 1.0 - 0.72 * llano * step(0.45, estilo) * (1.0 - smoothstep(0.72 - aa, 0.72 + aa, sendero));
    float longitudinal = bordes.x < bordes.y ? barrio.y : barrio.x;
    float eje = min(d.x, d.y);
    float raya = (1.0 - smoothstep(0.0, 0.13 + aa, eje)) * min(1.0, 0.12 / aa);
    raya *= step(0.54, fract(longitudinal / 5.0)) * smoothstep(1.0, 3.0, max(bordes.x, bordes.y));
    float bordillo = 1.0 - smoothstep(0.0, 0.22 + aa, abs(borde - 0.16));
    asfalto += 0.92 * raya * detalle;
    extra += vial * bordillo * detalle * 0.28;
    if (uFlood > 0.01) {
      vec2 farola = vec2(borde - 0.7, mod(longitudinal + 9.0 * estilo, 32.0) - 16.0);
      float luz = max(0.0, 1.0 - dot(farola, farola) / 71.0);
      extra += vec3(0.72, 0.49, 0.25) * vial * uFlood * luz * luz;
    }
  }
  tcol *= mix(mix(piedra, hojas, jardin), asfalto, calle) + extra;
  apoyo *= smoothstep(0.08, 0.18, apoyo);
`;
