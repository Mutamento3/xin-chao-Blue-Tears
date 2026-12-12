const frame = document.getElementById("phone-frame");
const glCanvas = document.getElementById("ocean-canvas");
const fxCanvas = document.getElementById("fx-canvas");
const fxCtx = fxCanvas.getContext("2d");
const uiContainer = document.getElementById("ui-container");

let width = 0;
let height = 0;
let dpr = Math.min(window.devicePixelRatio || 1, 1.75);

const LEFT_PADDING = 18;
// 0% 处海浪收短至左侧 0.135，100% 保持现状 0.78，使海岸线紧密跟随数值高低变化
const MIN_SEA_RATIO = 0.135;
const MAX_BAR_RATIO = 0.78;
const COAST_MARGIN = 12;

// 图2透视构图参数：顶部为固定远景海浪消失点（x ≈ 0.535 * width, y = 0），向底部近景自然展开
const VANISHING_X_RATIO = 0.535;

const rows = [];
function formatTimestamp(dateObj) {
  const pad = (n) => String(n).padStart(2, "0");
  const yyyy = dateObj.getFullYear();
  const mm = pad(dateObj.getMonth() + 1);
  const dd = pad(dateObj.getDate());
  const hh = pad(dateObj.getHours());
  const min = pad(dateObj.getMinutes());
  const sec = pad(dateObj.getSeconds());
  return `${yyyy}/${mm}/${dd} ${hh}:${min}:${sec}`;
}
function measureFrame() {
  const rect = frame.getBoundingClientRect();
  width = rect.width;
  height = rect.height;
  dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  return rect;
}
const state = {
  isAnyMetricDragging: false,
  coastDirty: true,
  isNightMode: false,
  sandDrawTexDirty: true,
  coastTexNeedsUpload: true,
  isSandKeepMode: false,
  sandClockMs: 0,
  activeSandStroke: null,
  sandCacheDirty: true,
  isWaveActive: true,
};
export {
  frame,
  uiContainer,
  width,
  MAX_BAR_RATIO,
  rows,
  formatTimestamp,
  state,
  height,
  LEFT_PADDING,
  MIN_SEA_RATIO,
  COAST_MARGIN,
  VANISHING_X_RATIO,
  glCanvas,
  dpr,
  fxCtx,
  fxCanvas,
  measureFrame,
};
