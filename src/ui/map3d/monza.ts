import meta from "../../../data/tramos/meta.json";
import recta from "../../../data/tramos/recta.json";
import rettifilo from "../../../data/tramos/rettifilo.json";
import grande from "../../../data/tramos/grande.json";
import curvone from "../../../data/tramos/curvone.json";
import roggia from "../../../data/tramos/roggia.json";
import lesmo1 from "../../../data/tramos/lesmo1.json";
import lesmo2 from "../../../data/tramos/lesmo2.json";
import serraglio from "../../../data/tramos/serraglio.json";
import ponte from "../../../data/tramos/ponte.json";
import ascari from "../../../data/tramos/ascari.json";
import opposta from "../../../data/tramos/opposta.json";
import parabolica from "../../../data/tramos/parabolica.json";
import alboreto from "../../../data/tramos/alboreto.json";
import boxes from "../../../data/tramos/boxes.json";
import { crearTramo, type Perfil } from "./tramoLocal";

export const monza: Record<string,Perfil> = {
  meta, recta, rettifilo, grande, curvone, roggia, lesmo1, lesmo2, serraglio, ponte, ascari, opposta, parabolica, alboreto, boxes
};

export function tramosMonza() {
  return Object.values(monza).map(crearTramo);
}
