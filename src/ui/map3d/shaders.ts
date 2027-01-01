// @ts-nocheck
// Shaders compartidos del mapa 3D: ruido GLSL, materiales de cintas (asfalto, boxes, hierba, grava, pianos, muros, vallas)
// y pasadas de postproceso (desenfoque de teleobjetivo y gradación de color).
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import * as THREE from "three";

export const GLSL_NOISE = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
// color escrito «como se ve» (sRGB) pasado a luz lineal (protegido contra negativos para no generar NaN)
vec3 SR(vec3 c){ return pow(max(c, vec3(0.0)), vec3(2.2)); }
`;

export const RIB_VH = `
attribute vec3 aSide; attribute vec4 aGeo; attribute float aU, aV, aKerb, aDash, aLine, aWr; attribute vec3 aEdge;
uniform float uW, uS;
#ifdef AGUA_TEXTURA
uniform sampler2D uAgua; uniform float uL;
#endif
varying float vU, vV, vWet, vWetOff, vAcum, vCubierta, vFrenada, vKerb, vDash, vLine, vWY, vWidth; varying vec3 vEdge; varying vec2 vXZ, vSide;
`;

export const RIB_VB = `
vec3 transformed = position + aSide * (uW * aGeo.x * aWr + aGeo.y);
transformed.y += aGeo.z * (aGeo.z > 0.0 ? uS : 1.0);
vWidth = uW * aWr; vU = aU; vV = aV; vAcum = 0.0; vWet = 0.0; vWetOff = 0.0; vKerb = aKerb; vDash = aDash; vLine = aLine; vEdge = aEdge; vXZ = transformed.xz; vWY = transformed.y; vSide = aSide.xz;
#if RMODE == 1
// El entero señala la curva. Separar la frenada antes de interpolar evita bandas falsas.
vKerb = step(0.5, aKerb);
vFrenada = clamp((aKerb - vKerb) / 0.45, 0.0, 1.0);
#endif
#ifdef AGUA_TEXTURA
vec4 agua = texture2D(uAgua, vec2(aV / uL, 0.5)); vCubierta = agua.a; vAcum = agua.b; vWet = agua.x; vWetOff = agua.y;
#endif
`;

export const RIB_FH = `` + GLSL_NOISE + `
uniform float uGoma, uArena;
uniform float uW, uDetail, uL, uSalida, uFlood, uTexR, uTime, uNL, uNT, uLampK, uDry, uMow, uTacDrs, uTacWet, uSkyNight, uKerbN, uRunPat, uCloudShade, uCajon; uniform vec3 uBoxes, uYel, uSlopeCol, uSkyZen, uSkyHor, uSkySun, uSkySunCol, uSkyCloud, uKerbA, uKerbB, uKerbC, uBarA, uBarB, uRunAcc; uniform vec4 uLamps[16], uTails[6]; uniform sampler2D uCloud, uAds, uDet, uRock;
varying float vU, vV, vWet, vWetOff, vAcum, vCubierta, vFrenada, vKerb, vDash, vLine, vWY, vWidth; varying vec3 vEdge; varying vec2 vXZ, vSide;
`;

export const RIB_FB = `
float px = fwidth(vXZ.x) + fwidth(vXZ.y); // metros por píxel
vec3 col = diffuse; float rough = 0.9, metal = 0.0, glow = 0.0, dnY = 0.0, alpha = opacity; vec2 dn = vec2(0.0); vec3 refC = vec3(0.0);
vec2 vS = normalize(vSide + vec2(1e-5, 0.0)), vTan = vec2(-vS.y, vS.x);
vec2 climaPista = texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).rg;
float cloudS = climaPista.g;
#if RMODE == 1 || RMODE == 2
  float a = abs(vU);
  const mat2 ASF_R = mat2(0.8, 0.6, -0.6, 0.8);
  vec4 d1a = texture2D(uDet, vXZ / 2.7), d1b = texture2D(uDet, ASF_R * vXZ / 3.3 + 0.47), d2 = texture2D(uDet, vXZ / 23.0 + 0.31);
  float dmix = smoothstep(0.25, 0.75, vn(vXZ * 0.13));
  d1b.gb = vec2(0.5) + (d1b.gb - 0.5) * ASF_R;
  vec4 d1 = mix(d1a, d1b, dmix);
  d1.r = 0.5 + (d1.r - 0.5) * (1.0 + 0.5 * dmix * (1.0 - dmix));
  float detFade = 1.0 - smoothstep(0.03, 0.28, px);
  float d1r = mix(0.5, d1.r, detFade);
  float big = vn(vXZ * 0.06);
  col *= (0.72 + 0.56 * d1r) * (0.86 + 0.28 * d2.r) * (0.88 + 0.24 * big);
  // Árido y variaciones del ligante a media distancia sin muestrear otra textura.
  float lote = (dmix - 0.5) * 0.085 + (d2.r - 0.5) * 0.22;
  col *= 1.0 + lote * (1.0 - smoothstep(0.22, 1.2, px));
  dn = (d1.gb - 0.5) * (1.15 * detFade) + (d2.gb - 0.5) * (0.35 * (0.35 + 0.65 * detFade));
  rough = 0.85 + (mix(0.5, d1.a, detFade) - 0.5) * 0.18;
  #ifdef HD_PISTA
    // árido de cerca, juntas de extendido y grietas selladas con betún
    float hdCerca = 1.0 - smoothstep(0.006, 0.035, px), hdMedio = 1.0 - smoothstep(0.03, 0.16, px);
    if (hdCerca > 0.01) {
      vec4 ar = texture2D(uDet, ASF_R * vXZ / 0.71 + 0.13);
      col *= 1.0 + (ar.r - 0.5) * 0.75 * hdCerca; dn += (ar.gb - 0.5) * 1.3 * hdCerca; rough += (ar.a - 0.5) * 0.16 * hdCerca;
    }
    float junta = min(abs(vU + 0.30 + 0.006 * sin(vV * 0.21)), abs(vU - 0.36 + 0.005 * sin(vV * 0.17))) * vWidth;
    float bet = (1.0 - smoothstep(0.012, 0.03 + px, junta)) * 0.6, zonaG = smoothstep(0.56, 0.74, big) * hdMedio;
    // el ruido se calcula solo donde puede haber una grieta, y va estirado a lo largo: si no, salen anillos como trompos
    if (zonaG > 0.01) bet = max(bet, (1.0 - smoothstep(0.02, 0.045 + px, abs(vn(vec2(vV * 0.035, vU * vWidth * 0.24) + 11.0) + 0.05 * (d1.r + d2.r) - 0.60) * 4.0)) * zonaG);
    bet *= hdMedio;
    col *= 1.0 - 0.42 * bet; rough -= 0.22 * bet;
  #endif
  // A ras de pista la huella de un píxel se alarga en profundidad. El filtrado
  // anisótropo conserva grano transversal que se perdería al sumar ambos ejes.
  vec2 dxPista = dFdx(vXZ), dyPista = dFdy(vXZ);
  float anchoPixel = sqrt(min(dot(dxPista, dxPista), dot(dyPista, dyPista)));
  float detallePista = uDetail * (1.0 - smoothstep(0.055, 0.24, anchoPixel))
                               * (1.0 - smoothstep(0.32, 1.45, px));
  // Escala intermedia entre el árido de 2,7 m por baldosa y las manchas de 23 m.
  // El giro rompe la repetición. El canal alfa aporta la rugosidad del árido.
  vec4 piedra = texture2D(uDet, ASF_R * vXZ / 10.7 + 0.19);
  vec2 relieve = (piedra.gb - 0.5) * ASF_R;
  float grano = (piedra.r - 0.48) * 1.12 + (piedra.a - 0.5) * 0.35
              + (d1.r - 0.48) * 0.72 + (d2.r - 0.48) * 0.36;
  #if RMODE == 1
    // Juntas al cambiar de lote y reparaciones locales con bordes sellados.
    float patchCoord = vV / 115.0 + 0.35 * sin(vV * 0.009);
    float patchT = h21(vec2(floor(patchCoord), 19.3));
    float patchSeam = (1.0 - smoothstep(0.0, 0.010, min(fract(patchCoord), 1.0 - fract(patchCoord)) * 4.0)) * detFade * uDetail;
    col *= (0.95 + 0.10 * patchT) * mix(vec3(1.0), vec3(0.96, 0.98, 1.03), step(0.55, patchT) * 0.45);
    col *= 1.0 - 0.14 * patchSeam;
    rough += (patchT - 0.5) * 0.05;
    float cerca = detFade * uDetail;
    if (cerca > 0.01) {
      // Una zona candidata por tramo. Los límites se miden en metros.
      float tramo = floor(vV / 47.0);
      float semilla = h21(vec2(tramo, floor(uL)));
      float ladoM = vU * vWidth;
      if (semilla > 0.57) {
        float eje = (h21(vec2(tramo, 7.3)) - 0.5) * vWidth * 1.36;
        float borde = max(abs(ladoM - eje) - 0.92, abs(mod(vV, 47.0) - 22.0) - 2.0 - 4.0 * semilla);
        borde += (d2.r - 0.5) * 0.13 + (d1r - 0.5) * 0.045;
        float parche = (1.0 - smoothstep(-0.02 - px, 0.02 + px, borde)) * cerca;
        float sello = (1.0 - smoothstep(0.012, 0.035 + px, abs(borde))) * cerca;
        col *= 1.0 - 0.13 * parche - 0.24 * sello;
        rough -= 0.085 * parche + 0.16 * sello;
        dn *= 1.0 - 0.30 * parche;
      }
      #ifndef HD_PISTA
        // Los materiales HD ya tienen su propia red de fisuras.
        float fisura = abs(ladoM - (big - 0.5) * 2.3 - (d2.r - 0.5) * 0.34 + 0.54 * vWidth);
        float brea = (1.0 - smoothstep(0.009, 0.024 + px, fisura)) * smoothstep(0.48, 0.69, dmix) * cerca;
        col *= 1.0 - 0.35 * brea;
        rough -= 0.21 * brea;
      #endif
    }
    float dl = (vU - vLine + .045 * (vn(vec2(vV * .047, 2.)) - .5)) / .37;
    float rub = exp(-dl * dl) * (0.35 + 0.65 * uDetail) * (0.8 + 0.4 * vn(vec2(vV * 0.15, vU * 4.0)));
    float brkZone = vFrenada * uDetail;
    // Las rodadas miden lo mismo en una recta ancha que en una calle estrecha.
    float metrosLinea = (vU - vLine) * vWidth;
    float t1 = (metrosLinea - 0.83) / 0.44, t2 = (metrosLinea + 0.83) / 0.44;
    float desv = (d2.r - 0.5) * 0.28;
    float t3 = (metrosLinea - desv - 0.83) / 0.17, t4 = (metrosLinea - desv + 0.83) / 0.17;
    float tyreTracks = max(exp(-t1 * t1), exp(-t2 * t2));
    float lockStreaks = max(exp(-t3 * t3), exp(-t4 * t4)) * smoothstep(0.42, 0.85, vn(vec2(vV * 0.055, vU * 8.0)));
    float brkTex = 0.50 + 0.50 * vn(vec2(vV * 0.14, vU * 22.0));
    float brkMark = clamp(brkZone * (tyreTracks * 0.76 + lockStreaks * 0.94) * brkTex * mix(0.44, 1.25, uGoma), 0.0, 1.0);
    // La trazada se oscurece y se pule con las vueltas. El lavado lo calcula la sesión.
    float carga = mix(0.70, 1.38, uGoma);
    col *= (1.0 - .235 * carga * rub) * (1.0 - .105 * tyreTracks * rub - .31 * brkMark);
    rough -= 0.2 * carga * rub + 0.14 * brkMark;
    dn *= 1.0 - 0.5 * clamp(rub + 0.45 * brkMark, 0.0, 1.0);
    float offLine = smoothstep(1.72, 3.45, abs(metrosLinea)) * (1.0 - smoothstep(0.87, 0.97, a)) * detFade * uDetail;
    if (offLine > 0.01) {
      // La sesión aporta la goma depositada y su lavado. Al crecer la carga se suman
      // fragmentos en posiciones fijas, sobre todo cerca de frenadas y pianos.
      float zonaGoma = 0.48 + 0.34 * brkZone + 0.18 * vKerb;
      float grupo = smoothstep(0.31, 0.76, vn(vXZ * 1.8 + 2.7));
      float deposito = uGoma * zonaGoma * (0.17 + 0.83 * grupo);
      float mancha = deposito * offLine;
      col *= 1.0 - 0.24 * mancha;
      rough += 0.06 * mancha;
      // A distancia solo queda la mancha. De cerca cada celda de 16 cm contiene
      // una viruta irregular de 2 a 8 cm con un labio iluminado y una base oscura.
      if (px < 0.095 && deposito > 0.0) {
        vec2 celda = vXZ * 6.25;
        vec2 mc = floor(celda);
        float semillaGoma = h21(mc + 4.2);
        float densidad = 0.82 * deposito;
        float aparece = smoothstep(semillaGoma, semillaGoma + 0.055, densidad);
        float resuelve = 1.0 - smoothstep(0.022, 0.095, px);
        float intensidad = aparece * resuelve * offLine;
        if (intensidad > 0.001) {
          vec2 forma = vec2(h21(mc + 2.1), h21(mc + 5.7));
          vec2 localGoma = fract(celda) - 0.5 - (vec2(h21(mc + 1.3), h21(mc + 8.1)) - 0.5) * 0.4;
          vec2 ejeGoma = normalize(vTan + (forma.y - 0.5) * 1.6 * vS);
          vec2 cruzGoma = vec2(-ejeGoma.y, ejeGoma.x);
          float largo = 0.075 + 0.17 * forma.x * forma.x;
          vec2 uvGoma = vec2(dot(localGoma, ejeGoma), dot(localGoma, cruzGoma)) / largo;
          // Un extremo se afina y el borde se rompe al desprenderse de la rueda.
          uvGoma.y = (uvGoma.y + (forma.y - 0.5) * 0.72 * abs(uvGoma.x)) * (1.55 + forma.y);
          float mordida = abs(fract(uvGoma.x * 2.4 + forma.x) - 0.5);
          float dGoma = max(length(uvGoma) + 0.28 * mordida, abs(uvGoma.x) + 0.13)
                      + 0.18 * uvGoma.x;
          float aaGoma = clamp(px * 2.4 / largo, 0.10, 0.85);
          float trozo = intensidad * (1.0 - smoothstep(0.9 - aaGoma, 0.9 + aaGoma, dGoma));
          float baseGoma = intensidad * (1.0 - smoothstep(0.55, 1.45, dGoma));
          col *= 1.0 - 0.30 * baseGoma - 0.52 * trozo;
          rough += 0.15 * trozo;
          dn += (ejeGoma * uvGoma.x + cruzGoma * uvGoma.y) * 0.82 * trozo;
        }
      }
      rough = clamp(rough, 0.04, 1.0);
    }
    col *= 0.9 + 0.1 * smoothstep(0.0, 0.7, a);
    // Al secarse primero aparecen dos huellas y después se unen en un carril.
    float secado = smoothstep(0.01, 0.32, vWetOff - vWet);
    float banda = 1.0 - smoothstep(0.65, 1.65 + 0.8 * secado, abs(metrosLinea));
    float lineK = max(tyreTracks, banda * mix(0.45, 0.95, secado));
    float wet = mix(vWetOff, vWet, lineK) * uDetail;
    float low = vn(vXZ * 0.19 + 7.0), thr = 0.5 * d2.r + 0.3 * big + 0.2 * low;
    float embalsado = vAcum * smoothstep(0.45, 0.85, wet) * (1.0 - 0.6 * lineK * secado);
    wet = min(1.0, wet + 0.17 * embalsado);
    float damp = smoothstep(0.03 + 0.5 * thr, 0.2 + 0.5 * thr, wet);
    float film = smoothstep(0.36 + 0.4 * thr, 0.66 + 0.4 * thr, wet);
    float pud = smoothstep(0.62, 0.9, wet * 1.1 + 0.25 * embalsado + (0.5 - low) * 0.7 + (0.5 - d2.r) * 0.35 + 0.22 * smoothstep(0.45, 0.8, a)) * film;
    // La goma rellena los poros y la lámina de agua suaviza el contraste.
    float textura = detallePista * (1.0 - 0.38 * clamp(carga * rub + brkMark, 0.0, 1.0));
    float poros = textura * (1.0 - 0.72 * film) * (1.0 - pud);
    col *= 1.0 + clamp(grano, -0.42, 0.46) * poros;
    dn += relieve * (0.66 * textura);
    rough = clamp(rough + (piedra.a - 0.5) * 0.34 * textura, 0.04, 1.0);
    col *= mix(vec3(1.0), vec3(0.39, 0.41, 0.43), max(damp * 0.85, film));
    rough = mix(rough, 0.6, damp); rough = mix(rough, 0.17, film); rough = mix(rough, 0.03, pud);
    dn *= (1.0 - 0.65 * film) * (1.0 - pud);
    float rainK = climaPista.r * clamp(1.0 - px * 9.0, 0.0, 1.0) * max(pud, film * 0.4);
    if (rainK > 0.01) {
      vec2 cell = floor(vXZ * 2.6), f = fract(vXZ * 2.6) - 0.5;
      float hh = h21(cell), ph = fract(uTime * (0.9 + hh) + hh * 7.0);
      vec2 o = f - (vec2(h21(cell + 3.1), h21(cell + 8.7)) - 0.5) * 0.4;
      float dist = length(o), ring = dist - ph * 0.3;
      dn += normalize(o + 1e-4) * sin(ring * 70.0) * exp(-ring * ring * 500.0) * (1.0 - ph) * rainK * step(0.45, hh) * 0.8;
    }
    // Antes de encharcarse, los poros húmedos ya devuelven un reflejo rasante discontinuo.
    // La trazada usa su humedad real y conserva las dos huellas al secarse.
    float satinado = (1.0 - uSkyNight) * damp * smoothstep(0.16, 0.52, wet) * (1.0 - film);
    if (film + satinado > 0.02) {
      vec3 Fw = vec3(vXZ.x, vWY, vXZ.y);
      vec3 Vw = normalize(cameraPosition - Fw);
      vec3 Nw = normalize(vec3(dn.x * 0.35, 1.0, dn.y * 0.35));
      vec3 Rw = reflect(-Vw, Nw);
      float rUp = clamp(Rw.y, 0.0, 1.0);
      vec3 skyR = mix(uSkyHor, uSkyZen, pow(rUp, 0.55));
      #ifdef HD_PISTA
        // el horizonte que se refleja no es cielo: es la masa oscura de árboles y casas, con el borde roto
        float perfil = 0.11 + 0.05 * sin(Rw.x * 23.0) * sin(Rw.z * 31.0 + 1.0);
        skyR *= mix(vec3(0.30, 0.35, 0.33), vec3(1.0), smoothstep(perfil - 0.03, perfil + 0.03, rUp));
      #endif
      float rSun = max(dot(Rw, uSkySun), 0.0);
      skyR += uSkySunCol * (pow(rSun, 8.0) * 0.06 + pow(rSun, 48.0) * 0.45 + smoothstep(0.997, 0.9995, rSun) * 4.2);
      // El reflejo mira hacia la nube que queda por delante, sobre todo a ras de pista.
      float nubeReflejada = cloudS;
      #ifdef HD_PISTA
        vec2 puntoCielo = vXZ + Rw.xz * (320.0 / (0.32 + rUp));
        nubeReflejada = mix(cloudS, texture2D(uCloud, puntoCielo / (2.0 * uTexR) + 0.5).g, 0.75);
      #endif
      skyR = mix(skyR, uSkyCloud * 0.85, nubeReflejada * 0.72);
      skyR += vec3(1.0, 0.55, 0.25) * uSkyNight * exp(-rUp * 8.0) * 0.08;
      float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(Nw, Vw), 0.0, 1.0), 4.0);
      // De día el agua es oscura y solo brilla al ras: reflejar medio cielo nublado dejaba la pista blanca, como nevada.
      // De noche el cielo es negro y lo que se refleja son las luces, así que se queda el espejo entero.
      float refDia = max(pud * (0.10 + 0.62 * fres), film * (0.05 + 0.45 * fres)) * 0.62;
      refDia += satinado * fres * (0.065 + 0.11 * low) * (1.0 - 0.45 * lineK * secado);
      float refNoche = max(pud * (0.48 + 0.52 * fres), film * fres * 0.36);
      float refK = mix(refDia, refNoche, uSkyNight) * uDetail;
      refC += skyR * refK * 0.78;
    }
    rough = max(rough, mix(0.46, 0.60, smoothstep(0.02, 0.2, px)) * film * (1.0 - uSkyNight)); // el cielo ya va en refC: que no lo sume otra vez el entorno
    if (uNL > 0.5 && film > 0.02) {
      vec3 F = vec3(vXZ.x, vWY, vXZ.y), d1 = normalize(F - cameraPosition);
      float sgm = mix(0.03, 0.008, pud) + 0.009 * rainK, acc = 0.0;
      for (int i = 0; i < 16; i++) {
        if (float(i) >= uNL) break;
        vec4 Lp = uLamps[i];
        vec3 d2 = normalize(vec3(Lp.x, 2.0 * vWY - Lp.y, Lp.z) - cameraPosition), dd = d1 - d2, hx = normalize(cross(d2, vec3(0.0, 1.0, 0.0)));
        float h = dot(dd, hx) + (low - 0.5) * 0.006 * film, v = length(dd - hx * h);
        acc += Lp.w * exp(-(h * h) / (sgm * sgm * 0.25) - (v * v) / (sgm * sgm * 14.0));
      }
      refC += vec3(1.0, 0.88, 0.68) * acc * max(film * 0.5, pud) * uLampK * 2.5;
    }
    if (uNT > 0.5 && film > 0.02) {
      vec3 F = vec3(vXZ.x, vWY, vXZ.y), d1 = normalize(F - cameraPosition);
      float sgm = mix(0.026, 0.009, pud) + 0.006 * rainK, accT = 0.0;
      for (int i = 0; i < 6; i++) {
        if (float(i) >= uNT) break;
        vec4 Tp = uTails[i];
        vec3 d2 = normalize(vec3(Tp.x, 2.0 * vWY - Tp.y, Tp.z) - cameraPosition), dd = d1 - d2, hx = normalize(cross(d2, vec3(0.0, 1.0, 0.0)));
        float h = dot(dd, hx) + (low - 0.5) * 0.006 * film, v = length(dd - hx * h);
        accT += Tp.w * exp(-(h * h) / (sgm * sgm * 0.35) - (v * v) / (sgm * sgm * 10.0));
      }
      refC += vec3(1.4, 0.10, 0.05) * accT * max(film * 0.65, pud) * 0.65;
    }
    col = mix(col, SR(vec3(0.27, 0.59, 0.94)), vWet * (1.0 - uDetail) * 0.85);
    if (uTacWet > 0.5) {
      float wLoc = mix(vWetOff, vWet, lineK);
      float dryDiff = clamp((vWetOff - vWet) * 2.4, 0.0, 1.0) * lineK;
      vec3 wetTint = mix(SR(vec3(0.16, 0.56, 0.98)), SR(vec3(0.05, 0.28, 0.86)), smoothstep(0.25, 0.85, wLoc));
      col = mix(col, wetTint, clamp(wLoc * 0.78, 0.0, 0.78));
      col = mix(col, SR(vec3(0.95, 0.86, 0.42)), dryDiff * 0.42);
      glow = max(glow, wLoc * 0.18 + dryDiff * 0.16);
    }
    float jitt = (vn(vec2(vV * 0.45, vU * 2.0)) - 0.5) * 0.004 * uDetail;
    float lineIn = mix(0.84, 1. - .27/vWidth, uDetail), lineOut = mix(1.02, 1. - .055/vWidth, uDetail);
    float whiteLine = smoothstep(lineIn - 0.010, lineIn, a + jitt) * (1.0 - smoothstep(lineOut, lineOut + 0.012, a + jitt) * uDetail);
    float isDash = step(0.5, vDash) * (1.0 - step(1.5, vDash));
    float isDrs = step(0.5, vDash);
    float dash = isDash > 0.5 ? step(0.45, fract(vV / (uW * 4.0))) : 1.0;
    float outerDust = smoothstep(0.972, 0.999, a) * uDetail;
    float vergeNoise = 0.65 + 0.7 * vn(vec2(vV * 0.85, a * 26.0));
    col = mix(col, mix(col * 0.80, uSlopeCol * 0.70, 0.30), clamp(outerDust * vergeNoise, 0.0, 1.0));
    float lineWear = (0.11 + 0.32 * rub) * smoothstep(0.36, 0.88, vn(vec2(vV * 0.55, a * 18.0))) * detFade * uDetail;
    #ifdef SIN_MARCAS
    const float marcas = 0.0; // la calzada reconstruida lleva sus líneas, su meta y su parrilla aparte
    #else
    const float marcas = 1.0;
    #endif
    float wm = marcas * whiteLine * mix(dash, 1., uDetail) * (1.0 - lineWear * 0.24);
    col = mix(col, mix(SR(vEdge), vec3(.84), uDetail) * (0.85 + 0.15 * d1.r) * (1.0 - 0.16 * lineWear), wm);
    float em = wm;
    float sl = marcas * step(vV, uW * 0.45) * step(a, 0.8);
    float chk = mod(floor(vU * 4.0) + floor(vV / (uW * 0.225)), 2.0);
    col = mix(col, mix(SR(vec3(0.95)), mix(SR(vec3(0.95)), SR(vec3(0.06)), chk), uDetail), sl);
    float g = (mod(uSalida - vV, uL) - 9.0) / 8.0; // metros por detrás de la línea de salida
    if (uSalida > 0.0) col = mix(col, SR(vec3(.93)), marcas * uDetail * step(abs(vV - uSalida), .15) * step(a, .97));
    float sideSel = mod(floor(g), 2.0) < .5 ? 1.0 : -1.0;
    float gz = abs(vU * sideSel - .43) * vWidth;
    float gx = fract(g) * 8.;
    float aaGrid = clamp(px * .42,.01,.15);
    float gridEnd = (1.-smoothstep(.12,.12+aaGrid,gx))*step(gz,1.36);
    float gridLeg = (1.-smoothstep(.045,.045+aaGrid,abs(gz-1.31))) * step(gx,1.65);
    float slot = marcas * step(0.,g) * (1.-step(22.,g)) * max(gridEnd,gridLeg) * uDetail;
    col = mix(col, SR(vec3(.93)), slot);
    float gridStop = marcas * step(0.,g) * (1.-step(22.,g)) * (1.-smoothstep(.04,.04+aaGrid,abs(gx-1.28))) * step(gz,.68);
    col = mix(col, SR(vec3(1.,.76,.13)), gridStop * uDetail);
    float paint = max(em, max(sl, slot));
    rough = mix(rough, min(rough, mix(0.55, 0.12, film)), paint); dn *= 1.0 - 0.7 * paint;
    float yd = abs(mod(vV - uYel.x + uL * 0.5, uL) - uL * 0.5), yz = uYel.z * (1.0 - smoothstep(uYel.y, uYel.y + 30.0, yd));
    float yk = yz * max(smoothstep(0.84, 0.90, a) * 0.85, (1.0 - uDetail) * 0.35) * (0.75 + 0.25 * sin(uTime * 6.0));
    col = mix(col, SR(vec3(1.0, 0.8, 0.1)), yk); glow = max(glow, yk * 0.5);
    if (uTacDrs > 0.5) {
      if (isDrs > 0.5) {
        float edgeD = smoothstep(0.68, 0.88, a);
        float chev = smoothstep(0.35, 0.65, sin((vV - abs(vU) * uW * 0.9) * 0.42 - uTime * 3.5)) * (1.0 - smoothstep(0.55, 0.78, a));
        float dm = max(edgeD * 0.68, chev * 0.22);
        col = mix(col, SR(vec3(0.16, 0.92, 0.42)), dm);
        glow = max(glow, dm * 0.45);
      }
      float isOt = step(0.96, vEdge.r) * (1.0 - step(0.3, vEdge.b));
      if (isOt > 0.5) {
        float om = smoothstep(0.66, 0.88, a) * 0.55;
        col = mix(col, SR(vec3(1.0, 0.58, 0.14)), om);
        glow = max(glow, om * 0.35);
      }
    }
  #else
    // Borde continuo de 15 cm con contraste sobre asfalto claro y mojado.
    float aaBorde = clamp(.5 * px, .012, .15);
    // Dos bandas de goma en la calle rápida. La textura del asfalto rompe la uniformidad.
    float transversal = a * .55 * vWidth;
    float goma = 1. - smoothstep(.08, .32 + aaBorde, abs(transversal - .82));
    col *= 1. - goma * detFade * (.08 + .13 * d1r);
    rough -= .06 * goma * detFade;
    // En el carril de boxes se conserva la textura bajo las rodadas y se pinta encima.
    float texturaBox = detallePista * (1.0 - 0.3 * goma) * (1.0 - 0.7 * climaPista.r);
    col *= 1.0 + clamp(grano, -0.42, 0.46) * texturaBox;
    dn += relieve * (0.66 * texturaBox);
    rough = clamp(rough + (piedra.a - 0.5) * 0.34 * texturaBox, 0.04, 1.0);
    float pEdge = mix(smoothstep(0.88, 0.92, a), 1. - smoothstep(.075, .075 + aaBorde, abs((1. - a) * .55 * vWidth - .18)), uDetail);
    float pintura = pEdge * (.48 + .5 * uDetail) * (.93 + .07 * d1r);
    col = mix(col, SR(vec3(.97,.98,.99)), pintura);
    rough = mix(rough, mix(.56,.19,clamp(climaPista.r,0.,1.)), pintura);
  #endif
#elif RMODE == 3
  const mat2 GR_R = mat2(0.8, 0.6, -0.6, 0.8);
  vec4 d1a = texture2D(uDet, vXZ / 3.5), d1b = texture2D(uDet, GR_R * vXZ / 4.7 + 0.37);
  vec4 d2a = texture2D(uDet, vXZ / 39.0 + 0.31), d2b = texture2D(uDet, GR_R * vXZ / 53.0 + 0.63);
  float gMix = smoothstep(0.25, 0.75, vn(vXZ * 0.09));
  vec4 d1 = mix(d1a, d1b, gMix), d2 = mix(d2a, d2b, gMix);
  float outerFade = 1.0 - smoothstep(0.25, 0.85, abs(vU));
  float siega = sin(vV * 0.392699 + 0.38 * (gMix - 0.5));
  col *= 1.0 + (smoothstep(-0.15, 0.15, siega) - 0.5) * 0.14 * uMow * outerFade * (1.0 - smoothstep(0.3, 4.0, px));
  col *= mix(vec3(0.90, 0.97, 1.04), vec3(1.12, 1.03, 0.91), gMix);
  col *= (0.58 + 0.84 * d1.r) * (0.74 + 0.52 * d2.r) * (0.84 + 0.32 * vn(vXZ * 0.13)) * (0.88 + 0.24 * vn(vXZ * 0.014));
  col = mix(col, col * vec3(1.42, 1.12, 0.58), smoothstep(0.5, 0.88, vn(vXZ * 0.031 + 4.0)) * uDry);
  dn = (d1.gb - 0.5) * 1.8 + (d2.gb - 0.5) * 0.7; rough = 0.93;
  // Zonas pisadas y humedad entre las franjas de siega.
  float brizna = (1.0 - smoothstep(0.035, 0.24, px)) * outerFade;
  float ralo = smoothstep(0.54, 0.78, d2.r + (d1.r - 0.5) * 0.32) * brizna;
  col = mix(col, uSlopeCol * (0.66 + 0.42 * d1.r), ralo * (0.22 + 0.40 * uDry));
  col *= 1.0 - 0.20 * climaPista.r;
  rough -= 0.21 * climaPista.r;
  float slope = smoothstep(0.42, 0.88, abs(vU) + (vn(vec2(vV * 0.14, vWY * 0.3)) - 0.5) * 0.08);
  if (slope > 0.01) {
    vec4 rk = texture2D(uRock, vec2(vV, vWY) / 3.8);
    float strata = 0.82 + 0.36 * vn(vec2(vV * 0.05, vWY * 0.45));
    vec3 rcol = uSlopeCol * (0.62 + 0.76 * rk.r) * strata;
    col = mix(col, rcol, slope * 0.48);
    dn = mix(dn, vTan * (rk.g - 0.5) * 1.6, slope * 0.55);
    dnY = (rk.b - 0.5) * 1.0 * slope;
    rough = mix(rough, 0.96, slope);
  }
#elif RMODE == 4
  const mat2 GV_R = mat2(0.8, 0.6, -0.6, 0.8);
  vec4 d1a = texture2D(uDet, vXZ / 1.9), d1b = texture2D(uDet, GV_R * vXZ / 2.7 + 0.41);
  vec4 d2a = texture2D(uDet, vXZ / 13.0 + 0.31), d2b = texture2D(uDet, GV_R * vXZ / 19.0 + 0.73);
  float gvMix = smoothstep(0.25, 0.75, vn(vXZ * 0.14));
  vec4 d1 = mix(d1a, d1b, gvMix), d2 = mix(d2a, d2b, gvMix);
  float gvMacro = 0.84 + 0.32 * vn(vXZ * 0.085 + 2.3) * (0.75 + 0.5 * vn(vXZ * 0.42));
  col *= (0.56 + 0.88 * d1.r) * (0.72 + 0.56 * d2.r) * (0.88 + 0.24 * vn(vXZ * 0.6)) * gvMacro;
  float trampa = step(.5, vDash);
  float rastrillo = abs(vU) + .08 * vn(vXZ * .65);
  float huella = fwidth(rastrillo);
  float fino = trampa * (1. - smoothstep(.035,.12,huella));
  float ancho = trampa * (1. - smoothstep(.24,.74,huella));
  float surco = sin(rastrillo * 24.) * fino;
  float banda = sin(rastrillo * 3.8) * ancho;
  col *= 1. + .085 * surco + .05 * banda;
  dn = (d1.gb - .5) * 1.75 + (d2.gb - .5) * .75 + vS * (.22 * surco + .09 * banda);
  // Los arcenes urbanos comparten material con la grava, pero sin arena ni rastrillado.
  float arena = uArena * (1.0 - trampa);
  float sueloCerca = (1.0 - smoothstep(0.035, 0.25, px)) * uDetail;
  float cresta = sin(dot(vXZ, vec2(3.1, 11.6)) + 6.0 * d2.r) * sueloCerca * arena;
  float piedra = (smoothstep(0.54, 0.78, d1.r) - 0.25) * trampa * sueloCerca;
  col *= 1.0 + 0.09 * cresta + 0.32 * piedra - 0.22 * climaPista.r * max(arena, trampa);
  dn += vec2(0.05, 0.21) * cresta + (d1.gb - 0.5) * piedra;
  rough = .96 - 0.18 * climaPista.r;
  float slope = (1. - trampa) * smoothstep(.008,.095,abs(vU));
  if (slope > 0.01) {
    vec4 rk = texture2D(uRock, vec2(vV, vWY) / 3.8);
    vec3 rcol = uSlopeCol * (0.66 + 0.68 * rk.r) * (0.85 + 0.3 * vn(vec2(vV * 0.06, vWY * 0.4)));
    col = mix(col, rcol, slope);
    dn = mix(dn, vTan * (rk.g - 0.5) * 1.8, slope);
    dnY = (rk.b - 0.5) * 1.2 * slope;
  }
#elif RMODE == 5
  float isTop = step(1.0, vU) * (1.0 - step(2.0, vU));
  float isBack = step(2.0, vU);
  float uFace = vU < 1.0 ? vU : (vU < 2.0 ? fract(vU) : 3.0 - vU);
  float baseAO = isTop > 0.5 ? 0.94 : (0.64 + 0.36 * smoothstep(0.0, 0.28, uFace));
  vec3 barA = vLine > 0.5 ? vEdge : uBarA;
  vec3 barB = vLine > 0.5 ? SR(vec3(0.88, 0.89, 0.90)) : uBarB;
  float paredPx = max(px, fwidth(vU));
  float paredCerca = (1.0 - smoothstep(0.04, 0.22, paredPx)) * (1.0 - isTop);
  if (vKerb > 2.5) {
    float mc = fract(vV / 4.0);
    float mj = 1.0 - smoothstep(0.006, 0.018, min(mc, 1.0 - mc) * 4.0 / max(1.0, px * 25.0));
    float tone = 0.90 + 0.16 * h21(vec2(floor(vV / 4.0), 7.1));
    float grime = isTop > 0.5 ? 0.0 : (1.0 - smoothstep(0.0, 0.35, uFace)) * (0.35 + 0.45 * vn(vec2(vV * 0.7, 2.0)));
    float topStripe = isTop > 0.5 ? 0.96 : (smoothstep(0.90, 0.96, uFace) * 0.08);
    col = SR(vec3(0.68, 0.70, 0.73)) * tone * (1.0 - 0.42 * mj) * (1.0 - 0.32 * grime) * (1.0 + topStripe * 0.06) * baseAO;
    col *= (0.88 + 0.24 * vn(vec2(vV * 1.4, uFace * 4.0)));
    dn = vTan * (step(mc, 0.5) - 0.5) * mj * 0.8;
    // Huellas de los tirantes del encofrado.
    vec2 hueco = vec2((fract(vV / 2.0) - 0.5) * 2.0, abs(uFace - 0.5) - 0.27);
    float anclaje = (1.0 - smoothstep(0.018, 0.034 + paredPx, length(hueco))) * paredCerca;
    col *= 1.0 - 0.46 * anclaje;
    dnY += 0.28 * anclaje;
    rough = 0.86;
  } else if (vKerb > 1.5) {
    vec3 blkCol = mix(barA, barB, step(0.5, fract(vV / 2.4)));
    float modF = fract(vV / 1.2);
    float joint = 1.0 - smoothstep(0.015, 0.045, min(modF, 1.0 - modF));
    float rib = isTop > 0.5 ? 0.92 : (0.84 + 0.16 * sin(uFace * 9.42));
    float capHole = isTop > 0.5 ? (1.0 - 0.35 * (1.0 - smoothstep(0.08, 0.22, abs(uFace - 0.5))) * (1.0 - smoothstep(0.08, 0.22, abs(modF - 0.5)))) : 1.0;
    col = blkCol * (1.0 - 0.34 * joint) * rib * capHole * baseAO;
    dn = vTan * (step(modF, 0.5) - 0.5) * joint * 0.7;
    float pliegue = abs(abs(uFace - 0.50) - 0.28);
    float nervio = (1.0 - smoothstep(0.012, 0.032 + paredPx, pliegue)) * paredCerca;
    col *= 1.0 - 0.19 * nervio;
    dnY += 0.38 * nervio * sign(uFace - 0.50);
    rough = 0.58;
  } else if (vKerb > 0.5) {
    vec3 bCol = mix(barA, barB, step(0.5, fract(vV / 2.4)));
    float rowF = fract(uFace * 3.0), colF = fract(vV / 0.65);
    float belt = isTop < 0.5 && isBack < 0.5 ? smoothstep(0.18, 0.25, uFace) * (1.0 - smoothstep(0.76, 0.83, uFace)) : 0.0;
    vec3 tireCol = mix(SR(vec3(0.11, 0.12, 0.13)), bCol * 0.92, belt * 0.90 + isTop * 0.65);
    col = tireCol * (0.72 + 0.28 * sin(rowF * 3.14159)) * (0.84 + 0.16 * sin(colF * 3.14159)) * baseAO;
    dnY = isTop > 0.5 ? 0.0 : (0.5 - rowF) * 1.1; dn = vTan * (0.5 - colF) * 0.75;
    float cincha = (1.0 - smoothstep(0.024, 0.04 + paredPx, abs(colF - 0.5))) * paredCerca;
    col *= 1.0 - 0.43 * cincha;
    rough = 0.76;
  } else {
    if (isTop > 0.5) {
      col = SR(vec3(0.62, 0.65, 0.69)) * (0.86 + 0.18 * vn(vec2(vV * 0.8, uFace * 4.0)));
      rough = 0.42; metal = 0.74;
    } else {
      float r1 = smoothstep(0.14, 0.17, uFace) * (1.0 - smoothstep(0.45, 0.48, uFace));
      float r2 = smoothstep(0.58, 0.61, uFace) * (1.0 - smoothstep(0.89, 0.92, uFace));
      float rail = clamp(r1 + r2, 0.0, 1.0);
      float wWave = sin(((uFace - 0.16) / 0.30) * 6.28318) * r1 + sin(((uFace - 0.60) / 0.30) * 6.28318) * r2;
      col = mix(SR(vec3(0.20, 0.21, 0.24)), SR(vec3(0.70, 0.72, 0.76)) * (0.86 + 0.24 * vn(vec2(vV * 0.7, uFace * 6.0)) + 0.08 * wWave), rail);
      col *= (1.0 - 0.38 * step(fract(vV / 3.8), 0.035)) * baseAO;
      dnY = cos(((uFace - 0.16) / 0.30) * 6.28318) * 0.65 * r1 + cos(((uFace - 0.60) / 0.30) * 6.28318) * 0.65 * r2;
      vec2 tornillo = vec2((fract(vV / 1.9) - 0.5) * 1.9, abs(uFace - 0.52) - 0.22);
      float perno = (1.0 - smoothstep(0.018, 0.032 + paredPx, length(tornillo))) * paredCerca;
      col *= 1.0 - 0.37 * perno;
      dnY += perno * 0.52;
      rough = mix(0.82, 0.38, rail); metal = 0.78 * rail;
    }
  }
  // Roce discontinuo a la altura de los neumáticos.
  if (paredCerca > 0.01) {
    float gomaMuro = smoothstep(0.58, 0.81, vn(vec2(vV * 0.34, uFace * 19.0)));
    col *= 1.0 - 0.31 * gomaMuro * paredCerca * (1.0 - smoothstep(0.03, 0.18, abs(uFace - 0.34)));
  }
#elif RMODE == 6
  float pf = fract(vV / 4.2);
  float postW = max(0.036, px * 0.48);
  float post = 1.0 - smoothstep(postW * 0.45, postW, min(pf, 1.0 - pf) * 4.2);
  float topBar = max(smoothstep(.978, .992, vU), 1. - smoothstep(.003,.009,abs(vU - .84)));
  float cable = max(topBar, max(1.0 - smoothstep(0.009, 0.022, abs(vU - 0.62)), 1.0 - smoothstep(0.009, 0.022, abs(vU - 0.30)))) * 0.88;
  // Filtrar los alambres según su tamaño proyectado en ambas direcciones.
  float mallaPx = max(fwidth(vV) * 5.0, fwidth(vU) * 14.0);
  float wireFade = 1.0 - smoothstep(0.12, 0.85, mallaPx);
  float grapa = post * wireFade * (1.0 - smoothstep(0.009, 0.021, min(abs(vU - 0.62), abs(vU - 0.30))));
  float gx = abs(fract(vV * 5.0) - 0.5) * 2.0, gy = abs(fract(vU * 14.0) - 0.5) * 2.0;
  float wire = max(1.0 - smoothstep(0.0, 0.16 + px * 0.65, 1.0 - gx), 1.0 - smoothstep(0.0, 0.16 + px * 0.65, 1.0 - gy));
  float meshA = mix(0.095, 0.32 * wire + 0.065, wireFade) * (1.0 - smoothstep(0.65, 1.75, px));
  alpha = clamp(max(post, max(cable, meshA)), 0.0, 1.0);
  if (alpha < 0.02) discard;
  col = mix(SR(vec3(0.46, 0.50, 0.55)), SR(vec3(0.32, 0.36, 0.41)), max(post, topBar));
  dn = vTan * ((pf < 0.5 ? pf : pf - 1.0) * 4.2 / max(postW, 0.01)) * 0.7 * post;
  col *= 1.0 + 0.48 * grapa;
  rough = mix(0.48, 0.36, post); metal = 0.68;
#elif RMODE == 7
  float f = fract(vV / 7.0);
  bool faceIn = vDash > 0.5 ? gl_FrontFacing : !gl_FrontFacing;
  if (!faceIn) {
    float strut = 1.0 - smoothstep(0.03, 0.07, abs(fract(vV / 1.75) - 0.5));
    col = mix(SR(vec3(0.18, 0.20, 0.23)), SR(vec3(0.32, 0.35, 0.39)), strut * 0.7);
    rough = 0.65; metal = 0.45;
  } else {
    float blk = floor(vV / 21.0);
    float idx = floor(h21(vec2(blk, 3.7 + vDash * 5.0)) * 16.0);
    float colI = mod(idx, 8.0), rowI = floor(idx / 8.0);
    float fSafe = clamp(vDash > 0.5 ? 1.0 - f : f, 0.014, 0.986);
    float vSafe = clamp(vU, 0.035, 0.965);
    col = texture2D(uAds, vec2((colI + fSafe) / 8.0, (1.0 - rowI + vSafe) / 2.0)).rgb;
    col *= 1.0 - 0.52 * step(f, 0.015);
    rough = 0.44; glow = 0.10;
  }
#elif RMODE == 8
  vec4 d1 = texture2D(uDet, vXZ / 3.0), d2 = texture2D(uDet, vXZ / 17.0 + 0.4);
  float sc = floor(vV / 5.0), sfx = fract(vV / 5.0);
  col *= (0.72 + 0.56 * d1.r) * (0.85 + 0.3 * d2.r) * (0.9 + 0.18 * h21(vec2(sc, 1.0)));
  float jw = max(0.006, px * 0.15), jk = 1.0 - smoothstep(0.15, 0.6, px);
  float jx = 1.0 - smoothstep(jw, jw * 2.5, min(sfx, 1.0 - sfx) * 5.0);
  float joint = jx * jk;
  float oil = smoothstep(0.62, 0.8, vn(vXZ * 0.45 + 11.0)) * (0.5 + 0.5 * vn(vXZ * 2.1));
  col *= (1.0 - 0.55 * joint) * (1.0 - 0.4 * oil);
  dn = (d1.gb - 0.5) * 1.2 + vTan * (step(sfx, 0.5) - 0.5) * jx * 0.8 * jk;
  rough = clamp(0.82 + (d1.a - 0.5) * 0.2 - 0.3 * oil, 0.3, 1.0);
  float wetP = climaPista.r;
  float damp = clamp(wetP * 1.5, 0.0, 1.0);
  col *= 1.0 - 0.35 * damp; rough = mix(rough, 0.2, damp * (0.5 + 0.5 * joint)); dn *= 1.0 - 0.6 * damp;
  if (vDash > .5) {
    float z = (1.10 * vU + .55 - uCajon) * vWidth;
    float tramo = mod(vV - uBoxes.x, uL);
    float x = mod(tramo, uBoxes.z) - .5 * uBoxes.z;
    float aa = clamp(.5 * px, .012, .15);
    float guia = (1. - smoothstep(.055, .055 + aa, abs(vU * 1.1 * vWidth - .18))) * uDetail; // el recuadro de cada plaza lo pone map3d.ts, donde para el coche
    float zona = step(tramo, uBoxes.y);
    // Las huellas convergen en los bujes y se abren hacia el carril rápido.
    float fondo = vU * 1.1 * vWidth;
    float pasoBox = max(3.5, 0.49 * uBoxes.z);
    float giroBox = smoothstep(1.7, pasoBox, abs(x));
    float carril = z + giroBox * (0.55 + 0.42 * x / pasoBox) * giroBox;
    float huella = abs(abs(carril) - 0.83);
    float rodadas = exp(-huella * huella * 13.0) * (1.0 - smoothstep(0.52 * pasoBox, pasoBox, abs(x)));
    float detalleBox = zona * jk * uDetail;
    float abrasivo = detalleBox * (0.32 + 0.46 * d1.r) * rodadas;
    col *= 1.0 - abrasivo;
    rough -= 0.12 * abrasivo * (1.0 - damp);
    if (detalleBox > 0.01) {
      // Losas paralelas a los garajes y gotas de aceite alrededor de la parte trasera.
      float junta = abs(mod(fondo + 0.65, 2.8) - 1.4);
      float corte = (1.0 - smoothstep(0.008, 0.014 + aa, junta)) * detalleBox;
      float semilla = h21(vec2(floor(tramo / uBoxes.z), 5.2));
      vec2 motor = vec2(x + 1.1 + semilla, z + 0.35 - semilla * 0.7);
      float mancha = (1.0 - smoothstep(0.25, 0.88, length(motor * vec2(0.7, 1.5))))
                   * smoothstep(0.33, 0.77, vn(vXZ * 4.7) + 0.24 * (d1.r - 0.5)) * detalleBox;
      col *= (1.0 - 0.48 * corte) * (1.0 - 0.55 * mancha);
      rough = max(0.18, rough - 0.36 * mancha);
      // Canaleta segmentada junto al garaje y tapa de registro en cada puesto.
      float borde = abs(fondo - (1.10 * vWidth - 0.36));
      vec2 tapa = vec2(x + 0.32 * uBoxes.z, fondo - (1.10 * vWidth - 1.06));
      float distTapa = length(tapa);
      if (borde < 0.32 || distTapa < 0.48) {
        float rejilla = 1.0 - smoothstep(0.115, 0.125 + aa, borde);
        float disco = 1.0 - smoothstep(0.235, 0.245 + aa, distTapa);
        float hierro = max(rejilla, disco) * detalleBox;
        float fino = 1.0 - smoothstep(0.014, 0.077, px);
        float ranura = 1.0 - smoothstep(0.012, 0.015 + aa, abs(mod(vV, 0.063) - 0.0315));
        float interior = 1.0 - smoothstep(0.08, 0.09 + aa, borde);
        float aro = 1.0 - smoothstep(0.007, 0.010 + aa, abs(distTapa - 0.202));
        float relieve = 0.5 + 0.5 * sin(104.0 * tapa.x) * sin(104.0 * tapa.y);
        float hueco = rejilla * interior * mix(0.55, ranura, fino) + disco * (0.68 * aro + 0.24 * relieve * fino);
        vec3 acero = vec3(0.115, 0.125, 0.13) * (0.85 + 0.3 * d1.r);
        col = mix(col, acero * (1.0 - 0.91 * hueco) * (1.0 - 0.6 * jx), hierro);
        metal = 0.48 * hierro;
        rough = mix(rough, 0.58 - 0.29 * damp, hierro);
      }
    }
    // Junta azul entre las dos líneas blancas y marcas de seguridad a los lados de cada puesto.
    float banda = (1. - smoothstep(.11,.11 + aa,fondo)) * zona * uDetail;
    float distancia = abs(x) - .5 * uBoxes.z;
    float margen = (1. - smoothstep(.52,.52 + aa,abs(distancia))) * smoothstep(.45,.55,fondo)
      * (1. - smoothstep(3.2,3.3,fondo)) * zona * jk * uDetail;
    float franjas = smoothstep(-.25,.25,sin((distancia + fondo) * 13.));
    float desgastePintura = 1.0 - (0.28 + 0.55 * rodadas) * detalleBox * (1.0 - smoothstep(0.28, 0.48, d1.r));
    col = mix(col,SR(vec3(.09,.49,.68)),banda * desgastePintura);
    col = mix(col,SR(vec3(.94,.95,.93)),max(guia,margen * franjas * .76) * desgastePintura);
    rough = mix(rough,mix(.55,.14,damp),guia);
  }
#elif RMODE == 9
  const mat2 ASF_R = mat2(0.8, 0.6, -0.6, 0.8);
  vec4 d1a = texture2D(uDet, vXZ / 2.7), d1b = texture2D(uDet, ASF_R * vXZ / 3.3 + 0.47), d2 = texture2D(uDet, vXZ / 23.0 + 0.31);
  float dmix = smoothstep(0.25, 0.75, vn(vXZ * 0.13));
  vec4 d1 = mix(d1a, d1b, dmix);
  float wear = (0.86 + 0.28 * d1.r) * (0.92 + 0.16 * d2.r) * (0.94 + 0.12 * vn(vXZ * 0.07));
  float distM = max(0.0, vU);
  float aa = clamp(1.0 - smoothstep(0.55, 2.2, px), 0.0, 1.0);
  vec3 pcol = col;
  if (uRunPat > 0.5 && uRunPat < 1.5) {
    float ph = fract(distM / 4.4);
    float band = smoothstep(0.46, 0.54, ph);
    float sep = (1.0 - smoothstep(0.025, 0.08, abs(ph - 0.5))) * aa;
    pcol = mix(col, uRunAcc, mix(0.42, band, aa));
    pcol = mix(pcol, SR(vec3(0.90, 0.91, 0.92)), sep * 0.42 * smoothstep(0.8, 1.8, distM));
  } else if (uRunPat >= 1.5) {
    float ph = fract(vV * 0.11 + distM * 0.20);
    float band = smoothstep(0.46, 0.54, ph);
    float sep = (1.0 - smoothstep(0.02, 0.075, min(ph, 1.0 - ph))) * aa;
    pcol = mix(col, uRunAcc, mix(0.42, band, aa));
    pcol = mix(pcol, SR(vec3(0.91, 0.91, 0.92)), sep * 0.48 * smoothstep(0.6, 1.6, distM));
  } else {
    float verge = 1.0 - smoothstep(1.2, 2.4, distM);
    pcol = mix(col, uRunAcc, verge * 0.65);
  }
  float detFadeR = 1.0 - smoothstep(0.03, 0.28, px);
  float edgeWear = (1.0 - smoothstep(0.0, 2.3, distM)) * (0.45 + 0.55 * vn(vec2(vV * 0.45, distM * 2.4))) * detFadeR;
  pcol = mix(pcol, pcol * 0.74, edgeWear * 0.55);
  col = pcol * wear;
  dn = (d1.gb - 0.5) * (0.85 * detFadeR) + (d2.gb - 0.5) * (0.22 * (0.35 + 0.65 * detFadeR));
  rough = clamp(0.82 + (mix(0.5, d1.a, detFadeR) - 0.5) * 0.14, 0.42, 0.96);
  float wetR = climaPista.r;
  float dampR = clamp(wetR * 1.4, 0.0, 1.0);
  col *= 1.0 - 0.32 * dampR; rough = mix(rough, 0.18, dampR); dn *= 1.0 - 0.55 * dampR;
#elif RMODE == 10
  float wetK = clamp(climaPista.r * 1.4, 0.0, 1.0);
  if (vU <= 1.0005) {
    float detFadeK = 1.0 - smoothstep(0.03, 0.28, px);
    vec4 d1 = texture2D(uDet, vXZ / 2.2);
    float kBlk = vDash > 0.1 ? vDash : 2.1;
    float kHalf = fract(vV / kBlk);
    float kIdx = mod(floor(vV / kBlk), uKerbN);
    vec3 kA = vLine > 0.5 ? vEdge : uKerbA;
    vec3 kBase = kIdx < 0.5 ? kA : (kIdx < 1.5 ? uKerbB : uKerbC);
    float kJoint = mix(1., smoothstep(.0, .025, min(kHalf,1.-kHalf)), detFadeK);
    float kFade = smoothstep(.4, 1.5, fwidth(vV)/kBlk);
    vec3 kAvg = (kA + uKerbB + (uKerbN > 2.5 ? uKerbC : vec3(0.))) / uKerbN;
    kBase = mix(kBase, kAvg, kFade);
    float sawMask = smoothstep(0.4, 0.8, vKerb);
    float kRib = sin(fract(vV / 0.42) * 6.28318) * (1.0 - smoothstep(0.06, 0.24, px)) * sawMask;
    float kScuff = (1.0 - smoothstep(0.0, 0.48, vU)) * (0.35 + 0.65 * vn(vec2(vV * 0.35, vU * 12.0)));
    col = kBase * (0.80 + 0.36 * mix(0.5, d1.r, detFadeK)) * (0.78 + 0.22 * kJoint) * (1.0 - (0.25 + 0.20 * uGoma) * kScuff) * (1.0 - 0.09 * max(0.0, -kRib) * sawMask);
    float kerbSeam = smoothstep(0.86, 0.99, vU) * detFadeK;
    col = mix(col, mix(col * 0.56, uSlopeCol * 0.55, 0.42), kerbSeam * (0.45 + 0.55 * vn(vec2(vV * 1.1, vU * 18.0))));
    dn = (d1.gb - 0.5) * (0.45 * detFadeK) + vTan * kRib * (0.65 + 0.25 * step(1.5, vKerb));
    // Hormigón expuesto en las crestas y bajo la pintura mordida junto a la pista.
    float crestaK = (1.0 - smoothstep(0.0, 0.24, abs(vU - mix(0.16, 0.56, step(1.5, vKerb))))) * detFadeK;
    float desconchon = smoothstep(0.60, 0.79, d1.r + 0.14 * kScuff + 0.09 * crestaK) * detFadeK;
    col = mix(col, SR(vec3(0.48, 0.46, 0.42)) * (0.78 + 0.44 * d1.r), desconchon * 0.76);
    dn += vS * (d1.g - 0.5) * crestaK * 0.85;
    dnY -= 0.26 * (1.0 - kJoint);
    rough = mix(0.54 + 0.28 * desconchon, 0.16 + 0.16 * desconchon, wetK);
    col *= 1.0 - 0.22 * wetK;
  } else {
    float au = clamp(vU - 1.0, 0.0, 1.0);
    float detFadeA = 1.0 - smoothstep(0.04, 0.32, px);
    vec4 d1 = texture2D(uDet, vXZ / 1.8);
    float turfTone = 0.88 + 0.24 * h21(vec2(floor(vV / 4.0), 11.7)) * (0.86 + 0.28 * vn(vXZ * 0.45));
    float turfGrid = 1.0 - 0.14 * step(0.82, max(abs(fract(vV * 3.5) - 0.5), abs(fract(au * 4.5) - 0.5)) * 2.0) * detFadeA;
    vec3 turfCol = SR(vec3(0.08, 0.38, 0.16)) * turfTone * turfGrid * (0.82 + 0.36 * mix(0.5, d1.r, detFadeA));
    float innerGrime = (1.0 - smoothstep(0.0, 0.16, au)) * (0.4 + 0.6 * vn(vec2(vV * 0.8, au * 10.0)));
    float outerFade = smoothstep(0.84, 1.0, au);
    col = mix(turfCol, turfCol * 0.62, innerGrime * 0.55);
    col = mix(col, mix(turfCol, uSlopeCol * 0.72, 0.35), outerFade * 0.65);
    dn = (d1.gb - 0.5) * (0.8 * detFadeA);
    rough = mix(0.86, 0.38, wetK);
    col *= 1.0 - 0.26 * wetK;
  }
#else
  vec4 d1 = texture2D(uDet, vec2(vV, vWY) / 3.2);
  col *= (0.72 + 0.56 * d1.r) * (0.68 + 0.32 * smoothstep(0.0, 0.35, vU));
  dn = vTan * (d1.g - 0.5) * 1.4; dnY = (d1.b - 0.5) * 1.4;
  rough = 0.84 + (d1.a - 0.5) * 0.2;
  float pc = fract(vV / 6.0), pj = 1.0 - smoothstep(0.004, 0.012, min(pc, 1.0 - pc) * 6.0 / max(1.0, px * 30.0));
  col *= (0.9 + 0.16 * h21(vec2(floor(vV / 6.0), 3.0))) * (1.0 - 0.45 * pj) * (1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.3, vU)) * vn(vec2(vV * 0.8, 1.0)));
  dn += vTan * (step(pc, 0.5) - 0.5) * pj * 0.9;
#endif
#if RMODE == 1 && defined(AGUA_TEXTURA)
  float techo = vCubierta * uDetail;
  col *= 1.0 - techo * (0.18 + 0.38 * uCloudShade);
  refC *= 1.0 - 0.66 * techo;
#endif
col *= 1.0 - uCloudShade * cloudS;
vec4 diffuseColor = vec4(col, alpha);
`;

export function createRibbonMatFactory({ U, DET_U, skyU }) {
  const RIB_DET = [DET_U.hormigon, DET_U.asfalto, DET_U.asfalto, DET_U.hierba, DET_U.grava, null, null, null, DET_U.hormigon, DET_U.asfalto, DET_U.asfalto];
  return function ribbonMat(color, mode, po, extraU = null, extraD = null) {
    const smoothRoad = mode === 1 || mode === 2;
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, flatShading: !smoothRoad, side: THREE.DoubleSide, transparent: mode === 6, depthWrite: mode !== 6, polygonOffset: true, polygonOffsetFactor: po * 0.045, polygonOffsetUnits: po * 2 });
    m.defines = { ...m.defines, RMODE: mode, ...extraD };
    const uDet = RIB_DET[mode] || { value: null };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U, { uDet, uRock: DET_U.grava, uSkyZen: skyU.uZen, uSkyHor: skyU.uHor, uSkySun: skyU.uSun, uSkySunCol: skyU.uSunCol, uSkyCloud: skyU.uCloudCol, uSkyNight: skyU.uNight }, extraU || {});
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\n" + RIB_VH)
        .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n#if RMODE == 1 || RMODE == 2\nobjectNormal = normalize(objectNormal - aSide * (aGeo.w / uS));\n#endif")
        .replace("#include <begin_vertex>", RIB_VB);
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + RIB_FH)
        .replace("vec4 diffuseColor = vec4( diffuse, opacity );", RIB_FB)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(rough, 0.04, 1.0);")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
        .replace("#include <normal_fragment_maps>", "normal = normalize(normal + mat3(viewMatrix) * vec3(dn.x, dnY, dn.y));")
        .replace("vec3 totalEmissiveRadiance = emissive;", "vec3 totalEmissiveRadiance = emissive + col * (uFlood * (RMODE == 1 || RMODE == 2 || RMODE == 8 ? 0.72 : RMODE == 9 ? 0.42 : RMODE == 10 ? 0.32 : 0.2) + glow) + refC;");
    };
    m.customProgramCacheKey = () => "cinta" + mode;
    return m;
  };
}

export const DOF_SHADER = {
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uNear: { value: 1 }, uFar: { value: 1000 }, uFocus: { value: 50 }, uRange: { value: 5 }, uMax: { value: 0 }, uPx: { value: new THREE.Vector2() } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse, tDepth; uniform float uNear, uFar, uFocus, uRange, uMax; uniform vec2 uPx; varying vec2 vUv;
    float coc(vec2 uv){ float d = texture2D(tDepth, uv).x, z = uNear * uFar / (uFar - d * (uFar - uNear));
      return uMax * clamp(max(0.0, abs(z - uFocus) - uRange) / z * (z < uFocus ? 0.7 : 1.5), 0.0, 1.0); }
    void main(){
      vec3 c0 = texture2D(tDiffuse, vUv).rgb; float r0 = coc(vUv);
      if (r0 < 0.6) { gl_FragColor = vec4(c0, 1.0); return; }
      vec3 acc = c0; float w = 1.0;
      for (int i = 1; i <= 16; i++) {
        float fr = sqrt(float(i) / 16.0), an = float(i) * 2.39996;
        vec2 uv = vUv + vec2(cos(an), sin(an)) * fr * r0 * uPx;
        float k = clamp(coc(uv) - fr * r0 + 1.5, 0.0, 1.0);
        acc += texture2D(tDiffuse, uv).rgb * k; w += k;
      }
      gl_FragColor = vec4(acc / w, 1.0);
    }`,
};

export function salidaHDR() {
  // Ajustar el HDR lineal antes de Neutral y de la conversión sRGB en la misma pasada.
  // Abrir los negros de la fibra de carbono y comprimir los brillos sin cambiar su matiz.
  const salida = new OutputPass();
  salida.material.fragmentShader = salida.material.fragmentShader.replace(
    "gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );",
    `vec3 hdr = max(gl_FragColor.rgb, vec3(0.0));
    float pico = max(max(hdr.r, hdr.g), hdr.b);
    float luces = max(pico - 0.58, 0.0);
    float escala = 1.0 + 0.20 * (1.0 - smoothstep(0.0, 0.16, pico)) - 0.24 * luces / (0.55 + luces);
    gl_FragColor.rgb = NeutralToneMapping(hdr * escala);`
  );
  return salida;
}

// Lente de la cámara a bordo de la tele («Imagen de TV»): amplía el centro un 8 % y deja quietas las esquinas.
const LENTE_TV = 0.08;
/** Lo mismo que hace GRADE_SHADER: por cuánto se multiplica un punto de la pantalla para saber qué se ve ahí. */
export const escalaLente = (x: number, y: number, asp: number) => 1 - LENTE_TV * (1 - (x * x * asp * asp + y * y) / (asp * asp + 1));
/** Dónde cae en la pantalla un punto ya proyectado (−1 a 1). Para los rótulos que van sobre el 3D. */
export function deLenteTv(v: { x: number; y: number }, asp: number) {
  const { x, y } = v;
  for (let i = 0; i < 4; i++) { const k = escalaLente(v.x, v.y, asp); v.x = x / k; v.y = y / k; }
}

export const GRADE_SHADER = {
  uniforms: { tDiffuse: { value: null }, uWarm: { value: 0 }, uOvercast: { value: 0 }, uNight: { value: 0 }, uVig: { value: 0 }, uSpeedBlur: { value: 0 },
    uPlano: { value: 0 }, uTiempo: { value: 0 }, uCalor: { value: 0 }, uTv: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uWarm, uOvercast, uNight, uVig, uSpeedBlur, uPlano, uTiempo, uCalor, uTv; varying vec2 vUv;
    void main(){
      vec2 p = vUv * 2.0 - 1.0;
      // Refracción muy leve con teleobjetivo y calor. Reutiliza la lectura central.
      vec2 uv = vUv;
      float borde = 0.0;
      if (uTv > 0.5) {
        vec2 lado = normalize(vec2(textureSize(tDiffuse, 0)));
        borde = dot(p * lado, p * lado);
        uv = 0.5 + 0.5 * p * (1.0 - ${LENTE_TV} * (1.0 - borde));
      }
      if (uCalor > 0.01) {
        float banda = 1.0 - smoothstep(0.0, 0.20, abs(p.y - 0.16));
        uv.y += 0.00072 * uCalor * banda * sin(p.x * 63.0 + uTiempo * 5.0) * sin(p.y * 97.0 - uTiempo * 9.0);
      }
      vec4 tex = texture2D(tDiffuse, uv);
      vec3 c = clamp(tex.rgb, 0.0, 1.0);
      // Dos muestras laterales. El centro y la parte baja del volante conservan nitidez.
      float edgeW = smoothstep(0.40, 1.0, abs(p.x)) * (0.25 + 0.75 * smoothstep(-0.88, -0.25, p.y));
      float sb = uSpeedBlur * edgeW;
      if (sb > 0.005) {
        vec2 dir = p * (0.014 * sb);
        vec3 b = c * 0.46;
        b += clamp(texture2D(tDiffuse, clamp(uv + dir * 0.45, 0.001, 0.999)).rgb, 0.0, 1.0) * 0.33;
        b += clamp(texture2D(tDiffuse, clamp(uv + dir * 1.12, 0.001, 0.999)).rgb, 0.0, 1.0) * 0.21;
        c = b;
      }
      // Cruz de cinco muestras compartida por el suavizado y la nitidez adaptativa.
      const vec3 pesos = vec3(0.2126, 0.7152, 0.0722);
      float luz = dot(c, pesos);
      // Evitar lecturas adicionales en superficies lisas y en los laterales desenfocados.
      float variacion = fwidth(luz);
      if (sb < 0.1 && variacion > 0.004) {
        vec2 px = 1.0 / vec2(textureSize(tDiffuse, 0));
        ivec2 limite = textureSize(tDiffuse, 0) - 1;
        ivec2 punto = ivec2(uv * vec2(limite + 1));
        vec3 iz = texelFetch(tDiffuse, clamp(punto - ivec2(1, 0), ivec2(0), limite), 0).rgb;
        vec3 de = texelFetch(tDiffuse, clamp(punto + ivec2(1, 0), ivec2(0), limite), 0).rgb;
        vec3 ab = texelFetch(tDiffuse, clamp(punto - ivec2(0, 1), ivec2(0), limite), 0).rgb;
        vec3 ar = texelFetch(tDiffuse, clamp(punto + ivec2(0, 1), ivec2(0), limite), 0).rgb;
        vec4 l = vec4(dot(iz, pesos), dot(de, pesos), dot(ab, pesos), dot(ar, pesos));
        float bajo = min(luz, min(min(l.x, l.y), min(l.z, l.w)));
        float alto = max(luz, max(max(l.x, l.y), max(l.z, l.w)));
        float rango = alto - bajo;
        vec2 grad = l.yw - l.xz;
        float diagonal = min(abs(grad.x), abs(grad.y));
        if (diagonal > 0.055) {
          // Seguir la tangente solo en bordes coherentes. Las líneas finas aisladas se conservan.
          vec2 paso = normalize(vec2(-grad.y, grad.x)) * px * 0.85;
          vec3 par = textureLod(tDiffuse, uv - paso, 0.).rgb + textureLod(tDiffuse, uv + paso, 0.).rgb;
          c = mix(c, par * 0.5, 0.56 * smoothstep(0.055, 0.26, diagonal));
        } else {
          // Ganancia limitada por contraste y margen hasta blanco/negro. Sin halos en pintura ni focos.
          float margen = min(bajo, 1.0 - alto);
          float ganancia = smoothstep(0.0, 0.12, margen) * (1.0 - smoothstep(0.095, 0.32, rango));
          float detalle = luz - dot(l, vec4(0.25));
          c += clamp(detalle * ganancia * (0.48 - 0.19 * uNight), -0.035, 0.035);
        }
      }
      // Contraste centrado en tonos medios, con extremos fijos y menos saturación en lluvia.
      luz = dot(c, pesos);
      float contraste = 0.32 + 0.07 * uPlano - 0.12 * uNight;
      float curva = contraste * (luz - 0.43) * (1.0 - luz);
      c *= 1.0 + curva;
      float luma = dot(c, pesos);
      float medios = 4.0 * luma * (1.0 - luma);
      float sat = 1.0 + medios * (0.012 - 0.105 * uOvercast - 0.065 * uNight);
      c = mix(vec3(luma), c, sat);
      // Los blancos de las libreas quedan neutros incluso a contraluz.
      vec3 tinte = vec3(0.042, 0.009, -0.055) * uWarm + vec3(-0.027, 0., 0.030) * uOvercast;
      c *= 1.0 + medios * tinte;
      c += vec3(0.006, 0.007, 0.009) * (1.0 - smoothstep(0.0, 0.48, luma));
      if (uTv > 0.5) {
        // Imagen de TV: la cámara a bordo de una retransmisión. Lente blanda con algo de color en los bordes...
        vec2 tp = 1.0 / vec2(textureSize(tDiffuse, 0));
        vec2 d1 = tp * vec2(1.2, 0.5), d2 = tp * vec2(-0.5, 1.2), ca = p * borde * 0.0016;
        vec3 blando = 0.25 * (texture2D(tDiffuse, uv + d1).rgb + texture2D(tDiffuse, uv - d1).rgb
          + texture2D(tDiffuse, uv + d2).rgb + texture2D(tDiffuse, uv - d2).rgb);
        c = mix(c, clamp(blando, 0.0, 1.0), 0.42 * (1.0 - min(sb, 1.0)));
        c.r += 0.6 * (texture2D(tDiffuse, uv + ca).r - tex.r);
        c.b += 0.6 * (texture2D(tDiffuse, uv - ca).b - tex.b);
        c = clamp(c, 0.0, 1.0);
        // ...menos saturación, el verde hacia oliva...
        float gris = dot(c, pesos);
        c = mix(vec3(gris), c, mix(0.80, 0.90, uNight));
        float verde = clamp((c.g - max(c.r, c.b)) * 5.0, 0.0, 1.0) * (1.0 - 0.8 * uNight);
        c += verde * vec3(0.075, 0.015, 0.012) * (1.0 - 0.5 * uOvercast);
        // ...y un sensor pequeño: expone para la sombra, aplasta las luces y levanta los negros. De noche, mucho menos.
        float gana = mix(mix(1.45, 1.20, uOvercast), 1.10, uNight);
        c = 1.0 - pow(1.0 - clamp(c, 0.0, 1.0), vec3(gana));
        float suelo = mix(0.042, 0.020, uNight);
        c = suelo + c * (0.97 - suelo);
        float tono = dot(c, pesos);
        c += vec3(-0.016, 0.004, 0.013) * (1.0 - smoothstep(0.0, 0.5, tono));
        c += vec3(0.008, 0.011, -0.018) * smoothstep(0.25, 0.7, tono) * (1.0 - smoothstep(0.8, 1.0, tono)) * (1.0 - uNight) * (1.0 - uOvercast);
        // ruido del sensor, más visible con poca luz
        float ruido = fract(sin(dot(gl_FragCoord.xy + fract(uTiempo) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        c += ruido * mix(0.014, 0.032, uNight);
      }
      float vig = 1.0 - uVig * smoothstep(0.45, 1.32, dot(p, p));
      gl_FragColor = vec4(clamp(c * vig, 0.0, 1.0), tex.a);
    }`,
};
