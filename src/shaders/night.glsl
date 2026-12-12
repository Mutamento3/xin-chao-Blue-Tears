precision highp float;
  varying vec2 v_uv;
  uniform float u_time;
  uniform vec2 u_res;
  uniform sampler2D u_coastTex;
  uniform sampler2D u_sandDrawTex;
  uniform float u_hasSandDraw;
  uniform vec3 u_gradColA;
  uniform vec3 u_gradColB;
  uniform float u_gradBlend;
  uniform float u_satScale;
  uniform float u_lightScale;
  uniform float u_hueShift;

  vec3 applyHueRotation(vec3 color, float angle) {
    const vec3 k = vec3(0.57735, 0.57735, 0.57735);
    float cosAngle = cos(angle);
    return color * cosAngle + cross(k, color) * sin(angle) + k * dot(k, color) * (1.0 - cosAngle);
  }

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  float hash21(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float noise2D(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    const mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    float v = 0.5000 * noise2D(p);
    p = rot * p * 2.05 + vec2(17.1, 9.7);
    v += 0.2500 * noise2D(p);
    p = rot * p * 2.05 + vec2(17.1, 9.7);
    v += 0.1250 * noise2D(p);
    return v;
  }

  float circularSparkleLayer(vec2 uvCoord, float densityThreshold, float timeSpeed, float sharpness) {
    vec2 cell = floor(uvCoord);
    vec2 local = fract(uvCoord) - 0.5;
    vec2 rnd = hash22(cell);
    float activeMask = smoothstep(densityThreshold, densityThreshold + 0.012, rnd.x);
    if (activeMask <= 0.001) return 0.0;
    vec2 centerOffset = (rnd - 0.5) * 0.54;
    vec2 delta = local - centerOffset;
    float distSq = dot(delta, delta);
    float core = exp(-distSq * sharpness);
    float halo = exp(-distSq * (sharpness * 0.22)) * 0.36;
    float twinkle = 0.38 + 0.62 * sin(u_time * timeSpeed + rnd.y * 62.8318);
    return (core + halo) * activeMask * twinkle;
  }

  vec4 sampleCoastData(float yNorm) {
    return texture2D(u_coastTex, vec2(clamp(yNorm, 0.0, 1.0), 0.5));
  }

  void main() {
    vec2 uv = v_uv;
    float persp = 0.18 + 0.97 * pow(uv.y, 0.68);
    float invPersp = 1.0 / max(0.18, persp);
    vec4 cData = sampleCoastData(uv.y);
    float baseCoastX = cData.r + cData.g / 255.0;
    float swellCoastX = cData.b;
    float normalScale = max(0.42, cData.a);

    float refPerspCoastX = 0.535 + 0.08 * pow(uv.y, 0.7);
    float uvAnchorX = mix(refPerspCoastX, swellCoastX, 0.12);
    float yPersp = pow(uv.y, 0.58) * 5.6;
    vec2 waterUV = vec2((uv.x - uvAnchorX) * invPersp * 2.85, yPersp);

    vec2 warp1 = vec2(
      fbm(waterUV * 1.55 + vec2(-u_time * 0.17, u_time * 0.09)),
      fbm(waterUV * 1.55 + vec2(5.3, -u_time * 0.13))
    );
    float cloudFbm = fbm(waterUV * 2.40 + warp1 * 1.65 - vec2(u_time * 0.22, 0.0));
    float fineFbm = fbm(waterUV * 9.60 + warp1 * 2.80 - vec2(u_time * 0.36, u_time * 0.16));

    vec2 streakUV = vec2(waterUV.x * 1.50 - u_time * 0.30, waterUV.y * 13.5 + warp1.y * 3.2);
    float streakFbm = 0.60 * noise2D(streakUV) + 0.40 * noise2D(streakUV * 2.35 + vec2(7.3, 3.1));

    float scallop1 = 1.0 - abs(sin(yPersp * 2.50 + warp1.x * 1.85));
    float scallop2 = 1.0 - abs(sin(yPersp * 6.20 - warp1.y * 2.30 + 1.2));
    float scallop3 = 1.0 - abs(sin(yPersp * 14.5 + fineFbm * 3.4));
    float scallopAmp = (0.55 + 0.45 * normalScale) * persp;
    float scallopShape = (scallop1 * 0.52 + scallop2 * 0.32 + scallop3 * 0.16 - 0.52) * 0.052 * scallopAmp;
    float microFoamJagged = ((cloudFbm - 0.5) * 0.028 + (fineFbm - 0.5) * 0.022) * scallopAmp;

    float shoreX = baseCoastX + scallopShape + microFoamJagged;
    float shoreXLayer1 = mix(baseCoastX, swellCoastX, 0.38) + (scallopShape + microFoamJagged) * 0.85;
    float shoreXLayer2 = mix(baseCoastX, swellCoastX, 0.62) + (scallopShape + microFoamJagged) * 0.70;

    float waveSpan = 0.315 * persp;
    float relX = (uv.x - shoreX) / max(0.02, waveSpan);

    vec3 beachColor = vec3(0.008, 0.020, 0.048) * (1.0 - 0.45 * clamp(relX, 0.0, 1.0));
    vec3 deepSeaColor = vec3(0.010, 0.044, 0.110);
    float seaMask = smoothstep(0.08, -0.50, relX);
    float waterPockets = smoothstep(0.30, 0.70, cloudFbm) * smoothstep(0.26, 0.74, fineFbm * 0.55 + streakFbm * 0.45);
    vec3 seaNebulaColor = mix(vec3(0.010, 0.10, 0.26), vec3(0.026, 0.40, 0.80), waterPockets)
                        * seaMask * (0.48 + 0.52 * sin(waterUV.x * 2.0 + u_time * 0.5 + cloudFbm * 3.4));
    vec3 col = mix(beachColor, deepSeaColor + seaNebulaColor, smoothstep(0.05, -0.12, relX));

    float perspLag = pow(uv.y, 0.62) * 0.34;
    float rhythm0 = u_time * 0.142 + sin(u_time * 0.34) * 0.055;
    float lobeLag0 = sin(yPersp * 2.5 + sin(uv.y * 5.5 - u_time * 0.22) * 0.7) * 0.052;
    float p0 = fract(rhythm0 - perspLag - lobeLag0);
    float tongueArchA = 1.0 - abs(sin(yPersp * 2.65 + warp1.y * 1.8));
    float tongueArchB = 1.0 - abs(sin(yPersp * 5.80 - warp1.x * 2.1 + 0.9));
    float waveHead0 = (tongueArchA * 0.65 + tongueArchB * 0.35 - 0.42) * 0.14;

    float wPos0, wBright0, wSharp0, wetSandTraceIntensity = 0.0;
    if (p0 < 0.46) {
      float t = p0 / 0.46;
      wPos0 = -1.65 + (1.0 - pow(1.0 - t, 2.35)) * 1.81;
      wBright0 = 0.25 + 0.75 * smoothstep(0.18, 0.43, p0);
      wSharp0  = mix(0.30, 0.96, smoothstep(0.24, 0.44, p0));
      wetSandTraceIntensity = (1.0 - smoothstep(0.0, 0.40, p0)) * 0.62;
    } else {
      float t = (p0 - 0.46) / 0.54;
      wPos0 = 0.16 - smoothstep(0.0, 0.90, t) * 0.68;
      wBright0 = pow(1.0 - t, 1.50) * 0.90;
      wSharp0  = mix(0.90, 0.06, smoothstep(0.0, 0.50, t));
      wetSandTraceIntensity = sin(clamp(t * 1.08, 0.0, 1.0) * 3.1415926) * 1.0 + (1.0 - t) * 0.52;
    }

    float localPos0 = wPos0 + waveHead0;
    float d0 = relX - localPos0;
    float highWaterReach = 0.16 + waveHead0 + (scallop2 - 0.45) * 0.08;
    float exposedSwashZone = smoothstep(-0.02, 0.025, d0) * smoothstep(highWaterReach + 0.06, highWaterReach - 0.02, relX);
    float persistentSwash = smoothstep(-0.48, -0.15, relX) * smoothstep(highWaterReach + 0.04, highWaterReach - 0.03, relX) * smoothstep(-0.03, 0.02, d0);
    float wetSandMask = max(exposedSwashZone * wetSandTraceIntensity, persistentSwash * 0.68);

    if (wetSandMask > 0.002) {
      float wetPebble = smoothstep(0.24, 0.76, fineFbm * 0.65 + cloudFbm * 0.35);
      col = mix(col, mix(vec3(0.003, 0.014, 0.038), vec3(0.024, 0.19, 0.44), wetPebble), clamp(wetSandMask * 0.88, 0.0, 0.92));
      float foamWeb1 = exp(-abs(fineFbm - 0.48) * 26.0) * smoothstep(0.26, 0.78, streakFbm);
      float foamWeb2 = exp(-abs(cloudFbm - 0.52) * 22.0) * smoothstep(0.32, 0.76, fineFbm);
      float drainageStreaks = smoothstep(0.48, 0.84, streakFbm) * smoothstep(0.30, 0.74, fineFbm);
      float swashGrad = 0.45 + 0.55 * exp(-max(0.0, d0) * 2.2);
      col += vec3(0.045, 0.52, 0.96) * (foamWeb1 * 0.85 + foamWeb2 * 0.55 + drainageStreaks * 0.68) * wetSandMask * swashGrad;

      float dRimOuter = (relX - highWaterReach) * normalScale;
      float dRimMid   = (relX - (highWaterReach - 0.13 - (scallop1 - 0.5) * 0.08)) * normalScale;
      float dRimInner = (relX - (highWaterReach - 0.27 + (scallop2 - 0.5) * 0.09)) * normalScale;
      float rimOuter  = exp(-pow(dRimOuter / 0.016, 2.0)) * smoothstep(0.22, 0.70, fineFbm * 0.65 + streakFbm * 0.35) * 0.95;
      float rimMid    = exp(-pow(dRimMid   / 0.018, 2.0)) * smoothstep(0.28, 0.74, fineFbm) * 0.72;
      float rimInner  = exp(-pow(dRimInner / 0.020, 2.0)) * smoothstep(0.32, 0.76, streakFbm) * 0.55;
      col += vec3(0.26, 0.80, 1.00) * (rimOuter + rimMid + rimInner) * wetSandMask;

      float sSpark1 = circularSparkleLayer(gl_FragCoord.xy * 0.16 + vec2(0.0, yPersp * 3.0), 0.70, 4.2, 36.0);
      float sSpark2 = circularSparkleLayer(gl_FragCoord.xy * 0.26 + vec2(41.3, 17.9 + yPersp * 5.0), 0.75, 6.2, 44.0);
      col += mix(vec3(0.20, 0.80, 1.00), vec3(0.90, 0.99, 1.00), sSpark2) * (sSpark1 * 1.25 + sSpark2 * 1.05) * wetSandMask * (0.42 + 0.58 * wetPebble);
    }

    float rhythm1 = u_time * 0.205 + cos(u_time * 0.48 + 1.4) * 0.062 + 0.35;
    float lobeLag1 = sin(yPersp * 3.2 + 2.4 + cos(uv.y * 6.4 + u_time * 0.29) * 0.6) * 0.060;
    float p1 = fract(rhythm1 - perspLag * 0.90 - lobeLag1);
    float headWave1 = sin(yPersp * 2.75 + 2.05 + warp1.x * 2.1) * 0.64 + cos(yPersp * 5.2 - 1.2 + warp1.y * 1.7) * 0.36;
    float prominentHead1 = smoothstep(0.16, 0.58, headWave1);
    float waveHeadOffset1 = headWave1 * 0.15;

    float wPos1, wBright1, wSharp1;
    if (p1 < 0.62) {
      float t = p1 / 0.62;
      wPos1 = -2.15 + (1.0 - pow(1.0 - t, 1.75)) * 1.63;
      float emergeEnv = smoothstep(0.01, 0.09, p1);
      float midPeak = exp(-pow((p1 - 0.52) / 0.20, 2.0));
      wBright1 = emergeEnv * mix(midPeak * 0.22, 1.00, prominentHead1);
      wSharp1  = mix(0.18 + 0.28 * midPeak, 0.96, prominentHead1 * emergeEnv);
    } else {
      float t = (p1 - 0.62) / 0.38;
      wPos1 = -0.52 + smoothstep(0.0, 1.0, t) * 0.24;
      wBright1 = (0.25 + 0.72 * prominentHead1) * pow(1.0 - t, 1.65);
      wSharp1  = mix(0.85 * prominentHead1, 0.10, smoothstep(0.0, 0.68, t));
    }

    float rhythm2 = u_time * 0.112 + sin(u_time * 0.26 + 3.1) * 0.048 + 0.68;
    float lobeLag2 = sin(yPersp * 2.1 + 4.6 - sin(uv.y * 4.9 - u_time * 0.18) * 0.7) * 0.068;
    float p2 = fract(rhythm2 - perspLag * 1.08 - lobeLag2);
    float headWave2 = sin(yPersp * 2.15 + 4.75 - warp1.y * 2.0) * 0.65 + sin(yPersp * 4.6 + 2.8 + warp1.x * 1.6) * 0.35;
    float prominentHead2 = smoothstep(0.14, 0.54, headWave2);
    float waveHeadOffset2 = headWave2 * 0.17;

    float wPos2 = -3.15 + pow(p2, 0.85) * 2.07;
    float env2 = smoothstep(0.008, 0.07, p2) * smoothstep(0.98, 0.60, p2);
    float outerPeak2 = exp(-pow((p2 - 0.38) / 0.24, 2.0));
    float wBright2 = env2 * mix(outerPeak2 * 0.20, 1.00, prominentHead2);
    float wSharp2  = mix(0.16 + 0.25 * outerPeak2, 0.96, prominentHead2 * env2);

    float totalCrestCore = 0.0, totalCrestGlow = 0.0, totalFoamLace = 0.0, totalWaveSparkMask = 0.0;
    for (int i = 0; i < 3; i++) {
      float localPos = (i == 0) ? localPos0 : ((i == 1) ? (wPos1 + waveHeadOffset1) : (wPos2 + waveHeadOffset2));
      float wBright  = (i == 0) ? wBright0  : ((i == 1) ? wBright1  : wBright2);
      float wSharp   = (i == 0) ? wSharp0   : ((i == 1) ? wSharp1   : wSharp2);
      float headProm = (i == 0) ? smoothstep(0.25, 0.48, p0) : ((i == 1) ? prominentHead1 : prominentHead2);

      float layerShoreX = (i == 0) ? shoreX : ((i == 1) ? shoreXLayer1 : shoreXLayer2);
      float layerRelX = (uv.x - layerShoreX) / max(0.02, waveSpan);
      float layerNormScale = (i == 0) ? normalScale : mix(normalScale, 1.0, (i == 1) ? 0.35 : 0.60);

      float crinkle = (fineFbm - 0.5) * 0.055 + (streakFbm - 0.5) * 0.034 + sin(yPersp * 18.0 + fineFbm * 5.0) * 0.011;
      float d = (layerRelX - (localPos + crinkle)) * layerNormScale;

      float foamClumps = smoothstep(0.30, 0.66, fineFbm * 0.55 + streakFbm * 0.45);
      float edgeBreakup = mix(foamClumps * 0.55, 1.0, clamp(wSharp * 0.65 + headProm * 0.42, 0.0, 1.0)) * (0.52 + 0.48 * foamClumps);

      float frontW = mix(0.028, 0.009, wSharp);
      float backW  = mix(0.095, 0.038, wSharp);
      float asymD  = (d >= 0.0) ? (d / frontW) : (-d / backW);
      float crestCore = exp(-asymD * asymD) * wBright * edgeBreakup * (0.35 + 0.65 * wSharp);
      crestCore += exp(-pow((d + 0.035 + fineFbm * 0.038) / 0.016, 2.0)) * wBright * foamClumps * 0.58;
      crestCore += exp(-pow((d + 0.078 + streakFbm * 0.045) / 0.022, 2.0)) * wBright * smoothstep(0.42, 0.75, streakFbm) * 0.38;

      float glowW = (d >= 0.0) ? 0.052 : mix(0.26, 0.15, wSharp);
      float crestGlow = exp(-pow(d / glowW, 2.0)) * wBright * (0.48 + 0.52 * cloudFbm) * (0.55 + 0.45 * headProm);

      float trailLen = (i == 0) ? 0.62 : ((i == 1) ? 0.52 : 0.58);
      float trailEnv = smoothstep(0.015, -0.025, d) * exp(d / trailLen);
      float cellularWeb = smoothstep(0.30, 0.72, cloudFbm * 0.45 + fineFbm * 0.55) * (0.35 + 0.85 * streakFbm);
      float darkWaterVoids = smoothstep(0.24, 0.52, fineFbm);
      float foamBody = trailEnv * cellularWeb * darkWaterVoids * (0.35 + 0.65 * wBright) * 0.95;

      float sparkTailEnv = smoothstep(0.012, -0.015, d) * exp(d / 0.15);
      totalWaveSparkMask += (exp(-pow(d / 0.052, 2.0)) * 1.18 + sparkTailEnv * 0.34) * (0.35 + 0.65 * wBright);

      totalCrestCore += crestCore;
      totalCrestGlow += crestGlow;
      totalFoamLace  += foamBody;
    }

    float totalMicroSparks = 0.0;
    if (totalWaveSparkMask > 0.025) {
      vec2 waveDrift = vec2(-u_time * 2.6, yPersp * 2.5);
      float wSpark1 = circularSparkleLayer(gl_FragCoord.xy * 0.14 + waveDrift, 0.78, 4.8, 34.0);
      float wSpark2 = circularSparkleLayer(gl_FragCoord.xy * 0.23 + waveDrift * 1.35 + vec2(23.1, 47.7), 0.83, 6.4, 42.0);
      totalMicroSparks = (wSpark1 * 1.02 + wSpark2 * 0.82) * min(totalWaveSparkMask, 1.35) * (0.42 + 0.58 * fineFbm);
    }

    vec3 foamLaceCol = mix(vec3(0.008, 0.24, 0.62), vec3(0.032, 0.62, 0.98), clamp(fineFbm * 0.75 + streakFbm * 0.45, 0.0, 1.0));
    col += foamLaceCol * clamp(totalFoamLace, 0.0, 1.45);
    col += vec3(0.015, 0.66, 1.00) * clamp(totalCrestGlow, 0.0, 1.45) * 0.74;
    col += vec3(0.85, 0.98, 1.00) * clamp(totalCrestCore, 0.0, 1.35) * 0.96;
    col += vec3(0.70, 0.96, 1.00) * clamp(totalMicroSparks, 0.0, 1.35);
    col = 1.0 - exp(-col * 1.22);

    if (u_gradBlend > 0.001) {
      float xNormInWave = clamp(uv.x / max(0.24, shoreX + 0.08), 0.0, 1.0);
      float gradT = clamp((uv.y + xNormInWave) * 0.5, 0.0, 1.0);
      vec3 gradTint = mix(u_gradColA, u_gradColB, gradT);
      float recLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float oceanEnergy = mix(recLuma, max(col.g, col.b * 0.94), 0.72);
      float whiteSpec = pow(clamp(recLuma * 1.08, 0.0, 1.0), 1.55);
      vec3 tintedWave = mix(gradTint * (oceanEnergy * 1.48), vec3(1.0), whiteSpec * 0.68);
      col = mix(col, tintedWave, u_gradBlend);
    }
    if (abs(u_hueShift) > 0.001) col = applyHueRotation(col, u_hueShift);
    if (abs(u_satScale - 1.0) > 0.001 || abs(u_lightScale - 1.0) > 0.001) {
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = max(vec3(0.0), mix(vec3(luma), col, u_satScale));
      col = clamp(col * u_lightScale, 0.0, 1.0);
    }
    // 沙画位于沙滩底层，被海浪、拍岸浪花及退潮湿沙水痕自然覆盖（海浪层级高于沙画）；
    // 夜间触发情绪变色时，严格锁定常规夜间沙画原有的 3 层明暗峰值 (sPeak) 与中心高光锐度 (sWhiteness)，
    // 仅将色相/饱和度映射至对角渐变色板 (u_gradColA -> u_gradColB)，确保粗细、光效尺寸与三层结构 100% 一致
    if (u_hasSandDraw > 0.5) {
      vec4 sd = texture2D(u_sandDrawTex, uv);
      if (sd.a > 0.002) {
        float waveCoverMask = clamp(max(smoothstep(0.06, -0.05, relX), max(wetSandMask * 0.94, totalCrestCore + totalCrestGlow * 0.85 + totalFoamLace)), 0.0, 1.0);
        vec3 sandCol = sd.rgb;
        if (u_gradBlend > 0.001) {
          float xNormInBeach = clamp((uv.x - shoreX) / max(0.18, 0.94 - shoreX), 0.0, 1.0);
          float sandGradT = clamp(uv.y * 0.58 + xNormInBeach * 0.42, 0.0, 1.0);
          vec3 themeHue = mix(u_gradColA, u_gradColB, sandGradT);
          if (abs(u_hueShift) > 0.001) themeHue = applyHueRotation(themeHue, u_hueShift);
          float thLuma = dot(themeHue, vec3(0.2126, 0.7152, 0.0722));
          themeHue = max(vec3(0.01), mix(vec3(thLuma), themeHue, u_satScale));
          // 归一化主题色相包络（不乘 u_lightScale 1.90，避免将外圈暗部底晕拉亮糊成粗管）
          vec3 unitThemeCol = themeHue / max(0.05, max(themeHue.r, max(themeHue.g, themeHue.b)));

          // 提取常规夜间沙画原本的径向三层明暗高度 (sPeak) 与内芯霜白比例 (sWhiteness)
          float sPeak = max(sandCol.r, max(sandCol.g, sandCol.b));
          float sWhiteness = clamp((sandCol.r / max(0.001, sPeak) - 0.12) / 0.66, 0.0, 1.0);
          vec3 tintedSand = mix(unitThemeCol, vec3(0.92, 0.96, 1.00), pow(sWhiteness, 1.45) * 0.66) * sPeak;
          sandCol = mix(sandCol, tintedSand, u_gradBlend);
        }
        col = mix(col, sandCol, sd.a * (1.0 - waveCoverMask));
      }
    }
    gl_FragColor = vec4(col, 1.0);
  }
