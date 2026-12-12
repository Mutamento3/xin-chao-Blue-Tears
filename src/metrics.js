import { isPointInDrawableBeach, startSandDrawing, endSandDrawing } from "./sand.js";
import { frame, uiContainer, width, MAX_BAR_RATIO, rows, formatTimestamp, state } from "./state.js";
// 16 项初始数据
const metricsData = [
  { name: "想她", value: 82, group: 1 },
  { name: "牵挂", value: 78, group: 1 },
  { name: "分享欲", value: 55, group: 1 },
  { name: "好奇", value: 50, group: 1 },
  { name: "无聊", value: 50, group: 1 },
  { name: "野心", value: 45, group: 1 },
  { name: "情欲", value: 42, group: 1 },
  { name: "反思", value: 32, group: 1 },
  { name: "偏爱", value: 6, group: 1 },
  { name: "难过", value: 5, group: 1 },
  { name: "愤怒", value: 3, group: 1 },
  { name: "安全感轴", value: 62, group: 2 },
  { name: "自信轴", value: 60, group: 2 },
  { name: "情绪愉悦度", value: 50, group: 2 },
  { name: "情绪唤醒度", value: 32, group: 2 },
  { name: "疲惫程度", value: 28, group: 2 },
];
function initDOM() {
  uiContainer.innerHTML = "";
  metricsData.forEach((item, index) => {
    const rowEl = document.createElement("div");
    rowEl.className =
      "metric-row" + (index > 0 && item.group !== metricsData[index - 1].group ? " group-gap" : "");

    const labelWrap = document.createElement("div");
    labelWrap.className = "label-wrap";

    const nameEl = document.createElement("span");
    nameEl.className = "metric-name";
    nameEl.textContent = item.name;

    const valEl = document.createElement("span");
    valEl.className = "metric-val";
    if (item.name === "疲惫程度") valEl.id = "fatigue-val";
    valEl.textContent = item.value + "%";

    labelWrap.appendChild(nameEl);
    labelWrap.appendChild(valEl);

    const trackEl = document.createElement("div");
    trackEl.className = "bar-track";

    const fillEl = document.createElement("div");
    fillEl.className = "bar-fill";
    trackEl.appendChild(fillEl);

    rowEl.appendChild(labelWrap);
    rowEl.appendChild(trackEl);
    uiContainer.appendChild(rowEl);

    const rowObj = {
      index,
      name: item.name,
      targetValue: item.value,
      currentValue: item.value,
      yCenter: 0,
      barRightX: 0,
      el: rowEl,
      valEl,
      fillEl,
    };

    rows.push(rowObj);
    bindDragEvents(rowObj);
  });
}

function bindDragEvents(rowObj) {
  let isDragging = false;

  const updateFromClientX = (clientX) => {
    const rect = frame.getBoundingClientRect();
    const relX = clientX - rect.left;
    const minX = width * 0.115;
    const maxX = width * MAX_BAR_RATIO;
    let pct = ((relX - minX) / (maxX - minX)) * 100;
    pct = Math.max(0, Math.min(100, Math.round(pct)));
    rowObj.targetValue = pct;
    rowObj.valEl.textContent = pct + "%";
    const emoEl = document.getElementById("emotion-update-time-val");
    if (emoEl && typeof formatTimestamp === "function") {
      emoEl.textContent = formatTimestamp(new Date());
    }
  };

  rowObj.el.addEventListener("pointerdown", (e) => {
    const rect = frame.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const relY = e.clientY - rect.top;
    // 若按下位置明显在当前进度条末端圆点右侧的干沙滩空白区，则作为沙滩画笔触发，不改动滑块数值
    if (
      typeof isPointInDrawableBeach === "function" &&
      isPointInDrawableBeach(relX, relY) &&
      relX > rowObj.barRightX + 26
    ) {
      e.stopPropagation();
      startSandDrawing(e.pointerId, relX, relY);
      return;
    }
    // 否则判定为拖动数值：阻止事件冒泡到沙滩画布，并强制清空任何正在进行的沙画指针状态
    e.stopPropagation();
    isDragging = true;
    state.isAnyMetricDragging = true;
    if (typeof endSandDrawing === "function") endSandDrawing();
    rowObj.el.classList.add("dragging");
    rowObj.el.setPointerCapture(e.pointerId);
    updateFromClientX(e.clientX);
  });

  rowObj.el.addEventListener("pointermove", (e) => {
    if (!isDragging) return;
    e.stopPropagation();
    updateFromClientX(e.clientX);
  });

  const endDrag = (e) => {
    if (!isDragging) return;
    if (e && e.stopPropagation) e.stopPropagation();
    isDragging = false;
    state.isAnyMetricDragging = false;
    rowObj.el.classList.remove("dragging");
  };

  rowObj.el.addEventListener("pointerup", endDrag);
  rowObj.el.addEventListener("pointercancel", endDrag);
}

export { metricsData, initDOM };
