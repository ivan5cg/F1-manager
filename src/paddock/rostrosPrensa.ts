import { fichasDelRol } from "./cabezaPaddock3d";

const periodista = fichasDelRol("periodista");

export const rostrosPrensa = [
  periodista("albert-fabrega", "Albert Fábrega", [391, 472, 334, 446, 496, 633, 119], [582, 397], [521, 414], [438, 83], "#c38566", [182, 13, 9, 54, .58], [1, -3, 0, 0]),
  periodista("antonio-lobato", "Antonio Lobato", [384, 476, 350, 478, 541, 662, 38], [612, 395], [525, 441], [353, 107], "#cf8567", [206, 0, 0, 77, 0], [3, 1, -1, 3]),
  periodista("carlos-miquel", "Carlos Miquel", [383, 476, 344, 463, 522, 659, 76], [601, 426], [544, 446], [385, 47], "#ce8269", [190, 9, 15, 70, .69], [-2, 1, 3, 2], { gafas: "gruesas" }),
  periodista("marc-gene", "Marc Gené", [384, 470, 332, 462, 518, 645, 181], [577, 401], [519, 425], [451, 71], "#ad795b", [170, 9, 11, 78, -.21], [4, -4, 0, -1]),
  periodista("pedro-de-la-rosa", "Pedro de la Rosa", [387, 474, 347, 470, 536, 651, 141], [605, 417], [534, 447], [282, 88], "#ad785a", [180, 13, 6, 62, -.75], [4, -3, -2, 2]),
  periodista("ted-kravitz", "Ted Kravitz", [387, 469, 349, 459, 521, 643, 130], [590, 400], [530, 438], [451, 92], "#b36a61", [185, 7, 12, 72, .12], [-2, 2, 0, 1], { gafas: "redondas", cascos: true }),
];
