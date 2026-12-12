import { initTopBarControls } from "./controls.js";
import {
  sandStrokes,
  sandCacheCanvas,
  sandCacheCtx,
  initSandDrawingEvents,
  renderSandDrawings,
} from "./sand.js";
import { renderBeachRelics } from "./relics.js";
import { initParticles, renderParticles } from "./particles.js";
import { initWebGL, resizeOcean, drawOcean } from "./ocean.js";
import { stepThemeInterpolation } from "./theme.js";
import { updateRowsPhysics, updateSmoothCoastlineLut } from "./coast.js";
import { initDOM } from "./metrics.js";
import { fxCanvas, fxCtx, width, height, dpr, rows, measureFrame, state } from "./state.js";
function resize() {
  const frameRect = measureFrame();
  resizeOcean();
  fxCanvas.width = Math.round(width * dpr);
  fxCanvas.height = Math.round(height * dpr);
  fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  sandCacheCanvas.width = Math.round(width * dpr);
  sandCacheCanvas.height = Math.round(height * dpr);
  sandCacheCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  state.sandCacheDirty = true;

  rows.forEach((r) => {
    const rRect = r.el.getBoundingClientRect();
    r.yCenter = rRect.top - frameRect.top + rRect.height * 0.62;
  });
  state.coastDirty = true;
}

let lastFrameTime = performance.now();
let accumWaveTime = 0;

function render(now) {
  if (document.hidden) {
    lastFrameTime = now;
    requestAnimationFrame(render);
    return;
  }

  const dt = Math.min(0.05, Math.max(0, (now - lastFrameTime) * 0.001));
  lastFrameTime = now;
  state.sandClockMs += dt * 1000.0;
  accumWaveTime += dt * (state.isWaveActive ? 1.0 : 0.18);
  const time = accumWaveTime;

  updateRowsPhysics();
  if (state.coastDirty) {
    updateSmoothCoastlineLut();
    state.coastTexNeedsUpload = true;
    state.sandCacheDirty = true;
    state.coastDirty = false;
  }
  stepThemeInterpolation();

  if (sandStrokes.length > 0) {
    renderSandDrawings();
  }

  drawOcean(time);
  renderParticles(time);
  renderBeachRelics(time);
  requestAnimationFrame(render);
}
initDOM();
if (!initWebGL()) {
  console.warn("无法初始化 WebGL，海面不可用。请检查浏览器硬件加速设置。");
}
resize();
initParticles();
initTopBarControls();
initSandDrawingEvents();
window.addEventListener("resize", resize);
requestAnimationFrame(render);
