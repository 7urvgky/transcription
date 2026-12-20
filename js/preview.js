"use strict";

let pageObserver = null;
function setupIntersectionObserver() {
  if (pageObserver) {
    pageObserver.disconnect();
  }

  const options = {
    root: null, // 문서 스크롤 기준으로 현재 쪽을 감지한다.
    threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0],
  };

  const visibilityMap = new Map();

  pageObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      visibilityMap.set(entry.target, entry.intersectionRatio);
    });

    let maxRatio = -1;
    let activeTarget = null;

    visibilityMap.forEach((ratio, target) => {
      if (ratio > maxRatio) {
        maxRatio = ratio;
        activeTarget = target;
      }
    });

    if (activeTarget) {
      const wrappers = Array.from(
        document.querySelectorAll(".page-scale-wrapper"),
      );
      const currentPageNum = wrappers.indexOf(activeTarget) + 1;
      const totalPages = wrappers.length;
      updatePageBadge(currentPageNum, totalPages);
    }
  }, options);

  document.querySelectorAll(".page-scale-wrapper").forEach((wrapper) => {
    pageObserver.observe(wrapper);
  });
}

function updatePageBadge(current, total) {
  const pagesBadge = document.getElementById("total-pages-badge");
  const inputField = document.getElementById("pages-badge-input");
  if (pagesBadge && (!inputField || inputField.classList.contains("hidden"))) {
    pagesBadge.textContent = `📄 ${current} / ${total}`;
  }
}

function cachePageDimensions() {
  const firstPage = document.querySelector(".print-page");
  if (firstPage) {
    cachedPageWidth = firstPage.offsetWidth;
    cachedPageHeight = firstPage.offsetHeight;
  }
}

// 배율 적용이 끝날 때까지 첫 변경 직전의 위치를 보관한다.
let previewPosition = null;
function rememberPreviewPosition() {
  if (previewPosition || window.scrollY < 1 || matchMedia("print").matches) return;
  const pages = [...document.querySelectorAll("#pages-container > .page-scale-wrapper")];
  const center = innerHeight / 2;
  const page = pages.find(el => el.getBoundingClientRect().bottom >= center) || pages.at(-1);
  if (!page) return;
  const box = page.getBoundingClientRect();
  if (!box.height || box.top >= innerHeight || box.bottom <= 0) return;
  const mode = page.dataset.pageMode;
  // 문서 스크롤을 공유하는 데스크톱에서 재조판으로 메뉴가 밀리지 않게 한다.
  const sidebar = document.getElementById("sidebar");
  const keepSidebar = !sidebar.hidden && matchMedia("(min-width: 1024px)").matches;
  const position = {
    sidebarTop: keepSidebar ? Math.max(0, document.querySelector("header").getBoundingClientRect().bottom) : null,
    mode, index: pages.filter(el => el.dataset.pageMode === mode).indexOf(page),
    fraction: (center - box.top) / box.height,
  };
  // 원문은 재조판 후 쪽 수와 단 수가 바뀌어도 같은 본문 위치를 찾는다.
  if (page.dataset.pageType === "source") {
    const paragraphs = page.querySelectorAll(".p-inner-content p[data-offset]");
    for (const p of paragraphs) {
      const rect = p.getBoundingClientRect();
      if (rect.bottom < center) continue;
      const fraction = Math.max(0, (center - rect.top) / rect.height);
      position.offset = +p.dataset.offset + fraction * p.textContent.length;
      position.y = Math.max(center, rect.top);
      break;
    }
  }
  previewPosition = position;
}

function restorePreviewPosition(wrappers) {
  const pos = previewPosition;
  previewPosition = null;
  if (!pos || matchMedia("print").matches) return;
  const pages = [...wrappers].filter(el => el.dataset.pageMode === pos.mode);
  const page = pages[Math.min(pos.index, pages.length - 1)];
  let delta = 0;
  if (page) delta = previewScrollDelta(page, pos);

  if (pos.sidebarTop !== null && matchMedia("(min-width: 1024px)").matches) {
    const headerBottom = document.querySelector("header").getBoundingClientRect().bottom;
    // 상단 제목 표시줄이 일부 보이면 그대로 유지하고, 숨겨진 상태라면 다시 나타나지 않게 한다.
    delta = pos.sidebarTop > 0 ? headerBottom - pos.sidebarTop : Math.max(delta, headerBottom);
  }
  if (Math.abs(delta) >= 0.5) window.scrollBy({top: delta, behavior: "instant"});
}

function previewScrollDelta(page, pos) {
  let delta;
  if (pos.offset !== undefined) {
    for (const p of document.querySelectorAll("#pages-container .p-inner-content p[data-offset]")) {
      const offset = pos.offset - Number(p.dataset.offset);
      if (offset < 0 || offset >= p.textContent.length) continue;
      const rect = p.getBoundingClientRect();
      delta = rect.top + rect.height * offset / p.textContent.length - pos.y;
      break;
    }
  }
  if (delta === undefined) {
    const rect = page.getBoundingClientRect();
    delta = rect.top + rect.height * pos.fraction - innerHeight / 2;
  }
  return delta;
}

let scaleRequestPending = false;
function adjustPreviewScale() {
  if (scaleRequestPending) return;
  rememberPreviewPosition();
  scaleRequestPending = true;

  window.requestAnimationFrame(() => {
    scaleRequestPending = false;

    const wrappers = document.querySelectorAll(".page-scale-wrapper");
    if (wrappers.length === 0) { previewPosition = null; return; }

    const mainArea = document.querySelector("main");
    if (!mainArea) return;

    const sideMargin = 24;
    const availableWidth = mainArea.clientWidth - 2 * sideMargin;
    const header = document.querySelector("header");

    const headerHeight = header ? header.offsetHeight : 0;

    const availableHeight = Math.max(
      200,
      window.innerHeight - headerHeight - 48,
    );

    // 방향 전환 직후에도 현재 용지의 실제 너비를 사용한다.
    cachePageDimensions();

    const pageNaturalWidth = cachedPageWidth || 794;
    const pageNaturalHeight = cachedPageHeight || 1123;

    let scale = 1;

    if (AppState.previewZoomMode === "width") {
      if (availableWidth > 0 && pageNaturalWidth > 0) {
        scale = availableWidth / pageNaturalWidth;
      }
    } else if (AppState.previewZoomMode === "page") {
      if (
        availableWidth > 0 &&
        availableHeight > 0 &&
        pageNaturalWidth > 0 &&
        pageNaturalHeight > 0
      ) {
        const scaleW = availableWidth / pageNaturalWidth;
        const scaleH = availableHeight / pageNaturalHeight;
        scale = Math.min(scaleW, scaleH);
      }
    } else {
      scale = AppState.previewZoomValue / 100;
    }

    AppState.lastComputedScale = scale;
    mainArea.style.setProperty(
      "--preview-width",
      `${Math.round(pageNaturalWidth * scale) + 2 * sideMargin}px`,
    );

    wrappers.forEach((wrapper) => {
      const page = wrapper.querySelector(".print-page");
      if (!page) return;
      page.style.transform = `scale(${scale})`;
      page.style.transformOrigin = "top center";
      wrapper.style.height = `${pageNaturalHeight * scale}px`;
    });

    restorePreviewPosition(wrappers);
    const indicator = document.getElementById("zoom-indicator-text");
    if (indicator) {
      if (AppState.previewZoomMode === "width") {
        indicator.textContent = "폭 맞춤";
      } else if (AppState.previewZoomMode === "page") {
        indicator.textContent = "쪽 맞춤";
      } else {
        indicator.textContent = `${AppState.previewZoomValue}%`;
      }
    }

    updateZoomButtonsState(scale);
    updateZoomModeUI();
  });
}

function updateZoomButtonsState(calculatedScale) {
  const btnOut = document.getElementById("btn-zoom-out");
  const btnIn = document.getElementById("btn-zoom-in");
  if (!btnOut || !btnIn) return;

  let currentVal = AppState.previewZoomValue;
  if (AppState.previewZoomMode !== "manual" && calculatedScale) {
    currentVal = Math.round(calculatedScale * 100);
  }

  if (currentVal <= SETTINGS.workspace.zoomMin) {
    btnOut.classList.add("opacity-30", "pointer-events-none");
    btnOut.classList.remove("hover:bg-slate-800", "active:scale-95");
  } else {
    btnOut.classList.remove("opacity-30", "pointer-events-none");
    btnOut.classList.add("hover:bg-slate-800", "active:scale-95");
  }

  if (currentVal >= SETTINGS.workspace.zoomMax) {
    btnIn.classList.add("opacity-30", "pointer-events-none");
    btnIn.classList.remove("hover:bg-slate-800", "active:scale-95");
  } else {
    btnIn.classList.remove("opacity-30", "pointer-events-none");
    btnIn.classList.add("hover:bg-slate-800", "active:scale-95");
  }
}

function clampZoom(value) {
  return Math.max(SETTINGS.workspace.zoomMin, Math.min(SETTINGS.workspace.zoomMax, value));
}

function zoomIn() {
  let currentVal = AppState.previewZoomValue;
  if (AppState.previewZoomMode !== "manual") {
    currentVal = Math.round((AppState.lastComputedScale || 1.0) * 100);
  }

  const nextVal = (Math.floor(currentVal / SETTINGS.workspace.zoomStep) + 1) * SETTINGS.workspace.zoomStep;
  AppState.previewZoomValue = clampZoom(nextVal);
  AppState.previewZoomMode = "manual";
  updateZoomModeUI();
  adjustPreviewScale();
  markStateChanged();
}

function zoomOut() {
  let currentVal = AppState.previewZoomValue;
  if (AppState.previewZoomMode !== "manual") {
    currentVal = Math.round((AppState.lastComputedScale || 1.0) * 100);
  }

  const nextVal = (Math.ceil(currentVal / SETTINGS.workspace.zoomStep) - 1) * SETTINGS.workspace.zoomStep;
  AppState.previewZoomValue = clampZoom(nextVal);
  AppState.previewZoomMode = "manual";
  updateZoomModeUI();
  adjustPreviewScale();
  markStateChanged();
}

function setZoomMode(mode) {
  AppState.previewZoomMode = mode;
  updateZoomModeUI();
  adjustPreviewScale();
  markStateChanged();
}

function updateZoomModeUI() {
  const btnWidth = document.getElementById("btn-zoom-width");
  const btnPage = document.getElementById("btn-zoom-page");
  if (!btnWidth || !btnPage) return;

  const activeClass =
    "bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer";
  const inactiveClass =
    "bg-slate-800 text-slate-500 pointer-events-none cursor-default";
  const baseBtnClass =
    "text-[10px] font-bold px-2.5 py-1 rounded-lg transition-all active:scale-95 shadow-sm";

  if (AppState.previewZoomMode === "width") {
    btnWidth.className = `${baseBtnClass} ${inactiveClass}`;
    btnPage.className = `${baseBtnClass} ${activeClass}`;
  } else if (AppState.previewZoomMode === "page") {
    btnWidth.className = `${baseBtnClass} ${activeClass}`;
    btnPage.className = `${baseBtnClass} ${inactiveClass}`;
  } else {
    btnWidth.className = `${baseBtnClass} ${activeClass}`;
    btnPage.className = `${baseBtnClass} ${activeClass}`;
  }
}

function enableZoomInput() {
  const textSpan = document.getElementById("zoom-indicator-text");
  const inputField = document.getElementById("zoom-input-field");
  if (!textSpan || !inputField) return;

  let currentVal = AppState.previewZoomValue;
  if (AppState.previewZoomMode !== "manual") {
    currentVal = Math.round((AppState.lastComputedScale || 1.0) * 100);
  }

  inputField.value = currentVal;
  textSpan.classList.add("hidden");
  inputField.classList.remove("hidden");
  inputField.focus();
  inputField.select();
}

function disableZoomInput(val) {
  const textSpan = document.getElementById("zoom-indicator-text");
  const inputField = document.getElementById("zoom-input-field");
  if (!textSpan || !inputField) return;

  let num = parseInt(val);
  if (isNaN(num)) {
    num = AppState.previewZoomValue;
  }

  num = clampZoom(num);

  AppState.previewZoomValue = num;
  AppState.previewZoomMode = "manual";

  inputField.classList.add("hidden");
  textSpan.classList.remove("hidden");

  updateZoomModeUI();
  adjustPreviewScale();
  markStateChanged();
}

function enablePageInput(e) {
  const textSpan = document.getElementById("total-pages-badge");
  const inputField = document.getElementById("pages-badge-input");
  if (!textSpan || !inputField) return;

  if (!inputField.classList.contains("hidden")) return;
  const wrappers = document.querySelectorAll(".page-scale-wrapper");

  const totalPages = wrappers.length;

  inputField.min = 1;
  inputField.max = totalPages;
  const text = textSpan.textContent;
  const match = text.match(/📄\s*(\d+)\s*\/\s*(\d+)/);
  let currentPage = 1;
  if (match) {
    currentPage = parseInt(match[1]);
  }

  inputField.value = currentPage;
  textSpan.classList.add("hidden");
  inputField.classList.remove("hidden");
  inputField.focus();
  inputField.select();
}

function disablePageInput(val) {
  const textSpan = document.getElementById("total-pages-badge");
  const inputField = document.getElementById("pages-badge-input");
  if (!textSpan || !inputField) return;

  const wrappers = document.querySelectorAll(".page-scale-wrapper");
  const totalPages = wrappers.length;

  // 입력값 검증 (숫자 변환 및 범위 제한)
  let pageNum = parseInt(val, 10);
  if (isNaN(pageNum) || pageNum < 1) {
    pageNum = 1;
  } else if (pageNum > totalPages) {
    pageNum = totalPages;
  }

  // 대상 페이지 요소로 부드럽게 스크롤 이동
  if (totalPages > 0 && wrappers[pageNum - 1]) {
    wrappers[pageNum - 1].scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  // Input 숨김 처리 및 배지 UI 복원
  inputField.classList.add("hidden");
  textSpan.classList.remove("hidden");
  textSpan.textContent = `📄 ${pageNum} / ${totalPages}`;
}
