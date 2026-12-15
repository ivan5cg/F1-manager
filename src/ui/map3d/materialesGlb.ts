// @ts-nocheck
// Materiales y sombreadores vivos para los circuitos compilados en GLB (CONTRATO-CIRCUITOS-3D.md).
// Traduce las mallas estáticas (MAT_*) del GLB al estado en tiempo real de la simulación:
// trazada, humedad en trazada y fuera de ella, charcos con reflejos, goma, bolitas, bandera amarilla,
// capas tácticas, publicidad, farolas nocturnas y sombras de nubes, sin atributos de vértice propios.
import { GLSL_NOISE } from "./shaders";

const PREAMBULO_FRAG = `
${GLSL_NOISE}
varying vec2 vGlbUv;
varying vec3 vWPos;
varying vec3 vWNorm;
uniform float uW, uDetail, uL, uFlood, uTexR, uTime, uNL, uNT, uLampK, uDry, uMow, uTacDrs, uTacWet, uSkyNight, uKerbN, uRunPat, uCloudShade, uDay, uCloudAmt, uWarm, uGroundMin, uGroundSpan;
uniform vec3 uYel, uSlopeCol, uSkyZen, uSkyHor, uSkySun, uSkySunCol, uSkyCloud, uKerbA, uKerbB, uKerbC, uBarA, uBarB, uRunAcc;
uniform vec4 uLamps[16], uTails[6];
uniform sampler2D uCloud, uAds, uDet, uRock, uWallDet, uFacDet, uStaticTex, uWetTex, uFanFlag, uGroundTex;
uniform float uFanK, uPitBoxIni, uPitBoxSpan, uPitSlot, uPitInv, uRealW, uPitExpW, uPitCajonU, uPitEntS, uPitSpanS, uPitLen;

vec2 glbTangenteXZ() {
  vec2 dpx = dFdx(vWPos.xz), dpy = dFdy(vWPos.xz);
  float dvx = dFdx(vGlbUv.y), dvy = dFdy(vGlbUv.y);
  vec2 g = dpx * dvx + dpy * dvy;
  float l = length(g);
  return l > 1e-6 ? g / l : vec2(1.0, 0.0);
}
`;

const FRAG_PISTA = `
  vec2 vXZ = vWPos.xz;
  float vWY = vWPos.y;
  float vU = vGlbUv.x;
  float vV = vGlbUv.y;
  float a = abs(vU);
  float px = fwidth(vXZ.x) + fwidth(vXZ.y);
  float sNorm = fract(vV / max(uL, 1.0));
  vec4 st = texture2D(uStaticTex, vec2(sNorm, 0.5));
  vec4 wt = texture2D(uWetTex, vec2(sNorm, 0.5));
  float vLine = st.r * 2.0 - 1.0;
  float brkZone = st.g * uDetail;
  float drsOvertake = st.b; // >0.2 DRS, >0.6 overtake, >0.85 ambos
  float vWidth = max(4.0, st.a * 2.5 * uRealW);
  float vWet = wt.r;
  float vWetOff = wt.g;
  float inCurva = wt.b;
  float cloudS = texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).g;

  vec3 col = diffuse;
  float rough = 0.85, metal = 0.0, glow = 0.0, dnY = 0.0;
  vec2 dn = vec2(0.0);
  vec3 refC = vec3(0.0);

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
  dn = (d1.gb - 0.5) * (1.15 * detFade) + (d2.gb - 0.5) * (0.35 * (0.35 + 0.65 * detFade));
  rough = 0.85 + (mix(0.5, d1.a, detFade) - 0.5) * 0.18;

  // Parches de reasfaltado
  float patchCoord = vV / 115.0 + 0.35 * sin(vV * 0.009);
  float patchT = h21(vec2(floor(patchCoord), 19.3));
  float patchSeam = (1.0 - smoothstep(0.0, 0.010, abs(fract(patchCoord) - 0.5) * 2.0)) * detFade * uDetail;
  col *= (0.95 + 0.10 * patchT) * mix(vec3(1.0), vec3(0.96, 0.98, 1.03), step(0.55, patchT) * 0.45);
  col *= 1.0 - 0.07 * patchSeam;
  rough += (patchT - 0.5) * 0.05;

  // Goma en trazada y marcas de frenada
  float dl = (vU - vLine + 0.045 * (vn(vec2(vV * 0.047, 2.0)) - 0.5)) / 0.37;
  float rub = exp(-dl * dl) * (0.35 + 0.65 * uDetail) * (0.8 + 0.4 * vn(vec2(vV * 0.15, vU * 4.0)));
  float t1 = (vU - vLine - 0.115) / 0.068, t2 = (vU - vLine + 0.115) / 0.068;
  float t3 = (vU - vLine - 0.20) / 0.055, t4 = (vU - vLine + 0.20) / 0.055;
  float tyreTracks = max(exp(-t1 * t1), exp(-t2 * t2));
  float lockStreaks = max(exp(-t3 * t3), exp(-t4 * t4)) * smoothstep(0.42, 0.85, vn(vec2(vV * 0.055, vU * 8.0)));
  float brkTex = 0.50 + 0.50 * vn(vec2(vV * 0.14, vU * 22.0));
  float brkMark = clamp(brkZone * (tyreTracks * 1.15 + lockStreaks * 0.65) * brkTex, 0.0, 1.0);
  col *= (1.0 - 0.235 * rub) * (1.0 - 0.105 * tyreTracks * rub - 0.31 * brkMark);
  rough -= 0.2 * rub + 0.14 * brkMark;
  dn *= 1.0 - 0.5 * clamp(rub + 0.45 * brkMark, 0.0, 1.0);

  // Bolitas de goma fuera de trazada (marbles)
  float offLine = smoothstep(0.32, 0.58, abs(vU - vLine)) * (1.0 - smoothstep(0.84, 0.90, a)) * detFade * uDetail;
  if (offLine > 0.01) {
    vec2 mc = floor(vXZ * 7.5), mf = fract(vXZ * 7.5) - 0.5;
    float mh = h21(mc + 4.2);
    float marbleSpot = step(0.66, mh) * (1.0 - smoothstep(0.09, 0.23, length(mf - (vec2(h21(mc + 1.3), h21(mc + 8.1)) - 0.5) * 0.45)));
    float clagBand = smoothstep(0.36, 0.78, vn(vXZ * 1.8 + 2.7)) * 0.35 + marbleSpot * 0.65;
    float marbles = clamp(offLine * clagBand * (0.58 + 0.42 * brkZone + 0.35 * inCurva), 0.0, 1.0);
    col *= 1.0 - 0.36 * marbles;
    rough = clamp(rough + 0.10 * marbles, 0.04, 1.0);
    dn += (vec2(h21(mc + 2.1), h21(mc + 5.7)) - 0.5) * 0.45 * marbleSpot * offLine;
  }
  col *= 0.9 + 0.1 * smoothstep(0.0, 0.7, a);

  // Agua en trazada y fuera de ella + película + charcos
  float lineK = max(tyreTracks, 0.6 * exp(-dl * dl * 0.6));
  float wet = mix(vWetOff, vWet, lineK) * uDetail;
  float low = vn(vXZ * 0.19 + 7.0), thr = 0.5 * d2.r + 0.3 * big + 0.2 * low;
  float damp = smoothstep(0.03 + 0.5 * thr, 0.2 + 0.5 * thr, wet);
  float film = smoothstep(0.36 + 0.4 * thr, 0.66 + 0.4 * thr, wet);
  float pud = smoothstep(0.62, 0.9, wet * 1.1 + (0.5 - low) * 0.7 + (0.5 - d2.r) * 0.35 + 0.22 * smoothstep(0.45, 0.8, a)) * film;
  col *= mix(vec3(1.0), vec3(0.4, 0.44, 0.5), max(damp * 0.85, film));
  rough = mix(rough, 0.6, damp); rough = mix(rough, 0.17, film); rough = mix(rough, 0.03, pud);
  dn *= (1.0 - 0.65 * film) * (1.0 - pud);

  float rainK = texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).r * clamp(1.0 - px * 9.0, 0.0, 1.0) * max(pud, film * 0.4);
  if (rainK > 0.01) {
    vec2 cell = floor(vXZ * 2.6), f = fract(vXZ * 2.6) - 0.5;
    float hh = h21(cell), ph = fract(uTime * (0.9 + hh) + hh * 7.0);
    vec2 o = f - (vec2(h21(cell + 3.1), h21(cell + 8.7)) - 0.5) * 0.4;
    float dist = length(o), ring = dist - ph * 0.3;
    dn += normalize(o + 1e-4) * sin(ring * 70.0) * exp(-ring * ring * 500.0) * (1.0 - ph) * rainK * step(0.45, hh) * 0.8;
  }

  // Reflejos de cielo, focos y pilotos en película/charcos
  if (film > 0.02) {
    vec3 Fw = vec3(vXZ.x, vWY, vXZ.y);
    vec3 Vw = normalize(cameraPosition - Fw);
    vec3 Nw = normalize(vec3(dn.x * 0.35, 1.0, dn.y * 0.35));
    vec3 Rw = reflect(-Vw, Nw);
    float rUp = clamp(Rw.y, 0.0, 1.0);
    vec3 skyR = mix(uSkyHor, uSkyZen, pow(rUp, 0.55));
    float rSun = max(dot(Rw, uSkySun), 0.0);
    skyR += uSkySunCol * (pow(rSun, 8.0) * 0.16 + pow(rSun, 48.0) * 0.45 + smoothstep(0.997, 0.9995, rSun) * 4.2);
    skyR = mix(skyR, uSkyCloud * 0.85, clamp(cloudS * 0.72, 0.0, 0.82));
    skyR += vec3(1.0, 0.55, 0.25) * uSkyNight * exp(-rUp * 8.0) * 0.08;
    float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(Nw, Vw), 0.0, 1.0), 4.0);
    float refK = max(pud * (0.48 + 0.52 * fres), film * fres * 0.36) * uDetail;
    refC += skyR * refK * 0.78;
  }
  if (uNL > 0.5 && film > 0.02) {
    vec3 F = vec3(vXZ.x, vWY, vXZ.y), d1v = normalize(F - cameraPosition);
    float sgm = mix(0.03, 0.006, pud), acc = 0.0;
    for (int i = 0; i < 16; i++) {
      if (float(i) >= uNL) break;
      vec4 Lp = uLamps[i];
      vec3 d2v = normalize(vec3(Lp.x, 2.0 * vWY - Lp.y, Lp.z) - cameraPosition), dd = d1v - d2v, hx = normalize(cross(d2v, vec3(0.0, 1.0, 0.0)));
      float h = dot(dd, hx), v = length(dd - hx * h);
      acc += Lp.w * exp(-(h * h) / (sgm * sgm * 0.25) - (v * v) / (sgm * sgm * 14.0));
    }
    refC += vec3(1.0, 0.88, 0.68) * acc * max(film * 0.5, pud) * uLampK * 2.5;
  }
  if (uNT > 0.5 && film > 0.02) {
    vec3 F = vec3(vXZ.x, vWY, vXZ.y), d1v = normalize(F - cameraPosition);
    float sgm = mix(0.026, 0.009, pud), accT = 0.0;
    for (int i = 0; i < 6; i++) {
      if (float(i) >= uNT) break;
      vec4 Tp = uTails[i];
      vec3 d2v = normalize(vec3(Tp.x, 2.0 * vWY - Tp.y, Tp.z) - cameraPosition), dd = d1v - d2v, hx = normalize(cross(d2v, vec3(0.0, 1.0, 0.0)));
      float h = dot(dd, hx), v = length(dd - hx * h);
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

  // Líneas blancas de borde, línea de meta y parrilla de salida
  float jitt = (vn(vec2(vV * 0.45, vU * 2.0)) - 0.5) * 0.004 * uDetail;
  float lineIn = mix(0.84, 1.0 - 0.27 / vWidth, uDetail), lineOut = mix(1.02, 1.0 - 0.055 / vWidth, uDetail);
  float whiteLine = smoothstep(lineIn - 0.010, lineIn, a + jitt) * (1.0 - smoothstep(lineOut, lineOut + 0.012, a + jitt) * uDetail);
  float lineWear = (0.07 + 0.22 * rub) * smoothstep(0.36, 0.88, vn(vec2(vV * 0.55, a * 18.0))) * detFade * uDetail;
  float wm = whiteLine * (1.0 - lineWear * 0.24);
  col = mix(col, SR(vec3(0.88)) * (0.85 + 0.15 * d1.r) * (1.0 - 0.16 * lineWear), wm);

  float sl = step(vV, uW * 0.45) * step(a, 0.8);
  float chk = mod(floor(vU * 4.0) + floor(vV / (uW * 0.225)), 2.0);
  col = mix(col, mix(SR(vec3(0.95)), mix(SR(vec3(0.95)), SR(vec3(0.06)), chk), uDetail), sl);

  float g = (uL - vV - 9.0) / 8.0;
  float sideSel = mod(floor(g), 2.0) < 0.5 ? 1.0 : -1.0;
  float gz = abs(vU * sideSel - 0.43) * vWidth;
  float gx = fract(g) * 8.0;
  float aaGrid = clamp(px * 0.42, 0.01, 0.15);
  float gridEnd = (1.0 - smoothstep(0.12, 0.12 + aaGrid, gx)) * step(gz, 1.36);
  float gridLeg = (1.0 - smoothstep(0.045, 0.045 + aaGrid, abs(gz - 1.31))) * step(gx, 1.65);
  float slot = step(0.0, g) * (1.0 - step(22.0, g)) * max(gridEnd, gridLeg) * uDetail;
  col = mix(col, SR(vec3(0.93)), slot);
  float gridStop = step(0.0, g) * (1.0 - step(22.0, g)) * (1.0 - smoothstep(0.04, 0.04 + aaGrid, abs(gx - 1.28))) * step(gz, 0.68);
  col = mix(col, SR(vec3(1.0, 0.76, 0.13)), gridStop * uDetail);

  float paint = max(wm, max(sl, slot));
  rough = mix(rough, min(rough, mix(0.55, 0.12, film)), paint);
  dn *= 1.0 - 0.7 * paint;

  // Sector con bandera amarilla
  float yd = abs(mod(vV - uYel.x + uL * 0.5, uL) - uL * 0.5);
  float yz = uYel.z * (1.0 - smoothstep(uYel.y, uYel.y + 30.0, yd));
  float yk = yz * max(smoothstep(0.84, 0.90, a) * 0.85, (1.0 - uDetail) * 0.35) * (0.75 + 0.25 * sin(uTime * 6.0));
  col = mix(col, SR(vec3(1.0, 0.8, 0.1)), yk);
  glow = max(glow, yk * 0.5);

  // Capa táctica DRS / modo adelantamiento
  if (uTacDrs > 0.5) {
    if ((drsOvertake > 0.20 && drsOvertake < 0.55) || drsOvertake > 0.85) {
      float edgeD = smoothstep(0.68, 0.88, a);
      float chev = smoothstep(0.35, 0.65, sin((vV - a * uW * 0.9) * 0.42 - uTime * 3.5)) * (1.0 - smoothstep(0.55, 0.78, a));
      float dm = max(edgeD * 0.68, chev * 0.22);
      col = mix(col, SR(vec3(0.16, 0.92, 0.42)), dm);
      glow = max(glow, dm * 0.45);
    }
    if (drsOvertake > 0.55) {
      float om = smoothstep(0.66, 0.88, a) * 0.55;
      col = mix(col, SR(vec3(1.0, 0.58, 0.14)), om);
      glow = max(glow, om * 0.35);
    }
  }
  col *= 1.0 - uCloudShade * cloudS;
`;

const FRAG_PIT = `
  vec2 vXZ = vWPos.xz;
  float vU = vGlbUv.x, vV = vGlbUv.y;
  float a = abs(vU);
  float px = fwidth(vXZ.x) + fwidth(vXZ.y);
  float cloudS = texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).g;
  const mat2 ASF_R = mat2(0.8, 0.6, -0.6, 0.8);
  vec4 d1a = texture2D(uDet, vXZ / 2.7), d1b = texture2D(uDet, ASF_R * vXZ / 3.3 + 0.47), d2 = texture2D(uDet, vXZ / 23.0 + 0.31);
  vec4 d1 = mix(d1a, d1b, smoothstep(0.25, 0.75, vn(vXZ * 0.13)));
  float detFade = 1.0 - smoothstep(0.03, 0.28, px);
  vec3 col = diffuse * (0.72 + 0.56 * mix(0.5, d1.r, detFade)) * (0.86 + 0.28 * d2.r);
  vec2 dn = (d1.gb - 0.5) * (1.1 * detFade) + (d2.gb - 0.5) * 0.25;
  float dnY = 0.0, metal = 0.0, glow = 0.0;
  float rough = 0.85 + (mix(0.5, d1.a, detFade) - 0.5) * 0.18;
  float pEdge = smoothstep(0.86, 0.90, a) * (1.0 - smoothstep(0.95, 0.98, a) * uDetail);
  col = mix(col, SR(vec3(0.88)), pEdge * (0.35 + 0.5 * uDetail));
  float wetP = texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).r;
  float damp = clamp(wetP * 1.4, 0.0, 1.0);
  col *= 1.0 - 0.32 * damp;
  rough = mix(rough, 0.22, damp);
  // Sector con bandera amarilla / coche de seguridad sobre PITLANE
  float pitS = mod(uPitEntS + vV * (uPitSpanS / max(1.0, uPitLen)), uL);
  float yd = abs(mod(pitS - uYel.x + uL * 0.5, uL) - uL * 0.5);
  float yz = uYel.z * (1.0 - smoothstep(uYel.y, uYel.y + 30.0, yd));
  float yk = yz * max(smoothstep(0.84, 0.90, a) * 0.85, (1.0 - uDetail) * 0.35) * (0.75 + 0.25 * sin(uTime * 6.0));
  col = mix(col, SR(vec3(1.0, 0.8, 0.1)), yk);
  glow = max(glow, yk * 0.5);
  col *= 1.0 - uCloudShade * cloudS;
  vec3 refC = vec3(0.0);
`;

const FRAG_HORMIGON_BOXES = `
  vec2 vXZ = vWPos.xz;
  float vU = vGlbUv.x, vV = vGlbUv.y;
  float px = fwidth(vXZ.x) + fwidth(vXZ.y);
  float cloudS = texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).g;
  vec4 d1 = texture2D(uDet, vXZ / 3.0), d2 = texture2D(uDet, vXZ / 17.0 + 0.4);
  float sc = floor(vV / 5.0), sfx = fract(vV / 5.0);
  vec3 col = diffuse * (0.72 + 0.56 * d1.r) * (0.85 + 0.3 * d2.r) * (0.9 + 0.18 * h21(vec2(sc, 1.0)));
  float jw = max(0.006, px * 0.15), jk = 1.0 - smoothstep(0.15, 0.6, px);
  float joint = (1.0 - smoothstep(jw, jw * 2.5, min(sfx, 1.0 - sfx) * 5.0)) * jk;
  float oil = smoothstep(0.62, 0.8, vn(vXZ * 0.45 + 11.0)) * (0.5 + 0.5 * vn(vXZ * 2.1));
  col *= (1.0 - 0.52 * joint) * (1.0 - 0.35 * oil);
  float guia = 1.0 - smoothstep(0.04, 0.08 + px * 0.06, vU);
  col = mix(col, SR(vec3(0.92)), guia * uDetail);
  // Marcas de cajón y rodadas centradas en BOXES_EXPLANADA (fuera de la calle rápida)
  if (uPitSlot > 1.0 && vV >= uPitBoxIni && vV <= uPitBoxIni + uPitBoxSpan) {
    float relU = vV - uPitBoxIni;
    float inSlot = mod(relU, uPitSlot) - 0.5 * uPitSlot;
    float z = (vU - uPitCajonU) * uPitExpW;
    float aa = clamp(0.5 * px, 0.015, 0.16);
    float lado = abs(abs(z) - 1.15);
    float frente = abs(abs(inSlot) - 2.9);
    float cajon = max((1.0 - smoothstep(0.04, 0.04 + aa, lado)) * step(abs(inSlot), 2.95),
                      (1.0 - smoothstep(0.05, 0.05 + aa, frente)) * step(abs(z), 1.18));
    float rod = exp(-pow(abs(abs(z) - 0.82) * 3.2, 2.0)) * (1.0 - smoothstep(2.0, 4.8, abs(inSlot)));
    col *= 1.0 - 0.32 * rod;
    col = mix(col, SR(vec3(0.95)), cajon * uDetail * 0.88);
  }
  vec2 dn = (d1.gb - 0.5) * 1.1;
  float dnY = 0.0, metal = 0.0, glow = 0.0;
  float rough = clamp(0.82 + (d1.a - 0.5) * 0.2 - 0.25 * oil, 0.3, 1.0);
  float wetP = texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).r;
  float damp = clamp(wetP * 1.4, 0.0, 1.0);
  col *= 1.0 - 0.34 * damp; rough = mix(rough, 0.22, damp); dn *= 1.0 - 0.6 * damp;
  col *= 1.0 - uCloudShade * cloudS;
  vec3 refC = vec3(0.0);
`;

const FRAG_PIANO = `
  vec2 vXZ = vWPos.xz;
  float vU = vGlbUv.x, vV = vGlbUv.y;
  float px = fwidth(vXZ.x) + fwidth(vXZ.y);
  float cloudS = texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).g;
  float wetK = clamp(texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).r * 1.4, 0.0, 1.0);
  vec3 col = diffuseColor.rgb;
  vec2 dn = vec2(0.0);
  float dnY = 0.0, metal = 0.0, glow = 0.0, rough = 0.54;
  if (vU <= 1.0005) {
    float detFadeK = 1.0 - smoothstep(0.03, 0.28, px);
    vec4 d1 = texture2D(uDet, vXZ / 2.2);
    float kRib = sin(fract(vV / 0.42) * 6.28318) * (1.0 - smoothstep(0.06, 0.24, px));
    float kScuff = (1.0 - smoothstep(0.0, 0.48, vU)) * (0.35 + 0.65 * vn(vec2(vV * 0.35, vU * 12.0)));
    col *= (0.80 + 0.36 * mix(0.5, d1.r, detFadeK)) * (1.0 - 0.26 * kScuff) * (1.0 - 0.09 * max(0.0, -kRib));
    dn = (d1.gb - 0.5) * (0.45 * detFadeK) + glbTangenteXZ() * kRib * 0.65;
    rough = mix(0.54, 0.16, wetK);
    col *= 1.0 - 0.22 * wetK;
  } else {
    float au = clamp(vU - 1.0, 0.0, 1.0);
    float detFadeA = 1.0 - smoothstep(0.04, 0.32, px);
    vec4 d1 = texture2D(uDet, vXZ / 1.8);
    float turfGrid = 1.0 - 0.14 * step(0.82, max(abs(fract(vV * 3.5) - 0.5), abs(fract(au * 4.5) - 0.5)) * 2.0) * detFadeA;
    col *= turfGrid * (0.82 + 0.36 * mix(0.5, d1.r, detFadeA));
    dn = (d1.gb - 0.5) * (0.8 * detFadeA);
    rough = mix(0.86, 0.38, wetK);
    col *= 1.0 - 0.26 * wetK;
  }
  col *= 1.0 - uCloudShade * cloudS;
  vec3 refC = vec3(0.0);
`;

const FRAG_GRAVA = `
  vec2 vXZ = vWPos.xz;
  float vU = vGlbUv.x;
  float cloudS = texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).g;
  const mat2 GV_R = mat2(0.8, 0.6, -0.6, 0.8);
  vec4 d1 = mix(texture2D(uDet, vXZ / 1.9), texture2D(uDet, GV_R * vXZ / 2.7 + 0.41), smoothstep(0.25, 0.75, vn(vXZ * 0.14)));
  vec4 d2 = mix(texture2D(uDet, vXZ / 13.0 + 0.31), texture2D(uDet, GV_R * vXZ / 19.0 + 0.73), 0.5);
  float gvMacro = 0.84 + 0.32 * vn(vXZ * 0.085 + 2.3) * (0.75 + 0.5 * vn(vXZ * 0.42));
  vec3 col = diffuse * (0.56 + 0.88 * d1.r) * (0.72 + 0.56 * d2.r) * gvMacro;
  float rastrillo = abs(vU) + 0.08 * vn(vXZ * 0.65);
  float huella = fwidth(rastrillo);
  float fino = 1.0 - smoothstep(0.035, 0.12, huella);
  float ancho = 1.0 - smoothstep(0.24, 0.74, huella);
  float surco = sin(rastrillo * 24.0) * fino;
  float banda = sin(rastrillo * 3.8) * ancho;
  col *= 1.0 + 0.085 * surco + 0.05 * banda;
  vec2 dn = (d1.gb - 0.5) * 1.75 + (d2.gb - 0.5) * 0.75 + vec2(0.2 * surco + 0.08 * banda);
  float dnY = 0.0, metal = 0.0, glow = 0.0, rough = 0.96;
  col *= 1.0 - uCloudShade * cloudS;
  vec3 refC = vec3(0.0);
`;

const FRAG_ASFALTO_ESC = `
  vec2 vXZ = vWPos.xz;
  float px = fwidth(vXZ.x) + fwidth(vXZ.y);
  float cloudS = texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).g;
  const mat2 ASF_R = mat2(0.8, 0.6, -0.6, 0.8);
  vec4 d1 = mix(texture2D(uDet, vXZ / 2.7), texture2D(uDet, ASF_R * vXZ / 3.3 + 0.47), smoothstep(0.25, 0.75, vn(vXZ * 0.13)));
  vec4 d2 = texture2D(uDet, vXZ / 23.0 + 0.31);
  float detFade = 1.0 - smoothstep(0.03, 0.28, px);
  vec3 col = diffuse * (0.78 + 0.44 * mix(0.5, d1.r, detFade)) * (0.88 + 0.24 * d2.r);
  vec2 dn = (d1.gb - 0.5) * (0.9 * detFade) + (d2.gb - 0.5) * 0.25;
  float dnY = 0.0, metal = 0.0, glow = 0.0, rough = 0.86;
  float damp = clamp(texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).r * 1.4, 0.0, 1.0);
  col *= 1.0 - 0.30 * damp; rough = mix(rough, 0.20, damp);
  col *= 1.0 - uCloudShade * cloudS;
  vec3 refC = vec3(0.0);
`;

const FRAG_ASFALTO_PINTADO = `
  vec2 vXZ = vWPos.xz;
  float vU = vGlbUv.x, vV = vGlbUv.y;
  float px = fwidth(vXZ.x) + fwidth(vXZ.y);
  float cloudS = texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).g;
  const mat2 ASF_R = mat2(0.8, 0.6, -0.6, 0.8);
  vec4 d1 = mix(texture2D(uDet, vXZ / 2.7), texture2D(uDet, ASF_R * vXZ / 3.3 + 0.47), smoothstep(0.25, 0.75, vn(vXZ * 0.13)));
  vec4 d2 = texture2D(uDet, vXZ / 23.0 + 0.31);
  float wear = (0.86 + 0.28 * d1.r) * (0.92 + 0.16 * d2.r) * (0.94 + 0.12 * vn(vXZ * 0.07));
  float distM = max(0.0, vU);
  float aa = clamp(1.0 - smoothstep(0.55, 2.2, px), 0.0, 1.0);
  vec3 pcol = diffuse;
  if (uRunPat > 0.5 && uRunPat < 1.5) {
    float ph = fract(distM / 4.4);
    float band = smoothstep(0.46, 0.54, ph);
    float sep = (1.0 - smoothstep(0.025, 0.08, abs(ph - 0.5))) * aa;
    pcol = mix(diffuse, uRunAcc, mix(0.42, band, aa));
    pcol = mix(pcol, SR(vec3(0.90, 0.91, 0.92)), sep * 0.42 * smoothstep(0.8, 1.8, distM));
  } else if (uRunPat >= 1.5) {
    float ph = fract(vV * 0.11 + distM * 0.20);
    float band = smoothstep(0.46, 0.54, ph);
    float sep = (1.0 - smoothstep(0.02, 0.075, min(ph, 1.0 - ph))) * aa;
    pcol = mix(diffuse, uRunAcc, mix(0.42, band, aa));
    pcol = mix(pcol, SR(vec3(0.91, 0.91, 0.92)), sep * 0.48 * smoothstep(0.6, 1.6, distM));
  } else {
    float verge = 1.0 - smoothstep(1.2, 2.4, distM);
    pcol = mix(diffuse, uRunAcc, verge * 0.65);
  }
  float detFadeR = 1.0 - smoothstep(0.03, 0.28, px);
  vec3 col = pcol * wear;
  vec2 dn = (d1.gb - 0.5) * (0.85 * detFadeR) + (d2.gb - 0.5) * (0.22 * (0.35 + 0.65 * detFadeR));
  float dnY = 0.0, metal = 0.0, glow = 0.0;
  float rough = clamp(0.82 + (mix(0.5, d1.a, detFadeR) - 0.5) * 0.14, 0.42, 0.96);
  float damp = clamp(texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).r * 1.4, 0.0, 1.0);
  col *= 1.0 - 0.32 * damp; rough = mix(rough, 0.18, damp); dn *= 1.0 - 0.55 * damp;
  col *= 1.0 - uCloudShade * cloudS;
  vec3 refC = vec3(0.0);
`;

const FRAG_HIERBA = `
  vec2 vXZ = vWPos.xz;
  float cloudS = texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).g;
  const mat2 GR_R = mat2(0.8, 0.6, -0.6, 0.8);
  vec4 d1 = mix(texture2D(uDet, vXZ / 3.5), texture2D(uDet, GR_R * vXZ / 4.7 + 0.37), smoothstep(0.25, 0.75, vn(vXZ * 0.09)));
  vec4 d2 = mix(texture2D(uDet, vXZ / 39.0 + 0.31), texture2D(uDet, GR_R * vXZ / 53.0 + 0.63), 0.5);
  float px = fwidth(vXZ.x) + fwidth(vXZ.y);
  vec3 col = diffuse * (0.58 + 0.84 * d1.r) * (0.74 + 0.52 * d2.r) * (0.84 + 0.32 * vn(vXZ * 0.13));
  col *= 1.0 + (step(0.5, fract(vGlbUv.y / 16.0)) - 0.5) * 0.11 * uMow * clamp(1.0 - px * 0.13, 0.0, 1.0);
  col = mix(col, col * vec3(1.42, 1.12, 0.58), smoothstep(0.5, 0.88, vn(vXZ * 0.031 + 4.0)) * uDry);
  vec2 dn = (d1.gb - 0.5) * 1.8 + (d2.gb - 0.5) * 0.7;
  float dnY = 0.0, metal = 0.0, glow = 0.0, rough = 0.93;
  col *= 1.0 - uCloudShade * cloudS;
  vec3 refC = vec3(0.0);
`;

const FRAG_TERRENO = `
  vec2 vXZ = vWPos.xz;
  float cloudS = texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).g;
  vec3 vc = diffuseColor.rgb;
  float isWater = step(vc.g * 1.08, vc.b) * (1.0 - step(0.26, vc.r));
  vec4 d1 = texture2D(uDet, vXZ / 4.5), d2 = texture2D(uDet, vXZ / 42.0 + 0.3);
  vec3 col = vc * (0.72 + 0.56 * d1.r) * (0.82 + 0.36 * d2.r);
  col = mix(col, col * vec3(1.32, 1.08, 0.62), smoothstep(0.52, 0.90, vn(vXZ * 0.028 + 3.0)) * uDry * (1.0 - isWater));
  float rip = vn(vXZ * 0.32 + vec2(uTime * 0.35, -uTime * 0.25));
  col = mix(col, vc * (0.86 + 0.28 * rip), isWater);
  vec2 dn = mix((d1.gb - 0.5) * 1.3 + (d2.gb - 0.5) * 0.5, vec2(rip - 0.5) * 0.4, isWater);
  float dnY = 0.0, metal = 0.0, glow = 0.0;
  float rough = mix(0.92, 0.14, isWater);
  col *= 1.0 - uCloudShade * cloudS;
  vec3 refC = vec3(0.0);
`;

const FRAG_BOSQUE = `
  vec2 vXZ = vWPos.xz;
  vec3 p3 = vWPos;
  vec3 wn = normalize(vWNorm + vec3(0.0, 1e-4, 0.0));
  float px = fwidth(p3.x) + fwidth(p3.y) + fwidth(p3.z);
  float cloudS = texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).g;
  // Ruido 3D a escala de copa de árbol (~7-10 m), racimos (~2.5 m) y hojas (~0.7 m)
  vec2 uvC1 = p3.xz * 0.14 + vec2(p3.y * 0.11, -p3.y * 0.08);
  vec2 uvC2 = p3.zx * 0.21 + vec2(-p3.y * 0.13, p3.y * 0.09) + 4.3;
  float cA = vn(uvC1);
  float cB = vn(uvC2);
  float copa = cA * 0.58 + cB * 0.42;
  float racimo = vn(p3.xz * 0.48 + vec2(p3.y * 0.41, p3.y * 0.29) + 7.1) * 0.65
               + vn(p3.zy * 0.55 + p3.x * 0.28 + 2.7) * 0.35;
  float leafFade = 1.0 - smoothstep(0.08, 0.72, px);
  float hoja = mix(0.5, vn(p3.xz * 1.85 + vec2(p3.y * 1.45, -p3.y * 1.15) + 11.4), leafFade);
  // Variación tonal usando COLOR_0 (diffuseColor.rgb) + copas + sequedad
  float vcLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  float toneK = clamp(copa * 0.62 + racimo * 0.38 + (vcLum - 0.15) * 1.15, 0.0, 1.0);
  vec3 colSombra = diffuseColor.rgb * vec3(0.48, 0.58, 0.64);
  vec3 colLuz = diffuseColor.rgb * vec3(1.18, 1.14, 0.80);
  vec3 col = mix(colSombra, colLuz, smoothstep(0.16, 0.84, toneK));
  col *= (0.72 + 0.48 * racimo) * (0.85 + 0.30 * hoja);
  col = mix(col, col * vec3(1.22, 1.06, 0.66), smoothstep(0.62, 0.94, copa) * uDry * 0.55);
  // Oclusión en la base (respecto al terreno real) y hendiduras entre copas
  float hGround = uGroundSpan > 0.001
    ? (p3.y - (uGroundMin + texture2D(uGroundTex, vXZ / (2.0 * uTexR) + 0.5).r * uGroundSpan))
    : max(0.0, wn.y * 5.0 + 2.0);
  float baseAO = mix(0.32, 1.0, smoothstep(-0.4, 6.0, hGround));
  float skyAO = mix(0.66, 1.0, smoothstep(-0.15, 0.75, wn.y));
  float gapAO = mix(0.65, 1.08, smoothstep(0.18, 0.82, copa * 0.65 + racimo * 0.35));
  float under = (1.0 - smoothstep(0.0, 2.4, hGround)) * (1.0 - 0.55 * step(0.65, wn.y));
  col = mix(col, col * vec3(0.78, 0.66, 0.52), under * 0.45);
  col *= baseAO * skyAO * gapAO;
  // Normales perturbadas por relieve de copa y racimos
  float cDx = vn(uvC1 + vec2(0.14, 0.0)) * 0.58 + vn(uvC2 + vec2(0.0, -0.14)) * 0.42;
  float cDz = vn(uvC1 + vec2(0.0, 0.14)) * 0.58 + vn(uvC2 + vec2(0.21, 0.0)) * 0.42;
  float cDy = vn(uvC1 + vec2(0.11, -0.08)) * 0.58 + vn(uvC2 + vec2(-0.13, 0.09)) * 0.42;
  vec2 dn = vec2(cDx - copa, cDz - copa) * 1.45 + vec2(hoja - 0.5, racimo - 0.5) * 0.35 * leafFade;
  float dnY = (cDy - copa) * 1.25 + (racimo - 0.5) * 0.35;
  // Respuesta a la hora del día (sol/atardecer/noche) y a las nubes
  vec3 nF = normalize(wn + vec3(dn.x, dnY, dn.y) * 0.55);
  float sunHit = max(0.0, dot(nF, uSkySun)) * (0.45 + 0.55 * smoothstep(0.30, 0.85, copa));
  float sunVis = uDay * (1.0 - 0.72 * uCloudAmt) * (1.0 - 0.75 * cloudS);
  vec3 sunTint = mix(vec3(1.0), uSkySunCol * 0.34 + vec3(0.45, 0.24, 0.10), uWarm * 0.85);
  col *= mix(vec3(1.0), sunTint, clamp(sunHit * sunVis, 0.0, 1.0) * 0.55);
  col *= 1.0 + 0.24 * sunHit * sunVis;
  col = mix(col, col * (0.76 + 0.38 * uSkyCloud), uCloudAmt * 0.55);
  col = mix(col, col * (0.58 + 0.42 * uSkyHor), uSkyNight * 0.55);
  float wetL = clamp(texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).r * 1.3, 0.0, 1.0);
  float metal = 0.0, glow = 0.0;
  float rough = clamp(mix(0.88 - 0.08 * smoothstep(0.4, 0.9, copa), 0.52, wetL * 0.6), 0.45, 0.96);
  col *= 1.0 - uCloudShade * cloudS * 0.85;
  vec3 refC = vec3(0.0);
`;

const FRAG_BARRERA = (modo) => `
  vec2 vXZ = vWPos.xz;
  float vU = vGlbUv.x, vV = vGlbUv.y;
  float px = fwidth(vXZ.x) + fwidth(vXZ.y);
  float cloudS = texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).g;
  vec2 vTan = glbTangenteXZ();
  float isTop = step(1.0, vU) * (1.0 - step(2.0, vU));
  float isBack = step(2.0, vU);
  float uFace = vU < 1.0 ? vU : (vU < 2.0 ? fract(vU) : 3.0 - vU);
  float baseAO = isTop > 0.5 ? 0.94 : (0.64 + 0.36 * smoothstep(0.0, 0.28, uFace));
  vec3 col = diffuse;
  vec2 dn = vec2(0.0);
  float dnY = 0.0, metal = 0.0, glow = 0.0, rough = 0.84;
  ${
    modo === "MURO"
      ? `
    float mc = fract(vV / 4.0);
    float mj = 1.0 - smoothstep(0.006, 0.018, min(mc, 1.0 - mc) * 4.0 / max(1.0, px * 25.0));
    float tone = 0.90 + 0.16 * h21(vec2(floor(vV / 4.0), 7.1));
    float grime = isTop > 0.5 ? 0.0 : (1.0 - smoothstep(0.0, 0.35, uFace)) * (0.35 + 0.45 * vn(vec2(vV * 0.7, 2.0)));
    col = SR(vec3(0.68, 0.70, 0.73)) * tone * (1.0 - 0.42 * mj) * (1.0 - 0.32 * grime) * baseAO;
    col *= (0.88 + 0.24 * vn(vec2(vV * 1.4, uFace * 4.0)));
    dn = vTan * (step(mc, 0.5) - 0.5) * mj * 0.8;
    rough = 0.86;
  `
      : modo === "TECPRO"
        ? `
    vec3 blkCol = mix(uBarA, uBarB, step(0.5, fract(vV / 2.4)));
    float modF = fract(vV / 1.2);
    float joint = 1.0 - smoothstep(0.015, 0.045, min(modF, 1.0 - modF));
    float rib = isTop > 0.5 ? 0.92 : (0.84 + 0.16 * sin(uFace * 9.42));
    col = blkCol * (1.0 - 0.34 * joint) * rib * baseAO;
    dn = vTan * (step(modF, 0.5) - 0.5) * joint * 0.7;
    rough = 0.58;
  `
        : modo === "NEUMATICOS"
          ? `
    vec3 bCol = mix(uBarA, uBarB, step(0.5, fract(vV / 2.4)));
    float rowF = fract(uFace * 3.0), colF = fract(vV / 0.65);
    float belt = isTop < 0.5 && isBack < 0.5 ? smoothstep(0.18, 0.25, uFace) * (1.0 - smoothstep(0.76, 0.83, uFace)) : 0.0;
    vec3 tireCol = mix(SR(vec3(0.11, 0.12, 0.13)), bCol * 0.92, belt * 0.90 + isTop * 0.65);
    col = tireCol * (0.72 + 0.28 * sin(rowF * 3.14159)) * (0.84 + 0.16 * sin(colF * 3.14159)) * baseAO;
    dnY = isTop > 0.5 ? 0.0 : (0.5 - rowF) * 1.1; dn = vTan * (0.5 - colF) * 0.75;
    rough = 0.76;
  `
          : `
    if (isTop > 0.5) {
      col = SR(vec3(0.62, 0.65, 0.69)) * (0.86 + 0.18 * vn(vec2(vV * 0.8, uFace * 4.0)));
      rough = 0.42; metal = 0.74;
    } else {
      float r1 = smoothstep(0.14, 0.17, uFace) * (1.0 - smoothstep(0.45, 0.48, uFace));
      float r2 = smoothstep(0.58, 0.61, uFace) * (1.0 - smoothstep(0.89, 0.92, uFace));
      float rail = clamp(r1 + r2, 0.0, 1.0);
      col = mix(SR(vec3(0.20, 0.21, 0.24)), SR(vec3(0.70, 0.72, 0.76)) * (0.86 + 0.24 * vn(vec2(vV * 0.7, uFace * 6.0))), rail);
      col *= (1.0 - 0.38 * step(fract(vV / 3.8), 0.035)) * baseAO;
      dnY = cos(((uFace - 0.16) / 0.30) * 6.28318) * 0.65 * r1 + cos(((uFace - 0.60) / 0.30) * 6.28318) * 0.65 * r2;
      rough = mix(0.82, 0.38, rail); metal = 0.78 * rail;
    }
  `
  }
  col *= 1.0 - uCloudShade * cloudS;
  vec3 refC = vec3(0.0);
`;

const FRAG_VALLA = `
  vec2 vXZ = vWPos.xz;
  float vU = vGlbUv.x, vV = vGlbUv.y;
  float px = fwidth(vXZ.x) + fwidth(vXZ.y);
  float cloudS = texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).g;
  vec2 vTan = glbTangenteXZ();
  float pf = fract(vV / 4.2);
  float postW = max(0.036, px * 0.48);
  float post = 1.0 - smoothstep(postW * 0.45, postW, min(pf, 1.0 - pf) * 4.2);
  float topBar = max(smoothstep(0.978, 0.992, vU), 1.0 - smoothstep(0.003, 0.009, abs(vU - 0.84)));
  float cable = max(topBar, max(1.0 - smoothstep(0.009, 0.022, abs(vU - 0.62)), 1.0 - smoothstep(0.009, 0.022, abs(vU - 0.30)))) * 0.88;
  float wireFade = 1.0 - smoothstep(0.04, 0.44, px);
  float gx = abs(fract(vV * 5.0) - 0.5) * 2.0, gy = abs(fract(vU * 14.0) - 0.5) * 2.0;
  float wire = max(1.0 - smoothstep(0.0, 0.16 + px * 0.65, 1.0 - gx), 1.0 - smoothstep(0.0, 0.16 + px * 0.65, 1.0 - gy));
  float meshA = mix(0.095, 0.32 * wire + 0.065, wireFade) * (1.0 - smoothstep(0.65, 1.75, px));
  alpha = clamp(max(post, max(cable, meshA)), 0.0, 1.0);
  if (alpha < 0.02) discard;
  vec3 col = mix(SR(vec3(0.46, 0.50, 0.55)), SR(vec3(0.32, 0.36, 0.41)), max(post, topBar));
  vec2 dn = vTan * ((pf < 0.5 ? pf : pf - 1.0) * 4.2 / max(postW, 0.01)) * 0.7 * post;
  float dnY = 0.0, metal = 0.68, glow = 0.0, rough = mix(0.48, 0.36, post);
  col *= 1.0 - uCloudShade * cloudS;
  vec3 refC = vec3(0.0);
`;

const FRAG_PUBLICIDAD = `
  vec2 vXZ = vWPos.xz;
  float vU = vGlbUv.x, vV = vGlbUv.y;
  float cloudS = texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).g;
  vec3 col = diffuse;
  float rough = 0.5, metal = 0.25, glow = 0.08, dnY = 0.0;
  vec2 dn = vec2(0.0);
  if (!gl_FrontFacing) {
    float strut = 1.0 - smoothstep(0.03, 0.07, abs(fract(vV / 1.75) - 0.5));
    col = mix(SR(vec3(0.18, 0.20, 0.23)), SR(vec3(0.32, 0.35, 0.39)), strut * 0.7);
    rough = 0.65; metal = 0.45; glow = 0.0;
  } else {
    float f = fract(vV / 7.0);
    float blk = floor(vV / 21.0);
    float idx = floor(h21(vec2(blk, 3.7)) * 16.0);
    float colI = mod(idx, 8.0), rowI = floor(idx / 8.0);
    float fSafe = clamp(f, 0.014, 0.986);
    float vSafe = clamp(vU, 0.035, 0.965);
    col = texture2D(uAds, vec2((colI + fSafe) / 8.0, (1.0 - rowI + vSafe) / 2.0)).rgb;
    col *= 1.0 - 0.52 * step(f, 0.015);
    rough = 0.44;
  }
  col *= 1.0 - uCloudShade * cloudS;
  vec3 refC = vec3(0.0);
`;

const FRAG_EDIF_O_GRADA = (esEdificio) => `
  vec2 vXZ = vWPos.xz;
  float cloudS = texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).g;
  vec2 wuv = (abs(vWorldNormalXZ()) < 0.7 ? vWPos.xy : vWPos.zy) / 4.2;
  vec4 wd = texture2D(${esEdificio ? "uFacDet" : "uWallDet"}, wuv);
  float pan = floor(wuv.x);
  vec3 col = diffuse * (0.76 + 0.48 * wd.r) * (0.93 + 0.14 * h21(vec2(pan, 5.0)));
  vec2 dn = (wd.gb - 0.5) * 1.1;
  float dnY = 0.0, metal = ${esEdificio ? "0.08" : "0.14"}, glow = 0.0;
  float rough = clamp(0.76 + (wd.a - 0.5) * 0.25, 0.4, 0.95);
  col *= 1.0 - uCloudShade * cloudS;
  vec3 refC = vec3(0.0);
`;

const FRAG_PUBLICO = `
  vec2 vXZ = vWPos.xz;
  float cloudS = texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).g;
  vec2 cell = floor(vWPos.xz * vec2(1.4, 1.4));
  float ph = h21(cell + 13.7);
  float wave = 0.85 + 0.15 * sin(uTime * 3.8 + ph * 6.28318);
  vec3 shirt = mix(SR(vec3(0.84, 0.14, 0.16)), mix(SR(vec3(0.14, 0.36, 0.78)), SR(vec3(0.92, 0.86, 0.74)), step(0.55, ph)), step(0.28, ph));
  if (uFanK > 0.5 && ph > 0.88) {
    vec2 fuv = fract(vWPos.xz * 0.65);
    shirt = texture2D(uFanFlag, fuv).rgb;
  }
  vec3 col = shirt * wave * (0.78 + 0.32 * h21(cell + 2.1));
  vec2 dn = vec2(0.0);
  float dnY = 0.0, metal = 0.0, glow = 0.04, rough = 0.88;
  col *= 1.0 - uCloudShade * cloudS;
  vec3 refC = vec3(0.0);
`;

const FRAG_CRISTAL = `
  vec2 vXZ = vWPos.xz;
  float cloudS = texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).g;
  vec2 grid = fract(vec2((vWPos.x + vWPos.z) / 2.4, vWPos.y / 3.2));
  float marco = max(step(grid.x, 0.06), step(grid.y, 0.08));
  float enc = step(0.45, h21(floor(vec2(vWPos.x + vWPos.z, vWPos.y))));
  vec3 col = mix(SR(vec3(0.08, 0.12, 0.17)), SR(vec3(0.26, 0.29, 0.34)), marco);
  float rough = mix(0.10, 0.55, marco);
  float metal = mix(0.25, 0.65, marco);
  float glow = (1.0 - marco) * enc * uFlood * 0.55;
  vec2 dn = vec2(0.0);
  float dnY = 0.0;
  col *= 1.0 - uCloudShade * cloudS;
  vec3 refC = SR(vec3(0.25, 0.32, 0.42)) * (1.0 - marco) * 0.18;
`;

const FRAG_SIMPLE = (roughVal, metalVal, glowExpr) => `
  vec2 vXZ = vWPos.xz;
  float cloudS = texture2D(uCloud, vXZ / (2.0 * uTexR) + 0.5).g;
  vec3 col = diffuseColor.rgb * (1.0 - uCloudShade * cloudS);
  vec2 dn = vec2(0.0);
  float dnY = 0.0, metal = ${metalVal.toFixed(2)}, rough = ${roughVal.toFixed(2)}, glow = ${glowExpr};
  vec3 refC = vec3(0.0);
`;

/** Crea los 24 materiales vivos del contrato GLB y las texturas 1D sincronizadas con la simulación. */
export function creaMaterialesCircuitoGlb({
  THREE,
  U,
  DET_U,
  skyU,
  FAN_U,
  adTex,
  vis,
  bio,
  T,
  track,
  sess,
  W_REAL,
  pitBoxMeta = null,
  terrYFn = null,
}) {
  const n = T.n;
  const staticData = new Uint8Array(n * 4);
  const wetData = new Uint8Array(n * 4);

  for (let i = 0; i < n; i++) {
    const m = track.ms[track.msOfPoint[i]];
    let brkK = 0;
    if (track.vref) {
      const dv = (track.vref[i] - track.vref[(i + 2) % n]) / Math.max(1, 2 * T.ds);
      brkK = Math.max(0, Math.min(1, (dv - 0.18) / 0.55));
    }
    const ot = m.overtake >= 0.15;
    const drs = !!m.drs;
    staticData[i * 4] = Math.round(Math.max(0, Math.min(1, T.line[i] * 0.5 + 0.5)) * 255);
    staticData[i * 4 + 1] = Math.round(brkK * 255);
    staticData[i * 4 + 2] = ot && drs ? 255 : ot ? 178 : drs ? 90 : 0;
    staticData[i * 4 + 3] = Math.round(Math.max(0, Math.min(1, T.wr[i] / 2.5)) * 255);
    wetData[i * 4 + 2] = Math.abs(track.curv[i]) > 0.009 ? 255 : 0;
    wetData[i * 4 + 3] = 255;
  }

  const creaTex1D = (buf) => {
    const tex = new THREE.DataTexture(buf, n, 1, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  };
  const staticTex = creaTex1D(staticData);
  const wetTex = creaTex1D(wetData);

  const M = track.ms.length;
  const A = new Int16Array(n);
  const B = new Int16Array(n);
  const wB = new Float32Array(n);
  const midMs = (m) => (m.s0 + m.s1) / 2;
  const modL = (a) => ((a % T.L) + T.L) % T.L;
  for (let i = 0; i < n; i++) {
    const s = i * T.ds;
    const m = track.ms[track.msOfPoint[i]];
    const cm = midMs(m);
    const nx = s >= cm;
    const o = track.ms[(m.i + (nx ? 1 : M - 1)) % M];
    const span = modL(nx ? midMs(o) - cm : cm - midMs(o)) || 1;
    A[i] = m.i;
    B[i] = o.i;
    wB[i] = Math.max(0, Math.min(1, Math.abs(s - cm) / span));
  }

  let ultWet = -1e9;
  const actualizaHumedad = (now, curSess, wetVis) => {
    if (now - ultWet < 400) return;
    ultWet = now;
    for (let i = 0; i < n; i++) {
      const a = A[i], b = B[i], w = wB[i];
      const on = wetVis(curSess.water[a] * (1 - w) + curSess.water[b] * w);
      const off = wetVis(curSess.waterOff[a] * (1 - w) + curSess.waterOff[b] * w);
      wetData[i * 4] = Math.round(on * 255);
      wetData[i * 4 + 1] = Math.round(Math.max(on, off) * 255);
    }
    wetTex.needsUpdate = true;
  };

  const laneLen = T.L - track.pit.entry + track.pit.exit;
  const nTeams = Math.max(1, new Set(sess.cars.map((c) => c.team.id)).size);
  const pitIni = pitBoxMeta && pitBoxMeta.slot > 1 ? pitBoxMeta.ini : T.pitBoxA;
  const pitSpan = pitBoxMeta && pitBoxMeta.slot > 1 ? pitBoxMeta.span : (T.pitBoxB - T.pitBoxA);
  const pitSlot = pitBoxMeta && pitBoxMeta.slot > 1 ? pitBoxMeta.slot : pitSpan / nTeams;
  const pitSideSign = T.PS * (T.pitInv ? -1 : 1);

  let groundTex = null;
  let groundMin = 0;
  let groundSpan = 0;
  if (typeof terrYFn === "function" && Number.isFinite(U.uTexR?.value) && U.uTexR.value > 1) {
    const G = 64;
    const R = U.uTexR.value;
    const hs = new Float32Array(G * G);
    let minH = Infinity;
    let maxH = -Infinity;
    for (let iz = 0; iz < G; iz++) {
      const z = ((iz + 0.5) / G - 0.5) * 2 * R;
      for (let ix = 0; ix < G; ix++) {
        const x = ((ix + 0.5) / G - 0.5) * 2 * R;
        const h = terrYFn(x, z);
        hs[iz * G + ix] = h;
        if (h < minH) minH = h;
        if (h > maxH) maxH = h;
      }
    }
    groundMin = Number.isFinite(minH) ? minH : 0;
    groundSpan = Number.isFinite(maxH) ? Math.max(1, maxH - groundMin) : 1;
    const gData = new Uint8Array(G * G * 4);
    for (let k = 0; k < G * G; k++) {
      const v = Math.round(Math.max(0, Math.min(1, (hs[k] - groundMin) / groundSpan)) * 255);
      gData[k * 4] = v;
      gData[k * 4 + 1] = v;
      gData[k * 4 + 2] = v;
      gData[k * 4 + 3] = 255;
    }
    groundTex = new THREE.DataTexture(gData, G, G, THREE.RGBAFormat);
    groundTex.magFilter = THREE.LinearFilter;
    groundTex.minFilter = THREE.LinearFilter;
    groundTex.wrapS = THREE.ClampToEdgeWrapping;
    groundTex.wrapT = THREE.ClampToEdgeWrapping;
    groundTex.colorSpace = THREE.NoColorSpace;
    groundTex.needsUpdate = true;
  } else {
    groundTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat);
    groundTex.colorSpace = THREE.NoColorSpace;
    groundTex.needsUpdate = true;
  }

  const baseUniforms = {
    uW: U.uW,
    uDetail: U.uDetail,
    uL: U.uL,
    uFlood: U.uFlood,
    uTexR: U.uTexR,
    uTime: U.uTime,
    uNL: U.uNL,
    uNT: U.uNT,
    uLampK: U.uLampK,
    uDry: U.uDry,
    uMow: U.uMow,
    uTacDrs: U.uTacDrs,
    uTacWet: U.uTacWet,
    uSkyNight: skyU.uNight,
    uKerbN: U.uKerbN,
    uRunPat: U.uRunPat,
    uCloudShade: U.uCloudShade,
    uDay: U.uDay ?? { value: 1 },
    uCloudAmt: U.uCloudAmt ?? { value: 0 },
    uWarm: U.uWarm ?? { value: 0 },
    uGroundMin: { value: groundMin },
    uGroundSpan: { value: groundSpan },
    uGroundTex: { value: groundTex },
    uYel: U.uYel,
    uSlopeCol: U.uSlopeCol,
    uSkyZen: skyU.uZen,
    uSkyHor: skyU.uHor,
    uSkySun: skyU.uSun,
    uSkySunCol: skyU.uSunCol,
    uSkyCloud: skyU.uCloudCol,
    uKerbA: U.uKerbA,
    uKerbB: U.uKerbB,
    uKerbC: U.uKerbC,
    uBarA: U.uBarA,
    uBarB: U.uBarB,
    uRunAcc: U.uRunAcc,
    uLamps: U.uLamps,
    uTails: U.uTails,
    uCloud: U.uCloud,
    uAds: { value: adTex },
    uRock: DET_U.grava,
    uWallDet: DET_U.hormigon,
    uFacDet: DET_U.fachada,
    uStaticTex: { value: staticTex },
    uWetTex: { value: wetTex },
    uFanFlag: FAN_U.tex,
    uFanK: FAN_U.k,
    uPitBoxIni: { value: pitIni },
    uPitBoxSpan: { value: pitSpan },
    uPitSlot: { value: pitSlot },
    uPitInv: { value: pitSideSign },
    uRealW: { value: W_REAL },
    uPitExpW: { value: pitBoxMeta?.expW ?? 8.0 },
    uPitCajonU: { value: pitBoxMeta?.cajonU ?? 0.5 },
    uPitEntS: { value: pitBoxMeta?.entS ?? track.pit.entry },
    uPitSpanS: { value: pitBoxMeta?.spanS ?? laneLen },
    uPitLen: { value: pitBoxMeta?.pitLen ?? Math.max(1, laneLen) },
  };

  const creados = [];
  const creaMat = ({ color = 0xffffff, vertexColors = false, side = THREE.FrontSide, transparent = false, depthWrite = true, polygonOffset = false, polygonOffsetFactor = 0, polygonOffsetUnits = 0, uDet = DET_U.asfalto, floodK = 0.22, key, frag, helper = "" }) => {
    const m = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.85,
      metalness: 0,
      vertexColors,
      side,
      transparent,
      depthWrite,
      polygonOffset,
      polygonOffsetFactor,
      polygonOffsetUnits,
    });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, baseUniforms, { uDet });
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vGlbUv;\nvarying vec3 vWPos;\nvarying vec3 vWNorm;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlbUv = uv;\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNorm = normalize(mat3(modelMatrix) * objectNormal);");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>\n${PREAMBULO_FRAG}\n${helper}`)
        .replace("#include <color_fragment>", `#include <color_fragment>\nfloat alpha = diffuseColor.a;\n${frag}\ndiffuseColor = vec4(col, alpha);`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(rough, 0.04, 1.0);")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metal;")
        .replace("#include <normal_fragment_maps>", "normal = normalize(normal + mat3(viewMatrix) * vec3(dn.x, dnY, dn.y));")
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>\ntotalEmissiveRadiance += col * (uFlood * ${floodK.toFixed(2)} + glow) + refC;`,
        );
    };
    m.customProgramCacheKey = () => `glb-${key}`;
    creados.push(m);
    return m;
  };

  const helperWorldNormalXZ = `
    float vWorldNormalXZ() {
      vec3 fdx = dFdx(vWPos), fdy = dFdy(vWPos);
      vec3 wn = normalize(cross(fdx, fdy));
      return abs(wn.x);
    }
  `;

  const grassCol = T.street ? (vis.urban === "neones" ? 0x353942 : 0x7c8187) : bio.grass;
  const runoffCol = vis.runoff?.color ?? 0x3d434d;
  const accentCol = vis.pitAccent ?? 0xc81f25;

  const mapa = {
    MAT_PISTA: creaMat({ color: 0x32353b, uDet: DET_U.asfalto, floodK: 0.55, key: "pista", frag: FRAG_PISTA }),
    MAT_PIT: creaMat({ color: 0x6d747e, uDet: DET_U.asfalto, floodK: 0.50, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, key: "pit", frag: FRAG_PIT }),
    MAT_HORMIGON_BOXES: creaMat({ color: 0x9a9fa6, uDet: DET_U.hormigon, floodK: 0.45, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, key: "hboxes", frag: FRAG_HORMIGON_BOXES }),
    MAT_PIANO: creaMat({ color: 0xffffff, vertexColors: true, uDet: DET_U.asfalto, floodK: 0.32, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, key: "piano", frag: FRAG_PIANO }),
    MAT_GRAVA: creaMat({ color: vis.gravel ?? 0xb8a484, uDet: DET_U.grava, floodK: 0.16, key: "grava", frag: FRAG_GRAVA }),
    MAT_HIERBA: creaMat({ color: grassCol, uDet: DET_U.hierba, floodK: 0.16, key: "hierba", frag: FRAG_HIERBA }),
    MAT_ASFALTO_ESC: creaMat({ color: 0x454952, uDet: DET_U.asfalto, floodK: 0.35, key: "asf-esc", frag: FRAG_ASFALTO_ESC }),
    MAT_ASFALTO_PINTADO: creaMat({ color: runoffCol, uDet: DET_U.asfalto, floodK: 0.40, key: "asf-pint", frag: FRAG_ASFALTO_PINTADO }),
    MAT_TERRENO: creaMat({ color: 0xffffff, vertexColors: true, uDet: DET_U.hierba, floodK: 0.12, key: "terreno", frag: FRAG_TERRENO }),
    MAT_BOSQUE: creaMat({ color: 0xffffff, vertexColors: true, uDet: DET_U.hierba, floodK: 0.10, key: "bosque", frag: FRAG_BOSQUE }),
    MAT_MURO: creaMat({ color: 0xcfd4db, side: THREE.DoubleSide, uDet: DET_U.hormigon, floodK: 0.22, key: "muro", frag: FRAG_BARRERA("MURO") }),
    MAT_ARMCO: creaMat({ color: 0xcfd4db, side: THREE.DoubleSide, uDet: DET_U.hormigon, floodK: 0.22, key: "armco", frag: FRAG_BARRERA("ARMCO") }),
    MAT_TECPRO: creaMat({ color: 0xffffff, side: THREE.DoubleSide, uDet: DET_U.hormigon, floodK: 0.24, key: "tecpro", frag: FRAG_BARRERA("TECPRO") }),
    MAT_NEUMATICOS: creaMat({ color: 0xffffff, side: THREE.DoubleSide, uDet: DET_U.hormigon, floodK: 0.20, key: "neum", frag: FRAG_BARRERA("NEUMATICOS") }),
    MAT_VALLA: creaMat({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, depthWrite: false, uDet: DET_U.hormigon, floodK: 0.16, key: "valla", frag: FRAG_VALLA }),
    MAT_PUBLICIDAD: creaMat({ color: 0xffffff, side: THREE.DoubleSide, uDet: DET_U.asfalto, floodK: 0.26, key: "pub", frag: FRAG_PUBLICIDAD }),
    MAT_GRADA: creaMat({ color: 0x8d939c, side: THREE.DoubleSide, uDet: DET_U.hormigon, floodK: 0.18, helper: helperWorldNormalXZ, key: "grada", frag: FRAG_EDIF_O_GRADA(false) }),
    MAT_PUBLICO: creaMat({ color: 0xffffff, side: THREE.DoubleSide, uDet: DET_U.hierba, floodK: 0.22, key: "publico", frag: FRAG_PUBLICO }),
    MAT_CRISTAL: creaMat({ color: 0xffffff, uDet: DET_U.fachada, floodK: 0.25, key: "cristal", frag: FRAG_CRISTAL }),
    MAT_LUZ: creaMat({ color: 0xfff3d4, uDet: DET_U.hormigon, floodK: 0.4, key: "luz", frag: FRAG_SIMPLE(0.25, 0.0, "0.65 + uFlood * 2.4") }),
    MAT_EQUIPO: creaMat({ color: accentCol, uDet: DET_U.hormigon, floodK: 0.22, key: "equipo", frag: FRAG_SIMPLE(0.55, 0.15, "0.0") }),
    MAT_EQUIPO_2: creaMat({ color: 0x2b3038, uDet: DET_U.hormigon, floodK: 0.18, key: "equipo2", frag: FRAG_SIMPLE(0.62, 0.20, "0.0") }),
    MAT_HORMIGON_EDIF: creaMat({ color: 0xb6bcc4, side: THREE.DoubleSide, uDet: DET_U.fachada, floodK: 0.18, helper: helperWorldNormalXZ, key: "hedif", frag: FRAG_EDIF_O_GRADA(true) }),
    MAT_METAL: creaMat({ color: 0x565e68, side: THREE.DoubleSide, uDet: DET_U.hormigon, floodK: 0.16, key: "metal", frag: FRAG_SIMPLE(0.42, 0.72, "0.0") }),
  };

  return {
    mapa,
    actualizaHumedad,
    dispose() {
      staticTex.dispose();
      wetTex.dispose();
      groundTex.dispose();
      for (const m of creados) m.dispose();
    },
  };
}
