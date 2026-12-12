import {
  width,
  height,
  LEFT_PADDING,
  MIN_SEA_RATIO,
  MAX_BAR_RATIO,
  COAST_MARGIN,
  VANISHING_X_RATIO,
  rows,
  state,
} from "./state.js";
function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// 图2透视缩放因子：顶部远景消失点处(y=0)尺度小(0.18)，向底部近景(y=height)平滑放大至 1.15
function getPerspectiveScale(yNorm) {
  return 0.18 + 0.97 * Math.pow(Math.max(0, Math.min(1, yNorm)), 0.68);
}

// 顶部固定消失点保护包络：y=0 严格锁死在消失点，到第一行滑块处平滑释放
function getInfluenceEnvelope(yNorm) {
  return smoothstep(0.015, 0.2, yNorm);
}

function updateRowsPhysics() {
  // 0% 处终点收短至 0.115 * width（对应岸线约 0.135 * width，0的那一块海浪很短），100% 保持 0.78 * width 现状
  const minBarX = width * 0.115;
  const maxBarX = width * MAX_BAR_RATIO;

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!state.coastDirty && r.targetValue === r.currentValue) continue;
    const diff = r.targetValue - r.currentValue;
    if (Math.abs(diff) > 0.01) {
      r.currentValue += diff * 0.14;
      state.coastDirty = true;
    } else if (r.currentValue !== r.targetValue) {
      r.currentValue = r.targetValue;
      state.coastDirty = true;
    }

    const rawRatio = r.currentValue / 100;
    const sCurve = rawRatio * rawRatio * (3 - 2 * rawRatio);
    const curvedRatio = rawRatio * 0.62 + sCurve * 0.38;
    const yNorm = r.yCenter / Math.max(1, height);
    const perspBoost = 0.92 + 0.11 * yNorm;
    const barRightX = Math.min(width * 0.81, minBarX + curvedRatio * (maxBarX - minBarX) * perspBoost);
    r.barRightX = barRightX;

    const fillWidth = Math.max(6, barRightX - LEFT_PADDING);
    if (r.lastFillWidth === undefined || Math.abs(fillWidth - r.lastFillWidth) > 0.1) {
      r.lastFillWidth = fillWidth;
      r.fillEl.style.width = `${fillWidth.toFixed(1)}px`;
    }
  }
}

// 64点双尺度海岸线与法向余弦表：
// - coastLut (tightCoast): 紧密跟随每行数值高低（0% 极短 0.135，100% 保持 0.81）
// - swellLut (swellCoast): 供远海二三层海浪使用的自然折射平滑包络，避免深海波浪出现生硬尖角
// - normScaleLut: 32位浮点预计算的平滑法向余弦因子 1/sqrt(1 + slope^2)，彻底消除陡坡处浪锋被横向拉宽或UV变形
const COAST_SAMPLES = 64;
const coastLut = new Float32Array(COAST_SAMPLES);
const swellLut = new Float32Array(COAST_SAMPLES);
const normScaleLut = new Float32Array(COAST_SAMPLES);
const rawLut = new Float32Array(COAST_SAMPLES);

function updateSmoothCoastlineLut() {
  if (rows.length === 0 || height === 0) return;

  const anchors = [];
  const vanishX = width * VANISHING_X_RATIO;
  const firstRowTargetX = Math.max(width * MIN_SEA_RATIO, rows[0].barRightX + COAST_MARGIN);

  anchors.push({ y: 0, x: vanishX });
  anchors.push({ y: rows[0].yCenter * 0.45, x: vanishX * 0.6 + firstRowTargetX * 0.4 });

  for (let i = 0; i < rows.length; i++) {
    const minSafeX = width * MIN_SEA_RATIO;
    const targetX = Math.max(minSafeX, rows[i].barRightX + COAST_MARGIN);
    anchors.push({ y: rows[i].yCenter, x: targetX });
  }

  const lastRow = rows[rows.length - 1];
  anchors.push({ y: height, x: Math.min(width * 0.82, lastRow.barRightX + COAST_MARGIN + 12) });

  // 1) 紧凑高斯核（sigma = height * 0.030）：让海岸线灵敏跟随每一行 0% ~ 100% 的陡峭变化
  const sigmaTight = Math.max(19, height * 0.03);
  const twoSigmaTightSq = 2 * sigmaTight * sigmaTight;

  // 2) 远海涌浪折射高斯核（sigma = height * 0.072）：让第二、三层海浪在跟随大趋势的同时保持柔顺自然弧度
  const sigmaSwell = Math.max(46, height * 0.072);
  const twoSigmaSwellSq = 2 * sigmaSwell * sigmaSwell;

  for (let i = 0; i < COAST_SAMPLES; i++) {
    const yNorm = i / (COAST_SAMPLES - 1);
    const y = yNorm * height;

    let wSumT = 0,
      xSumT = 0;
    let wSumS = 0,
      xSumS = 0;
    for (let j = 0; j < anchors.length; j++) {
      const dy = y - anchors[j].y;
      const dySq = dy * dy;
      const wt = Math.exp(-dySq / twoSigmaTightSq);
      wSumT += wt;
      xSumT += anchors[j].x * wt;

      const ws = Math.exp(-dySq / twoSigmaSwellSq);
      wSumS += ws;
      xSumS += anchors[j].x * ws;
    }

    const defaultPerspectiveCoast = VANISHING_X_RATIO + 0.08 * Math.pow(yNorm, 0.7);
    const env = getInfluenceEnvelope(yNorm);

    const tightRaw = (wSumT > 0 ? xSumT / wSumT : vanishX) / width;
    const deltaT = tightRaw - defaultPerspectiveCoast;
    const tightClamped = Math.max(0.132, Math.min(0.815, defaultPerspectiveCoast + deltaT * 1.1));
    rawLut[i] = defaultPerspectiveCoast * (1.0 - env) + tightClamped * env;

    const swellRaw = (wSumS > 0 ? xSumS / wSumS : vanishX) / width;
    const swellClamped = Math.max(0.16, Math.min(0.8, swellRaw));
    swellLut[i] = defaultPerspectiveCoast * (1.0 - env) + swellClamped * env;
  }

  // 五点 C2 保形平滑滤波（消除折角，同时完整保留 0% 极短与 100% 极宽的高低落差）
  for (let i = 0; i < COAST_SAMPLES; i++) {
    const i0 = Math.max(0, i - 2);
    const i1 = Math.max(0, i - 1);
    const i3 = Math.min(COAST_SAMPLES - 1, i + 1);
    const i4 = Math.min(COAST_SAMPLES - 1, i + 2);
    coastLut[i] =
      rawLut[i0] * 0.08 + rawLut[i1] * 0.24 + rawLut[i] * 0.36 + rawLut[i3] * 0.24 + rawLut[i4] * 0.08;
  }

  // 预计算平滑法向余弦因子 normalScale = 1 / sqrt(1 + (dx/dy_screen)^2)
  const aspectRatio = width / Math.max(1, height);
  const tempNorm = new Float32Array(COAST_SAMPLES);
  for (let i = 0; i < COAST_SAMPLES; i++) {
    const iPrev = Math.max(0, i - 2);
    const iNext = Math.min(COAST_SAMPLES - 1, i + 2);
    const dyNorm = (iNext - iPrev) / (COAST_SAMPLES - 1);
    const dxNorm = coastLut[iNext] - coastLut[iPrev];
    const slopeScreen = (dxNorm / Math.max(0.005, dyNorm)) * aspectRatio;
    // 限制最小法向缩放为 0.42，既保证陡峭斜坡处浪锋不被横向拉宽，又不会在极端阶跃处断线
    tempNorm[i] = Math.max(0.42, 1.0 / Math.sqrt(1.0 + slopeScreen * slopeScreen * 0.78));
  }
  for (let i = 0; i < COAST_SAMPLES; i++) {
    const i1 = Math.max(0, i - 1);
    const i2 = Math.min(COAST_SAMPLES - 1, i + 1);
    normScaleLut[i] = tempNorm[i1] * 0.25 + tempNorm[i] * 0.5 + tempNorm[i2] * 0.25;
  }
}

function sampleCoastRatio(yNorm) {
  const c = Math.max(0, Math.min(1, yNorm));
  const pos = c * (COAST_SAMPLES - 1);
  const i0 = Math.floor(pos);
  const f = pos - i0;
  const i1 = Math.min(COAST_SAMPLES - 1, i0 + 1);
  return coastLut[i0] * (1 - f) + coastLut[i1] * f;
}

// ============================================================================
// 三层差异化递进速度与错位浪头动力学模型（JS 与 GLSL 完全对齐）
// - Layer 0 (主拍岸浪): 速度 0.142，推上岸际(0.0)亮起看清海岸线，随后大幅回退(-0.46)，在沙滩上暴露宽阔的退潮湿沙水痕与滞留闪烁蓝眼泪
// - Layer 1 (第二层交错浪): 递进速度较快(0.205)，在偏左中海(-0.44)错位亮起局部浪头，与第一、三层位置完全岔开
// - Layer 2 (第三层远海新浪): 生成边缘往左推至(-2.75)，递进速度舒缓(0.112)，形状明显的浪头凸起部位一出现即亮起最亮边缘线，峰值在(-1.05)处与第二层完全岔开
// ============================================================================
function getLayerPhase(layerIdx, yNorm, time) {
  const yPersp = Math.pow(Math.max(0, yNorm), 0.58) * 5.6;
  const perspLag = Math.pow(Math.max(0, yNorm), 0.62) * 0.34;
  if (layerIdx === 0) {
    const rhythm = time * 0.142 + Math.sin(time * 0.34) * 0.055;
    const lobeLag = Math.sin(yPersp * 2.5 + Math.sin(yNorm * 5.5 - time * 0.22) * 0.7) * 0.052;
    return (((rhythm - perspLag - lobeLag) % 1.0) + 1.0) % 1.0;
  } else if (layerIdx === 1) {
    const rhythm = time * 0.205 + Math.cos(time * 0.48 + 1.4) * 0.062 + 0.35;
    const lobeLag = Math.sin(yPersp * 3.2 + 2.4 + Math.cos(yNorm * 6.4 + time * 0.29) * 0.6) * 0.06;
    return (((rhythm - perspLag * 0.9 - lobeLag) % 1.0) + 1.0) % 1.0;
  } else {
    const rhythm = time * 0.112 + Math.sin(time * 0.26 + 3.1) * 0.048 + 0.68;
    const lobeLag = Math.sin(yPersp * 2.1 + 4.6 - Math.sin(yNorm * 4.9 - time * 0.18) * 0.7) * 0.068;
    return (((rhythm - perspLag * 1.08 - lobeLag) % 1.0) + 1.0) % 1.0;
  }
}

function getLayerWaveOffset(layerIdx, p) {
  if (layerIdx === 0) {
    if (p < 0.46) {
      // 主浪加速冲上岸滩最高漫滩线: -1.65 -> +0.16
      const t = p / 0.46;
      const ease = 1.0 - Math.pow(1.0 - t, 2.35);
      return -1.65 + ease * 1.81;
    } else {
      // 退潮阶段：从岸滩最高点 +0.16 缓缓褪去至 -0.52，在 [+0.26, -0.52] 宽阔沙滩带上留下真实退潮水痕与闪烁微粒！
      const t = (p - 0.46) / 0.54;
      const recede = smoothstep(0.0, 0.9, t);
      return 0.16 - recede * 0.68;
    }
  } else if (layerIdx === 1) {
    if (p < 0.62) {
      // 第二层浪（速度最快 0.205）：从左侧 -2.15 推进至 -0.52（最亮边缘峰值处，与主浪 +0.16 及第三层 -1.35 完全岔开）
      const t = p / 0.62;
      const ease = 1.0 - Math.pow(1.0 - t, 1.75);
      return -2.15 + ease * 1.63;
    } else {
      // 越过峰值后向前浪回退区融合 (-0.52 -> -0.28)
      const t = (p - 0.62) / 0.38;
      return -0.52 + smoothstep(0.0, 1.0, t) * 0.24;
    }
  } else {
    // 第三层远海新浪（速度最慢 0.112）：出现边缘大幅往左推至 -3.15 -> 推进至 -1.08（最亮边缘在 -2.45 ~ -1.25 远海区，与第二层完全岔开）
    return -3.15 + Math.pow(p, 0.85) * 2.07;
  }
}

export {
  COAST_SAMPLES,
  coastLut,
  swellLut,
  normScaleLut,
  smoothstep,
  getPerspectiveScale,
  sampleCoastRatio,
  getLayerPhase,
  getLayerWaveOffset,
  updateRowsPhysics,
  updateSmoothCoastlineLut,
};
