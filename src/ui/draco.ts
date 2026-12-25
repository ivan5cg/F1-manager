// @ts-nocheck (Three.js sin tipos en este proyecto)
/** Crea un GLTFLoader con decodificador Draco WASM servido directamente desde three/addons. */
export async function createDracoGltfLoader() {
  const [{ GLTFLoader }, { DRACOLoader }, { default: js }, { default: wasm }] = await Promise.all([
    import("three/addons/loaders/GLTFLoader.js"),
    import("three/addons/loaders/DRACOLoader.js"),
    import("three/addons/libs/draco/gltf/draco_wasm_wrapper.js?url"),
    import("three/addons/libs/draco/gltf/draco_decoder.wasm?url"),
  ]);
  const draco = new DRACOLoader();
  draco.setDecoderPath({ js, wasm });
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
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
