// Proporciones artísticas de las referencias. Las distancias se expresan en mm
// del modelo, salvo los factores de escala y los ángulos en radianes.
type Vello = "afeitado" | "sombra" | "barba" | "perilla" | "bigote";
type Peinado = "corto" | "ondas" | "rizos" | "melena" | "trenzas" | "nuca" | "calvo" | "entradas" | "plata" | "raya" | "canas";
function ficha(ancho: number, mandibula: number, menton: number, ojos: number, apertura: number,
  ceja: number, arco: number, nariz: number, punta: number, boca: number, sonrisa: number,
  iris: number, vello: Vello, peinado: Peinado) {
  return { ancho, mandibula, menton, ojos, apertura, ceja, arco, nariz, punta, boca, sonrisa, iris, vello, peinado };
}

const retratos = new Map([
  ["George Russell",    ficha(.96, 1.04, 22, 35, 7, 4, .14, 13, 17, 29, 3, 0x547584, "afeitado", "ondas")],
  ["Kimi Antonelli",    ficha(1.01, .94, 15, 34, 7, 5, .11, 14, 14, 26, 2, 0x64503b, "afeitado", "rizos")],
  ["Charles Leclerc",   ficha(1, .95, 18, 35, 7, 5, .19, 13, 15, 29, 3, 0x64735b, "sombra", "ondas")],
  ["Lewis Hamilton",    ficha(.98, .91, 21, 36, 7, 4, .16, 18, 12, 31, 2, 0x422718, "perilla", "trenzas")],
  ["Max Verstappen",    ficha(1.05, 1.05, 16, 33, 6, 4, -.04, 15, 17, 28, 1, 0x50758a, "sombra", "corto")],
  ["Isack Hadjar",      ficha(1.04, .92, 12, 35, 7, 5, .08, 16, 14, 30, 4, 0x37241a, "afeitado", "corto")],
  ["Lando Norris",      ficha(.98, .94, 15, 34, 7, 5, .18, 14, 13, 31, 5, 0x627b7c, "sombra", "rizos")],
  ["Oscar Piastri",     ficha(1.00, 1.04, 18, 36, 6, 4, .04, 14, 15, 27, 2, 0x513524, "afeitado", "ondas")],
  ["Liam Lawson",       ficha(1, 1.03, 19, 33, 6, 4, .1, 14, 16, 29, 3, 0x607a88, "sombra", "rizos")],
  ["Arvid Lindblad",    ficha(1.01, .89, 14, 34, 7, 6, .07, 15, 12, 30, 4, 0x382419, "afeitado", "rizos")],
  ["Pierre Gasly",      ficha(.97, .93, 19, 34, 7, 5, .22, 14, 16, 27, 3, 0x527688, "sombra", "corto")],
  ["Franco Colapinto",  ficha(.98, .96, 16, 35, 8, 5, .12, 13, 14, 28, 2, 0x513522, "afeitado", "ondas")],
  ["Esteban Ocon",      ficha(.94, .94, 23, 33, 7, 5, .08, 14, 18, 30, 4, 0x452d20, "sombra", "corto")],
  ["Oliver Bearman",    ficha(.96, .91, 21, 34, 8, 5, .17, 13, 16, 29, 4, 0x493123, "afeitado", "rizos")],
  ["Nico Hülkenberg",   ficha(1.04, 1.08, 20, 35, 6, 4, .06, 15, 17, 30, 2, 0x627e89, "sombra", "corto")],
  ["Gabriel Bortoleto", ficha(.94, .90, 17, 34, 7, 5, .13, 13, 14, 26, 1, 0x412c20, "afeitado", "ondas")],
  ["Carlos Sainz",      ficha(1.02, 1.05, 20, 36, 8, 6, .2, 15, 18, 30, 2, 0x44291b, "sombra", "ondas")],
  ["Alexander Albon",   ficha(.97, .93, 20, 36, 5, 4, .09, 15, 13, 29, 3, 0x38261e, "afeitado", "corto")],
  ["Fernando Alonso",   ficha(1.04, 1.06, 19, 34, 6, 6, .14, 16, 20, 29, 2, 0x593e26, "barba", "melena")],
  ["Lance Stroll",      ficha(1, 1.03, 18, 33, 7, 6, .05, 15, 16, 27, 1, 0x412a1f, "sombra", "rizos")],
  ["Rafael Câmara",    ficha(.99, .98, 18, 35, 7, 6, .13, 16, 15, 28, 1, 0x321f16, "sombra", "ondas")],
  ["Sergio Pérez",      ficha(1.06, 1.06, 17, 35, 6, 5, .15, 16, 16, 29, 3, 0x472e1c, "sombra", "corto")],
  ["Valtteri Bottas",   ficha(1.06, 1.05, 16, 36, 6, 4, .08, 16, 15, 30, 3, 0x638497, "bigote", "nuca")],
]);

const jefes = new Map([
  ["Adrian Newey",      ficha(.96, .91, 21, 34, 5, 3, .11, 14, 19, 28, 2, 0x617b89, "afeitado", "calvo")],
  ["Alan Permane",      ficha(1, 1.01, 20, 35, 6, 4, .04, 15, 17, 29, 1, 0x627687, "afeitado", "entradas")],
  ["Andrea Stella",     ficha(.96, .95, 22, 34, 7, 6, .16, 16, 19, 28, 3, 0x462e1c, "barba", "canas")],
  ["Ayao Komatsu",      ficha(.98, .93, 18, 36, 5, 4, .13, 15, 13, 30, 4, 0x31231c, "afeitado", "corto")],
  ["Flavio Briatore",   ficha(1.07, 1.07, 18, 35, 5, 6, .08, 18, 19, 32, 0, 0x687d86, "sombra", "plata")],
  ["Fred Vasseur",      ficha(1.08, 1.04, 12, 35, 5, 3, .06, 16, 14, 32, 5, 0x594335, "afeitado", "entradas")],
  ["Graeme Lowdon",     ficha(1.03, 1, 19, 33, 6, 4, .14, 14, 16, 29, 2, 0x556e75, "afeitado", "raya")],
  ["James Vowles",      ficha(.97, .93, 19, 34, 5, 4, .07, 14, 18, 27, 1, 0x4c6066, "sombra", "raya")],
  ["Jonathan Wheatley", ficha(1.03, 1.06, 17, 35, 6, 4, .06, 16, 17, 30, 1, 0x537488, "barba", "entradas")],
  ["Laurent Mekies",    ficha(.94, .88, 23, 33, 7, 5, .2, 14, 19, 31, 4, 0x48311f, "perilla", "melena")],
  ["Toto Wolff",        ficha(1.01, 1.08, 24, 36, 6, 6, .12, 15, 20, 31, 2, 0x473324, "afeitado", "raya")],
]);

const prensa = new Map([
  ["Albert Fábrega",    ficha(.98, .97, 19, 34, 6, 5, .12, 15, 17, 29, 2, 0x55422e, "sombra", "canas")],
  ["Antonio Lobato",    ficha(1.01, .96, 16, 35, 6, 4, .19, 16, 16, 32, 5, 0x412d22, "afeitado", "calvo")],
  ["Carlos Miquel",     ficha(1.05, 1.02, 14, 35, 6, 4, .06, 15, 15, 31, 3, 0x533926, "afeitado", "entradas")],
  ["Marc Gené",         ficha(.99, 1.01, 20, 34, 5, 6, .09, 14, 18, 29, 2, 0x423023, "sombra", "corto")],
  ["Pedro de la Rosa",  ficha(.98, .97, 20, 35, 6, 5, .18, 14, 18, 32, 4, 0x543a26, "afeitado", "raya")],
  ["Ted Kravitz",       ficha(1.06, 1.01, 15, 34, 6, 4, .1, 16, 16, 30, 3, 0x5d7481, "afeitado", "entradas")],
]);

export function retratoDe(rol?: string, nombre?: string) {
  const clave = nombre?.trim() ?? "";
  if (rol === "jefe") return jefes.get(clave);
  if (rol === "periodista") return prensa.get(clave);
  if (rol === "piloto") return retratoPiloto(clave);
}

export function retratoPiloto(nombre?: string) {
  return retratos.get(nombre?.trim() ?? "");
}
