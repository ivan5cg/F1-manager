// Árboles instanciados del lindero (`meta.bosque.borde`) para circuitos compilados en GLB.
// Reutiliza los modelos del bioma cargados por el motor y aplica LOD por distancia a cámara
// (modelo cercano <= 60–80 m, impostor ligero a media distancia y nada más lejos).
// @ts-expect-error el proyecto usa three sin @types/three
import type * as THREE_NS from "three";

export type EspecieBosque = "leaf" | "pine" | "palm";

export interface BiomaBosqueConfig {
  species?: [string, number][];
  tintA?: number;
  tintB?: number;
}

export interface ArbolLindero {
  idx: number;
  x: number;
  y: number;
  z: number;
  altura: number;
  especie: EspecieBosque;
  escalaY: number;
  escalaXZ: number;
  giro: number;
  tono: number;
  brillo: number;
}

export interface OpcionesLodLindero {
  rHi: number;
  rImp: number;
  maxHi: number;
  esAerea: boolean;
  maxImpAereo?: number;
}

export interface SeleccionLodLindero {
  hi: number[];
  imp: number[];
}

function hashLindero(a: number, b: number, salt: number): number {
  const v = Math.sin(a * 127.1 + b * 311.7 + salt * 74.7) * 43758.5453123;
  return v - Math.floor(v);
}

/** Convierte y valida puntos `[x, y, z, altura]` de `meta.bosque.borde` en árboles deterministas del bioma. */
export function filtraYPreparaLindero(
  borde: ReadonlyArray<readonly number[]>,
  bio: BiomaBosqueConfig,
  offX = 0,
  offZ = 0,
): ArbolLindero[] {
  const rawSpecies = bio.species?.length ? bio.species : [["leaf", 1] as [string, number]];
  const spList: [EspecieBosque, number][] = [];
  for (const item of rawSpecies) {
    const k = item[0];
    const w = Number(item[1]);
    if ((k === "leaf" || k === "pine" || k === "palm") && w > 0) {
      spList.push([k, w]);
    }
  }
  if (!spList.length) spList.push(["leaf", 1]);
  const wSum = spList.reduce((acc, [, w]) => acc + w, 0) || 1;

  const out: ArbolLindero[] = [];
  for (let i = 0; i < borde.length; i++) {
    const p = borde[i];
    if (
      !p ||
      p.length < 4 ||
      !Number.isFinite(p[0]) ||
      !Number.isFinite(p[1]) ||
      !Number.isFinite(p[2]) ||
      !Number.isFinite(p[3]) ||
      p[3] <= 0
    ) {
      continue;
    }
    const px = p[0] + offX;
    const pz = p[2] + offZ;
    const h0 = hashLindero(px, pz, i * 0.13 + 1.1);
    const h1 = hashLindero(px, pz, i * 0.17 + 2.3);
    const h2 = hashLindero(px, pz, i * 0.23 + 3.7);
    const h3 = hashLindero(px, pz, i * 0.29 + 5.1);
    const h4 = hashLindero(px, pz, i * 0.31 + 7.9);
    const hSp = hashLindero(px, pz, i * 0.19 + 11.3);

    let r = hSp * wSum;
    let especie: EspecieBosque = spList[spList.length - 1][0];
    for (const [sp, w] of spList) {
      r -= w;
      if (r <= 0) {
        especie = sp;
        break;
      }
    }

    out.push({
      idx: out.length,
      x: px,
      y: p[1] - 0.35,
      z: pz,
      altura: Math.max(4, Math.min(38, p[3])),
      especie,
      escalaY: 0.88 + 0.24 * h0,
      escalaXZ: 0.86 + 0.28 * h1,
      giro: h2 * Math.PI * 2,
      tono: h3,
      brillo: 0.86 + 0.24 * h4,
    });
  }
  return out;
}

/** Reparte los índices de árboles en modelo cercano (`hi`), impostor (`imp`) o descartados según cámara y vista aérea. */
export function seleccionaLodLindero(
  arboles: ReadonlyArray<Pick<ArbolLindero, "x" | "y" | "z">>,
  camX: number,
  camY: number,
  camZ: number,
  opt: OpcionesLodLindero,
): SeleccionLodLindero {
  const n = arboles.length;
  if (!n) return { hi: [], imp: [] };

  if (opt.esAerea) {
    const cap = Math.max(1, opt.maxImpAereo ?? 1200);
    if (n <= cap) {
      const imp = new Array<number>(n);
      for (let i = 0; i < n; i++) imp[i] = i;
      return { hi: [], imp };
    }
    const imp: number[] = [];
    const paso = n / cap;
    for (let k = 0; k < cap; k++) imp.push(Math.min(n - 1, Math.floor(k * paso)));
    return { hi: [], imp };
  }

  const rHi2 = opt.rHi * opt.rHi;
  const rImp2 = opt.rImp * opt.rImp;
  const maxHi = Math.max(0, opt.maxHi);
  const candHi: { idx: number; d2: number }[] = [];
  const imp: number[] = [];

  for (let i = 0; i < n; i++) {
    const a = arboles[i];
    const dx = a.x - camX;
    const dy = a.y - camY;
    const dz = a.z - camZ;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 <= rHi2) candHi.push({ idx: i, d2 });
    else if (d2 <= rImp2) imp.push(i);
  }

  if (candHi.length <= maxHi) {
    return { hi: candHi.map((c) => c.idx), imp };
  }

  candHi.sort((a, b) => a.d2 - b.d2);
  const hi: number[] = new Array(maxHi);
  for (let i = 0; i < maxHi; i++) hi[i] = candHi[i].idx;
  for (let i = maxHi; i < candHi.length; i++) imp.push(candHi[i].idx);
  return { hi, imp };
}

function creaGeoImpostorBosque(THREE: typeof THREE_NS): THREE_NS.BufferGeometry {
  // 3 planos verticales cruzados a 0°, 60° y 120° (6 triángulos): evita barras horizontales al verlos a ras de suelo.
  const angles = [0, Math.PI / 3, (2 * Math.PI) / 3];
  const pos: number[] = [];
  const nrm: number[] = [];
  const uv: number[] = [];
  for (const ang of angles) {
    const c = Math.cos(ang) * 0.5;
    const s = Math.sin(ang) * 0.5;
    const nx = -Math.sin(ang) * 0.78;
    const nz = Math.cos(ang) * 0.78;
    pos.push(
      -c, 0, -s,   c, 0, s,   c, 1, s,
      -c, 0, -s,   c, 1, s,  -c, 1, -s,
    );
    nrm.push(
      nx, 0.55, nz,  nx, 0.55, nz,  nx * 0.6, 0.80, nz * 0.6,
      nx, 0.55, nz,  nx * 0.6, 0.80, nz * 0.6,  nx * 0.6, 0.80, nz * 0.6,
    );
    uv.push(
      0, 0,  1, 0,  1, 1,
      0, 0,  1, 1,  0, 1,
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

function rndTex(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function generaImpostorBosqueTex(THREE: typeof THREE_NS, especie: EspecieBosque): THREE_NS.CanvasTexture {
  const S = 128;
  const cv = document.createElement("canvas");
  cv.width = S;
  cv.height = S;
  const g = cv.getContext("2d")!;
  g.clearRect(0, 0, S, S);

  if (especie === "pine") {
    g.fillStyle = "#2b1e14";
    g.fillRect(60, 100, 8, 26);
    const cols = ["#152d14", "#1b3a18", "#23491e", "#2b5825"];
    for (let layer = 0; layer < 48; layer++) {
      const t = layer / 47;
      const yBase = 12 + t * 94;
      const halfW = 6 + Math.pow(t, 0.85) * 42 * (0.85 + 0.25 * rndTex(layer + 3));
      const nTufts = 5 + Math.floor(t * 7);
      for (let k = 0; k < nTufts; k++) {
        const s = layer * 13 + k * 7;
        const u = nTufts > 1 ? k / (nTufts - 1) - 0.5 : 0;
        const px = 64 + u * 2 * halfW + (rndTex(s + 1) - 0.5) * 7;
        const py = yBase + (rndTex(s + 2) - 0.5) * 6;
        const r = 4.5 + rndTex(s + 4) * 5.5;
        const ci = t < 0.3 ? 3 : t < 0.65 ? 2 : t < 0.88 ? 1 : 0;
        g.fillStyle = cols[Math.max(0, Math.min(3, ci - (rndTex(s + 5) > 0.65 ? 1 : 0)))];
        g.beginPath();
        g.arc(px, py, r, 0, Math.PI * 2);
        g.fill();
      }
    }
    // Huecos de aire entre ramas de conífera
    g.globalCompositeOperation = "destination-out";
    for (let k = 0; k < 28; k++) {
      const rx = 24 + rndTex(k * 9 + 1) * 80;
      const ry = 20 + rndTex(k * 9 + 2) * 84;
      const rr = 2.0 + rndTex(k * 9 + 3) * 2.8;
      g.beginPath();
      g.arc(rx, ry, rr, 0, Math.PI * 2);
      g.fill();
    }
    g.globalCompositeOperation = "source-over";
  } else if (especie === "palm") {
    g.strokeStyle = "#3f2f20";
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(62, 126);
    g.quadraticCurveTo(67, 84, 64, 42);
    g.stroke();
    const fronds = [-2.5, -1.7, -0.9, -0.2, 0.4, 1.1, 1.9, 2.7];
    for (const a of fronds) {
      g.fillStyle = a < 0 ? "#2e5e26" : "#224a1d";
      g.beginPath();
      g.ellipse(64 + Math.cos(a) * 23, 38 + Math.sin(a) * 14, 24, 5.5, a, 0, Math.PI * 2);
      g.fill();
    }
  } else {
    // Frondosa irregular y moteada para integrarse con tree_leaf.glb y BOSQUE_MASAS
    g.fillStyle = "#2b1f14";
    g.fillRect(59, 86, 10, 40);
    const cols = ["#132813", "#1b3719", "#244720", "#2f5927", "#39682e"];
    for (let k = 0; k < 95; k++) {
      const a = rndTex(k * 7 + 1) * Math.PI * 2;
      const rad = Math.sqrt(rndTex(k * 7 + 2)) * 38;
      const cx = 64 + Math.cos(a) * rad * 1.08 + (rndTex(k * 7 + 3) - 0.5) * 8;
      const cy = 54 + Math.sin(a) * rad * 0.96 - 4;
      const r = 5.5 + rndTex(k * 7 + 4) * 7.5;
      const shade = Math.max(0, Math.min(4, Math.floor((1 - (cy - 14) / 86) * 3.8 + rndTex(k * 7 + 5) * 1.6)));
      g.fillStyle = cols[shade];
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
    }
    // Pequenas perforaciones de luz entre hojas
    g.globalCompositeOperation = "destination-out";
    for (let k = 0; k < 36; k++) {
      const a = rndTex(k * 11 + 2) * Math.PI * 2;
      const rad = 10 + rndTex(k * 11 + 3) * 34;
      const rx = 64 + Math.cos(a) * rad;
      const ry = 52 + Math.sin(a) * rad * 0.92;
      const rr = 2.0 + rndTex(k * 11 + 5) * 2.8;
      g.beginPath();
      g.arc(rx, ry, rr, 0, Math.PI * 2);
      g.fill();
    }
    g.globalCompositeOperation = "source-over";
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface TreePart {
  geo: THREE_NS.BufferGeometry;
  mat: THREE_NS.Material;
  tintable: boolean;
}

export interface BosqueLinderoHandle {
  meshesHi: THREE_NS.InstancedMesh[];
  meshesImp: THREE_NS.InstancedMesh[];
  readyPromise: Promise<void>;
  update: (camPos: THREE_NS.Vector3, esAerea: boolean, q: number, force?: boolean) => void;
  syncShadows: (cast: boolean) => void;
  dispose: () => void;
}

export interface CreaBosqueLinderoParams {
  THREE: typeof THREE_NS;
  scene: THREE_NS.Scene;
  all: THREE_NS.Object3D[];
  envResDispose: Array<{ dispose?: () => void }>;
  borde: ReadonlyArray<readonly number[]>;
  bio: BiomaBosqueConfig;
  offX?: number;
  offZ?: number;
  renderer: THREE_NS.WebGLRenderer;
  cloneTemplateTex: (tex: THREE_NS.Texture, aniso: number, bag: Array<{ dispose?: () => void }>) => THREE_NS.Texture;
  modLoadEnvTree: (key: string) => Promise<{ hi: TreePart[]; lo: TreePart[] | null } | null>;
  treeCastShadowNow: () => boolean;
}

/** Instancia árboles del bioma en los puntos de `meta.bosque.borde` con LOD por distancia y actualización sin asignaciones. */
export function creaBosqueLindero({
  THREE,
  scene,
  all,
  envResDispose,
  borde,
  bio,
  offX = 0,
  offZ = 0,
  renderer,
  cloneTemplateTex,
  modLoadEnvTree,
  treeCastShadowNow,
}: CreaBosqueLinderoParams): BosqueLinderoHandle | null {
  const arboles = filtraYPreparaLindero(borde, bio, offX, offZ);
  if (!arboles.length) return null;

  const porEspecie = new Map<EspecieBosque, number[]>();
  for (const a of arboles) {
    let arr = porEspecie.get(a.especie);
    if (!arr) {
      arr = [];
      porEspecie.set(a.especie, arr);
    }
    arr.push(a.idx);
  }

  const MAX_HI_TOTAL = 88;
  const MAX_IMP_AEREO = 1200;
  const tintA = bio.tintA ?? 0xbad6a8;
  const tintB = new THREE.Color(bio.tintB ?? 0xe6f2d8);
  const cTmp = new THREE.Color();
  const cWhite = new THREE.Color(0xffffff);
  const m4 = new THREE.Matrix4();
  const vPos = new THREE.Vector3();
  const qRot = new THREE.Quaternion();
  const vScl = new THREE.Vector3();
  const uY = new THREE.Vector3(0, 1, 0);

  const impGeo = creaGeoImpostorBosque(THREE);
  envResDispose.push(impGeo);

  const spWidthRatio: Record<EspecieBosque, number> = { leaf: 0.64, pine: 0.72, palm: 0.56 };
  const impPorEspecie = new Map<EspecieBosque, { im: THREE_NS.InstancedMesh; cap: number }>();
  const meshesImp: THREE_NS.InstancedMesh[] = [];

  for (const [sp, idxs] of porEspecie) {
    const tex = generaImpostorBosqueTex(THREE, sp);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.92,
      metalness: 0,
    });
    envResDispose.push(tex, mat);

    const capImp = Math.min(idxs.length, MAX_IMP_AEREO);
    const im = new THREE.InstancedMesh(impGeo, mat, capImp);
    im.name = "arboles_lindero_imp";
    im.userData.sharedGeo = true;
    im.userData.sharedMat = true;
    im.frustumCulled = false;
    im.castShadow = false;
    im.receiveShadow = true;
    im.count = 0;
    im.visible = false;
    for (let k = 0; k < capImp; k++) im.setColorAt(k, cWhite);
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    scene.add(im);
    all.push(im);
    meshesImp.push(im);
    impPorEspecie.set(sp, { im, cap: capImp });
  }

  interface HiGrupo {
    natH: number;
    cap: number;
    meshes: { im: THREE_NS.InstancedMesh; tintable: boolean }[];
  }
  const hiPorEspecie = new Map<EspecieBosque, HiGrupo>();
  const meshesHi: THREE_NS.InstancedMesh[] = [];
  let hiListo = false;
  let disposed = false;

  const spKeys = [...porEspecie.keys()];
  const readyPromise = Promise.all(spKeys.map((k) => modLoadEnvTree(k))).then((loaded) => {
    if (disposed) return;
    const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const bb = new THREE.Box3();
    spKeys.forEach((sp, idx) => {
      const tpl = loaded[idx];
      const spIndices = porEspecie.get(sp) || [];
      if (!tpl || !spIndices.length) return;
      const partsSrc = sp === "palm" && tpl.lo && spIndices.length > 24 ? tpl.lo : tpl.hi;
      bb.makeEmpty();
      for (const pt of partsSrc) {
        pt.geo.computeBoundingBox();
        if (pt.geo.boundingBox) bb.union(pt.geo.boundingBox);
      }
      const natH = Math.max(0.5, bb.max.y - Math.min(0, bb.min.y));
      const cap = Math.min(spIndices.length, MAX_HI_TOTAL);
      const grupoMeshes: { im: THREE_NS.InstancedMesh; tintable: boolean }[] = [];

      for (const pt of partsSrc) {
        const mat = pt.mat.clone() as THREE_NS.MeshStandardMaterial & { map?: THREE_NS.Texture | null };
        if (mat.map) mat.map = cloneTemplateTex(mat.map, maxAniso, envResDispose);
        envResDispose.push(mat);

        const im = new THREE.InstancedMesh(pt.geo, mat, cap);
        im.name = "arboles_lindero_hi";
        im.userData.sharedGeo = true;
        im.userData.sharedMat = true;
        im.frustumCulled = false;
        im.castShadow = treeCastShadowNow();
        im.receiveShadow = true;
        im.count = 0;
        im.visible = false;
        if (pt.tintable) {
          for (let k = 0; k < cap; k++) im.setColorAt(k, cWhite);
          if (im.instanceColor) im.instanceColor.needsUpdate = true;
        }
        scene.add(im);
        all.push(im);
        meshesHi.push(im);
        grupoMeshes.push({ im, tintable: pt.tintable });
      }
      hiPorEspecie.set(sp, { natH, cap, meshes: grupoMeshes });
    });
    hiListo = hiPorEspecie.size > 0;
  });

  const lastCam = new THREE.Vector3(Infinity, Infinity, Infinity);
  let lastAerea: boolean | null = null;
  let lastQ = -1;
  let lastHiReady = false;

  const hiBuckets = new Map<EspecieBosque, number[]>(spKeys.map((k) => [k, []]));
  const impBuckets = new Map<EspecieBosque, number[]>(spKeys.map((k) => [k, []]));

  const update = (camPos: THREE_NS.Vector3, esAerea: boolean, q: number, force = false) => {
    if (disposed) return;
    if (
      !force &&
      hiListo === lastHiReady &&
      esAerea === lastAerea &&
      q === lastQ &&
      camPos.distanceToSquared(lastCam) < 9.0
    ) {
      return;
    }
    lastCam.copy(camPos);
    lastAerea = esAerea;
    lastQ = q;
    lastHiReady = hiListo;

    const sel = seleccionaLodLindero(arboles, camPos.x, camPos.y, camPos.z, {
      rHi: q >= 2 ? 80 : 62,
      rImp: q >= 2 ? 175 : 135,
      maxHi: q >= 2 ? MAX_HI_TOTAL : 48,
      esAerea,
      maxImpAereo: MAX_IMP_AEREO,
    });

    for (const k of spKeys) {
      hiBuckets.get(k)!.length = 0;
      impBuckets.get(k)!.length = 0;
    }
    for (const idx of sel.hi) {
      const a = arboles[idx];
      if (hiListo && hiPorEspecie.has(a.especie)) hiBuckets.get(a.especie)!.push(idx);
      else impBuckets.get(a.especie)!.push(idx);
    }
    for (const idx of sel.imp) {
      impBuckets.get(arboles[idx].especie)!.push(idx);
    }

    for (const [sp, grp] of hiPorEspecie) {
      const list = hiBuckets.get(sp)!;
      const n = Math.min(grp.cap, list.length);
      for (const { im, tintable } of grp.meshes) {
        im.count = n;
        im.visible = n > 0;
        if (n <= 0) continue;
        for (let i = 0; i < n; i++) {
          const a = arboles[list[i]];
          const sy = (a.altura / grp.natH) * a.escalaY;
          const sxz = sy * a.escalaXZ;
          m4.compose(vPos.set(a.x, a.y, a.z), qRot.setFromAxisAngle(uY, a.giro), vScl.set(sxz, sy, sxz));
          im.setMatrixAt(i, m4);
          if (tintable) {
            cTmp.setHex(tintA).lerp(tintB, a.tono).multiplyScalar(a.brillo);
            im.setColorAt(i, cTmp);
          }
        }
        im.instanceMatrix.needsUpdate = true;
        if (tintable && im.instanceColor) im.instanceColor.needsUpdate = true;
      }
    }

    for (const [sp, { im, cap }] of impPorEspecie) {
      const list = impBuckets.get(sp)!;
      const n = Math.min(cap, list.length);
      im.count = n;
      im.visible = n > 0;
      if (n <= 0) continue;
      const wRatio = spWidthRatio[sp];
      for (let i = 0; i < n; i++) {
        const a = arboles[list[i]];
        const sy = a.altura * a.escalaY;
        const sxz = a.altura * wRatio * a.escalaXZ;
        m4.compose(vPos.set(a.x, a.y, a.z), qRot.setFromAxisAngle(uY, a.giro), vScl.set(sxz, sy, sxz));
        im.setMatrixAt(i, m4);
        cTmp.setHex(tintA).lerp(tintB, a.tono).multiplyScalar(a.brillo * 0.85);
        im.setColorAt(i, cTmp);
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  };

  const syncShadows = (cast: boolean) => {
    for (const im of meshesHi) im.castShadow = cast;
  };

  const dispose = () => {
    disposed = true;
    for (const im of [...meshesHi, ...meshesImp]) {
      scene.remove(im);
      const idxAll = all.indexOf(im);
      if (idxAll >= 0) all.splice(idxAll, 1);
      im.dispose();
    }
    meshesHi.length = 0;
    meshesImp.length = 0;
  };

  return {
    meshesHi,
    meshesImp,
    readyPromise,
    update,
    syncShadows,
    dispose,
  };
}
