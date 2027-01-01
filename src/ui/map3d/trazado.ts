// @ts-nocheck
// Construcción de datos geométricos del circuito y muestreo continuo del eje y la calle de boxes.
import { creaPuerto } from "./puerto";
import { creaDecorado } from "./decorado";
import * as THREE from "three";
import { espacioLateral, suavizarMuro } from "../geometriaVisual";
import { getTrackVisual } from "../trackVisuals";
import { cambiosSinTramos, peso } from "./sinTramos";
import { blur } from "./biomas";
import { medirCalzada, type intervalos } from "./conjunto";
import { trazadaVisual } from "./trazada";

const mod = (a, n) => ((a % n) + n) % n;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function buildTrackData(tr, id, envData, pitOffDef = 2.15, tramos: ReturnType<typeof intervalos>["lista"] = []) {
  const n = tr.xs.length, ds = tr.ds, L = tr.length;
  let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
  for (let i = 0; i < n; i++) { minx = Math.min(minx, tr.xs[i]); maxx = Math.max(maxx, tr.xs[i]); miny = Math.min(miny, tr.ys[i]); maxy = Math.max(maxy, tr.ys[i]); }
  const cx = (minx + maxx) / 2, cy = (miny + maxy) / 2, E = Math.max(maxx - minx, maxy - miny);
  const X = new Float32Array(n), Z = new Float32Array(n);
  let H = new Float32Array(n);
  for (let i = 0; i < n; i++) { X[i] = tr.xs[i] - cx; Z[i] = -(tr.ys[i] - cy); }
  const vis0 = getTrackVisual(id);
  const rel = tr.def.relieve?.m, lerpLap = (a, f) => { const x = f * a.length, i0 = Math.floor(x); return a[i0 % a.length] + (a[(i0 + 1) % a.length] - a[i0 % a.length]) * (x - i0); };
  if (rel) for (let i = 0; i < n; i++) H[i] = lerpLap(rel, i / n);
  H = blur(H, Math.round(11 / ds), n);
  const ovp = vis0.overpass;
  const dCirc = (a, b) => Math.min(mod(a - b, L), mod(b - a, L));
  if (ovp) {
    const lift = ovp.liftOver ?? 4.4, dip = ovp.dipUnder ?? 2.6;
    for (let i = 0; i < n; i++) {
      const s = i * ds;
      H[i] += lift * (1 - sstep(35, 165, dCirc(s, ovp.sOver)));
      H[i] -= dip * (1 - sstep(25, 130, dCirc(s, ovp.sUnder)));
    }
  }
  let hmin = 1e9, hmean = 0;
  for (let i = 0; i < n; i++) hmin = Math.min(hmin, H[i]);
  for (let i = 0; i < n; i++) { H[i] -= hmin; hmean += H[i] / n; }
  const bank = new Float32Array(n);
  if (vis0.bankings) for (const bk of vis0.bankings) {
    const rp = bk.ramp ?? 45;
    for (let i = 0; i < n; i++) {
      const s = i * ds;
      if (s >= bk.s0 && s <= bk.s1) bank[i] += bk.angle * sstep(bk.s0, bk.s0 + rp, s) * (1 - sstep(bk.s1 - rp, bk.s1, s));
    }
  }
  const dip = new Float32Array(n);
  for (let i = 0; i < n; i++) dip[i] = Math.max(0, (H[(i + 3) % n] - 2 * H[i] + H[(i - 3 + n) % n]) / (9 * ds * ds));
  let env = null;
  const en = envData ?? tr.def.entorno;
  if (en) {
    const N = en.n, eh = en.h;
    const abs = (x, z) => {
      const gx = (x + cx - en.x0) / en.paso, gy = (-z + cy - en.y0) / en.paso;
      const i = clamp(Math.floor(gx), 0, N - 2), j = clamp(Math.floor(gy), 0, N - 2), fx = clamp(gx - i, 0, 1), fy = clamp(gy - j, 0, 1);
      return (eh[j * N + i] * (1 - fx) + eh[j * N + i + 1] * fx) * (1 - fy) + (eh[(j + 1) * N + i] * (1 - fx) + eh[(j + 1) * N + i + 1] * fx) * fy;
    };
    const dif = [];
    for (let i = 0; i < n; i += 4) dif.push(abs(X[i], Z[i]) - H[i]);
    dif.sort((a, b) => a - b);
    const off = dif[dif.length >> 1];
    const wLvl = en.aguaNivel ?? 0;
    let wMask = null, hasWater = false;
    if (en.agua) {
      const raw = atob(en.agua);
      wMask = new Uint8Array(N * N);
      for (let k = 0; k < N * N; k++) {
        const bit = (raw.charCodeAt(k >> 3) >> (k & 7)) & 1;
        wMask[k] = bit;
        if (bit) hasWater = true;
      }
    } else if (en.tipo === "urbano") {
      for (let k = 0; k < N * N; k++) if (eh[k] <= 0) { hasWater = true; break; }
    }
    // con el puerto medido, la dársena manda sobre la rejilla
    const puerto = en.puerto ? creaPuerto(en.puerto, cx, cy) : null;
    // con decorado, el agua es la suya, mucho más fina que la rejilla, y la dibuja él
    const deco = en.decorado ? creaDecorado(en.decorado) : null;
    if (deco) { hasWater = false; wMask = null; }
    const wet = (x, z) => {
      if (deco) return deco.hayAgua(x, z);
      if (!hasWater) return false;
      if (puerto?.hayAgua(x, z)) return true;
      if (!wMask) return abs(x, z) <= 0.6;
      const gx = (x + cx - en.x0) / en.paso, gy = (-z + cy - en.y0) / en.paso;
      const i = clamp(Math.floor(gx), 0, N - 2), j = clamp(Math.floor(gy), 0, N - 2), fx = clamp(gx - i, 0, 1), fy = clamp(gy - j, 0, 1);
      const v = (wMask[j * N + i] * (1 - fx) + wMask[j * N + i + 1] * fx) * (1 - fy) + (wMask[(j + 1) * N + i] * (1 - fx) + wMask[(j + 1) * N + i + 1] * fx) * fy;
      return v >= 0.45;
    };
    let fMask = null, hasForest = false;
    if (en.bosque) {
      const raw = atob(en.bosque);
      fMask = new Uint8Array(N * N);
      let fCount = 0;
      for (let k = 0; k < N * N; k++) {
        const bit = (raw.charCodeAt(k >> 3) >> (k & 7)) & 1;
        fMask[k] = bit;
        if (bit) fCount++;
      }
      hasForest = fCount >= N * N * 0.06;
    }
    const forest = (x, z) => {
      if (!hasForest || !fMask) return -1;
      const gx = (x + cx - en.x0) / en.paso, gy = (-z + cy - en.y0) / en.paso;
      if (gx < 0 || gy < 0 || gx > N - 1 || gy > N - 1) return 0.5;
      const i = clamp(Math.floor(gx), 0, N - 2), j = clamp(Math.floor(gy), 0, N - 2), fx = clamp(gx - i, 0, 1), fy = clamp(gy - j, 0, 1);
      return (fMask[j * N + i] * (1 - fx) + fMask[j * N + i + 1] * fx) * (1 - fy) + (fMask[(j + 1) * N + i] * (1 - fx) + fMask[(j + 1) * N + i + 1] * fx) * fy;
    };
    env = { en, abs, at: (x, z) => abs(x, z) - off, sea: wLvl - off, hasWater, wMask, wet, puerto, deco, hasForest, forest, pitPts: en.pit || null, gradas: en.gradas || null, buildings: en.edificios || null };
  }
  let sxx = 0, szz = 0, sxz = 0;
  for (let i = 0; i < n; i++) { sxx += X[i] * X[i]; szz += Z[i] * Z[i]; sxz += X[i] * Z[i]; }
  const axis = 0.5 * Math.atan2(2 * sxz, sxx - szz);
  const nk = new Float32Array(n);
  for (let i = 0; i < n; i++) nk[i] = Math.tanh(tr.curv[i] / 0.011);
  const wide = blur(blur(nk, Math.round(110 / ds), n), Math.round(110 / ds), n);
  const street = tr.def.urbano !== undefined ? tr.def.urbano === true : en?.tipo === "urbano";
  const wr = tr.wr;
  const wReal = tr.wReal;
  const PS = tr.def.boxes.lado === "izquierda" ? -1 : 1;
  const pitInv = !!tr.def.boxes.invertido;
  const pitOff = pitInv ? 4.75 : pitOffDef;
  const pitTunnel = vis0.pitTunnel || null;
  // metros entre los que el túnel de salida pasa por debajo de la pista, de un lado al otro (Yas Marina)
  const pitCruce = pitTunnel?.cruce ?? null;
  const absk = new Float32Array(n);
  for (let i = 0; i < n; i++) absk[i] = wide[i];
  const sw = blur(absk, Math.round(40 / ds), n);
  const rL = new Float32Array(n), rR = new Float32Array(n);
  const wOffL = new Float32Array(n), wOffR = new Float32Array(n);
  const isSemiTr = !street && (tr.urban ?? 0) > 0;
  const shBase = vis0.shoulderBase ?? (street ? 1.22 : isSemiTr ? 1.38 : 1.7);
  const pitLead = vis0.pitEntryLead ?? 0;
  const pitExitExt = vis0.pitExitExtend ?? 0;
  const hasRealPit0 = (!street || !!vis0.useOsmPit) && !!(env?.pitPts && env.pitPts.length >= 6);
  const sSpan = (s, s0, s1, rIn = 18, rOut = 18) => {
    const a = mod(s0, L), b = mod(s1, L), sm = mod(s, L);
    if (a <= b) return sstep(a - rIn, a + 4, sm) * (1 - sstep(b - 4, b + rOut, sm));
    const inSeg = sm >= a || sm <= b;
    if (inSeg) {
      const dA = mod(sm - a, L), dB = mod(b - sm, L);
      return Math.min(sstep(-rIn, 4, dA), sstep(-rOut, 4, dB));
    }
    const dBefore = mod(a - sm, L), dAfter = mod(sm - b, L);
    return Math.max(1 - sstep(0, rIn, dBefore), 1 - sstep(0, rOut, dAfter));
  };
  // Sin reconstrucción, la defensa medida (vis.sinTramos) sustituye a las escapatorias automáticas y a las anotadas.
  const medido = tramos.length ? undefined : vis0.sinTramos;
  const muroMedido = medido && [-1, 1].map((side) => medido.muro.filter((q) => q.side === side).sort((a, b) => a.s - b.s));
  const interpola = (ps, s) => {
    const k = ps.findIndex((q) => q.s > s), b = ps[k < 0 ? 0 : k], a = ps.at(k < 0 ? -1 : k - 1);
    return a.d + (b.d - a.d) * mod(s - a.s, L) / (mod(b.s - a.s, L) || L);
  };
  const cambios = medido && cambiosSinTramos(vis0, L);
  // metros de cada lado (absoluto) donde se vuelve a pintar lo que dicen las capas del perfil
  const sueloEditado = cambios && [-1, 1].map((side) => Uint8Array.from({ length: n }, (_, i) => (peso(cambios.suelo, side, i * ds, L, 14) > 0 ? 1 : 0)));
  for (let i = 0; i < n; i++) {
    const s = i * ds, p = tr.pit, inPit = s >= p.entry - 45 - (hasRealPit0 ? 0 : pitLead) || s <= p.exit + 18 + (hasRealPit0 ? 0 : pitExitExt);
    const r = street ? 0 : clamp((Math.abs(sw[i]) - 0.09) * 65, 0, 34);
    const rAutoL = sw[i] > 0 ? 0 : r;
    const rAutoR = sw[i] > 0 ? r : 0;
    let kExpL = 0, sumKWL = 0, sumKL = 0;
    let kExpR = 0, sumKWR = 0, sumKR = 0;
    if (vis0.runoffZones?.length) {
      for (const [s0, s1, side, w] of vis0.runoffZones) {
        const k = s0 <= s1
          ? sstep(s0 - 28, s0 + 12, s) * (1 - sstep(s1 - 12, s1 + 28, s))
          : sSpan(s, s0, s1, 28, 28);
        if (k <= 0) continue;
        const wLim = Math.min(60, Math.max(0, w));
        if (side <= 0) { if (k > kExpL) kExpL = k; sumKWL += k * wLim; sumKL += k; }
        if (side >= 0) { if (k > kExpR) kExpR = k; sumKWR += k * wLim; sumKR += k; }
      }
    }
    rL[i] = kExpL > 0 ? rAutoL * (1 - kExpL) + (sumKWL / sumKL) * kExpL : rAutoL;
    rR[i] = kExpR > 0 ? rAutoR * (1 - kExpR) + (sumKWR / sumKR) * kExpR : rAutoR;
    if (vis0.wallMargins?.length) {
      for (const wm of vis0.wallMargins) {
        const k = sSpan(s, wm.s0, wm.s1, 22, 22);
        if (k <= 0) continue;
        if (wm.side <= 0) wOffL[i] += wm.margin * k;
        if (wm.side >= 0) wOffR[i] += wm.margin * k;
      }
    }
    if (muroMedido) {
      const hueco = (shBase - 1.08) * wReal * wr[i];
      const kL = peso(cambios.defensa, -1, s, L, 28), kR = peso(cambios.defensa, 1, s, L, 28);
      rL[i] = Math.max(0, interpola(muroMedido[0], s) - hueco) * (1 - kL) + rL[i] * kL;
      rR[i] = Math.max(0, interpola(muroMedido[1], s) - hueco) * (1 - kR) + rR[i] * kR;
      wOffL[i] *= kL; wOffR[i] *= kR;
    }
    // Con la salida en túnel bajo la pista, la calle deja su lado al meterse debajo y sigue por el otro hasta unirse.
    const enOtro = !!pitCruce && s >= pitTunnel.s1 - 40 && s <= pitTunnel.sMerge + 18;
    if (inPit && !(pitCruce && s < L / 2 && s > pitTunnel.s0 + 40)) {
      (PS > 0 ? rR : rL)[i] = 0;
      (PS > 0 ? wOffR : wOffL)[i] = 0;
    }
    if (enOtro) {
      (PS > 0 ? rL : rR)[i] = 0;
      (PS > 0 ? wOffL : wOffR)[i] = 0;
    }
    if (ovp && dCirc(s, ovp.sOver) < (ovp.halfSpan ?? 52) + 14) {
      rL[i] = 0; rR[i] = 0; wOffL[i] = Math.min(wOffL[i], 0); wOffR[i] = Math.min(wOffR[i], 0);
    }
  }
  const espacio = espacioLateral(X, Z, ds, ovp);
  const recortar = (ancho, margen, radios) => {
    const pedido = medido && ancho.slice();
    for (let i = 0; i < n; i++) {
      const semiancho = wReal * wr[i];
      const libre = Math.max(semiancho + 1.85, radios[i] * .86 - 1.55);
      const extra = libre - (shBase - .08) * semiancho;
      ancho[i] = Math.max(0, Math.min(ancho[i], extra - margen[i]));
      margen[i] = Math.min(margen[i], extra - ancho[i]);
    }
    if (pedido) {
      // Por dentro de una curva cerrada la defensa medida puede pasar por detrás del centro del giro, adonde no llega una
      // perpendicular. Ahí se queda cerca de la pista, y se abre poco a poco: si no, hacía un pico hasta el vértice.
      const cerca = Float32Array.from(ancho, (v, i) => (pedido[i] - v > 1.5 ? v : 1e3));
      suavizarMuro(cerca, ds, .2);
      for (let i = 0; i < n; i++) ancho[i] = Math.min(ancho[i], cerca[i]);
    }
    // la medida se abre tan deprisa como la real (hasta 2,5 m por metro)
    suavizarMuro(ancho, ds, pedido ? 2.5 : .72);
    suavizarMuro(margen, ds);
  };
  recortar(rL, wOffL, espacio.izq);
  recortar(rR, wOffR, espacio.der);
  const kWL = new Float32Array(n), kWR = new Float32Array(n);
  const kHL = new Float32Array(n), kHR = new Float32Array(n);
  const kAstroL = new Float32Array(n), kAstroR = new Float32Array(n);
  const kStyleL = new Float32Array(n), kStyleR = new Float32Array(n);
  const kBlkL = new Float32Array(n), kBlkR = new Float32Array(n);
  const kColL = new Float32Array(n * 3), kColR = new Float32Array(n * 3);
  const kHasColL = new Uint8Array(n), kHasColR = new Uint8Array(n);
  {
    const baseKW = vis0.kerbWidth ?? (street ? 0.90 : 1.35);
    const baseKH = street ? 0.045 : 0.075;
    const baseAstro = !street && vis0.kerbAstroturf ? 1.35 : 0;
    const rawL = new Float32Array(n), rawR = new Float32Array(n);
    const outL = new Float32Array(n), outR = new Float32Array(n);
    const mPast0 = Math.round(10 / ds), mPast1 = Math.round(58 / ds);
    const mAhd0 = Math.round(16 / ds), mAhd1 = Math.round(48 / ds);
    for (let i = 0; i < n; i++) {
      const cNow = tr.curv[i];
      const inL = sstep(0.0055, 0.011, cNow);
      const inR = sstep(0.0055, 0.011, -cNow);
      let maxPastPos = 0, maxPastNeg = 0;
      for (let m = mPast0; m <= mPast1; m += 2) {
        const cm = tr.curv[(i - m + n) % n];
        if (cm > maxPastPos) maxPastPos = cm;
        if (-cm > maxPastNeg) maxPastNeg = -cm;
      }
      let maxAhdPos = 0, maxAhdNeg = 0;
      for (let m = mAhd0; m <= mAhd1; m += 2) {
        const cm = tr.curv[(i + m) % n];
        if (cm > maxAhdPos) maxAhdPos = cm;
        if (-cm > maxAhdNeg) maxAhdNeg = -cm;
      }
      const exR = sstep(0.0068, 0.0135, maxPastPos);
      const exL = sstep(0.0068, 0.0135, maxPastNeg);
      const enR = street ? 0 : 0.85 * sstep(0.010, 0.017, maxAhdPos);
      const enL = street ? 0 : 0.85 * sstep(0.010, 0.017, maxAhdNeg);
      rawL[i] = Math.max(inL, exL, enL);
      rawR[i] = Math.max(inR, exR, enR);
      outL[i] = Math.max(exL, enL);
      outR[i] = Math.max(exR, enR);
    }
    const smL = blur(rawL, Math.round(8 / ds), n), smR = blur(rawR, Math.round(8 / ds), n);
    const smOL = blur(outL, Math.round(8 / ds), n), smOR = blur(outR, Math.round(8 / ds), n);
    const styleNum = (st) => (st === "flat" ? 0 : st === "high" ? 2 : 1);
    const styleH = (st) => (st === "flat" ? 0.035 : st === "high" ? 0.115 : 0.075);
    const tmpCol = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const s = i * ds;
      const fL = sstep(0.14, 0.38, smL[i]), fR = sstep(0.14, 0.38, smR[i]);
      kWL[i] = baseKW * fL; kHL[i] = baseKH * fL;
      kWR[i] = baseKW * fR; kHR[i] = baseKH * fR;
      kStyleL[i] = street ? 0 : 1; kStyleR[i] = street ? 0 : 1;
      kAstroL[i] = baseAstro * sstep(0.26, 0.52, smOL[i]);
      kAstroR[i] = baseAstro * sstep(0.26, 0.52, smOR[i]);
      if (vis0.kerbZones?.length) {
        for (const kz of vis0.kerbZones) {
          const zk = sSpan(s, kz.s0, kz.s1, 10, 10);
          if (zk <= 0.02) continue;
          const applySide = (kW, kH, kA, kSt, kB, kC, kHC) => {
            if (kz.style === "none") {
              kW[i] *= (1 - zk); kH[i] *= (1 - zk); kA[i] *= (1 - zk);
              return;
            }
            const tgtW = kz.width ?? baseKW;
            const tgtH = kz.style ? styleH(kz.style) : baseKH;
            kW[i] = kW[i] * (1 - zk) + tgtW * zk;
            kH[i] = kH[i] * (1 - zk) + tgtH * zk;
            if (kz.style && zk > 0.5) kSt[i] = styleNum(kz.style);
            if (kz.astroturf !== undefined) {
              const tgtA = typeof kz.astroturf === "number" ? kz.astroturf : (kz.astroturf ? 1.4 : 0);
              kA[i] = kA[i] * (1 - zk) + tgtA * zk;
            }
            if (kz.blockLen !== undefined && zk > 0.5) kB[i] = kz.blockLen;
            if (kz.colors && zk > 0.5) {
              tmpCol.setHex(kz.colors[0]);
              kC[i * 3] = tmpCol.r; kC[i * 3 + 1] = tmpCol.g; kC[i * 3 + 2] = tmpCol.b;
              kHC[i] = 1;
            }
          };
          if (kz.side <= 0) applySide(kWL, kHL, kAstroL, kStyleL, kBlkL, kColL, kHasColL);
          if (kz.side >= 0) applySide(kWR, kHR, kAstroR, kStyleR, kBlkR, kColR, kHasColR);
        }
      }
      if (ovp && dCirc(s, ovp.sOver) < (ovp.halfSpan ?? 52) + 8) {
        kWL[i] = Math.min(kWL[i], 0.85); kWR[i] = Math.min(kWR[i], 0.85);
        kAstroL[i] = 0; kAstroR[i] = 0;
      }
    }
  }
  const rP = PS > 0 ? rR : rL, rO = PS > 0 ? rL : rR;
  const wOffP = PS > 0 ? wOffR : wOffL, wOffO = PS > 0 ? wOffL : wOffR;
  const kWP = PS > 0 ? kWR : kWL, kWO = PS > 0 ? kWL : kWR;
  const kHP = PS > 0 ? kHR : kHL, kHO = PS > 0 ? kHL : kHR;
  const kAstroP = PS > 0 ? kAstroR : kAstroL, kAstroO = PS > 0 ? kAstroL : kAstroR;
  const kStyleP = PS > 0 ? kStyleR : kStyleL, kStyleO = PS > 0 ? kStyleL : kStyleR;
  const kBlkP = PS > 0 ? kBlkR : kBlkL, kBlkO = PS > 0 ? kBlkL : kBlkR;
  const kColP = PS > 0 ? kColR : kColL, kColO = PS > 0 ? kColL : kColR;
  const kHasColP = PS > 0 ? kHasColR : kHasColL, kHasColO = PS > 0 ? kHasColL : kHasColR;
  const laneLenPit = L - tr.pit.entry + tr.pit.exit;
  const gMDef = Math.min(100, laneLenPit * 0.25);
  let pitBoxA = gMDef, pitBoxB = Math.max(gMDef + 140, laneLenPit - gMDef);
  const fila = vis0.pitBoxVisual ?? vis0.pitBoxRange;
  if (fila) {
    const [r0, r1] = fila;
    // (la fila puede empezar antes de la entrada, como en Singapur)
    const aOff = mod(r0 - tr.pit.entry + L / 2, L) - L / 2;
    const spanR = mod(r1 - r0, L);
    if (vis0.pitBoxVisual && hasRealPit0) {
      // Con polilínea real, los garajes pueden extenderse más allá de la salida simulada (p. ej. Austin).
      pitBoxA = Math.max(20, aOff);
      pitBoxB = Math.max(pitBoxA + 140, aOff + spanR);
    } else if (vis0.pitBoxVisual) {
      const lenVis = laneLenPit + Math.max(0, pitExitExt);
      pitBoxA = clamp(aOff, 42, Math.max(42, lenVis - 180));
      pitBoxB = clamp(aOff + spanR, pitBoxA + 140, Math.max(pitBoxA + 140, lenVis - 42));
    } else {
      pitBoxA = clamp(aOff, 42, Math.max(42, laneLenPit - 180));
      pitBoxB = clamp(aOff + spanR, pitBoxA + 140, Math.max(pitBoxA + 140, laneLenPit - 42));
    }
  } else {
    let bestLen = 0, bestA = -1, curLen = 0, curA = 0;
    const sStart = 52, sEnd = laneLenPit - 52;
    for (let off = sStart; off <= sEnd; off += ds) {
      const idx = Math.floor(mod(tr.pit.entry + off, L) / ds) % n;
      if (Math.abs(tr.curv[idx]) < 0.0045) {
        if (curLen === 0) curA = off;
        curLen += ds;
        if (curLen > bestLen) { bestLen = curLen; bestA = curA; }
      } else {
        curLen = 0;
      }
    }
    if (bestLen >= 180 && bestA >= 0) {
      pitBoxA = bestA + 10;
      pitBoxB = bestA + bestLen - 10;
    }
  }
  const pitRampIn = vis0.pitRampIn ?? 72;
  const pitRampOut = vis0.pitRampOut ?? 80;
  const T = {
    dip, env, bank, SH: shBase, n, ds, L, E, Ex: maxx - minx, Ez: maxy - miny, cx, cy, X, Z, H, hmean, axis,
    rP, rO, wOffP, wOffO,
    sueloEditado, escapatoriaBaseEditada: !!cambios?.escapatoriaBase,
    kWP, kWO, kHP, kHO, kAstroP, kAstroO, kStyleP, kStyleO, kBlkP, kBlkO, kColP, kColO, kHasColP, kHasColO,
    PS, pitInv, pitOff, pitTunnel, pitCruce, pitBoxA, pitBoxB, pitRampIn, pitRampOut,
    pitLead: hasRealPit0 ? 0 : pitLead,
    // Reservar espacio de incorporación después del último garaje si se acorta la calle.
    pitExitExt: hasRealPit0 ? 0 : Math.max(pitExitExt, Math.min(0, pitBoxB + 42 - laneLenPit)),
    pitInterior: vis0.pitInterior, pitLimites: vis0.pitLimites,
    hasRealPit: hasRealPit0 || !!vis0.pitInterior,
    wr, street, W_REAL: wReal, Wov: Math.max(16, E * 0.0115),
  };
  if (tramos.length) Object.assign(T, medirCalzada(tramos, T, tr.curv));
  perpendiculares(T);
  return Object.assign(T, trazadaVisual(T, tramos));
}

const _cr = { v: 0, d: 0 };
export function cr(a, i, t, n) {
  const p0 = a[(i - 1 + n) % n], p1 = a[i], p2 = a[(i + 1) % n], p3 = a[(i + 2) % n];
  const c1 = -p0 + p2, c2 = 2 * p0 - 5 * p1 + 4 * p2 - p3, c3 = -p0 + 3 * p1 - 3 * p2 + p3;
  _cr.v = 0.5 * (2 * p1 + c1 * t + c2 * t * t + c3 * t * t * t);
  _cr.d = 0.5 * (c1 + 2 * c2 * t + 3 * c3 * t * t);
}

/**
 * Metros del eje a los que se dibuja algo que va a `u` medias anchuras (derecha +), con la media anchura W. En los
 * circuitos reconstruidos la calzada medida no va centrada en el eje: T.centro y T.medio (medirCalzada, en conjunto.ts).
 */
export const lateralDe = (T: any, s: number, u: number, W: number): number =>
  T.centro ? ((arrAt(T, T.centro, s) + u * arrAt(T, T.medio, s)) * W) / T.W_REAL : u * W * arrAt(T, T.wr, s);

/** Metros hacia los boxes que se corre el carril sintético en sus extremos para salir de la calzada medida y volver a ella. */
export const pitCorridoOf = (T: any, track: any, s: number): number => {
  if (!T.centro) return 0;
  const g = pitLadoOf(T, s);
  return (1 - pitRampOf(T, track, s)) * (lateralDe(T, s, T.PS * g * LADO_PISTA, T.W_REAL) * T.PS - g * LADO_PISTA * T.W_REAL * arrAt(T, T.wr, s));
};

/**
 * De qué lado de la pista va la calle: 1 el de los garajes, -1 el contrario. Solo cambia si el túnel de salida cruza por
 * debajo (`pitTunnel.cruce`): entre esos dos metros pasa poco a poco de uno a otro.
 */
export function pitCruceOf(T: any, s: number): number {
  if (!T.pitCruce) return 1;
  const p = mod(s, T.L), [a, b] = T.pitCruce;
  return p < a || p > T.pitTunnel.sMerge + 400 ? 1 : 1 - 2 * sstep(a, b, p);
}
export const pitLadoOf = (T: any, s: number): 1 | -1 => (pitCruceOf(T, s) < 0 ? -1 : 1);

/** Punto del eje de la pista a la distancia s: posición, dirección de marcha (3D) y lado derecho. */
export function sampleTrack(T, s, o) {
  const f = mod(s, T.L) / T.ds;
  let i = Math.floor(f); const t = f - i; if (i >= T.n) i = T.n - 1;
  cr(T.X, i, t, T.n); o.x = _cr.v; const dx = _cr.d;
  cr(T.Z, i, t, T.n); o.z = _cr.v; const dz = _cr.d;
  cr(T.H, i, t, T.n); o.y = _cr.v; const dy = _cr.d;
  const h = Math.hypot(dx, dz) || 1;
  o.rx = -dz / h; o.rz = dx / h;
  const l = Math.hypot(dx, dy, dz) || 1;
  o.tx = dx / l; o.ty = dy / l; o.tz = dz / l;
  return o;
}

export const arrAt = (T, a, s) => {
  const f = mod(s, T.L) / T.ds, i = Math.min(T.n - 1, Math.floor(f)), t = f - i;
  return a[i] + (a[(i + 1) % T.n] - a[i]) * t;
};
/** Como `arrAt`, pero con la misma curva que el eje en vez de rectas entre muestra y muestra. Para lo que mueve a un coche:
 * con rectas, su velocidad de lado cambiaba de golpe cada 3 m. */
export const arrSuave = (T, a, s) => {
  const f = mod(s, T.L) / T.ds, i = Math.min(T.n - 1, Math.floor(f));
  cr(a, i, f - i, T.n);
  return _cr.v;
};
/** Como `lateralDe`, para colocar coches: sigue la calzada medida sin quiebros. */
export const lateralCoche = (T, s, u, W) =>
  T.centro ? ((arrSuave(T, T.centro, s) + u * arrSuave(T, T.medio, s)) * W) / T.W_REAL : u * W * arrSuave(T, T.wr, s);
/** Metros del eje a los que va la trazada, y hasta los que puede irse un coche por cada lado (-1 izquierda, 1 derecha). */
export const lateralTrazada = (T, s, W) => lateralCoche(T, s, arrSuave(T, T.line, s), W);
export const topeCoche = (T, s, lado, W) => lateralTrazada(T, s, W) + (arrSuave(T, lado < 0 ? T.margenIzq : T.margenDer, s) * W) / T.W_REAL;

export function pitRampOf(T, track, s) {
  const p = mod(s, T.L);
  const ent = mod(track.pit.entry - (T.pitLead ?? 0), T.L);
  const ex = T.pitTunnel ? T.pitTunnel.sMerge : mod(track.pit.exit + (T.pitExitExt ?? 0), T.L);
  const span = mod(ex - ent, T.L);
  const rel = mod(p - ent, T.L);
  if (rel > span) return 0;
  const boxAOff = (T.pitLead ?? 0) + (T.pitBoxA ?? 80);
  const boxBOff = (T.pitLead ?? 0) + (T.pitBoxB ?? (T.L - track.pit.entry + track.pit.exit - 80));
  const Rin = Math.min(T.pitRampIn ?? 72, Math.max(25, boxAOff - 12));
  const Rout = Math.min(T.pitRampOut ?? 80, Math.max(25, span - boxBOff - 12));
  return sstep(0, Rin, rel) * (1 - sstep(span - Rout, span, rel));
}

/**
 * El coche de seguridad, que va en `ss` (s absoluta) por delante del líder, al retirarse por el pit-lane: lo metido que
 * está en él (0 a 1) y si ya no se ve. Una vez dentro no vuelve a la pista, aunque el líder siga más allá de la meta
 * hasta una parrilla que quede pasada.
 */
export function scEnBoxes(T, track, sess, lider, ss) {
  if (sess.flag !== "sc_in" && !sess.gridForm) return { r: 0, oculto: false };
  const L = track.length;
  // la vuelta en la que entra: la que acaba en la parrilla o, si no hay salida parada, la que está dando el líder
  const meta = sess.gridForm ? Math.round(((lider.gridAt ?? lider.s) - track.salida) / L) * L : (sess.leaderLap + 1) * L;
  const dentro = ss - (meta - L + track.pit.entry);
  if (dentro < 0) return { r: 0, oculto: false };
  const r = pitRampOf(T, track, ss);
  return { r, oculto: r > 0.97 || dentro > (L - track.pit.entry + track.pit.exit) / 2 };
}

export function pitBoxRampOf(T, track, s) {
  const p = mod(s - (track.pit.entry + T.pitBoxA - 32), T.L);
  const span = T.pitBoxB - T.pitBoxA + 64;
  if (p > span) return 0;
  return sstep(0, 24, p) * (1 - sstep(span - 24, span, p));
}

export function pitLaneOffOf(T, track, s) {
  const r = pitRampOf(T, track, s);
  if (!T.pitInv) {
    // Tras el túnel de Yas Marina, pasar por detrás del muro hasta que termine.
    const a = T.pitTunnel?.apertura;
    const extra = a ? a[2] * sstep(a[0], a[1], mod(s, T.L)) / (T.W_REAL * arrAt(T, T.wr, s)) : 0;
    return r * (T.pitOff + extra) * pitCruceOf(T, s);
  }
  // boxes invertidos: la calle rodea el edificio, y se separa antes de llegar a él
  const p = mod(s - (track.pit.entry + T.pitBoxA - 78) + 200, T.L) - 200, f = T.pitBoxB - T.pitBoxA + 156;
  const off = 1.85 + (T.pitOff - 1.85) * sstep(0, 56, p) * (1 - sstep(f - 56, f, p));
  return r * off;
}

export function pitTunnelYOf(T, s) {
  const pt = T.pitTunnel;
  if (!pt) return 0;
  const p = mod(s, T.L);
  if (p <= pt.s0 || p >= pt.s1) return 0;
  const d = pt.depth ?? 3.8, rampL = 38;
  return -d * sstep(pt.s0, pt.s0 + rampL, p) * (1 - sstep(pt.s1 - rampL, pt.s1, p));
}

/** Lo que la calle paralela a la recta se aparta de la cota de la pista: su túnel o su perfil suavizado (`alzaCalle`). */
export function pitDesnivelOf(T, s) {
  return pitTunnelYOf(T, s) + (T.pitAlza ? arrAt(T, T.pitAlza, s) : 0);
}

/** Por dónde va el coche en la calle paralela a la recta (medias anchuras): del borde de la pista al centro de la calle. */
export const LADO_PISTA = 0.7;
export function pitCocheOf(T, track, s) {
  return pitLaneOffOf(T, track, s) + (1 - pitRampOf(T, track, s)) * LADO_PISTA * pitLadoOf(T, s);
}

/**
 * Sitio de un coche a `l` metros del eje (derecha +), para dibujarlo. Usa la perpendicular media de unos metros: la de
 * cada punto cambia a tirones en las horquillas y al coche, que va por dentro, lo frenaría y lo giraría de golpe.
 */
const _ct: any = {};
function perpendiculares(T) {
  const { n } = T, V = Math.max(1, Math.round(SUAVE_PERP / T.ds)), a = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) { sampleTrack(T, i * T.ds, _ct); a[i] = _ct.rx; b[i] = _ct.rz; }
  const media = (v: Float32Array) => v.map((_, i) => { let t = 0; for (let k = -V; k <= V; k++) t += v[(i + k + n) % n] * (V + 1 - Math.abs(k)); return t; });
  T.perpX = media(a); T.perpZ = media(b);
}
/** Camino de la trazada, en el plano. El eje tiene quiebros (en Singapur gira 40° en una muestra) y la trazada los compensa:
 * interpolando cada uno por su lado, entre muestra y muestra no se cancelan y el coche daba un volantazo. */
function caminoDe(T) {
  const { n } = T, x = new Float64Array(n), z = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const h = Math.hypot(T.perpX[i], T.perpZ[i]) || 1, l = lateralDe(T, i * T.ds, T.line[i], T.W_REAL);
    x[i] = T.X[i] + (T.perpX[i] / h) * l; z[i] = T.Z[i] + (T.perpZ[i] / h) * l;
  }
  T.caminoX = x; T.caminoZ = z;
  // su perpendicular (derecha +)
  T.caminoNx = x.map((_, i) => -(z[(i + 1) % n] - z[(i - 1 + n) % n])); T.caminoNz = z.map((_, i) => x[(i + 1) % n] - x[(i - 1 + n) % n]);
}
/** `o.nx`, `o.nz`: hacia dónde se aparta un coche a la derecha (unitario). */
export function sitioCoche(T: any, s: number, l: number, o: { x: number; z: number; nx?: number; nz?: number }): void {
  if (!T.perpX) perpendiculares(T);
  if (!T.caminoX) caminoDe(T);
  const x = arrSuave(T, T.perpX, s), z = arrSuave(T, T.perpZ, s), h = Math.hypot(x, z) || 1;
  const nx = arrSuave(T, T.caminoNx, s), nz = arrSuave(T, T.caminoNz, s), hn = Math.hypot(nx, nz) || 1;
  // Lo que se aparta de la trazada: dentro de la calzada, en paralelo a ella; más allá, en la perpendicular al eje, que es
  // en la que están medidas las defensas.
  const d = l - lateralTrazada(T, s, T.W_REAL), cerca = Math.max(-PARALELO, Math.min(PARALELO, d)), lejos = d - cerca;
  o.nx = nx / hn; o.nz = nz / hn;
  o.x = arrSuave(T, T.caminoX, s) + (nx / hn) * cerca + (x / h) * lejos;
  o.z = arrSuave(T, T.caminoZ, s) + (nz / hn) * cerca + (z / h) * lejos;
}
const SUAVE_PERP = 9; // m a cada lado
const PARALELO = 6; // m

/**
 * Lleva `o.lat` hacia `meta` como un muelle sin rebote, sin pasar de `tope` (medias anchuras por segundo). La simulación
 * cambia de lado a pasos fijos, y al pelear oscila unos centímetros varias veces por segundo: copiado tal cual, el coche
 * tiembla y arranca de lado de golpe. Solución exacta del muelle, para que dé igual con cuántos fotogramas se dibuje.
 */
export function suavizaLado(o: { lat: number; latV: number }, meta: number, dt: number, tope: number, w = 9): void {
  const d = o.lat - meta, e = Math.exp(-w * dt), t = (o.latV + w * d) * dt, x = meta + (d + t) * e;
  const max = tope * dt, dx = Math.max(-max, Math.min(max, x - o.lat));
  o.latV = dx === x - o.lat ? (o.latV - w * t) * e : Math.sign(dx) * tope;
  o.lat += dx;
}
