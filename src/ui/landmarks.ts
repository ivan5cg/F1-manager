// Manifiesto de hitos icónicos de los 24 circuitos (solo apariencia 3D, sin efecto en la simulación)
// y generador ligero de siluetas procedurales (placeholders) mientras no exista su .glb en
// public/assets/landmarks/<circuito>/<id>.glb.

export type LandmarkShape =
  | "ferris"
  | "cota_tower"
  | "arch_hotel"
  | "sail_tower"
  | "sands"
  | "sphere"
  | "geodesic"
  | "lattice_tower"
  | "flames"
  | "castle_tower"
  | "palace"
  | "bull_monument"
  | "wing_pavilion"
  | "stadium"
  | "tower"
  | "spire"
  | "canopy"
  | "grand_hall"
  | "skyline";

export interface LandmarkSpec {
  /** Identificador único dentro del circuito (coincide con public/assets/landmarks/<circuito>/<id>.glb). */
  id: string;
  /** Nombre legible del hito. */
  nombre: string;
  /** Posición a lo largo de la vuelta (0..1). */
  sFrac: number;
  /** Lado respecto al sentido de marcha (-1 izquierda, +1 derecha). */
  side: -1 | 1;
  /** Separación mínima al eje de la pista en metros (se respeta además el margen de la vista general). */
  dist: number;
  /** Si es true, busca el claro central del infield cerca del centroide del circuito en lugar de pegarse a sFrac. */
  infield?: boolean;
  /** Si es true, permite colocar el hito más próximo al trazado real para que domine la visual desde cámara a bordo. */
  closeTrack?: boolean;
  /** Coordenadas exactas [gx, gy] del juego (extraídas de OSM) para clavar hitos reales en su sitio exacto. */
  gameXY?: [number, number];
  /** Si es true, solo se ve de fondo en el paddock: en el circuito ya hacen de él las gradas medidas sobre la foto. */
  soloFondo?: boolean;
  /** Si es true (circuitos urbanos), la calle deja libre su tramo: no se levantan edificios entre él y la pista. */
  plaza?: boolean;
  /** Giro adicional en radianes respecto a la tangente del tramo. */
  rot?: number;
  /** Altura objetivo en metros (usada tanto por el placeholder como para normalizar el .glb). */
  height: number;
  /** Silueta procedural de respaldo mientras no exista el .glb. */
  shape: LandmarkShape;
  /** Color principal, secundario y brillo nocturno opcional (hex sRGB). */
  color: number;
  accent: number;
  glow?: number;
  /** Prompt sugerido en inglés para generación 3D en Google Colab (Hunyuan3D-2 / TripoSR). */
  prompt: string;
}

export const LANDMARKS: Record<string, readonly LandmarkSpec[]> = {
  melbourne: [
    { id: "skyline_melbourne", nombre: "Skyline de Melbourne", sFrac: 0.50, side: -1, dist: 235, height: 132, shape: "skyline", color: 0x5c738a, accent: 0xa6bacd, glow: 0xf2c94c, prompt: "Stylized low-poly Melbourne CBD glass skyscraper skyline with Eureka Tower seen across Albert Park Lake" },
    { id: "pabellon_albert_park", nombre: "Pabellón Albert Park", sFrac: 0.14, side: 1, dist: 74, height: 22, shape: "canopy", color: 0xeef2f5, accent: 0x1680b8, prompt: "Stylized low-poly lakeside white tensile pavilion at Albert Park Melbourne" },
  ],
  shanghai: [
    { id: "loto_shanghai", nombre: "Pabellón del Loto", sFrac: 0.21, side: 1, dist: 96, height: 24, shape: "canopy", color: 0xebeef2, accent: 0xb82226, prompt: "Stylized low-poly lotus petal sculpted white race circuit grandstand canopy" },
  ],
  suzuka: [
    { id: "noria", nombre: "Noria de Suzuka", sFrac: 0.78, side: 1, dist: 62, closeTrack: true, height: 64, shape: "ferris", color: 0xedf0f4, accent: 0xd42228, glow: 0xffd978, prompt: "Stylized low-poly white and red Suzuka Circuit Ferris wheel with A-frame support and gondolas" },
  ],
  bahrein: [
    { id: "torre_sakhir", nombre: "Torre VIP de Sakhir", sFrac: 0.03, side: 1, dist: 64, closeTrack: true, height: 48, shape: "sail_tower", color: 0xf0eee8, accent: 0xc81d25, glow: 0xffe2a8, prompt: "Stylized low-poly Bahrain Sakhir VIP curved sail tower in white and crimson red, desert motorsport architecture" },
  ],
  miami: [
    { id: "hard_rock_stadium", nombre: "Hard Rock Stadium", sFrac: 0.1615, side: 1, dist: 168, gameXY: [-114.9, 42.1], height: 48, shape: "stadium", color: 0xeef2f5, accent: 0x1ea3c8, glow: 0x4de6ff, prompt: "Stylized low-poly Hard Rock Stadium Miami with open white roof canopy and four corner white cable-stayed spires" },
  ],
  montreal: [
    { id: "biosfera", nombre: "Biosphère de Montreal", sFrac: 0.26, side: -1, dist: 64, closeTrack: true, height: 64, shape: "geodesic", color: 0xc2ccd6, accent: 0x5d7082, glow: 0x99d6ff, prompt: "Stylized low-poly Montreal Biosphere geodesic dome steel lattice sphere on concrete base" },
  ],
  monaco: [
    { id: "casino_montecarlo", nombre: "Casino de Montecarlo", sFrac: 0.255, side: -1, dist: 46, closeTrack: true, plaza: true, height: 30, shape: "palace", color: 0xeadcc2, accent: 0x4c8a72, glow: 0xffd996, prompt: "Stylized low-poly Monte Carlo Casino Belle Epoque cream limestone palace with green copper domes and ornate facade" },
    { id: "palacio_roca", nombre: "Palacio del Príncipe", sFrac: 0.88, side: 1, dist: 118, height: 34, shape: "castle_tower", color: 0xe2d2b5, accent: 0xb25c3c, prompt: "Stylized low-poly Prince Palace of Monaco Mediterranean stone castle fortress with battlements" },
  ],
  barcelona: [
    { id: "torre_montmelo", nombre: "Torre de Montmeló", sFrac: 0.03, side: 1, dist: 96, height: 28, shape: "tower", color: 0xebe6dc, accent: 0xc82424, prompt: "Stylized low-poly Circuit de Barcelona-Catalunya timing tower in white, red and ochre" },
  ],
  spielberg: [
    { id: "toro_acero", nombre: "Toro de Spielberg", sFrac: 0.72, side: 1, dist: 72, gameXY: [-382.0, 312.0], height: 38, rot: 0.4, shape: "bull_monument", color: 0xb4bcc6, accent: 0xc81e24, prompt: "Stylized low-poly giant stainless steel and crimson charging bull sculpture on stone plinth, Red Bull Ring landmark" },
    { id: "voestalpine_wing", nombre: "Voestalpine Wing", sFrac: 0.052, side: 1, dist: 56, gameXY: [-238.0, -4.0], height: 26, rot: 0.27, shape: "wing_pavilion", color: 0xdce2e8, accent: 0xc81e24, prompt: "Stylized low-poly Red Bull Ring Voestalpine Wing futuristic sweeping cantilevered silver-white roof building" },
  ],
  silverstone: [
    { id: "the_wing", nombre: "The Wing Silverstone", sFrac: 0.01, side: 1, dist: 64, closeTrack: true, height: 26, shape: "wing_pavilion", color: 0xd0d6de, accent: 0x262a32, prompt: "Stylized low-poly Silverstone Wing pit complex with sharp angular silver metallic sawtooth roof" },
  ],
  spa: [
    { id: "chalet_eau_rouge", nombre: "Chalet de Eau Rouge", sFrac: 0.13, side: 1, dist: 58, closeTrack: true, height: 24, shape: "grand_hall", color: 0xe6e2da, accent: 0xc81e24, prompt: "Stylized low-poly Spa-Francorchamps Eau Rouge hilltop grandstand chalet in white, glass and crimson" },
  ],
  hungaroring: [
    { id: "torre_hungaroring", nombre: "Torre de Control Hungaroring", sFrac: 0.03, side: 1, dist: 64, closeTrack: true, height: 34, shape: "tower", color: 0xebe8e0, accent: 0xc82228, prompt: "Stylized low-poly Hungaroring Budapest race control tower in white and red" },
  ],
  zandvoort: [
    { id: "pabellon_dunas", nombre: "Pabellón de las Dunas", sFrac: 0.16, side: -1, dist: 72, height: 26, shape: "canopy", color: 0xf0ece4, accent: 0xf26b1d, prompt: "Stylized low-poly Zandvoort coastal dune race pavilion in white and Dutch orange" },
  ],
  monza: [
    { id: "podio_monza", nombre: "Podio suspendido de Monza", sFrac: 0.015, side: 1, dist: 56, closeTrack: true, height: 22, shape: "wing_pavilion", color: 0xeceae4, accent: 0xc81e24, prompt: "Stylized low-poly Autodromo di Monza iconic cantilevered red and white podium structure" },
  ],
  madrid: [
    { id: "pabellon_ifema", nombre: "Pabellones IFEMA", sFrac: 0.06, side: -1, dist: 120, height: 26, shape: "grand_hall", color: 0xdce2e8, accent: 0xc21e26, prompt: "Stylized low-poly IFEMA Madrid modern glass and crimson steel exhibition hall" },
  ],
  baku: [
    { id: "flame_towers", nombre: "Flame Towers", sFrac: 0.56, side: -1, dist: 195, height: 145, shape: "flames", color: 0x3b5875, accent: 0xff8c2b, glow: 0xff7824, prompt: "Stylized low-poly Baku Flame Towers trio of three curved flame-shaped glass skyscrapers glowing orange and blue" },
    { id: "torre_doncella", nombre: "Torre de la Doncella", sFrac: 0.44, side: 1, dist: 46, closeTrack: true, height: 32, shape: "castle_tower", color: 0xdcc6a0, accent: 0xb89c72, prompt: "Stylized low-poly Maiden Tower Baku ancient cylindrical warm sandstone medieval fortress tower" },
  ],
  singapur: [
    { id: "marina_sands", nombre: "Marina Bay Sands", sFrac: 0.62, side: -1, dist: 175, height: 145, shape: "sands", color: 0x6f8ca2, accent: 0xdbe3ea, glow: 0xffe4a8, prompt: "Stylized low-poly Marina Bay Sands Singapore three curved skyscrapers topped by the cantilevered boat-shaped SkyPark deck" },
    { id: "singapore_flyer", nombre: "Singapore Flyer", sFrac: 0.14, side: 1, dist: 115, closeTrack: true, rot: 1.57, height: 125, shape: "ferris", color: 0xdce4ec, accent: 0x3eb8e6, glow: 0x5ce1ff, prompt: "Stylized low-poly Singapore Flyer giant waterfront observation Ferris wheel illuminated at night" },
  ],
  austin: [
    { id: "torre_cota", nombre: "Torre COTA", sFrac: 0.62, side: 1, dist: 56, closeTrack: true, height: 82, shape: "cota_tower", color: 0xebedf0, accent: 0xc81e24, glow: 0xff4048, prompt: "Stylized low-poly Circuit of the Americas COTA observation tower with sweeping red tubular steel veil and white top deck" },
    { id: "anfiteatro_cota", nombre: "Anfiteatro COTA", sFrac: 0.38, side: -1, dist: 130, height: 22, shape: "canopy", color: 0xedf0f4, accent: 0x1b4ca0, prompt: "Stylized low-poly COTA Austin white tensile amphitheatre pavilion with blue accents" },
  ],
  mexico: [
    { id: "foro_sol", nombre: "Estadio Alfredo Harp Helú", sFrac: 0.195, side: 1, dist: 157, gameXY: [799.7, -261.7], height: 32, shape: "stadium", color: 0xdcd8d0, accent: 0x197d3a, glow: 0xffd26a, prompt: "Stylized low-poly Mexico City Foro Sol stadium bowl with concrete tiers and green red banners" },
  ],
  interlagos: [
    { id: "torre_interlagos", nombre: "Torre de Interlagos", sFrac: 0.04, side: 1, dist: 62, closeTrack: true, height: 32, shape: "tower", color: 0xeceae2, accent: 0x1a8f46, glow: 0xffd22b, prompt: "Stylized low-poly Interlagos Sao Paulo race control tower in white, green and yellow" },
    { id: "skyline_saopaulo", nombre: "Skyline de São Paulo", sFrac: 0.52, side: -1, dist: 190, height: 112, shape: "sands", color: 0x768494, accent: 0xd0d6dc, glow: 0xffe09c, prompt: "Stylized low-poly Sao Paulo distant residential and office high-rise skyline behind Interlagos" },
  ],
  lasvegas: [
    { id: "esfera", nombre: "The Sphere", sFrac: 0.3152, side: -1, dist: 118, gameXY: [324.2, 480.3], plaza: true, height: 96, shape: "sphere", color: 0x22d8ff, accent: 0xff2ea8, glow: 0xffd028, prompt: "Stylized low-poly Las Vegas MSG Sphere giant glowing LED exosphere arena with vibrant cyan and magenta patterns" },
    { id: "torre_paris", nombre: "Torre París Strip", sFrac: 0.7386, side: -1, dist: 88, gameXY: [-567.5, -444.9], plaza: true, height: 118, shape: "lattice_tower", color: 0xd4a44a, accent: 0xffd24c, glow: 0xffc438, prompt: "Stylized low-poly Paris Las Vegas illuminated golden Eiffel lattice tower replica at night" },
  ],
  lusail: [
    { id: "pabellon_lusail", nombre: "Torre VIP de Lusail", sFrac: 0.04, side: 1, dist: 68, closeTrack: true, height: 46, shape: "sail_tower", color: 0xf0ece6, accent: 0x7a123e, glow: 0xffe2a8, prompt: "Stylized low-poly Lusail International Circuit Qatar VIP hospitality tower in white and maroon illuminated at night" },
  ],
  yasmarina: [
    { id: "hotel_w_yas", nombre: "Hotel W Abu Dhabi", sFrac: 0.838, side: -1, dist: 90, closeTrack: true, height: 36, shape: "arch_hotel", color: 0xdce4ee, accent: 0x2084cc, glow: 0x6c5cff, prompt: "Stylized low-poly W Abu Dhabi Yas Marina hotel with illuminated LED grid shell canopy at night" },
    { id: "torre_yas", nombre: "Torre del Puerto Yas", sFrac: 0.05, side: 1, dist: 76, height: 52, shape: "spire", color: 0xe4ebf2, accent: 0x1284cf, glow: 0x38c8ff, prompt: "Stylized low-poly Yas Marina Shams observation spire illuminated in cyan blue at night" },
  ],
  sepang: [
    { id: "cubierta_sepang", nombre: "Cubierta Hibisco de Sepang", sFrac: 0.02, side: -1, dist: 57, height: 28, soloFondo: true, shape: "canopy", color: 0xf0f2f4, accent: 0xc21f24, prompt: "Stylized low-poly Sepang International Circuit iconic giant white undulating twin hibiscus-petal grandstand roof" },
  ],
};

// ---- Generador de hitos procedurales (una geometría por edificio, pivote en y = 0) ----
function pushGeo(
  THREE: any,
  out: { pos: number[]; nrm: number[]; col: number[] },
  g: any,
  hex: number,
  emissiveBoost = 0,
) {
  const src = g.index ? g.toNonIndexed() : g;
  src.computeVertexNormals();
  const p = src.attributes.position;
  const n = src.attributes.normal;
  const c = new THREE.Color(hex);
  const k = 1 + emissiveBoost;
  for (let i = 0; i < p.count; i++) {
    out.pos.push(p.getX(i), p.getY(i), p.getZ(i));
    out.nrm.push(n.getX(i), n.getY(i), n.getZ(i));
    out.col.push(c.r * k, c.g * k, c.b * k);
  }
  if (src !== g) src.dispose();
  g.dispose();
}

/** Construye la geometría de respaldo (placeholder) de un hito, con base en y = 0 y altura de referencia spec.height. */
export function buildLandmarkPlaceholder(THREE: any, spec: LandmarkSpec): any {
  const out = { pos: [] as number[], nrm: [] as number[], col: [] as number[] };
  const H = spec.height;
  const C = spec.color;
  const A = spec.accent;
  const G = spec.glow ?? A;
  const push = (g: any, hex: number, boost = 0) => pushGeo(THREE, out, g, hex, boost);
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, col: number, ry = 0, rz = 0, boost = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rz) g.rotateZ(rz);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    push(g, col, boost);
  };
  const cyl = (rt: number, rb: number, h: number, seg: number, x: number, y: number, z: number, col: number, rx = 0, rz = 0, boost = 0) => {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg);
    if (rx) g.rotateX(rx);
    if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    push(g, col, boost);
  };

  // zócalo hundido (-4 m) para que ningún hito flote en terrenos con pendiente
  box(H * 0.24, 4.4, H * 0.24, 0, -2.0, 0, 0x6b7078);

  switch (spec.shape) {
    case "ferris": {
      const r = H * 0.42, cy = H * 0.54;
      const rim = new THREE.TorusGeometry(r, H * 0.025, 6, 20);
      rim.translate(0, cy, 0);
      push(rim, A, 0.35);
      const rimIn = new THREE.TorusGeometry(r * 0.78, H * 0.014, 5, 16);
      rimIn.translate(0, cy, 0);
      push(rimIn, C);
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI;
        box(r * 1.96, H * 0.016, H * 0.016, 0, cy, 0, C, 0, ang);
      }
      // patas en A
      for (const s of [-1, 1]) {
        box(H * 0.04, cy * 1.06, H * 0.04, s * r * 0.34, cy * 0.5, -H * 0.07, C, 0, s * 0.32);
        box(H * 0.04, cy * 1.06, H * 0.04, s * r * 0.34, cy * 0.5, H * 0.07, C, 0, s * 0.32);
      }
      cyl(H * 0.05, H * 0.05, H * 0.22, 8, 0, cy, 0, G, Math.PI / 2, 0, 0.4);
      break;
    }
    case "cota_tower": {
      cyl(H * 0.045, H * 0.075, H * 0.92, 10, 0, H * 0.46, 0, C);
      cyl(H * 0.14, H * 0.11, H * 0.09, 12, 0, H * 0.88, 0, C);
      cyl(H * 0.145, H * 0.145, H * 0.025, 12, 0, H * 0.91, 0, G, 0, 0, 0.45);
      // velo metálico rojo curvo característico de COTA
      for (let k = 0; k < 5; k++) {
        const f = k / 4;
        box(H * 0.025, H * (0.34 + 0.14 * f), H * 0.18, -H * (0.04 + 0.08 * Math.sin(f * Math.PI)), H * (0.22 + 0.62 * f), 0, A, 0, 0.28 - 0.55 * f, 0.2);
      }
      break;
    }
    case "arch_hotel": {
      const span = H * 1.65;
      for (const s of [-1, 1]) {
        box(H * 0.42, H * 0.72, H * 0.48, s * span * 0.36, H * 0.36, 0, C);
      }
      box(span * 0.95, H * 0.26, H * 0.56, 0, H * 0.78, 0, A, 0, 0, 0.35);
      box(span * 1.04, H * 0.10, H * 0.66, 0, H * 0.94, 0, G, 0, 0, 0.55);
      break;
    }
    case "sail_tower": {
      box(H * 0.34, H * 0.76, H * 0.22, 0, H * 0.38, 0, C);
      box(H * 0.24, H * 0.96, H * 0.14, H * 0.06, H * 0.48, 0, A, 0, -0.14, 0.18);
      cyl(H * 0.02, H * 0.04, H * 0.24, 6, H * 0.12, H * 0.92, 0, G, 0, 0, 0.35);
      break;
    }
    case "sands": {
      const sp = H * 0.28;
      for (const s of [-1, 0, 1]) {
        box(H * 0.14, H * 0.88, H * 0.20, s * sp, H * 0.44, 0, C, 0, s * 0.04);
      }
      // cubierta SkyPark en forma de barco coronando las 3 torres
      box(H * 0.96, H * 0.08, H * 0.24, H * 0.06, H * 0.92, 0, A, 0, 0, 0.25);
      box(H * 0.88, H * 0.03, H * 0.26, H * 0.06, H * 0.97, 0, G, 0, 0, 0.45);
      break;
    }
    case "skyline": {
      // Silueta de rascacielos de cristal (Melbourne CBD visto sobre Albert Park Lake: torre Eureka protagonista + torres escalonadas)
      const C2 = new THREE.Color(C).multiplyScalar(0.84).getHex();
      const C3 = new THREE.Color(C).lerp(new THREE.Color(A), 0.35).getHex();
      const towers: readonly [number, number, number, number, number, number][] = [
        [-0.78, -0.10, 0.17, 0.56, 0.16, C2],
        [-0.56,  0.08, 0.19, 0.72, 0.18, C],
        [-0.35, -0.06, 0.16, 0.64, 0.16, C3],
        [-0.14,  0.04, 0.21, 0.84, 0.20, C],
        [ 0.10,  0.00, 0.18, 1.00, 0.18, C3], // Torre protagonista (Eureka Tower)
        [ 0.34,  0.09, 0.19, 0.76, 0.17, C2],
        [ 0.56, -0.08, 0.18, 0.62, 0.18, C],
        [ 0.76,  0.05, 0.16, 0.48, 0.16, C2],
      ];
      for (const [ox, oz, w, h, d, col] of towers) {
        box(H * w, H * h, H * d, H * ox, H * h * 0.5, H * oz, col);
        // remate superior / cubierta técnica
        box(H * w * 0.82, H * 0.025, H * d * 0.82, H * ox, H * h + H * 0.012, H * oz, A, 0, 0, 0.15);
      }
      // franja dorada superior y aguja de la torre protagonista (Eureka)
      box(H * 0.185, H * 0.09, H * 0.185, H * 0.10, H * 0.91, 0, G, 0, 0, 0.38);
      cyl(H * 0.008, H * 0.018, H * 0.16, 6, H * 0.10, H * 1.08, 0, A, 0, 0, 0.22);
      // podio bajo conectando la base del distrito financiero
      box(H * 1.72, H * 0.14, H * 0.34, 0, H * 0.07, 0, C2);
      break;
    }
    case "geodesic": {
      // Malla geodésica abierta de acero (Biosphère de Montreal): aristas de icosaedro subdividido + núcleo interior
      const r = H * 0.50, cy = r * 0.90;
      const ico = new THREE.IcosahedronGeometry(r, 1);
      const pos = ico.attributes.position;
      const idx = ico.index;
      const edges = new Set<string>();
      const vA = new THREE.Vector3(), vB = new THREE.Vector3(), mid = new THREE.Vector3(), dir = new THREE.Vector3();
      const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
      const addEdge = (ia: number, ib: number) => {
        vA.fromBufferAttribute(pos, ia); vB.fromBufferAttribute(pos, ib);
        if (vA.y < -r * 0.72 && vB.y < -r * 0.72) return;
        const ka = `${Math.round(vA.x * 10)},${Math.round(vA.y * 10)},${Math.round(vA.z * 10)}`;
        const kb = `${Math.round(vB.x * 10)},${Math.round(vB.y * 10)},${Math.round(vB.z * 10)}`;
        const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
        if (edges.has(key)) return;
        edges.add(key);
        dir.subVectors(vB, vA);
        const len = dir.length();
        if (len < 0.01) return;
        mid.addVectors(vA, vB).multiplyScalar(0.5);
        q.setFromUnitVectors(up, dir.normalize());
        const strut = new THREE.CylinderGeometry(r * 0.018, r * 0.018, len, 4, 1);
        strut.applyQuaternion(q);
        strut.translate(mid.x, mid.y + cy, mid.z);
        push(strut, C, 0.12);
      };
      const triCount = idx ? idx.count : pos.count;
      for (let i = 0; i + 2 < triCount; i += 3) {
        const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
        addEdge(i0, i1); addEdge(i1, i2); addEdge(i2, i0);
      }
      ico.dispose();
      // Pabellón interior de hormigón y anillos iluminados
      box(r * 0.78, r * 0.42, r * 0.56, 0, r * 0.24, 0, A);
      cyl(r * 0.72, r * 0.78, r * 0.12, 12, 0, r * 0.06, 0, A);
      const ring = new THREE.TorusGeometry(r * 0.99, r * 0.024, 5, 18);
      ring.rotateX(Math.PI / 2); ring.translate(0, cy, 0);
      push(ring, G, 0.45);
      break;
    }
    case "sphere": {
      const r = H * 0.52;
      const sp = new THREE.IcosahedronGeometry(r, 2);
      sp.translate(0, r * 0.92, 0);
      push(sp, C, spec.glow ? 0.35 : 0);
      const band = new THREE.TorusGeometry(r * 0.98, r * 0.045, 6, 18);
      band.rotateX(Math.PI / 2);
      band.translate(0, r * 0.92, 0);
      push(band, G, 0.65);
      const band2 = new THREE.TorusGeometry(r * 0.86, r * 0.035, 6, 16);
      band2.rotateX(Math.PI / 2);
      band2.translate(0, r * 1.32, 0);
      push(band2, A, 0.55);
      break;
    }
    case "lattice_tower": {
      cyl(H * 0.03, H * 0.22, H * 0.92, 4, 0, H * 0.46, 0, C);
      box(H * 0.26, H * 0.04, H * 0.26, 0, H * 0.34, 0, A, 0, 0, 0.35);
      box(H * 0.16, H * 0.035, H * 0.16, 0, H * 0.64, 0, A, 0, 0, 0.45);
      cyl(H * 0.012, H * 0.02, H * 0.16, 6, 0, H * 0.96, 0, G, 0, 0, 0.65);
      break;
    }
    case "flames": {
      const towers: [number, number, number, number][] = [
        [0, 0, 1.0, 0.08],
        [-H * 0.28, -H * 0.16, 0.86, -0.10],
        [H * 0.28, -H * 0.14, 0.78, 0.12],
      ];
      for (const [tx, tz, sc, tilt] of towers) {
        const th = H * sc;
        cyl(th * 0.015, th * 0.13, th, 6, tx, th * 0.5, tz, C, 0, tilt);
        cyl(th * 0.01, th * 0.10, th * 0.72, 6, tx + tilt * th * 0.2, th * 0.6, tz, G, 0, tilt * 1.1, 0.45);
      }
      break;
    }
    case "castle_tower": {
      cyl(H * 0.28, H * 0.34, H * 0.88, 12, 0, H * 0.44, 0, C);
      box(H * 0.22, H * 0.84, H * 0.42, H * 0.24, H * 0.42, 0, A);
      cyl(H * 0.31, H * 0.31, H * 0.10, 12, 0, H * 0.92, 0, A);
      break;
    }
    case "palace": {
      box(H * 1.85, H * 0.66, H * 0.92, 0, H * 0.33, 0, C);
      box(H * 0.72, H * 0.78, H * 1.02, 0, H * 0.39, 0, C);
      for (const s of [-1, 1]) {
        cyl(H * 0.14, H * 0.20, H * 0.32, 8, s * H * 0.62, H * 0.80, 0, A);
      }
      const dome = new THREE.SphereGeometry(H * 0.26, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
      dome.translate(0, H * 0.78, 0);
      push(dome, A);
      break;
    }
    case "bull_monument": {
      // zócalo + escultura estilizada del toro de Spielberg
      box(H * 0.85, H * 0.22, H * 0.55, 0, H * 0.11, 0, 0x8e949c);
      box(H * 0.95, H * 0.34, H * 0.36, -H * 0.05, H * 0.58, 0, A, 0, 0.08, 0.2);
      box(H * 0.36, H * 0.30, H * 0.30, H * 0.44, H * 0.66, 0, A, 0, -0.25, 0.2);
      // cuernos metálicos
      for (const s of [-1, 1]) box(H * 0.24, H * 0.06, H * 0.06, H * 0.58, H * 0.84, s * H * 0.14, C, s * 0.3, 0.45);
      // patas
      for (const [lx, lz] of [[-0.36, -0.11], [-0.36, 0.11], [0.24, -0.11], [0.24, 0.11]]) {
        box(H * 0.10, H * 0.34, H * 0.10, lx * H, H * 0.36, lz * H, C);
      }
      break;
    }
    case "wing_pavilion":
    case "grand_hall": {
      const chalet = spec.id === "chalet_eau_rouge", ala = spec.shape === "wing_pavilion";
      const largo = chalet ? 36 : 2.4 * H, fondo = chalet ? 14 : H, plantas = chalet ? 2 : 3;
      const tramo = largo / 12, acero = 0x343d47, cristal = 0x344d5c;
      // Basamento de hormigón en ladera y galerías retranqueadas.
      box(largo - 1, 13, fondo - 1, 0, -3, 0, 0x797977);
      for (let piso = 0; piso < plantas; piso++) {
        const y = 3.45 + piso * 3.7;
        box(largo + 2.5, .42, fondo + 3, 0, y, 0, C);
        box(largo, 3.5, fondo, 0, y + 1.94, 0, cristal);
        for (const signo of [-1, 1]) {
          const z = signo * fondo / 2;
          box(largo, .76, .28, 0, y + 3.16, z, chalet ? 0x59483f : acero);
          box(largo + 2.4, .1, .1, 0, y + 1.28, z + signo * 1.38, acero);
          for (let j = 0; j <= 12; j++) {
            const x = tramo * (j - 6);
            box(.14, 3.5, .22, x, y + 1.95, z, C);
            box(.075, 1.15, .075, x, y + .74, z + signo * 1.38, acero);
            if (j === 12) continue;
            // Alternar persianas y reflejos en los ventanales.
            const tono = [0x50687a, 0x304859, 0x3e596b, 0x758790][(j + piso * 3) % 4];
            box(tramo - .15, 2.54, .06, x + tramo / 2, y + 1.51, z, tono);
          }
          for (let j = -2; j <= 2; j++)
            box(.28, 3.5, .18, signo * largo / 2, y + 1.95, fondo * j / 5, C);
        }
      }
      const cornisa = 3.45 + plantas * 3.7;
      box(largo + 2.6, .62, fondo + 3.2, 0, cornisa, 0, C);
      for (const signo of [-1, 1]) {
        box(largo + 2.6, .37, .1, 0, cornisa, signo * (fondo / 2 + 1.61), A);
        for (let j = -5; j <= 5; j += 2)
          box(.46, 8, .46, j * tramo, -.5, signo * (fondo / 2 + .76), acero);
        if (chalet) {
          const panel = new THREE.BoxGeometry(largo + 3.6, .42, 9.65);
          push(panel.rotateX(signo * .37).translate(0, cornisa + 2, signo * 4.45), 0x41444a);
          box(1.05, 3.7, 1.1, signo * 11, cornisa + 2.4, -2.35, 0x8c5a45);
        }
      }
      if (chalet) {
        box(largo + 3.6, .32, .48, 0, cornisa + 3.75, 0, acero);
        // Testeros triangulares bajo la cumbrera.
        for (const signo of [-1, 1])
          push(new THREE.CylinderGeometry(4.3, 4.3, .25, 3).rotateZ(Math.PI / 2)
            .rotateX(-Math.PI / 2).scale(1, .53, 1.87).translate(signo * largo / 2, cornisa + 1.35, 0), C);
      } else if (ala) {
        const modulos = spec.id === "the_wing" ? 3 : 1;
        const ancho = (largo + 7) / modulos, angulo = modulos > 1 ? .24 : .095;
        for (let j = 0; j < modulos; j++) {
          const x = (j - (modulos - 1) / 2) * ancho;
          const y = cornisa + .9 + ancho * Math.tan(angulo) / 2;
          box(ancho / Math.cos(angulo), .78, fondo + 8, x, y, 0, C, 0, angulo);
          for (const signo of [-1, 1]) {
            box(ancho, .48, .42, x, y - .58, signo * (fondo / 2 + 3.6), A, 0, angulo);
            for (let k = -1; k <= 1; k++) {
              const h = y + k * ancho / 3 * Math.tan(angulo) - cornisa;
              box(.34, h, .34, x + k * ancho / 3, cornisa + h / 2, signo * fondo / 2, acero);
            }
          }
        }
      }
      break;
    }
    case "stadium": {
      const rO = H * 1.85;
      const ring = new THREE.CylinderGeometry(rO, rO * 0.82, H * 0.72, 16, 1, true);
      ring.translate(0, H * 0.36, 0);
      push(ring, C);
      const roof = new THREE.TorusGeometry(rO * 0.88, H * 0.14, 5, 16);
      roof.rotateX(Math.PI / 2);
      roof.translate(0, H * 0.76, 0);
      push(roof, A, 0.2);
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2 + Math.PI / 4;
        cyl(H * 0.03, H * 0.06, H * 1.05, 6, Math.cos(ang) * rO * 0.95, H * 0.52, Math.sin(ang) * rO * 0.95, G, 0, 0, 0.35);
      }
      break;
    }
    case "spire": {
      cyl(H * 0.03, H * 0.16, H * 0.96, 8, 0, H * 0.48, 0, C);
      cyl(H * 0.09, H * 0.11, H * 0.14, 8, 0, H * 0.68, 0, A, 0, 0, 0.3);
      cyl(H * 0.015, H * 0.03, H * 0.18, 6, 0, H * 0.96, 0, G, 0, 0, 0.55);
      break;
    }
    case "canopy": {
      box(H * 1.9, H * 0.42, H * 1.05, 0, H * 0.21, 0, C);
      for (const s of [-0.55, 0, 0.55]) {
        const cone = new THREE.ConeGeometry(H * 0.52, H * 0.48, 4);
        cone.rotateY(Math.PI / 4);
        cone.translate(s * H, H * 0.72, 0);
        push(cone, s === 0 ? A : C);
      }
      break;
    }
    default: {
      // "tower"
      box(H * 0.34, H * 0.84, H * 0.34, 0, H * 0.42, 0, C);
      box(H * 0.44, H * 0.16, H * 0.44, 0, H * 0.88, 0, A, 0, 0, 0.2);
      cyl(H * 0.015, H * 0.025, H * 0.18, 6, 0, H * 0.98, 0, G, 0, 0, 0.4);
      break;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(out.pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(out.nrm, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(out.col, 3));
  return geo;
}
