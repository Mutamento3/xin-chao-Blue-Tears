import { beachRelics, RELIC_MASK_SPRITE } from "./relics.js";
import { smoothstep, getPerspectiveScale, sampleCoastRatio } from "./coast.js";
import { frame, width, height, state } from "./state.js";
const SAND_DURATION_MS = 15000; // 默认保留 15 秒后消失
const sandStrokes = [];
let activeSandPointerId = null;
const sandCacheCanvas = document.createElement("canvas");
const sandCacheCtx = sandCacheCanvas.getContext("2d");

function getDrawableBeachMinX(y) {
  if (height <= 0 || width <= 0) return width * 0.5;
  const yNorm = Math.max(0, Math.min(1, y / height));
  const persp = getPerspectiveScale(yNorm);
  const baseCoastX = sampleCoastRatio(yNorm);
  const waveSpan = 0.315 * persp;
  const yPersp = Math.pow(yNorm, 0.58) * 5.6;
  const scallop1 = 1.0 - Math.abs(Math.sin(yPersp * 2.5));
  const scallop2 = 1.0 - Math.abs(Math.sin(yPersp * 6.2 + 1.2));
  const scallopShape = (scallop1 * 0.52 + scallop2 * 0.48 - 0.5) * 0.052 * persp;
  const minXRatio = baseCoastX + scallopShape + 0.24 * waveSpan;
  return minXRatio * width;
}

function isPointInDrawableBeach(x, y) {
  if (x < 0 || x > width || y < 0 || y > height) return false;
  if (x < getDrawableBeachMinX(y)) return false;
  return true;
}

function addSandPoint(x, y) {
  const now = state.sandClockMs;
  if (!isPointInDrawableBeach(x, y)) {
    if (state.activeSandStroke && state.activeSandStroke.points.length > 0) {
      state.activeSandStroke = { points: [] };
      sandStrokes.push(state.activeSandStroke);
    }
    return;
  }

  if (!state.activeSandStroke) {
    state.activeSandStroke = { points: [] };
    sandStrokes.push(state.activeSandStroke);
  }

  const pts = state.activeSandStroke.points;
  if (pts.length > 0) {
    const last = pts[pts.length - 1];
    const dist = Math.hypot(x - last.x, y - last.y);
    if (dist < 2.2) return;
    if (dist > 8) {
      const steps = Math.min(12, Math.ceil(dist / 4));
      for (let s = 1; s < steps; s++) {
        const mx = last.x + (x - last.x) * (s / steps);
        const my = last.y + (y - last.y) * (s / steps);
        if (!isPointInDrawableBeach(mx, my)) {
          state.activeSandStroke = { points: [{ x, y, t: now, seed: Math.random() }] };
          sandStrokes.push(state.activeSandStroke);
          state.sandCacheDirty = true;
          return;
        }
      }
    }
  }

  pts.push({ x, y, t: now, seed: Math.random() });
  state.sandCacheDirty = true;
}

function startSandDrawing(pointerId, x, y) {
  activeSandPointerId = pointerId;
  state.activeSandStroke = { points: [] };
  sandStrokes.push(state.activeSandStroke);
  addSandPoint(x, y);
}

function moveSandDrawing(x, y) {
  addSandPoint(x, y);
}

function endSandDrawing() {
  state.activeSandStroke = null;
  activeSandPointerId = null;
}

function initSandDrawingEvents() {
  // 仅在鼠标点下拖拽 或 iOS PWA 端手指点下划动时触发沙画（鼠标单纯经过时不触发）
  frame.addEventListener("pointerdown", (e) => {
    if (state.isAnyMetricDragging) return;
    if (
      e.target.closest(".top-actions") ||
      e.target.closest(".whisper-backdrop") ||
      e.target.closest(".timeline-overlay") ||
      e.target.closest(".relic-hit-btn") ||
      e.target.closest(".metric-row")
    ) {
      return;
    }
    const rect = frame.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (isPointInDrawableBeach(x, y)) {
      startSandDrawing(e.pointerId, x, y);
    }
  });

  window.addEventListener("pointermove", (e) => {
    if (state.isAnyMetricDragging) {
      endSandDrawing();
      return;
    }
    if (activeSandPointerId === null || e.pointerId !== activeSandPointerId) return;
    if (
      e.target &&
      e.target.closest &&
      (e.target.closest(".whisper-backdrop.open") || e.target.closest(".timeline-overlay.open"))
    ) {
      return;
    }
    const rect = frame.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (x < 0 || x > width || y < 0 || y > height) return;
    moveSandDrawing(x, y);
  });

  window.addEventListener("pointerup", (e) => {
    if (activeSandPointerId !== null && e.pointerId === activeSandPointerId) {
      endSandDrawing();
    }
  });

  window.addEventListener("pointercancel", (e) => {
    if (activeSandPointerId !== null && e.pointerId === activeSandPointerId) {
      endSandDrawing();
    }
  });
}
const SAND_CRUMB_RING_SPRITES = (() => {
  // 生成 4 张不同随机相位的 36x36 真实翻砂颗粒环印章：
  // 外圈是推挤隆起的粗糙凹凸沙粒簇（左上受光亮沙粒 + 右下背光暗沙粒），中间留空供凹槽刻入
  const sprites = [];
  for (let v = 0; v < 4; v++) {
    const sz = 36;
    const half = sz / 2;
    const cv = document.createElement("canvas");
    cv.width = sz;
    cv.height = sz;
    const ctx = cv.getContext("2d");

    // 1) 沙垄底座柔和外扩阴影（右下偏置，模拟隆起沙垄在平沙上的立体投影）
    const baseGrad = ctx.createRadialGradient(
      half + 1.2,
      half + 1.1,
      half * 0.18,
      half + 1.2,
      half + 1.1,
      half * 0.92,
    );
    baseGrad.addColorStop(0, "rgba(152, 144, 132, 0.24)");
    baseGrad.addColorStop(0.62, "rgba(162, 154, 142, 0.18)");
    baseGrad.addColorStop(1, "rgba(162, 154, 142, 0)");
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    ctx.arc(half + 1.2, half + 1.1, half * 0.92, 0, Math.PI * 2);
    ctx.fill();

    // 2) 围绕笔画边缘密集堆叠的粗糙翻砂颗粒簇（还原参考图 "Relax" 笔画边缘一粒粒被推挤堆起的真实沙砾感）
    const grainCount = 54;
    for (let i = 0; i < grainCount; i++) {
      const seed1 = Math.sin((i * 127.1 + v * 311.7) * 0.73) * 43758.5453;
      const r1 = seed1 - Math.floor(seed1);
      const seed2 = Math.sin((i * 269.5 + v * 183.3) * 0.91) * 43758.5453;
      const r2 = seed2 - Math.floor(seed2);
      const seed3 = Math.sin((i * 419.2 + v * 97.1) * 0.57) * 43758.5453;
      const r3 = seed3 - Math.floor(seed3);

      const angle = r1 * Math.PI * 2.0;
      // 重点分布在凹槽两侧的沙垄环带 (半径 4.2px ~ 13.5px)
      const dist = 4.0 + Math.pow(r2, 0.75) * 9.8;
      const gx = half + Math.cos(angle) * dist;
      const gy = half + Math.sin(angle) * dist;
      const gRadius = 0.75 + r3 * 1.15;

      // 每颗沙砾的右下微阴影（背光侧）
      ctx.fillStyle = `rgba(128, 119, 106, ${(0.38 + r2 * 0.28).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(gx + 0.55, gy + 0.55, gRadius, 0, Math.PI * 2);
      ctx.fill();

      // 每颗沙砾的左上受光亮面（受光侧，温润珍珠米白）
      ctx.fillStyle = `rgba(252, 249, 242, ${(0.55 + r3 * 0.35).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(gx - 0.35, gy - 0.35, gRadius * 0.92, 0, Math.PI * 2);
      ctx.fill();
    }
    sprites.push(cv);
  }
  return sprites;
})();

// 预烘焙夜间“蓝眼泪”三层海浪同色系发光沙砾环印章贴图（与白昼 SAND_CRUMB_RING_SPRITES 结构一致：中心留空供内槽刻入，环带铺设双色阶蓝眼泪沙砾，交叉处不覆盖内槽）
const NIGHT_BIOLUM_SPARK_SPRITES = (() => {
  const sprites = [];
  for (let v = 0; v < 8; v++) {
    const sz = 56;
    const half = sz / 2;
    const cv = document.createElement("canvas");
    cv.width = sz;
    cv.height = sz;
    const ctx = cv.getContext("2d");

    // 1) 沙垄环带 (r = 5.4px ~ 15.8px) 蓝眼泪沙砾微粒（中心 r < 5.4px 留空，避免后画的笔画印章盖住先画笔画的中心亮芯）
    const innerDustCount = 22;
    for (let i = 0; i < innerDustCount; i++) {
      const s1 = Math.sin((i * 131.7 + v * 257.3) * 0.79) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const s2 = Math.sin((i * 293.1 + v * 173.9) * 0.63) * 43758.5453;
      const r2 = s2 - Math.floor(s2);
      const s3 = Math.sin((i * 419.3 + v * 97.7) * 0.91) * 43758.5453;
      const r3 = s3 - Math.floor(s3);

      const angle = r1 * Math.PI * 2.0;
      const dist = 5.4 + Math.pow(r2, 0.82) * 10.4;
      const sx = half + Math.cos(angle) * dist;
      const sy = half + Math.sin(angle) * dist;
      const coreR = 0.48 + r3 * 0.48;

      const radialT = (dist - 5.4) / 10.4;
      if (radialT > 0.52) {
        // 外侧沙垄：海浪亮部中层蓝 (#1D6296) + 浅青蓝芯 (#4894C4)
        ctx.fillStyle = `rgba(22, 82, 130, ${(0.38 + r3 * 0.2).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, coreR * 1.9, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(68, 142, 186, ${(0.68 + r3 * 0.22).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, coreR, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 内侧沙垄：浪锋高光冰青蓝 (#2E7FB0) + 浪尖冰蓝白微光点 (#9ECFE8)
        ctx.fillStyle = `rgba(42, 118, 164, ${(0.42 + r3 * 0.2).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, coreR * 1.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(148, 202, 228, ${(0.74 + r3 * 0.2).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, coreR * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2) 外围稀疏散落的暗夜蓝眼泪微星点（r = 15.6px ~ 23.2px，每印章 4 颗）
    const outerSparkCount = 4;
    for (let i = 0; i < outerSparkCount; i++) {
      const s1 = Math.sin((i * 197.3 + v * 337.1 + 19.0) * 0.83) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const s2 = Math.sin((i * 353.7 + v * 211.3 + 47.0) * 0.71) * 43758.5453;
      const r2 = s2 - Math.floor(s2);
      const s3 = Math.sin((i * 491.9 + v * 139.5 + 83.0) * 0.89) * 43758.5453;
      const r3 = s3 - Math.floor(s3);

      const angle = r1 * Math.PI * 2.0;
      const dist = 15.6 + Math.pow(r2, 0.82) * 7.6;
      const sx = half + Math.cos(angle) * dist;
      const sy = half + Math.sin(angle) * dist;
      const rad = 0.46 + r3 * 0.44;

      const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad * 2.3);
      sg.addColorStop(0, `rgba(136, 194, 224, ${(0.74 + r3 * 0.18).toFixed(3)})`);
      sg.addColorStop(0.42, `rgba(34, 104, 152, ${(0.44 + r3 * 0.16).toFixed(3)})`);
      sg.addColorStop(1, "rgba(12, 48, 88, 0)");
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, rad * 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    sprites.push(cv);
  }
  return sprites;
})();

function renderSandDrawings() {
  if (sandStrokes.length === 0 || width <= 0 || height <= 0) return;
  const now = state.sandClockMs;

  let hasFadingStroke = false;
  for (let i = sandStrokes.length - 1; i >= 0; i--) {
    const pts = sandStrokes[i].points;
    if (!state.isSandKeepMode) {
      while (pts.length > 0 && now - pts[0].t >= SAND_DURATION_MS) {
        pts.shift();
        state.sandCacheDirty = true;
      }
    }
    for (let j = pts.length - 1; j >= 0; j--) {
      if (pts[j].x < getDrawableBeachMinX(pts[j].y) - 2) {
        pts.splice(j, 1);
        state.sandCacheDirty = true;
      } else if (!state.isSandKeepMode && now - pts[j].t >= 12200) {
        hasFadingStroke = true;
      }
    }
    if (pts.length === 0 && sandStrokes[i] !== state.activeSandStroke) {
      sandStrokes.splice(i, 1);
      state.sandCacheDirty = true;
    }
  }

  if (sandStrokes.length === 0) {
    sandCacheCtx.clearRect(0, 0, width, height);
    state.sandDrawTexDirty = true;
    return;
  }

  // 仅在新增笔触点、昼夜切换、海岸线变更或处于淡出阶段时才重绘离屏沙画缓存；静止期每帧仅 1 次 drawImage！
  if (state.sandCacheDirty || hasFadingStroke) {
    sandCacheCtx.clearRect(0, 0, width, height);
    sandCacheCtx.save();
    sandCacheCtx.lineCap = "round";
    sandCacheCtx.lineJoin = "round";

    const subPathsList = [];
    for (let i = 0; i < sandStrokes.length; i++) {
      const pts = sandStrokes[i].points;
      if (pts.length < 2) continue;

      let curSub = [];
      for (let j = 0; j < pts.length; j++) {
        const p = pts[j];
        const ageSec = (now - p.t) * 0.001;
        if (!state.isSandKeepMode && ageSec >= 15.0) {
          if (curSub.length >= 2) subPathsList.push(curSub);
          curSub = [];
          continue;
        }
        if (curSub.length > 0) {
          const prev = curSub[curSub.length - 1];
          if (Math.hypot(p.x - prev.x, p.y - prev.y) > 42) {
            if (curSub.length >= 2) subPathsList.push(curSub);
            curSub = [p];
            continue;
          }
        }
        curSub.push(p);
      }
      if (curSub.length >= 2) subPathsList.push(curSub);
    }

    const traceSmoothPath = (seg, ox, oy) => {
      sandCacheCtx.beginPath();
      sandCacheCtx.moveTo(seg[0].x + ox, seg[0].y + oy);
      for (let k = 1; k < seg.length - 1; k++) {
        const xc = (seg[k].x + seg[k + 1].x) * 0.5 + ox;
        const yc = (seg[k].y + seg[k + 1].y) * 0.5 + oy;
        sandCacheCtx.quadraticCurveTo(seg[k].x + ox, seg[k].y + oy, xc, yc);
      }
      const last = seg[seg.length - 1];
      sandCacheCtx.lineTo(last.x + ox, last.y + oy);
    };

    // 供交叉笔画无缝融合使用的单次复合路径追踪函数（将同一层的所有笔画合并入同一个 beginPath 再一次性 stroke，彻底消除交叉处的半透明叠加接缝与深色切痕）
    const appendSmoothSubPath = (seg, ox, oy) => {
      sandCacheCtx.moveTo(seg[0].x + ox, seg[0].y + oy);
      for (let k = 1; k < seg.length - 1; k++) {
        const xc = (seg[k].x + seg[k + 1].x) * 0.5 + ox;
        const yc = (seg[k].y + seg[k + 1].y) * 0.5 + oy;
        sandCacheCtx.quadraticCurveTo(seg[k].x + ox, seg[k].y + oy, xc, yc);
      }
      const last = seg[seg.length - 1];
      sandCacheCtx.lineTo(last.x + ox, last.y + oy);
    };

    if (state.isNightMode) {
      // ==================================================================
      // 夜间模式（海浪亮部三层色阶 · 交叉处与白昼沙画一致的无缝融合处理）：
      // 每一层色阶从宽到窄依次将所有笔画合并入同一个 beginPath 一次性绘出，
      // 既保证任意两笔交叉/重叠处绝无半透明深色接缝，又让内芯高光槽像白昼刻槽一样跨笔画无缝贯通！
      // ==================================================================
      sandCacheCtx.globalCompositeOperation = "source-over";

      const strokeMultiLayer = (widthMult, r, g, b, baseAlpha) => {
        if (subPathsList.length === 0) return;
        // 若未处于淡出阶段，所有笔画合并进单次 beginPath + 单次 stroke，交叉处 100% 无接缝
        if (!hasFadingStroke) {
          let sumY = 0;
          sandCacheCtx.beginPath();
          for (let sp = 0; sp < subPathsList.length; sp++) {
            const seg = subPathsList[sp];
            sumY += seg[Math.floor(seg.length * 0.5)].y;
            appendSmoothSubPath(seg, 0, 0);
          }
          const avgPersp = getPerspectiveScale(sumY / subPathsList.length / height);
          const grooveW = 4.6 + 2.6 * avgPersp;
          sandCacheCtx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${baseAlpha.toFixed(3)})`;
          sandCacheCtx.lineWidth = grooveW * widthMult;
          sandCacheCtx.stroke();
        } else {
          for (let sp = 0; sp < subPathsList.length; sp++) {
            const seg = subPathsList[sp];
            const midPt = seg[Math.floor(seg.length * 0.5)];
            const ageSec = (now - midPt.t) * 0.001;
            const fade = state.isSandKeepMode
              ? 1.0
              : ageSec < 12.2
                ? 1.0
                : Math.max(0, 1.0 - smoothstep(12.2, 15.0, ageSec));
            if (fade <= 0.01) continue;
            const persp = getPerspectiveScale(midPt.y / height);
            const grooveW = 4.6 + 2.6 * persp;
            traceSmoothPath(seg, 0, 0);
            sandCacheCtx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(baseAlpha * fade).toFixed(3)})`;
            sandCacheCtx.lineWidth = grooveW * widthMult;
            sandCacheCtx.stroke();
          }
        }
      };

      // 【第一阶段：底层湿沙深海蓝晕 + 沙垄蓝眼泪颗粒环】（对应白昼第一阶段的沙垄与翻砂印章）
      // 1a) 最外圈幽邃深海蓝柔化边缘 (grooveW * 3.45)
      strokeMultiLayer(3.45, 8, 38, 76, 0.42);
      // 1b) 外圈湿沙渗水深海蓝底晕 (grooveW * 2.55, #0D396B)
      strokeMultiLayer(2.55, 13, 56, 104, 0.72);

      // 1c) 沿沙垄环带铺设蓝眼泪沙砾印章（中心留空，且在内层刻槽之前绘制，交叉处绝不覆盖另一笔的内槽）
      for (let sp = 0; sp < subPathsList.length; sp++) {
        const seg = subPathsList[sp];
        const nPts = seg.length;
        const midPt = seg[Math.floor(nPts * 0.5)];
        const ageSec = (now - midPt.t) * 0.001;
        const fade = state.isSandKeepMode
          ? 1.0
          : ageSec < 12.2
            ? 1.0
            : Math.max(0, 1.0 - smoothstep(12.2, 15.0, ageSec));
        if (fade <= 0.01) continue;

        const persp = getPerspectiveScale(midPt.y / height);
        const grooveW = 4.6 + 2.6 * persp;

        sandCacheCtx.save();
        sandCacheCtx.globalAlpha = fade * 0.9;
        const stampSize = grooveW * 3.8;
        const halfStamp = stampSize * 0.5;
        let accumDist = 0;
        const step = Math.max(5.6, grooveW * 0.88);
        for (let k = 0; k < nPts; k++) {
          const pt = seg[k];
          if (k > 0) {
            const prev = seg[k - 1];
            const d = Math.hypot(pt.x - prev.x, pt.y - prev.y);
            const nSteps = Math.min(7, Math.floor((accumDist + d) / step));
            for (let s = 1; s <= nSteps; s++) {
              const frac = (s * step - accumDist) / Math.max(0.1, d);
              if (frac >= 0 && frac <= 1) {
                const sx = prev.x + (pt.x - prev.x) * frac;
                const sy = prev.y + (pt.y - prev.y) * frac;
                const spriteIdx = (k + s) & 7;
                sandCacheCtx.drawImage(
                  NIGHT_BIOLUM_SPARK_SPRITES[spriteIdx],
                  sx - halfStamp,
                  sy - halfStamp,
                  stampSize,
                  stampSize,
                );
              }
            }
            accumDist = (accumDist + d) % step;
          } else {
            sandCacheCtx.drawImage(
              NIGHT_BIOLUM_SPARK_SPRITES[0],
              pt.x - halfStamp,
              pt.y - halfStamp,
              stampSize,
              stampSize,
            );
          }
        }
        sandCacheCtx.restore();
      }

      // 【第二阶段：中层浪腹青蓝 + 顶层内凹浪尖高光冰青槽】（对应白昼第二阶段的内凹刻槽，所有交叉笔画无缝贯通）
      // 2a) 中圈海浪亮部拉丝主体青蓝 (grooveW * 1.82, #1A5C8E)
      strokeMultiLayer(1.82, 26, 92, 142, 0.86);
      // 2b) 内圈浪锋亮部冰青蓝槽壁 (grooveW * 1.15, #3486B4)
      strokeMultiLayer(1.15, 52, 134, 180, 0.9);
      // 2c) 内芯浪尖冰蓝高光槽底 (grooveW * 0.60, #70B4D6)
      strokeMultiLayer(0.6, 112, 180, 214, 0.92);
      // 2d) 中心极细浪尖冰青白亮丝 (grooveW * 0.24, #B2DEF2)
      strokeMultiLayer(0.24, 178, 222, 242, 0.78);
    } else {
      // ==================================================================
      // 白昼模式：第一阶段（底层翻砂沙垄）+ 第二阶段（顶层 V/U 型立体内凹刻槽）
      // ==================================================================
      for (let sp = 0; sp < subPathsList.length; sp++) {
        const seg = subPathsList[sp];
        const midPt = seg[Math.floor(seg.length * 0.5)];
        const ageSec = (now - midPt.t) * 0.001;
        const fade = state.isSandKeepMode
          ? 1.0
          : ageSec < 12.2
            ? 1.0
            : Math.max(0, 1.0 - smoothstep(12.2, 15.0, ageSec));
        if (fade <= 0.01) continue;

        const persp = getPerspectiveScale(midPt.y / height);
        const grooveW = 4.6 + 2.6 * persp;

        traceSmoothPath(seg, 2.5, 2.3);
        sandCacheCtx.strokeStyle = `rgba(154, 145, 132, ${(0.42 * fade).toFixed(3)})`;
        sandCacheCtx.lineWidth = grooveW * 1.15;
        sandCacheCtx.stroke();

        traceSmoothPath(seg, 1.4, 1.3);
        sandCacheCtx.strokeStyle = `rgba(250, 247, 240, ${(0.82 * fade).toFixed(3)})`;
        sandCacheCtx.lineWidth = grooveW * 1.15;
        sandCacheCtx.stroke();

        traceSmoothPath(seg, -1.5, -1.4);
        sandCacheCtx.strokeStyle = `rgba(248, 245, 238, ${(0.68 * fade).toFixed(3)})`;
        sandCacheCtx.lineWidth = grooveW * 0.95;
        sandCacheCtx.stroke();

        sandCacheCtx.save();
        sandCacheCtx.globalAlpha = fade * 0.92;
        const stampSize = grooveW * 3.1;
        const halfStamp = stampSize * 0.5;
        let accumDist = 0;
        for (let k = 0; k < seg.length; k++) {
          const pt = seg[k];
          if (k > 0) {
            const prev = seg[k - 1];
            const d = Math.hypot(pt.x - prev.x, pt.y - prev.y);
            const step = Math.max(2.6, grooveW * 0.48);
            const nSteps = Math.min(8, Math.floor((accumDist + d) / step));
            for (let s = 1; s <= nSteps; s++) {
              const frac = (s * step - accumDist) / Math.max(0.1, d);
              if (frac >= 0 && frac <= 1) {
                const sx = prev.x + (pt.x - prev.x) * frac;
                const sy = prev.y + (pt.y - prev.y) * frac;
                const spriteIdx = (k + s) & 3;
                sandCacheCtx.drawImage(
                  SAND_CRUMB_RING_SPRITES[spriteIdx],
                  sx - halfStamp,
                  sy - halfStamp,
                  stampSize,
                  stampSize,
                );
              }
            }
            accumDist = (accumDist + d) % step;
          } else {
            sandCacheCtx.drawImage(
              SAND_CRUMB_RING_SPRITES[0],
              pt.x - halfStamp,
              pt.y - halfStamp,
              stampSize,
              stampSize,
            );
          }
        }
        sandCacheCtx.restore();
      }

      for (let sp = 0; sp < subPathsList.length; sp++) {
        const seg = subPathsList[sp];
        const midPt = seg[Math.floor(seg.length * 0.5)];
        const ageSec = (now - midPt.t) * 0.001;
        const fade = state.isSandKeepMode
          ? 1.0
          : ageSec < 12.2
            ? 1.0
            : Math.max(0, 1.0 - smoothstep(12.2, 15.0, ageSec));
        if (fade <= 0.01) continue;

        const persp = getPerspectiveScale(midPt.y / height);
        const grooveW = 4.6 + 2.6 * persp;

        traceSmoothPath(seg, 0.75, 0.7);
        sandCacheCtx.strokeStyle = `rgba(236, 232, 223, ${(0.84 * fade).toFixed(3)})`;
        sandCacheCtx.lineWidth = grooveW * 0.72;
        sandCacheCtx.stroke();

        traceSmoothPath(seg, 0, 0);
        sandCacheCtx.strokeStyle = `rgba(166, 157, 144, ${(0.88 * fade).toFixed(3)})`;
        sandCacheCtx.lineWidth = grooveW * 0.66;
        sandCacheCtx.stroke();

        traceSmoothPath(seg, -0.95, -0.85);
        sandCacheCtx.strokeStyle = `rgba(124, 115, 102, ${(0.82 * fade).toFixed(3)})`;
        sandCacheCtx.lineWidth = grooveW * 0.38;
        sandCacheCtx.stroke();
      }
    }

    // 1) 在漂流瓶与星星的实体轮廓区域做预渲染贴图擦除，使沙画自然隐入瓶与星底部而不覆盖它们
    sandCacheCtx.globalCompositeOperation = "destination-out";
    for (let i = 0; i < beachRelics.length; i++) {
      const item = beachRelics[i];
      if (item.lastCx === undefined || item.lastCy === undefined) continue;
      const persp = getPerspectiveScale(item.yNorm);
      const sz = item.baseSize * (0.52 + 0.48 * persp);
      const maskR = sz * 0.32;
      sandCacheCtx.drawImage(
        RELIC_MASK_SPRITE,
        item.lastCx - maskR,
        item.lastCy - maskR,
        maskR * 2,
        maskR * 2,
      );
    }

    sandCacheCtx.restore();
    state.sandCacheDirty = false;
    state.sandDrawTexDirty = true;
  }
}

export {
  isPointInDrawableBeach,
  startSandDrawing,
  endSandDrawing,
  sandStrokes,
  sandCacheCanvas,
  sandCacheCtx,
  initSandDrawingEvents,
  renderSandDrawings,
};
