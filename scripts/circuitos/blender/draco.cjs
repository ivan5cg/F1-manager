// Ejecutado con el entorno de @gltf-transform/cli. Su interfaz de línea de
// comandos limita la precisión a 16 bits (casi 9 cm en una vuelta de Monza).
const {createRequire} = require("node:module");
const {delimiter, join} = require("node:path");
const {existsSync} = require("node:fs");
const bin = process.env.PATH.split(delimiter).find(p => existsSync(join(p, "gltf-transform")));
const cargar = createRequire(join(bin, "gltf-transform"));
async function comprimir() {
    const importar = nombre => import(require("node:url").pathToFileURL(cargar.resolve("@gltf-transform/" + nombre).replace(/\.cjs$/, ".js")));
    const {NodeIO} = await importar("core");
    const {KHRDracoMeshCompression} = await importar("extensions");
    const {draco} = await importar("functions");
    const codec = cargar("draco3dgltf");

    const io = new NodeIO().registerExtensions([KHRDracoMeshCompression])
        .registerDependencies({"draco3d.encoder": await codec.createEncoderModule(),
                               "draco3d.decoder": await codec.createDecoderModule()});
    const ruta = nombre => join(process.env.DIRECTORIO_GLB, nombre + ".glb");
    const doc = await io.read(ruta("crudo"));
    await doc.transform(draco({quantizePosition: 0, quantizeTexcoord: 0, quantizeNormal: 14}));
    await io.write(ruta("circuito"), doc);
    const prueba = await io.read(ruta("circuito"));
    // Comprueba las coordenadas y UV de todos los vértices después de la reordenación Draco.
    function claves(p) {
        const pos = p.getAttribute("POSITION"), uv = p.getAttribute("TEXCOORD_0");
        const datos = new Set();
        for (let i=0; i<pos.getCount(); i++)
            datos.add([...pos.getElement(i, []), ...uv.getElement(i, [])].join(","));
        return datos;
    }
    const originales = doc.getRoot().listMeshes();
    for (const mesh of prueba.getRoot().listMeshes()) {
        const ref = originales.find(m => m.getName() === mesh.getName());
        mesh.listPrimitives().forEach((p,i) => {
            const a = claves(ref.listPrimitives()[i]), b = claves(p);
            if (a.size !== b.size || [...a].some(k => !b.has(k)))
                throw Error("Pérdida de precisión en " + mesh.getName());
        });
    }
    prueba.getRoot().listExtensionsUsed().forEach(ext => ext.dispose());
    await io.write(ruta("control"), prueba);
}
comprimir().catch(e => { console.error(e); process.exitCode = 1; });
