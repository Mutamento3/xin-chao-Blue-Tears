import { rows } from "./state.js";
// 6种情绪数值 (>70%) 触发的浪潮配色与对角渐变色卡（严格对应6张参考图参数与优先级）
// 触发优先级：情欲 ＞ 偏爱 ＞ 想她/牵挂 ＞ 野心/好奇 ＞ 愤怒 ＞ 难过/反思
// ============================================================================
const EMOTION_THEMES = {
  default: {
    key: "default",
    colA: [0.0, 0.784, 1.0],
    colB: [0.102, 0.776, 1.0],
    gradBlend: 0.0,
    sat: 1.0,
    light: 1.0,
    hueDeg: 0.0,
  },
  lust: {
    // 1. 情欲 (>70%)：#A647FF -> #1AC6FF, Sat 59%, Light 190%, Hue 0°
    key: "lust",
    colA: [166 / 255, 71 / 255, 255 / 255],
    colB: [26 / 255, 198 / 255, 255 / 255],
    gradBlend: 1.0,
    sat: 0.59,
    light: 1.9,
    hueDeg: 0.0,
  },
  favor: {
    // 2. 偏爱 (>70%)：#00C8FF -> #A84CFF, Sat 42%, Light 180%, Hue +6°
    key: "favor",
    colA: [0 / 255, 200 / 255, 255 / 255],
    colB: [168 / 255, 76 / 255, 255 / 255],
    gradBlend: 1.0,
    sat: 0.42,
    light: 1.8,
    hueDeg: 6.0,
  },
  miss: {
    // 3. 想她/牵挂 (>70%)：#FF61C4 -> #0ADCFF, Sat 59%, Light 190%, Hue 0°
    key: "miss",
    colA: [255 / 255, 97 / 255, 196 / 255],
    colB: [10 / 255, 220 / 255, 255 / 255],
    gradBlend: 1.0,
    sat: 0.59,
    light: 1.9,
    hueDeg: 0.0,
  },
  ambition: {
    // 4. 野心/好奇 (>70%)：#FF8800 -> #1AC6FF, Sat 59%, Light 190%, Hue 0°
    key: "ambition",
    colA: [255 / 255, 136 / 255, 0 / 255],
    colB: [26 / 255, 198 / 255, 255 / 255],
    gradBlend: 1.0,
    sat: 0.59,
    light: 1.9,
    hueDeg: 0.0,
  },
  anger: {
    // 5. 愤怒 (>70%)：#FF3D4D -> #1AC6FF, Sat 59%, Light 190%, Hue 0°
    key: "anger",
    colA: [255 / 255, 61 / 255, 77 / 255],
    colB: [26 / 255, 198 / 255, 255 / 255],
    gradBlend: 1.0,
    sat: 0.59,
    light: 1.9,
    hueDeg: 0.0,
  },
  sad: {
    // 6. 难过/反思 (>70%)：#3D3EFF -> #1AC6FF, Sat 59%, Light 190%, Hue 0°
    key: "sad",
    colA: [61 / 255, 62 / 255, 255 / 255],
    colB: [26 / 255, 198 / 255, 255 / 255],
    gradBlend: 1.0,
    sat: 0.59,
    light: 1.9,
    hueDeg: 0.0,
  },
};

const activeThemeState = {
  currentKey: "",
  colA: [255 / 255, 97 / 255, 196 / 255],
  colB: [10 / 255, 220 / 255, 255 / 255],
  gradBlend: 1.0,
  sat: 0.59,
  light: 1.9,
  hueDeg: 0.0,
};

function getRowValByName(name) {
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].name === name) return rows[i].targetValue;
  }
  return 0;
}

// 按优先级判定当前应生效的色卡：情欲 ＞ 偏爱 ＞ 想她/牵挂 ＞ 野心/好奇 ＞ 愤怒 ＞ 难过/反思
function evaluatePriorityTheme() {
  if (getRowValByName("情欲") > 70) return EMOTION_THEMES.lust;
  if (getRowValByName("偏爱") > 70) return EMOTION_THEMES.favor;
  if (getRowValByName("想她") > 70 || getRowValByName("牵挂") > 70) return EMOTION_THEMES.miss;
  if (getRowValByName("野心") > 70 || getRowValByName("好奇") > 70) return EMOTION_THEMES.ambition;
  if (getRowValByName("愤怒") > 70) return EMOTION_THEMES.anger;
  if (getRowValByName("难过") > 70 || getRowValByName("反思") > 70) return EMOTION_THEMES.sad;
  return EMOTION_THEMES.default;
}

function applyColorTransformRGB(rNorm, gNorm, bNorm, sat, light, hueDeg) {
  let r = rNorm,
    g = gNorm,
    b = bNorm;
  if (Math.abs(hueDeg) > 0.01) {
    const rad = (hueDeg * Math.PI) / 180.0;
    const cosA = Math.cos(rad),
      sinA = Math.sin(rad);
    const k = 0.57735;
    const dotK = k * (r + g + b) * (1 - cosA);
    const nr = r * cosA + k * (g - b) * sinA + dotK;
    const ng = g * cosA + k * (b - r) * sinA + dotK;
    const nb = b * cosA + k * (r - g) * sinA + dotK;
    r = nr;
    g = ng;
    b = nb;
  }
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  r = Math.max(0, luma + (r - luma) * sat) * light;
  g = Math.max(0, luma + (g - luma) * sat) * light;
  b = Math.max(0, luma + (b - luma) * sat) * light;
  return [
    Math.min(255, Math.round(r * 255)),
    Math.min(255, Math.round(g * 255)),
    Math.min(255, Math.round(b * 255)),
  ];
}

// 仅在触发的主题发生变化时更新16条进度条的渐变色彩（白昼版：柔和粉彩流光，兼顾浅海背景下的清晰可读性）
function syncRowsThemeStyle(theme) {
  if (activeThemeState.currentKey === theme.key) return;
  activeThemeState.currentKey = theme.key;

  if (theme.key === "default") {
    rows.forEach((r) => {
      r.fillEl.style.background = "";
      r.fillEl.style.boxShadow = "";
      r.valEl.style.color = "";
    });
    return;
  }

  const [cA, cB] = [theme.colA, theme.colB];
  const n = Math.max(1, rows.length - 1);
  rows.forEach((r, idx) => {
    const t = idx / n;
    const eT = 0.3 + t * 0.7;
    const eR = cA[0] * (1 - eT) + cB[0] * eT;
    const eG = cA[1] * (1 - eT) + cB[1] * eT;
    const eB = cA[2] * (1 - eT) + cB[2] * eT;

    const [r2, g2, b2] = applyColorTransformRGB(
      Math.min(1, eR * 0.55 + 0.45),
      Math.min(1, eG * 0.55 + 0.45),
      Math.min(1, eB * 0.55 + 0.45),
      theme.sat,
      1.15,
      theme.hueDeg,
    );

    r.fillEl.style.background = `linear-gradient(90deg, rgba(255, 255, 255, 0.14) 0%, rgba(${r2}, ${g2}, ${b2}, 0.78) 68%, rgba(255, 255, 255, 0.98) 100%)`;
    r.fillEl.style.boxShadow = `0 1px 5px rgba(24, 62, 88, 0.26), 0 0 8px rgba(255, 255, 255, 0.65)`;
    r.valEl.style.color = `rgba(255, 255, 255, 0.96)`;
  });
}

function stepThemeInterpolation() {
  const target = evaluatePriorityTheme();
  syncRowsThemeStyle(target);

  const rate = 0.1;
  for (let c = 0; c < 3; c++) {
    activeThemeState.colA[c] += (target.colA[c] - activeThemeState.colA[c]) * rate;
    activeThemeState.colB[c] += (target.colB[c] - activeThemeState.colB[c]) * rate;
  }
  activeThemeState.gradBlend += (target.gradBlend - activeThemeState.gradBlend) * rate;
  activeThemeState.sat += (target.sat - activeThemeState.sat) * rate;
  activeThemeState.light += (target.light - activeThemeState.light) * rate;
  activeThemeState.hueDeg += (target.hueDeg - activeThemeState.hueDeg) * rate;
}

export { activeThemeState, evaluatePriorityTheme, syncRowsThemeStyle, stepThemeInterpolation };
