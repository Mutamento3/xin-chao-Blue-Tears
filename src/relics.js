import { smoothstep, getPerspectiveScale, sampleCoastRatio } from "./coast.js";
import { fxCtx, width, height, state } from "./state.js";
function valNoise2D(x, y) {
  const xi = Math.floor(x),
    yi = Math.floor(y);
  const xf = x - xi,
    yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const h = (a, b) => {
    const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  };
  return (
    (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) +
    (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v
  );
}

function fbmJS(x, y) {
  return (
    0.55 * valNoise2D(x, y) +
    0.3 * valNoise2D(x * 2.1 + 5.2, y * 2.1 + 1.7) +
    0.15 * valNoise2D(x * 4.3 - 2.8, y * 4.3 + 9.1)
  );
}

// 生成白昼版写实半埋珍珠沙滩中的清透海玻璃漂流瓶贴图（内含暖米白卷纸条，带柔和沙坑接触阴影与细腻浅沙掩埋质感）
function createBuriedBottleSprite(seedAngle = 0) {
  const sz = 256;
  const cv = document.createElement("canvas");
  cv.width = sz;
  cv.height = sz;
  const ctx = cv.getContext("2d");
  const img = ctx.createImageData(sz, sz);
  const data = img.data;

  const cosA = Math.cos(seedAngle);
  const sinA = Math.sin(seedAngle);

  for (let py = 0; py < sz; py++) {
    for (let px = 0; px < sz; px++) {
      const nx = (px - sz * 0.5) / (sz * 0.4);
      const ny = (py - sz * 0.5) / (sz * 0.4);

      const u = nx * cosA + ny * sinA;
      const v = -nx * sinA + ny * cosA;

      let halfW = 0;
      let isGlass = false;
      let isCork = false;
      if (u >= -0.72 && u <= 0.5) {
        isGlass = true;
        if (u < -0.6) {
          const t = (u + 0.72) / 0.12;
          halfW = 0.27 * Math.pow(Math.max(0, t), 0.42);
        } else if (u < 0.08) {
          const belly = Math.sin(((u + 0.6) / 0.68) * Math.PI);
          halfW = 0.27 + 0.025 * belly;
        } else if (u < 0.29) {
          const t = (u - 0.08) / 0.21;
          const sc = t * t * (3 - 2 * t);
          halfW = 0.27 * (1 - sc) + 0.102 * sc;
        } else if (u < 0.44) {
          halfW = 0.102;
        } else {
          const lip = Math.sin(((u - 0.44) / 0.06) * Math.PI);
          halfW = 0.102 + 0.026 * lip;
        }
      } else if (u > 0.5 && u <= 0.62) {
        const t = (u - 0.5) / 0.12;
        halfW = 0.086 * (1 - 0.16 * t);
        if (Math.abs(v) <= halfW) isCork = true;
      }

      const grainN = fbmJS(u * 10.5 + seedAngle * 3.0, v * 10.5 + 4.2);
      const fineGrain = valNoise2D(px * 0.52, py * 0.52);
      const microSand = valNoise2D(px * 1.15, py * 1.15);

      const sandBurialLine = 0.035 + (grainN - 0.5) * 0.11 + 0.045 * Math.sin(u * 4.2);

      // 瓶身周围在浅色沙滩上的柔和立体沙窝阴影与湿沙浸润圈
      const distEllip = Math.sqrt((u + 0.05) * (u + 0.05) * 0.65 + (v - 0.06) * (v - 0.06) * 1.55);
      let r = 0,
        g = 0,
        b = 0,
        a = 0;

      if (distEllip < 0.82) {
        const sandTex = 0.85 + 0.15 * fineGrain;
        const shadowHalo = Math.exp(-distEllip * distEllip * 6.2) * 0.24 * sandTex;
        r = 186;
        g = 181;
        b = 172;
        a = shadowHalo;
      }

      const absV = Math.abs(v);
      if ((isGlass && absV <= halfW) || isCork) {
        const normV = Math.max(-0.99, Math.min(0.99, v / Math.max(0.01, halfW)));
        const nz = Math.sqrt(Math.max(0.01, 1.0 - normV * normV));

        const burialDepth = (v - sandBurialLine) / 0.14;
        const exposedMask = 1.0 - smoothstep(-0.06, 0.52, burialDepth + (fineGrain - 0.5) * 0.2);
        const buriedSubsurface =
          smoothstep(-0.08, 0.2, burialDepth) * Math.exp(-Math.max(0, burialDepth) * 1.65);

        // 白昼浅珍珠沙粒颜色
        const paleSandR = 206 + 24 * microSand * fineGrain;
        const paleSandG = 203 + 24 * microSand * fineGrain;
        const paleSandB = 197 + 22 * microSand * fineGrain;

        if (isCork) {
          const corkTex = 0.68 + 0.32 * grainN;
          const corkRim = Math.pow(1.0 - nz, 1.7) * (v < 0 ? 0.85 : 0.25);
          const cr = (158 * corkTex + 75 * corkRim) * exposedMask + paleSandR * (1 - exposedMask);
          const cg = (128 * corkTex + 72 * corkRim) * exposedMask + paleSandG * (1 - exposedMask);
          const cb = (98 * corkTex + 68 * corkRim) * exposedMask + paleSandB * (1 - exposedMask);
          const ca = Math.max(exposedMask * 0.94, buriedSubsurface * 0.72);
          r = cr;
          g = cg;
          b = cb;
          a = Math.max(a, ca);
        } else {
          // 1) 瓶内唯一的卷起纸条（暖象牙米白信纸卷，带柔和立体卷口阴影）
          const noteAxisV = -0.025 + 0.035 * Math.sin(u * 4.5 + 0.4);
          const noteRadius = 0.092 * (0.92 + 0.08 * Math.cos(u * 2.8));
          const inNoteLen = smoothstep(-0.52, -0.47, u) * smoothstep(0.08, 0.03, u);
          const distFromNote = Math.abs(v - noteAxisV);
          const inNoteWidth = smoothstep(noteRadius + 0.022, noteRadius - 0.012, distFromNote);
          const noteMask = inNoteLen * inNoteWidth;

          // 白昼清透海玻璃基底色（柔和蒂芙尼海玻璃蓝绿折射）
          let objR = 112,
            objG = 178,
            objB = 198,
            objA = 0.56;

          if (noteMask > 0.01) {
            const noteRelV = (v - noteAxisV) / Math.max(0.01, noteRadius);
            const cylShade = 0.65 + 0.35 * Math.sqrt(Math.max(0, 1.0 - noteRelV * noteRelV));
            const seamLine = Math.exp(-Math.pow((noteRelV + 0.18 - 0.12 * u) / 0.11, 2.0)) * 0.28;
            const endRoll =
              (Math.exp(-Math.pow((u + 0.48) / 0.035, 2.0)) +
                Math.exp(-Math.pow((u - 0.04) / 0.035, 2.0))) *
              0.32;
            const scriptLines =
              (Math.sin(u * 58.0) > 0.35 ? 0.09 : 0.0) * smoothstep(0.7, 0.2, Math.abs(noteRelV));
            const paperBright = cylShade + seamLine + endRoll - scriptLines;

            const paperR = Math.min(255, 244 * paperBright + 12);
            const paperG = Math.min(255, 238 * paperBright + 10);
            const paperB = Math.min(255, 224 * paperBright + 8);

            objR = objR * (1 - noteMask * 0.92) + paperR * noteMask * 0.92;
            objG = objG * (1 - noteMask * 0.92) + paperG * noteMask * 0.92;
            objB = objB * (1 - noteMask * 0.92) + paperB * noteMask * 0.92;
            objA = Math.max(objA, noteMask * 0.95);
          }

          // 2) 白昼日光玻璃高光、瓶壁菲涅尔折射与瓶肩光环
          const fresnel = Math.pow(1.0 - nz, 2.2);
          const upperSpecRidge =
            Math.exp(-Math.pow((normV + 0.62) / 0.13, 2.0)) * (0.72 + 0.28 * grainN);
          const secondarySpec =
            Math.exp(-Math.pow((normV + 0.28) / 0.08, 2.0)) * 0.35 * smoothstep(-0.5, 0.2, u);
          const lowerRimCaustic = Math.exp(-Math.pow((normV - 0.58) / 0.18, 2.0)) * 0.42;
          const neckRings =
            Math.exp(-Math.pow((u - 0.28) / 0.032, 2.0)) * 0.52 +
            Math.exp(-Math.pow((u - 0.45) / 0.025, 2.0)) * 0.72 +
            Math.exp(-Math.pow((u + 0.62) / 0.045, 2.0)) * 0.65;

          // 玻璃暗部折射边缘（让透明玻璃瓶在浅色沙滩上轮廓清晰立体）
          const glassDarkRim = Math.exp(-Math.pow((absV - halfW * 0.88) / 0.06, 2.0)) * 0.35;
          objR = Math.max(45, objR - 58 * glassDarkRim);
          objG = Math.max(85, objG - 42 * glassDarkRim);
          objB = Math.max(105, objB - 32 * glassDarkRim);

          const glassSpec =
            fresnel * 0.75 + upperSpecRidge * 1.05 + secondarySpec + lowerRimCaustic + neckRings;
          objR = Math.min(255, objR + 135 * glassSpec);
          objG = Math.min(255, objG + 142 * glassSpec);
          objB = Math.min(255, objB + 145 * glassSpec);
          objA = Math.min(0.98, objA + glassSpec * 0.55 + glassDarkRim * 0.35);

          // 3) 半埋在浅珍珠沙滩里的沙堆覆盖与日光石英闪光沙粒
          const edgeAA = smoothstep(halfW, halfW - 0.022, absV);
          const sandRidgeShadow = Math.exp(-Math.pow((burialDepth - 0.04) / 0.2, 2.0)) * 0.18;
          const quartzSpark =
            (microSand > 0.78 ? Math.pow((microSand - 0.78) / 0.22, 1.4) : 0.0) *
            smoothstep(-0.18, 0.65, burialDepth) *
            edgeAA;

          const buriedR = (paleSandR * 0.86 + objR * 0.14) * (1 - sandRidgeShadow);
          const buriedG = (paleSandG * 0.86 + objG * 0.14) * (1 - sandRidgeShadow);
          const buriedB = (paleSandB * 0.86 + objB * 0.14) * (1 - sandRidgeShadow);

          const mixR = objR * exposedMask + buriedR * (1 - exposedMask) + 65 * quartzSpark;
          const mixG = objG * exposedMask + buriedG * (1 - exposedMask) + 65 * quartzSpark;
          const mixB = objB * exposedMask + buriedB * (1 - exposedMask) + 65 * quartzSpark;
          const mixA =
            edgeAA * (objA * exposedMask + Math.max(0.82 * buriedSubsurface, 0.45) * (1 - exposedMask));

          r = mixR;
          g = mixG;
          b = mixB;
          a = Math.max(a * 0.4, mixA);
        }
      }

      const idx = (py * sz + px) * 4;
      data[idx] = Math.min(255, Math.max(0, Math.round(r)));
      data[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
      data[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
      data[idx + 3] = Math.min(255, Math.max(0, Math.round(a * 255)));
    }
  }

  ctx.putImageData(img, 0, 0);
  return cv;
}

// 生成白昼版写实半埋珍珠沙滩中的微圆角 3D 立体五角星贴图（清透冰青贝母立体切面 + 沙窝柔和阴影 + 浅沙掩埋肌理）
function createBuriedStarSprite() {
  const sz = 240;
  const cv = document.createElement("canvas");
  cv.width = sz;
  cv.height = sz;
  const ctx = cv.getContext("2d");
  const img = ctx.createImageData(sz, sz);
  const data = img.data;

  const rOut = 0.72;
  const rIn = 0.375;
  const pi5 = Math.PI / 5.0;
  const twoPi5 = (Math.PI * 2.0) / 5.0;
  const sinPi5 = Math.sin(pi5);

  const tipFillet = 0.108;
  const valleyFillet = 0.065;
  const aMin = Math.sqrt(tipFillet * tipFillet) - Math.sqrt(pi5 * pi5 + valleyFillet * valleyFillet);
  const aMax = Math.sqrt(pi5 * pi5 + tipFillet * tipFillet) - Math.sqrt(valleyFillet * valleyFillet);

  const hApex = 0.35;
  const hValley = 0.11;
  const lx = -0.48,
    ly = -0.56,
    lz = 0.67;

  for (let py = 0; py < sz; py++) {
    for (let px = 0; px < sz; px++) {
      const rawX = (px - sz * 0.5) / (sz * 0.38);
      const rawY = (py - sz * 0.5) / (sz * 0.35);

      const rot = -0.24;
      const nx = rawX * Math.cos(rot) - rawY * Math.sin(rot);
      const ny = rawX * Math.sin(rot) + rawY * Math.cos(rot);

      const rDist = Math.sqrt(nx * nx + ny * ny);
      const angle = Math.atan2(ny, nx) + Math.PI * 0.5;
      const wrappedAngle = ((angle % (Math.PI * 2.0)) + Math.PI * 2.0) % (Math.PI * 2.0);

      const sectorIdx = Math.floor(((wrappedAngle + pi5) % (Math.PI * 2.0)) / twoPi5);
      const localAngle = ((wrappedAngle + pi5) % twoPi5) - pi5;
      const absAlpha = Math.abs(localAngle);

      const smoothRaw =
        Math.sqrt(absAlpha * absAlpha + tipFillet * tipFillet) -
        Math.sqrt((pi5 - absAlpha) * (pi5 - absAlpha) + valleyFillet * valleyFillet);
      const filletedAlpha = ((smoothRaw - aMin) / (aMax - aMin)) * pi5;

      const denom = rOut * Math.sin(filletedAlpha) + rIn * Math.sin(pi5 - filletedAlpha);
      const starEdgeR = (rOut * rIn * sinPi5) / Math.max(0.001, denom);

      const grainN = fbmJS(rawX * 9.2 + 2.1, rawY * 9.2 + 6.7);
      const fineGrain = valNoise2D(px * 0.55, py * 0.55);
      const crystalCell = valNoise2D(px * 0.95 + 11.3, py * 0.95 + 23.7);
      const microSand = valNoise2D(px * 1.22, py * 1.22);

      const burialCoord = rawX * 0.4 + rawY * 0.91;
      const sandLine = 0.06 + (grainN - 0.5) * 0.13;
      const burialDepth = (burialCoord - sandLine) / 0.16;

      let r = 0,
        g = 0,
        b = 0,
        a = 0;

      // 五角星在白昼浅色沙滩上的柔和立体接触阴影
      const starProximity = rDist / Math.max(0.22, starEdgeR);
      if (rDist < 0.86 && starProximity > 0.94) {
        const ao =
          Math.exp(-Math.pow((starProximity - 1.0) / 0.22, 2.0)) * 0.24 * (0.85 + 0.15 * fineGrain);
        r = 184;
        g = 179;
        b = 170;
        a = ao;
      }

      if (rDist <= starEdgeR) {
        const edgeAA = smoothstep(starEdgeR, starEdgeR - 0.026, rDist);
        const fracR = rDist / Math.max(0.001, starEdgeR);
        const alphaRatio = filletedAlpha / pi5;
        const zHeight = hApex * (1.0 - fracR) + hValley * alphaRatio * fracR;

        const smoothSide = localAngle / Math.sqrt(localAngle * localAngle + 0.006);
        const armCenterAngle = sectorIdx * twoPi5 - Math.PI * 0.5 - rot;
        const facetAzimuth = armCenterAngle + smoothSide * 0.88;
        const radialNormalAngle = Math.atan2(ny, nx) - rot;

        const bevelBlend = smoothstep(0.8, 0.99, fracR);
        const fnx =
          (Math.cos(facetAzimuth) * (1.0 - bevelBlend * 0.42) +
            Math.cos(radialNormalAngle) * bevelBlend * 0.42) *
          0.63;
        const fny =
          (Math.sin(facetAzimuth) * (1.0 - bevelBlend * 0.42) +
            Math.sin(radialNormalAngle) * bevelBlend * 0.42) *
          0.63;
        const fnz = 0.77;

        const ndotl = Math.max(0.0, fnx * lx + fny * ly + fnz * lz);
        const rimBounce = Math.max(0.0, -fnx * 0.58 + fny * 0.42 + fnz * 0.32) * 0.35;
        const facetShade = 0.42 + 0.62 * Math.pow(ndotl, 1.1) + rimBounce;

        const perpDistToRidge = rDist * Math.sin(absAlpha);
        const perpDistToValley = rDist * Math.sin(pi5 - absAlpha);
        const ridgeCrease = Math.exp(-Math.pow(perpDistToRidge / 0.026, 2.0)) * (1.0 - fracR * 0.25);
        const valleyCrease =
          Math.exp(-Math.pow(perpDistToValley / 0.022, 2.0)) * smoothstep(0.0, rIn, rDist);
        const outerEdgeBevel = Math.exp(-Math.pow((starEdgeR - rDist) / 0.024, 2.0)) * 0.45;

        const crystalTex = 0.88 + 0.12 * Math.sin(crystalCell * 6.28) + 0.07 * (fineGrain - 0.5);
        const innerCoreGlow = Math.exp(-rDist * rDist * 7.2) * 0.38 + zHeight * 0.48;

        const valleyShadow = 1.0 - valleyCrease * 0.26;
        const highlightBoost = ridgeCrease * 0.65 + outerEdgeBevel * 0.38 + innerCoreGlow * 0.35;

        // 白昼清透海蓝宝石/冰青贝母立体切面色（背光切面呈深海冰青，受光切面呈晶莹晴空蓝白，在浅色沙滩上立体感极佳）
        const starR = Math.min(
          255,
          (62 + 145 * facetShade * crystalTex) * valleyShadow + 145 * highlightBoost,
        );
        const starG = Math.min(
          255,
          (142 + 95 * facetShade * crystalTex) * valleyShadow + 105 * highlightBoost,
        );
        const starB = Math.min(
          255,
          (186 + 62 * facetShade * crystalTex) * valleyShadow + 75 * highlightBoost,
        );

        const exposedMask = 1.0 - smoothstep(-0.04, 0.5, burialDepth + (fineGrain - 0.5) * 0.2);
        const paleSandR = 204 + 24 * microSand * fineGrain;
        const paleSandG = 201 + 24 * microSand * fineGrain;
        const paleSandB = 195 + 22 * microSand * fineGrain;
        const sandRimShadow = Math.exp(-Math.pow((burialDepth - 0.02) / 0.18, 2.0)) * 0.16;
        const sandSparks =
          (microSand > 0.75 ? Math.pow((microSand - 0.75) / 0.25, 1.3) : 0.0) *
          smoothstep(-0.14, 0.65, burialDepth);

        const buriedR = (paleSandR * 0.72 + starR * 0.28) * (1 - sandRimShadow);
        const buriedG = (paleSandG * 0.72 + starG * 0.28) * (1 - sandRimShadow);
        const buriedB = (paleSandB * 0.72 + starB * 0.28) * (1 - sandRimShadow);

        const finalR = starR * exposedMask + buriedR * (1 - exposedMask) + 65 * sandSparks;
        const finalG = starG * exposedMask + buriedG * (1 - exposedMask) + 65 * sandSparks;
        const finalB = starB * exposedMask + buriedB * (1 - exposedMask) + 65 * sandSparks;
        const finalA = edgeAA * (0.98 * exposedMask + 0.88 * (1 - exposedMask));

        r = finalR;
        g = finalG;
        b = finalB;
        a = Math.max(a * 0.4, finalA);
      }

      const idx = (py * sz + px) * 4;
      data[idx] = Math.min(255, Math.max(0, Math.round(r)));
      data[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
      data[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
      data[idx + 3] = Math.min(255, Math.max(0, Math.round(a * 255)));
    }
  }

  ctx.putImageData(img, 0, 0);
  return cv;
}

const BOTTLE_SPRITE_1 = createBuriedBottleSprite(-0.38);
const BOTTLE_SPRITE_2 = createBuriedBottleSprite(0.46);
const BURIED_STAR_SPRITE = createBuriedStarSprite();

// 三个沙滩半掩埋微光物体配置（2个漂流瓶 + 1颗星星），包含各自的点击文案与DOM热区绑定
const beachRelics = [
  {
    kind: "bottle1",
    hitId: "hit-bottle-1",
    sprite: BOTTLE_SPRITE_1,
    yNorm: 0.44,
    prefXRatio: 0.82,
    baseSize: 72,
    phase: 0.4,
    title: "潮汐拾遗 · 纸条其一",
    sentence: "“有些未曾说出口的牵挂，都被潮水悄悄折进了海风里。”",
  },
  {
    kind: "star",
    hitId: "hit-star",
    sprite: BURIED_STAR_SPRITE,
    yNorm: 0.64,
    prefXRatio: 0.74,
    baseSize: 62,
    phase: 2.1,
    title: "海岸星语",
    sentence: "“散落在浅滩柔光里的星屑，正替你守着心底最柔软的平静。”",
  },
  {
    kind: "bottle2",
    hitId: "hit-bottle-2",
    sprite: BOTTLE_SPRITE_2,
    yNorm: 0.89,
    prefXRatio: 0.83,
    baseSize: 84,
    phase: 4.0,
    title: "潮汐拾遗 · 纸条其二",
    sentence: "“海浪退去时留下的微光，是心事曾抵达过岸边的痕迹。”",
  },
];
function createScallopShellSprite() {
  const sz = 96;
  const cv = document.createElement("canvas");
  cv.width = sz;
  cv.height = sz;
  const ctx = cv.getContext("2d");
  const img = ctx.createImageData(sz, sz);
  const data = img.data;

  const cosA = Math.cos(0.42),
    sinA = Math.sin(0.42);
  for (let py = 0; py < sz; py++) {
    for (let px = 0; px < sz; px++) {
      const rx = (px - sz * 0.46) / (sz * 0.34);
      const ry = (py - sz * 0.48) / (sz * 0.34);
      const u = rx * cosA + ry * sinA;
      const v = -rx * sinA + ry * cosA + 0.25;

      const rDist = Math.sqrt(u * u + v * v);
      const theta = Math.atan2(u, v); // 扇面展开角
      const grain = valNoise2D(px * 0.6, py * 0.6);

      let r = 0,
        g = 0,
        b = 0,
        a = 0;

      // 扇贝壳扇形轮廓 + 底部铰合耳翼
      const fanAngle = 1.08;
      const fluteWave = Math.cos(theta * 15.0);
      const outerR = (0.76 + 0.028 * fluteWave) * Math.cos(theta * 0.45);
      const inFan = Math.abs(theta) < fanAngle && v > -0.05 && rDist <= outerR;
      const inHinge = Math.abs(u) < 0.24 && v >= -0.14 && v <= 0.08;

      // 柔和沙窝接触底影
      const shadowDist = Math.hypot(u - 0.05, v - 0.36);
      if (shadowDist < 0.56) {
        a = Math.exp(-shadowDist * shadowDist * 11.0) * 0.26;
        r = 162;
        g = 155;
        b = 144;
      }

      if (inFan || inHinge) {
        const edgeDist = inFan ? outerR - rDist : 0.24 - Math.abs(u);
        const edgeAA = smoothstep(0.0, 0.045, edgeDist);
        // 放射状贝壳楞纹立体光照与同心生长纹
        const ribNormal = Math.sin(theta * 15.0);
        const growthRings = Math.sin(rDist * 38.0) * 0.5 + 0.5;
        const domeShade = 0.72 + 0.28 * Math.cos(theta * 0.8) - 0.15 * (rDist / 0.78);
        const light = domeShade + ribNormal * 0.12 - growthRings * 0.04;

        // 温润奶油珊瑚贝母色泽（带自然淡粉橘生长晕染）
        const coralBand = Math.exp(-Math.pow((rDist - 0.48) / 0.18, 2.0)) * 0.35;
        let sr = (238 - 12 * coralBand) * light + 18;
        let sg = (226 - 24 * coralBand) * light + 14;
        let sb = (212 - 32 * coralBand) * light + 12;

        // 右下侧半埋入浅珍珠沙粒
        const burial = smoothstep(0.22, 0.62, u * 0.55 + (v - 0.32) * 0.85 + (grain - 0.5) * 0.18);
        const sandR = 212 + 18 * grain;
        const sandG = 208 + 18 * grain;
        const sandB = 200 + 16 * grain;

        r = sr * (1 - burial * 0.78) + sandR * (burial * 0.78);
        g = sg * (1 - burial * 0.78) + sandG * (burial * 0.78);
        b = sb * (1 - burial * 0.78) + sandB * (burial * 0.78);
        a = Math.max(a, edgeAA * (0.96 - burial * 0.22));
      }

      // 旁侧伴生一颗圆润小沙砾石
      const px2 = (px - sz * 0.74) / (sz * 0.11);
      const py2 = (py - sz * 0.68) / (sz * 0.09);
      const pDist = Math.sqrt(px2 * px2 + py2 * py2);
      if (pDist < 1.0) {
        const pAA = smoothstep(1.0, 0.82, pDist);
        const pLight =
          0.65 + 0.35 * (-0.55 * px2 - 0.55 * py2 + 0.6 * Math.sqrt(Math.max(0, 1 - pDist * pDist)));
        const pr = (188 + 16 * grain) * pLight + 15;
        const pg = (184 + 15 * grain) * pLight + 14;
        const pb = (178 + 14 * grain) * pLight + 12;
        r = r * (1 - pAA) + pr * pAA;
        g = g * (1 - pAA) + pg * pAA;
        b = b * (1 - pAA) + pb * pAA;
        a = Math.max(a, pAA * 0.92);
      }

      const idx = (py * sz + px) * 4;
      data[idx] = Math.min(255, Math.max(0, Math.round(r)));
      data[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
      data[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
      data[idx + 3] = Math.min(255, Math.max(0, Math.round(a * 255)));
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

function createPebbleClusterSprite() {
  const sz = 88;
  const cv = document.createElement("canvas");
  cv.width = sz;
  cv.height = sz;
  const ctx = cv.getContext("2d");
  const img = ctx.createImageData(sz, sz);
  const data = img.data;

  const pebbles = [
    { cx: 0.42, cy: 0.46, rx: 0.24, ry: 0.18, rot: -0.35, base: [232, 224, 214] },
    { cx: 0.66, cy: 0.62, rx: 0.16, ry: 0.13, rot: 0.52, base: [242, 236, 226] },
    { cx: 0.32, cy: 0.68, rx: 0.11, ry: 0.09, rot: 0.18, base: [218, 208, 198] },
  ];

  for (let py = 0; py < sz; py++) {
    for (let px = 0; px < sz; px++) {
      const nx = px / sz,
        ny = py / sz;
      const grain = valNoise2D(px * 0.7, py * 0.7);
      let r = 0,
        g = 0,
        b = 0,
        a = 0;

      for (let k = 0; k < pebbles.length; k++) {
        const pb = pebbles[k];
        const dx = nx - pb.cx,
          dy = ny - pb.cy;
        const c = Math.cos(pb.rot),
          s = Math.sin(pb.rot);
        const u = (dx * c + dy * s) / pb.rx;
        const v = (-dx * s + dy * c) / pb.ry;
        const d2 = u * u + v * v;

        // 鹅卵石右下柔和底影
        const su = ((dx - 0.025) * c + (dy - 0.025) * s) / (pb.rx * 1.18);
        const sv = (-(dx - 0.025) * s + (dy - 0.025) * c) / (pb.ry * 1.18);
        const sd2 = su * su + sv * sv;
        if (sd2 < 1.0) {
          const sa = (1.0 - sd2) * 0.16;
          if (sa > a) {
            r = 186;
            g = 180;
            b = 170;
            a = sa;
          }
        }

        if (d2 <= 1.0) {
          const aa = smoothstep(1.0, 0.84, Math.sqrt(d2));
          const nz = Math.sqrt(Math.max(0.01, 1.0 - d2));
          const ndotl = Math.max(0.15, -0.48 * u - 0.52 * v + 0.7 * nz);
          const spec = Math.pow(Math.max(0, -0.35 * u - 0.4 * v + 0.84 * nz), 12.0) * 0.18;
          const tex = 0.9 + 0.1 * grain;
          const burial = smoothstep(0.15, 0.85, u * 0.35 + v * 0.75 + (grain - 0.5) * 0.25);

          const pr = Math.min(255, pb.base[0] * (0.72 + 0.32 * ndotl) * tex + 255 * spec);
          const pg = Math.min(255, pb.base[1] * (0.72 + 0.32 * ndotl) * tex + 252 * spec);
          const pbl = Math.min(255, pb.base[2] * (0.72 + 0.32 * ndotl) * tex + 245 * spec);

          const sandR = 214 + 16 * grain,
            sandG = 210 + 16 * grain,
            sandB = 202 + 14 * grain;
          r = pr * (1 - burial * 0.65) + sandR * (burial * 0.65);
          g = pg * (1 - burial * 0.65) + sandG * (burial * 0.65);
          b = pbl * (1 - burial * 0.65) + sandB * (burial * 0.65);
          a = Math.max(a, aa * (0.95 - burial * 0.18));
        }
      }

      const idx = (py * sz + px) * 4;
      data[idx] = Math.min(255, Math.max(0, Math.round(r)));
      data[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
      data[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
      data[idx + 3] = Math.min(255, Math.max(0, Math.round(a * 255)));
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

function createConchShellSprite() {
  const sz = 92;
  const cv = document.createElement("canvas");
  cv.width = sz;
  cv.height = sz;
  const ctx = cv.getContext("2d");
  const img = ctx.createImageData(sz, sz);
  const data = img.data;

  const cosA = Math.cos(-0.52),
    sinA = Math.sin(-0.52);
  for (let py = 0; py < sz; py++) {
    for (let px = 0; px < sz; px++) {
      const rx = (px - sz * 0.5) / (sz * 0.36);
      const ry = (py - sz * 0.5) / (sz * 0.36);
      const u = rx * cosA + ry * sinA;
      const v = -rx * sinA + ry * cosA;
      const grain = valNoise2D(px * 0.65, py * 0.65);

      let r = 0,
        g = 0,
        b = 0,
        a = 0;

      // 锥形螺旋小海螺轮廓：u 从螺尖 (-0.65) 到螺口 (+0.52)
      const halfW =
        u >= -0.65 && u <= 0.52
          ? u < 0.15
            ? 0.34 * Math.pow((u + 0.65) / 0.8, 0.78)
            : 0.34 * Math.cos(((u - 0.15) / 0.37) * 1.15)
          : 0;

      const shadowD = Math.hypot((u - 0.04) * 0.75, (v - 0.08) * 1.35);
      if (shadowD < 0.62) {
        a = Math.exp(-shadowD * shadowD * 9.5) * 0.25;
        r = 160;
        g = 153;
        b = 142;
      }

      if (halfW > 0.01 && Math.abs(v) <= halfW) {
        const aa = smoothstep(halfW, halfW - 0.035, Math.abs(v));
        const nv = v / halfW;
        const nz = Math.sqrt(Math.max(0.02, 1.0 - nv * nv));
        // 螺旋层纹与螺棱高光
        const whorl = Math.sin(u * 22.0 + nv * 2.4);
        const ridge = Math.pow(0.5 + 0.5 * whorl, 2.2);
        const shade = 0.55 + 0.45 * (-0.38 * nv + 0.72 * nz) + ridge * 0.16;

        let sr = 234 * shade + 16;
        let sg = 222 * shade + 12;
        let sb = 206 * shade + 10;

        const burial = smoothstep(0.05, 0.68, v / Math.max(0.1, halfW) + (grain - 0.5) * 0.25);
        const sandR = 212 + 18 * grain,
          sandG = 208 + 18 * grain,
          sandB = 200 + 16 * grain;
        r = sr * (1 - burial * 0.72) + sandR * (burial * 0.72);
        g = sg * (1 - burial * 0.72) + sandG * (burial * 0.72);
        b = sb * (1 - burial * 0.72) + sandB * (burial * 0.72);
        a = Math.max(a, aa * (0.96 - burial * 0.2));
      }

      const idx = (py * sz + px) * 4;
      data[idx] = Math.min(255, Math.max(0, Math.round(r)));
      data[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
      data[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
      data[idx + 3] = Math.min(255, Math.max(0, Math.round(a * 255)));
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

// 已移除画面正中右侧的小石子簇，仅保留右上扇贝壳与右下小海螺
const beachOrnaments = [
  { sprite: createScallopShellSprite(), yNorm: 0.335, prefXRatio: 0.9, baseSize: 38 },
  { sprite: createConchShellSprite(), yNorm: 0.952, prefXRatio: 0.9, baseSize: 38 },
];

// 离屏沙画缓存画布（当沙画处于静止展示期时直接单次 drawImage 复用，避免 iOS 端每帧重绘多重贝塞尔曲线）
const RELIC_MASK_SPRITE = (() => {
  const sz = 64;
  const half = sz / 2;
  const cv = document.createElement("canvas");
  cv.width = sz;
  cv.height = sz;
  const ctx = cv.getContext("2d");
  const g = ctx.createRadialGradient(half, half, half * 0.42, half, half, half);
  g.addColorStop(0, "rgba(0, 0, 0, 1)");
  g.addColorStop(0.75, "rgba(0, 0, 0, 0.85)");
  g.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(half, half, half, 0, Math.PI * 2);
  ctx.fill();
  return cv;
})();

// 预渲染白昼日光微光贴图（避免 renderBeachRelics 每帧调用 createRadialGradient）
const RELIC_SUN_GLOW_SPRITE = (() => {
  const sz = 64;
  const half = sz / 2;
  const cv = document.createElement("canvas");
  cv.width = sz;
  cv.height = sz;
  const ctx = cv.getContext("2d");
  const g = ctx.createRadialGradient(half, half, 0, half, half, half);
  g.addColorStop(0, "rgba(255, 253, 248, 0.22)");
  g.addColorStop(0.55, "rgba(235, 248, 255, 0.07)");
  g.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(half, half, half, 0, Math.PI * 2);
  ctx.fill();
  return cv;
})();

// 预烘焙参考图 (image_72241e.jpg "Relax") 风格的 3D 翻砂颗粒簇印章贴图与无缝颗粒纹理（启动时仅生成一次，绘制零计算负担）
function renderBeachRelics(time) {
  if (width <= 0 || height <= 0) return;
  fxCtx.save();

  // 先绘制沙滩边缘的自然小装饰物（扇贝壳、小石子、小海螺，不阻塞中央沙画区）
  fxCtx.globalCompositeOperation = "source-over";
  fxCtx.globalAlpha = state.isNightMode ? 0.38 : 0.92;
  for (let i = 0; i < beachOrnaments.length; i++) {
    const orn = beachOrnaments[i];
    const persp = getPerspectiveScale(orn.yNorm);
    const baseCoastX = sampleCoastRatio(orn.yNorm);
    const waveSpan = 0.315 * persp;
    const safeMinXRatio = Math.min(0.94, baseCoastX + 0.056 * persp + 0.34 * waveSpan + 0.06);
    const ox = Math.max(safeMinXRatio, orn.prefXRatio) * width;
    const oy = orn.yNorm * height;
    const osz = orn.baseSize * (0.55 + 0.45 * persp);
    fxCtx.drawImage(orn.sprite, ox - osz * 0.5, oy - osz * 0.5, osz, osz);
  }

  for (let i = 0; i < beachRelics.length; i++) {
    const item = beachRelics[i];
    const persp = getPerspectiveScale(item.yNorm);
    const baseCoastX = sampleCoastRatio(item.yNorm);
    const waveSpan = 0.315 * persp;

    const maxHighWaterRatio = baseCoastX + 0.056 * persp + 0.34 * waveSpan;
    const safeMinXRatio = Math.min(0.91, maxHighWaterRatio + 0.075);
    const finalXRatio = Math.max(safeMinXRatio, item.prefXRatio);

    const cx = finalXRatio * width;
    const cy = item.yNorm * height;
    const sz = item.baseSize * (0.52 + 0.48 * persp);

    const pulse = 0.84 + 0.16 * Math.sin(time * 1.45 + item.phase);

    fxCtx.globalCompositeOperation = "source-over";
    fxCtx.globalAlpha = pulse * 0.94;
    fxCtx.drawImage(item.sprite, cx - sz * 0.5, cy - sz * 0.5, sz, sz);

    // 使用预渲染微光贴图替代每帧 createRadialGradient
    fxCtx.globalCompositeOperation = "lighter";
    fxCtx.globalAlpha = pulse;
    const glowR = sz * 0.26;
    fxCtx.drawImage(RELIC_SUN_GLOW_SPRITE, cx - glowR, cy - sz * 0.04 - glowR, glowR * 2, glowR * 2);

    if (!item.hitEl) {
      item.hitEl = document.getElementById(item.hitId);
    }
    if (item.hitEl) {
      const hitSz = Math.max(44, sz * 0.82);
      if (
        item.lastCx === undefined ||
        Math.abs(cx - item.lastCx) > 0.25 ||
        Math.abs(cy - item.lastCy) > 0.25
      ) {
        item.lastCx = cx;
        item.lastCy = cy;
        item.hitEl.style.left = `${cx.toFixed(1)}px`;
        item.hitEl.style.top = `${cy.toFixed(1)}px`;
        item.hitEl.style.width = `${hitSz.toFixed(1)}px`;
        item.hitEl.style.height = `${hitSz.toFixed(1)}px`;
        state.sandCacheDirty = true;
      }
    }
  }

  fxCtx.restore();
}

export { beachRelics, RELIC_MASK_SPRITE, renderBeachRelics };
