// @ts-nocheck (Three.js sin tipos en este proyecto)
import { conReintentos } from "./reintentos";
/** Crea un GLTFLoader con decodificador Draco WASM servido directamente desde three/addons. */
export async function createDracoGltfLoader() {
  const [{ GLTFLoader }, { DRACOLoader }, { default: js }, { default: wasm }] = await Promise.all([
    import("three/addons/loaders/GLTFLoader.js"),
    import("three/addons/loaders/DRACOLoader.js"),
    import("three/addons/libs/draco/gltf/draco_wasm_wrapper.js?url"),
    import("three/addons/libs/draco/gltf/draco_decoder.wasm?url"),
  ]);
  // DRACOLoader guarda para siempre el fallo de su descodificador, y sin él no se abre ningún modelo: se insiste y, si aun
  // así falla, se olvida para que el siguiente modelo lo vuelva a pedir
  class Descodificador extends DRACOLoader {
    _loadLibrary(url, tipo) { return conReintentos(() => super._loadLibrary(url, tipo)); }
    _initDecoder() {
      const p = super._initDecoder();
      p.catch(() => { this.decoderPending = null; });
      return p;
    }
  }
  const draco = new Descodificador();
  draco.setDecoderPath({ js, wasm });
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  const baja = loader.loadAsync.bind(loader);
  loader.loadAsync = (url, alAvanzar) => conReintentos(() => baja(url, alAvanzar), [1000, 4000]);
  return { loader, draco };
}

let sharedDracoGltfP = null;
/** Instancia única compartida de GLTFLoader + DRACOLoader para evitar múltiples pools de workers y compilaciones WASM. */
export function getSharedDracoGltfLoader() {
  if (!sharedDracoGltfP) sharedDracoGltfP = createDracoGltfLoader().then(({ loader }) => loader).catch(error => {
    sharedDracoGltfP = null;
    throw error;
  });
  return sharedDracoGltfP;
}
