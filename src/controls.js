import { sandStrokes, sandCacheCtx } from "./sand.js";
import { beachRelics } from "./relics.js";
import { ensureNightProgram } from "./ocean.js";
import { activeThemeState, evaluatePriorityTheme, syncRowsThemeStyle } from "./theme.js";
import { metricsData } from "./metrics.js";
import { width, height, rows, formatTimestamp, state } from "./state.js";
function initTopBarControls() {
  const onoffBtn = document.getElementById("onoff-btn");
  const onoffText = document.getElementById("onoff-text");
  const moreBtn = document.getElementById("more-btn");
  const actionMenuStack = document.getElementById("action-menu-stack");
  const refreshBtn = document.getElementById("refresh-btn");
  const timelineBtn = document.getElementById("timeline-btn");
  const clockBtn = document.getElementById("clock-btn");
  const sandPenBtn = document.getElementById("sand-pen-btn");
  const daynightBtn = document.getElementById("daynight-btn");
  const daynightIconSvg = document.getElementById("daynight-icon-svg");
  const clockDropdown = document.getElementById("clock-dropdown");
  const settleTimeVal = document.getElementById("settle-time-val");
  const snapshotTimeVal = document.getElementById("snapshot-time-val");
  const emotionUpdateTimeVal = document.getElementById("emotion-update-time-val");
  const emotionTagVal = document.getElementById("emotion-tag-val");
  const timelineOverlay = document.getElementById("timeline-overlay");
  const timelineCloseBtn = document.getElementById("timeline-close-btn");

  // 向上收起 5 个图标的折叠菜单串
  const closeActionMenu = () => {
    actionMenuStack.classList.remove("open");
    moreBtn.classList.remove("active");
    moreBtn.setAttribute("aria-expanded", "false");
  };

  // 1. ON / OFF 切换按钮
  onoffBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    state.isWaveActive = !state.isWaveActive;
    onoffText.textContent = state.isWaveActive ? "ON" : "OFF";
    onoffBtn.classList.toggle("is-on", state.isWaveActive);
    onoffBtn.classList.toggle("is-off", !state.isWaveActive);
    onoffBtn.setAttribute("aria-pressed", String(state.isWaveActive));
  });

  // 2. 三个点折叠菜单按钮：点击向下展开 / 向上收起 5 个功能图标串
  moreBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    clockDropdown.classList.remove("open");
    clockBtn.classList.remove("active");
    clockBtn.setAttribute("aria-expanded", "false");

    const isOpen = actionMenuStack.classList.toggle("open");
    moreBtn.classList.toggle("active", isOpen);
    moreBtn.setAttribute("aria-expanded", String(isOpen));
  });

  // 菜单项 [1/5]：刷新（点击后自动向上收起图标串）
  let spinTimer = null;
  refreshBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    closeActionMenu();

    refreshBtn.classList.remove("spinning");
    void refreshBtn.offsetWidth;
    refreshBtn.classList.add("spinning");
    if (spinTimer) clearTimeout(spinTimer);
    spinTimer = setTimeout(() => {
      refreshBtn.classList.remove("spinning");
    }, 560);

    rows.forEach((r, idx) => {
      const baseVal = metricsData[idx].value;
      const jitter = Math.round((Math.random() - 0.5) * 8);
      const nextVal = Math.max(1, Math.min(99, baseVal + jitter));
      r.targetValue = nextVal;
      r.valEl.textContent = nextVal + "%";
    });

    emotionTagVal.textContent = "平静";

    const now = new Date();
    settleTimeVal.textContent = formatTimestamp(now);
    const snapDate = new Date(now.getTime() - 14 * 60 * 1000 - 16 * 1000);
    snapshotTimeVal.textContent = formatTimestamp(snapDate);
    emotionUpdateTimeVal.textContent = formatTimestamp(now);
  });

  // 菜单项 [2/5]：变更时间线（点击后打开时间线页面，并自动向上收起图标串）
  timelineBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    closeActionMenu();
    clockDropdown.classList.remove("open");
    clockBtn.classList.remove("active");

    timelineOverlay.classList.add("open");
    timelineBtn.setAttribute("aria-expanded", "true");
    timelineOverlay.setAttribute("aria-hidden", "false");
  });

  timelineCloseBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    timelineOverlay.classList.remove("open");
    timelineBtn.setAttribute("aria-expanded", "false");
    timelineOverlay.setAttribute("aria-hidden", "true");
  });

  timelineOverlay.addEventListener("click", (e) => {
    e.stopPropagation();
  });

  // 菜单项 [3/5]：结算时间（点击后显示结算时间卡片，并自动向上收起图标串）
  clockBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    closeActionMenu();

    const isOpen = clockDropdown.classList.toggle("open");
    clockBtn.classList.toggle("active", isOpen);
    clockBtn.setAttribute("aria-expanded", String(isOpen));
  });

  clockDropdown.addEventListener("click", (e) => {
    e.stopPropagation();
  });

  // 菜单项 [4/5]：沙画保持/渐隐（笔图标：点一下沙画不再消失；再点一下清空当前所有沙画并恢复15秒消失，同时自动收起图标串）
  sandPenBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    closeActionMenu();

    if (!state.isSandKeepMode) {
      // 第一次点击：开启沙画常驻保持模式，画下的内容不再消失
      state.isSandKeepMode = true;
      sandPenBtn.classList.add("pen-keep-active");
      sandPenBtn.setAttribute("aria-pressed", "true");
      state.sandCacheDirty = true;
    } else {
      // 第二次点击：清空当前沙滩上的所有沙画，并恢复 15 秒自动消失模式
      state.isSandKeepMode = false;
      sandPenBtn.classList.remove("pen-keep-active");
      sandPenBtn.setAttribute("aria-pressed", "false");
      sandStrokes.length = 0;
      state.activeSandStroke = null;
      sandCacheCtx.clearRect(0, 0, width, height);
      state.sandCacheDirty = true;
    }
  });

  // 菜单项 [5/5]：昼夜切换（点击切换白昼/夜间模式，并自动向上收起图标串）
  daynightBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    closeActionMenu();

    if (!state.isNightMode && !ensureNightProgram()) return;
    state.isNightMode = !state.isNightMode;
    state.sandCacheDirty = true;

    document.body.classList.toggle("night-mode", state.isNightMode);
    daynightBtn.setAttribute("aria-pressed", String(state.isNightMode));
    daynightBtn.classList.toggle("active", state.isNightMode);

    // 切换太阳 / 月亮图标
    if (state.isNightMode) {
      daynightIconSvg.innerHTML =
        '<circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>';
    } else {
      daynightIconSvg.innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>';
    }

    // 重新同步进度条色卡样式
    activeThemeState.currentKey = "";
    syncRowsThemeStyle(evaluatePriorityTheme());
  });

  // 沙滩漂流瓶（打开小纸条）与星星（打开星语面板）点击事件
  const whisperBackdrop = document.getElementById("whisper-backdrop");
  const noteTagTitle = document.getElementById("note-tag-title");
  const noteSentenceText = document.getElementById("note-sentence-text");
  const starSentenceText = document.getElementById("star-sentence-text");
  const closeNoteBtn = document.getElementById("close-note-btn");
  const closeStarBtn = document.getElementById("close-star-btn");

  const closeWhisperModal = () => {
    whisperBackdrop.classList.remove("open", "mode-note", "mode-star");
    whisperBackdrop.setAttribute("aria-hidden", "true");
  };

  beachRelics.forEach((relic) => {
    const btn = document.getElementById(relic.hitId);
    if (!btn) return;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      closeActionMenu();
      clockDropdown.classList.remove("open");
      clockBtn.classList.remove("active");

      if (relic.kind === "star") {
        starSentenceText.textContent = relic.sentence;
        whisperBackdrop.classList.remove("mode-note");
        whisperBackdrop.classList.add("open", "mode-star");
      } else {
        noteTagTitle.textContent = relic.title;
        noteSentenceText.textContent = relic.sentence;
        whisperBackdrop.classList.remove("mode-star");
        whisperBackdrop.classList.add("open", "mode-note");
      }
      whisperBackdrop.setAttribute("aria-hidden", "false");
    });
  });

  whisperBackdrop.addEventListener("click", (e) => {
    e.stopPropagation();
    closeWhisperModal();
  });

  closeNoteBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    closeWhisperModal();
  });

  closeStarBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    closeWhisperModal();
  });

  // 点击画面空白处收起折叠图标菜单与时钟卡片
  document.addEventListener("click", () => {
    closeActionMenu();
    if (clockDropdown.classList.contains("open")) {
      clockDropdown.classList.remove("open");
      clockBtn.classList.remove("active");
      clockBtn.setAttribute("aria-expanded", "false");
    }
  });
}

export { initTopBarControls };
