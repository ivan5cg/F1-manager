import { informe } from "./evaluar";
const nombre=process.argv[2];
if(!/^[a-z0-9-]+$/.test(nombre??"")) throw Error("Indica el nombre del tramo");
informe(nombre);
