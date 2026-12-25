/** Circuitos con capa HD y lo que cambia en cada uno. Va aparte para que el mapa sepa cuáles son sin cargar la capa. */
export interface CircuitoHd {
  /** Personas sentadas, como mucho. */
  asientos: number;
  /** Filas de gente de pie tras las vallas, donde más se junta. */
  filas: number;
  /** Aparcamientos, acampadas y carpas en prados libres, como mucho. 0: ninguno. */
  campas: number;
  /** Balcones, terrazas y jardines sobre las manzanas de la ciudad. */
  ciudad?: boolean;
  /** Reparto de árboles, si no es el del bioma: el parque de Monza es de hoja ancha. */
  arboles?: Record<string, number>;
  /** Colores de camiseta y cuánto se ven. */
  ropa: [number, number][];
}
export const HD: Record<string, CircuitoHd> = {
  spa: { asientos: 15000, filas: 26, campas: 24,
    ropa: [[0xff6a00, 24], [0xc8102e, 14], [0xf5f5f2, 14], [0x15203c, 11], [0x101114, 9], [0xff8000, 5], [0x00a19b, 4], [0xe8c52a, 5], [0x4f6d8c, 4]] },
  monaco: { asientos: 13000, filas: 12, campas: 0, ciudad: true,
    ropa: [[0xc8102e, 17], [0xf5f5f2, 27], [0x15203c, 13], [0x9cc4dc, 8], [0x101114, 6], [0xe7d7b8, 8], [0xff8000, 4], [0xe39aa6, 4], [0x00a19b, 3]] },
  // la grada naranja y el azul del equipo de casa
  spielberg: { asientos: 42000, filas: 24, campas: 24,
    ropa: [[0xff6a00, 46], [0x15203c, 19], [0xf5f5f2, 11], [0xc8102e, 9], [0x101114, 6], [0xe8c52a, 4], [0xff8000, 3], [0x4f6d8c, 2]] },
  // la marea roja
  monza: { asientos: 30000, filas: 20, campas: 20, arboles: { leaf: 0.88, pine: 0.12 },
    ropa: [[0xc8102e, 52], [0xf5f5f2, 13], [0xe8c52a, 6], [0x101114, 8], [0x15203c, 8], [0xff8000, 5], [0x4f6d8c, 4], [0x00a19b, 2]] },
};
