// @ts-nocheck (three no incluye declaraciones .d.ts en este proyecto)
// V2 · Luz de noche en la calle: un charco de luz cálida en el suelo bajo cada farola (calcomanía aditiva, sin luces
// reales, así que no cuesta nada por píxel en el resto de materiales) y un halo en la cabeza de la farola que el
// resplandor del posprocesado convierte en brillo. Se enciende con la rampa de los focos del atardecer a la noche.
import * as THREE from "three";
import paddockJson from "../../data/paddock.json";

export interface LucesNoche {
  grupo: THREE.Group;
  /** 0 de día, 1 de noche (la misma rampa que los focos del estadio). */
  aplicar(k: number, lluvia: number): void;
  dispose(): void;
}

const texturaRadial = (stops: [number, string][]) => {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const g = cv.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [t, c] of stops) grad.addColorStop(t, c);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
};

export function montarLucesNoche(): LucesNoche | null {
  if (typeof document === "undefined") return null;
  const farolas = paddockJson.mobiliario.find((m) => m.clave === "exterior/farola");
  if (!farolas?.instancias?.length) return null;
  const alto = farolas.caja[1][1];
  const grupo = new THREE.Group();
  grupo.name = "paddock_luces_noche";

  // Charco de luz: elipse algo alargada hacia delante de la farola (la cabeza vuela sobre +z local)
  const texCharco = texturaRadial([
    [0, "rgba(255,255,255,1)"],
    [0.35, "rgba(255,255,255,0.55)"],
    [0.7, "rgba(255,255,255,0.16)"],
    [1, "rgba(255,255,255,0)"],
  ]);
  const geoCharco = new THREE.PlaneGeometry(1, 1);
  geoCharco.rotateX(-Math.PI / 2);
  const matCharco = new THREE.MeshBasicMaterial({
    map: texCharco,
    color: 0xffc98a,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const n = farolas.instancias.length;
  const charcos = new THREE.InstancedMesh(geoCharco, matCharco, n);
  charcos.name = "farolas_charco_luz";
  charcos.renderOrder = 1;

  // Halo de la lámpara: un plano que mira siempre a cámara no hace falta; un octaedro pequeño emisivo basta
  const texHalo = texturaRadial([
    [0, "rgba(255,255,255,1)"],
    [0.25, "rgba(255,240,210,0.6)"],
    [1, "rgba(255,220,170,0)"],
  ]);
  const matHalo = new THREE.SpriteMaterial({ map: texHalo, color: 0xffe2b5, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const halos: THREE.Sprite[] = [];

  const d = new THREE.Object3D();
  farolas.instancias.forEach((f, i) => {
    const fx = Math.sin(f.rotY);
    const fz = Math.cos(f.rotY);
    d.position.set(f.x + fx * 1.1, 0.03, f.z + fz * 1.1);
    d.rotation.set(0, f.rotY, 0);
    d.scale.set(11, 1, 13);
    d.updateMatrix();
    charcos.setMatrixAt(i, d.matrix);
    const s = new THREE.Sprite(matHalo);
    s.position.set(f.x + fx * 0.25, alto - 0.15, f.z + fz * 0.25);
    s.scale.set(1.6, 1.6, 1);
    grupo.add(s);
    halos.push(s);
  });
  charcos.instanceMatrix.needsUpdate = true;
  grupo.add(charcos);
  grupo.visible = false;

  return {
    grupo,
    aplicar(k: number, lluvia: number) {
      grupo.visible = k > 0.03;
      if (!grupo.visible) return;
      // Con el suelo mojado el charco de luz se estira y brilla más
      matCharco.opacity = k * (0.42 + 0.25 * lluvia);
      matHalo.opacity = k * 0.95;
    },
    dispose() {
      geoCharco.dispose();
      matCharco.dispose();
      texCharco.dispose();
      matHalo.dispose();
      texHalo.dispose();
    },
  };
}
