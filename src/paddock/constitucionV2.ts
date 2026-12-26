// Proporciones artísticas respecto al maniquí de MPFB2. La estatura se aplica al grupo
// para que la cámara, los asientos y los objetos de las manos sigan al personaje.
export interface Constitucion {
  talla: number;
  hombros: number;
  pecho: number;
  cintura: number;
  pierna: number;
}

function cuerpo(talla: number, hombros: number, pecho: number, cintura: number, pierna: number): Constitucion {
  return { talla, hombros, pecho, cintura, pierna };
}

const perfiles: [string, Constitucion][] = [
  ["George Russell",    cuerpo(1.02, 1.02, 0.96, 0.89, 0.92)],
  ["Kimi Antonelli",    cuerpo(0.95, 1.00, 0.99, 0.92, 0.96)],
  ["Charles Leclerc",   cuerpo(0.99, 1.03, 1.02, 0.91, 0.97)],
  ["Lewis Hamilton",    cuerpo(0.96, 1.07, 1.08, 0.96, 1.02)],
  ["Max Verstappen",    cuerpo(1.00, 1.06, 1.06, 1.01, 1.04)],
  ["Isack Hadjar",      cuerpo(0.93, 1.00, 0.98, 0.94, 0.98)],
  ["Lando Norris",      cuerpo(0.94, 1.02, 1.01, 0.93, 0.98)],
  ["Oscar Piastri",     cuerpo(0.98, 1.06, 1.04, 0.94, 1.00)],
  ["Liam Lawson",       cuerpo(0.97, 1.05, 1.06, 0.97, 1.03)],
  ["Arvid Lindblad",    cuerpo(0.96, 0.98, 0.94, 0.91, 0.93)],
  ["Pierre Gasly",      cuerpo(0.98, 1.05, 1.03, 0.92, 0.99)],
  ["Franco Colapinto",  cuerpo(0.96, 1.01, 1.00, 0.92, 0.97)],
  ["Esteban Ocon",      cuerpo(1.03, 0.97, 0.93, 0.90, 0.91)],
  ["Rafael Câmara",     cuerpo(0.98, 1.03, 0.99, 0.92, 0.95)],
  ["Oliver Bearman",    cuerpo(1.02, 1.01, 0.99, 0.93, 0.96)],
  ["Nico Hülkenberg",   cuerpo(1.01, 1.07, 1.05, 0.98, 1.01)],
  ["Gabriel Bortoleto", cuerpo(1.00, 0.97, 0.95, 0.90, 0.94)],
  ["Carlos Sainz",      cuerpo(0.99, 1.07, 1.06, 0.95, 1.01)],
  ["Alexander Albon",   cuerpo(1.02, 0.98, 0.94, 0.89, 0.93)],
  ["Fernando Alonso",   cuerpo(0.94, 1.09, 1.09, 0.98, 1.06)],
  ["Lance Stroll",      cuerpo(1.00, 1.04, 1.01, 0.96, 0.99)],
  ["Sergio Pérez",      cuerpo(0.96, 1.08, 1.08, 1.02, 1.05)],
  ["Valtteri Bottas",   cuerpo(0.95, 1.06, 1.05, 0.97, 1.07)],
  ["Adrian Newey",      cuerpo(0.97, 0.96, 0.97, 1.00, 0.93)],
  ["Alan Permane",      cuerpo(0.98, 1.00, 1.02, 1.09, 0.99)],
  ["Andrea Stella",     cuerpo(0.97, 1.00, 0.98, 0.97, 0.96)],
  ["Ayao Komatsu",      cuerpo(0.96, 1.01, 1.00, 0.99, 0.97)],
  ["Flavio Briatore",   cuerpo(1.02, 1.10, 1.14, 1.21, 1.08)],
  ["Fred Vasseur",      cuerpo(0.97, 1.12, 1.18, 1.26, 1.13)],
  ["Graeme Lowdon",     cuerpo(1.00, 1.02, 1.04, 1.09, 1.01)],
  ["James Vowles",      cuerpo(1.02, 1.01, 0.98, 0.93, 0.93)],
  ["Jonathan Wheatley", cuerpo(0.99, 1.08, 1.12, 1.15, 1.07)],
  ["Laurent Mekies",    cuerpo(1.01, 0.96, 0.95, 0.93, 0.94)],
  ["Toto Wolff",        cuerpo(1.075, 1.09, 1.08, 0.99, 1.02)],
  ["Albert Fábrega",    cuerpo(0.99, 1.02, 1.05, 1.06, 1.00)],
  ["Antonio Lobato",    cuerpo(0.94, 1.00, 1.01, 1.08, 1.00)],
  ["Carlos Miquel",     cuerpo(0.98, 1.09, 1.12, 1.18, 1.08)],
  ["Marc Gené",         cuerpo(0.96, 1.05, 1.03, 0.96, 1.00)],
  ["Pedro de la Rosa",  cuerpo(0.99, 1.01, 0.98, 0.91, 0.93)],
  ["Ted Kravitz",       cuerpo(1.01, 1.08, 1.11, 1.17, 1.07)],
];
const cuerpos = new Map(perfiles.map(([nombre, perfil]) => [nombre.toLowerCase(), perfil]));

export function constitucionDe(nombre?: string) {
  return cuerpos.get(nombre?.trim().toLowerCase() ?? "");
}

/** Un punto en la prenda en reposo. Los puños, tobillos y el hueco del cuello no se mueven.
 * Cada pierna se ensancha alrededor de su propio eje, sin separar las rodillas. */
export function ajustarPrenda(x: number, y: number, z: number, c: Constitucion): [number, number, number] {
  const lado = Math.abs(x);
  const muslo = suave(y, 0.16, 0.42) * (1 - suave(y, 0.76, 0.95));
  const eje = Math.sign(x) * (0.214 - y * 0.105);
  const pierna = (c.pierna - 1) * muslo;
  const torso = suave(y, 0.76, 1.02) * (1 - suave(y, 1.42, 1.55)) * (1 - suave(lado, 0.17, 0.26));
  const pecho = suave(y, 1.10, 1.37);
  const volumen = ((c.cintura - 1) * (1 - pecho) + (c.pecho - 1) * pecho) * torso;
  const manga = suave(y, 1.14, 1.42) * suave(lado, 0.095, 0.215) * (1 - suave(lado, 0.26, 0.46));
  const hombro = (c.hombros - 1) * manga;
  const vientre = Math.max(0, c.cintura - 1) * torso * (1 - pecho) * suave(z, 0.02, 0.14);
  return [
    x + (x - eje) * pierna + x * volumen * 0.74 + Math.sign(x) * 0.20 * hombro,
    y + 0.045 * hombro,
    z + (z - 0.02) * (pierna + volumen + hombro) + 0.068 * vientre,
  ];
}

function suave(x: number, a: number, b: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
