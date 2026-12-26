"use strict";

// Layout Thrashing 최적화용 치수 캐시
let cachedPageWidth = 0;
let cachedPageHeight = 0;

// 모달 콜백 핸들러
let activeModalCallback = null;
window.hasShownLengthWarning = false;

// [보안 지향] DOM 기반 HTML Injection 차단 탈출 필터
function escapeHTML(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// 디바운서
function debounce(func, wait) {
  let timeout;
  function schedule() {
    clearTimeout(timeout);
    timeout = setTimeout(schedule.flush, wait);
  }
  schedule.flush = () => {
    if (timeout === undefined) return;
    clearTimeout(timeout);
    timeout = undefined;
    func();
  };
  schedule.cancel = () => {
    clearTimeout(timeout);
    timeout = undefined;
  };
  return schedule;
}

// Hydrated 상태를 UI 뷰에 정적 매핑
function syncReadingOptions() {
  for (const key of Object.keys(SETTINGS.sourcePage.readingOptions)) {
    document.getElementById(key).value = AppState[key];
  }
  document.getElementById("source-column-divider").closest("label").hidden = getSourceColumnCount() === 1;
}

function setupSliderDefaults() {
  const defaults = DEFAULT_APP_STATE;
  const values = {
    charYOffsetSlider: defaults.charYOffset,
    "trace-opacity": 70,
    gridOpacitySlider: defaults.gridOpacity * 100,
    guideOpacitySlider: defaults.crossGuideOpacity * 100,
    leftTriangleGuideOpacitySlider: defaults.leftTriangleGuideOpacity * 100,
    topTriangleGuideOpacitySlider: defaults.topTriangleGuideOpacity * 100,
    diamondGuideOpacitySlider: defaults.diamondGuideOpacity * 100,
    squareGuideOpacitySlider: defaults.squareGuideOpacity * 100,
    squareGuideSizeSlider: (1 - defaults.squareGuideInset * 2) * 100,
  };
  for (const [id, value] of Object.entries(values)) {
    const slider = document.getElementById(id);
    slider.title = "손잡이를 더블클릭하면 기본값으로 돌아갑니다.";
    slider.addEventListener("dblclick", event => {
      event.preventDefault();
      slider.value = value;
      slider.dispatchEvent(new Event("input", { bubbles: true }));
      slider.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }
}

function syncPracticeOptions() {
  // 저장 파일에는 실제 불투명도를 유지하고, 게이지의 70%를 기존 농도에 맞춘다.
  const opacity = AppState.traceOpacity;
  const base = DEFAULT_APP_STATE.traceOpacity;
  const percent = Math.round(opacity <= base
    ? opacity * 70 / base
    : 70 + (opacity - base) * 30 / (1 - base));
  document.getElementById("trace-opacity").value = percent;
  document.getElementById("trace-percent").value = percent + "%";
  const rows = document.getElementById("practice-rows");
  rows.checked = AppState.practiceRows;
  rows.disabled = !AppState.patternGuide;
  document.documentElement.style.setProperty("--trace-opacity", AppState.traceOpacity);
}

function applyLoadedDataToUI() {
  syncPracticeOptions();
  syncReadingOptions();
  document.getElementById("source-text").value = AppState.sourceText;
  document.getElementById("hide-input-title").checked = AppState.hideInputTitle;
  document.getElementById("input-title").value = AppState.articleTitle;
  document.getElementById("hide-student-info").checked =
    AppState.hideStudentInfo;
  document.getElementById("input-school").value = AppState.schoolName;
  document.getElementById("input-grade").value = AppState.gradeInfo;
  document.getElementById("input-name").value = AppState.studentName;
  document.getElementById("grid-cols-select").value = AppState.gridCols;
  document.getElementById("trace-font-family").value = AppState.traceFontFamily || "serif";
  document.documentElement.classList.toggle("trace-font-sans", AppState.traceFontFamily === "sans");
  document.getElementById("hide-manuscript-header").checked =
    AppState.hideManuscriptHeader;
  document.getElementById("hide-char-count").checked = AppState.hideCharCount;
  document.getElementById("hide-page-numbers").checked =
    AppState.hidePageNumbers;
  document.getElementById("traditional-grid").checked =
    AppState.traditionalGrid;
  document.getElementById("source-column-divider").checked =
    AppState.sourceColumnDivider;
  if (typeof syncPresetUI === "function") {
    syncPresetUI();
  }
  document.getElementById("lefttriangle-guide").checked =
    AppState.leftTriangleGuide;
  document.getElementById("top-triangle-guide").checked =
    AppState.topTriangleGuide;
  document.getElementById("diamond-guide").checked = AppState.diamondGuide;
  document.getElementById("square-guide").checked = AppState.squareGuide;

  for (const key of ["leftTriangleGuide", "topTriangleGuide", "diamondGuide", "squareGuide"]) {
    const percent = Math.round(AppState[key + "Opacity"] * 100);
    document.getElementById(key + "OpacitySlider").value = percent;
    document.getElementById(key + "OpacityVal").textContent = percent + "%";
  }
  const size = Math.round((1 - AppState.squareGuideInset * 2) * 100);
  document.getElementById("squareGuideSizeSlider").value = size;
  document.getElementById("squareGuideSizeVal").textContent = size + "%";
  document.getElementById("cross-guides").checked = AppState.crossGuide;
  document.getElementById("pattern-guide").checked = AppState.patternGuide;
  document.getElementById("pattern-empty").checked = AppState.patternEmpty;
  document.getElementById("exclude-first-page").checked =
    !AppState.excludeFirstPage;
  document.getElementById("char-counter").textContent =
    `${splitCharacters(AppState.sourceText).length}자 입력됨`;
  document.title = AppState.articleTitle
    ? AppState.articleTitle
    : "필사 용지 만들기";
  updateAutoSaveStatus();
}

function showCustomAlert(title, message) {
  document.getElementById("modal-title").textContent = title;
  document.getElementById("modal-message").textContent = message;
  document.getElementById("modal-btn-cancel").classList.add("hidden");
  document.getElementById("modal-icon-container").className =
    "p-2.5 rounded-xl bg-amber-50 text-amber-600 shrink-0";
  document.getElementById("custom-modal-overlay").classList.remove("hidden");
  document.getElementById("custom-modal-overlay").classList.add("flex");
  activeModalCallback = null;
}

function showCustomConfirm(title, message, onConfirm) {
  document.getElementById("modal-title").textContent = title;
  document.getElementById("modal-message").textContent = message;
  document.getElementById("modal-btn-cancel").classList.remove("hidden");
  document.getElementById("modal-icon-container").className =
    "p-2.5 rounded-xl bg-red-50 text-red-600 shrink-0";
  document.getElementById("custom-modal-overlay").classList.remove("hidden");
  document.getElementById("custom-modal-overlay").classList.add("flex");
  activeModalCallback = onConfirm;
}

function closeCustomModal(isConfirmed) {
  document.getElementById("custom-modal-overlay").classList.add("hidden");
  document.getElementById("custom-modal-overlay").classList.remove("flex");
  if (isConfirmed && activeModalCallback) {
    activeModalCallback();
  }
  activeModalCallback = null;
}

function triggerResetConfirm() {
  showCustomConfirm(
    "임시 저장 데이터 초기화",
    "현재 입력과 임시 저장을 초기화할까요? 최근 작업은 별도로 보관됩니다.",
    function () {
      PaperWorkspace.forgetActive();
      discardDraft();
      location.reload();
    },
  );
}

// 렌더 및 저장 디바운서 연계
const debouncedRender = debounce(renderPages, 200);
const debouncedSave = debounce(saveToLocalStorage, SETTINGS.workspace.saveDelayMs);

// 시스템 이니셜라이저
async function initApp() {
  const savedData = readDraft();

  if (savedData) {
    const restore = window.confirm(
      "임시 저장된 내용이 있습니다.\n불러 올까요?",
    );

    if (restore) {
      loadFromLocalStorage();
    } else {
      PaperWorkspace.forgetActive();
      discardDraft();
    }
  }

  // 방향을 적용하면 즉시 지면이 생성되므로 저장된 원문을 그리기 전에 서체를 준비한다.
  if (document.fonts) {
    // 특정 파일이 없더라도 대체 글꼴로 편집을 계속할 수 있다.
    const fontResults = await Promise.allSettled([
      document.fonts.load('400 16px "Noto Sans JP"', "日本"),
      document.fonts.load('500 16px "Noto Sans JP"', "日本"),
      document.fonts.load('400 16px "Noto Serif JP"', "()-=+<>~"),
      document.fonts.load('500 16px "Noto Serif JP"', "日本"),
      document.fonts.load('400 16px "Noto Sans KR"', "한글"),
      document.fonts.load('500 16px "Noto Sans KR"', "한글"),
      document.fonts.load('400 16px "Noto Serif KR"', "한글"),
      document.fonts.load('500 16px "Noto Serif KR"', "한글"),
      document.fonts.ready,
    ]);
    if (fontResults.some(result => result.status === "rejected")) {
      showCustomAlert("글꼴 로딩 안내", "일부 글꼴을 불러오지 못했습니다. 인쇄 전에 줄바꿈을 확인해 주세요.");
    }
  }

  for (const [key, values] of Object.entries(SETTINGS.sourcePage.readingOptions)) {
    const select = document.getElementById(key);
    for (const value of values) {
      let label = value;
      if (value === "auto") label = "자동";
      else if (key === "sourceColumnCount") label = value + "단";
      else if (key === "sourceFontFamily") label = value === "sans" ? "고딕체" : "명조체";
      const option = new Option(label, value);
      if (key === "sourceFontSize" && value === DEFAULT_APP_STATE.sourceFontSize) {
        const hint = document.createElement("span");
        hint.className = "default-size-hint";
        hint.textContent = " (기본)";
        option.append(hint);
        option.defaultSelected = true;
      }
      select.add(option);
    }
    select.addEventListener("change", () => {
      AppState[key] = select.value;
      syncReadingOptions();
      markStateChanged();
      renderPages();
    });
  }
  setupSelectSteps();
  const zoomInput = document.getElementById("zoom-input-field");
  zoomInput.min = SETTINGS.workspace.zoomMin;
  zoomInput.max = SETTINGS.workspace.zoomMax;
  PaperWorkspace.init();
  applyLoadedDataToUI();

  document.getElementById("trace-font-family").addEventListener("change", (event) => {
    AppState.traceFontFamily = event.target.value === "sans" ? "sans" : "serif";
    document.documentElement.classList.toggle("trace-font-sans", AppState.traceFontFamily === "sans");
    renderPages();
  });

  document.documentElement.style.setProperty(
    "--guide-display",
    AppState.crossGuide ? "none" : "block",
  );
  setupSliderDefaults();
  document.getElementById("trace-opacity").addEventListener("input", e => {
    const percent = Number(e.target.value);
    const base = DEFAULT_APP_STATE.traceOpacity;
    AppState.traceOpacity = percent <= 70
      ? percent / 70 * base
      : base + (percent - 70) / 30 * (1 - base);
    syncPracticeOptions();
    markStateChanged();
  });
  document.getElementById("practice-rows").addEventListener("change", e => {
    AppState.practiceRows = e.target.checked;
    renderPages();
  });

  for (const [id, key] of Object.entries({
    "lefttriangle-guide": "leftTriangleGuide", "top-triangle-guide": "topTriangleGuide",
    "diamond-guide": "diamondGuide", "square-guide": "squareGuide",
  })) {
    document.getElementById(id).addEventListener("change", event => {
      AppState[key] = event.target.checked;
      renderPages();
    });
  }
  syncPaperColors();
  setOrientation(AppState.orientation);

  if (document.fonts) {
    await document.fonts.ready;
    resetTextMeasurements();
    renderPages();
  }
  initializeControllers();
  // 추가 서체가 뒤늦게 로드되면 새 글자 폭으로 다시 배치한다.
  document.fonts?.addEventListener("loadingdone", () => {
    resetTextMeasurements();
    const active = document.activeElement;
    if (active?.isContentEditable) {
      active.addEventListener("blur", debouncedRender, {once:true});
    } else {
      debouncedRender();
    }
  });
  cachePageDimensions();
  adjustPreviewScale();

  const pagesInput = document.getElementById("pages-badge-input");
  if (pagesInput) {
    pagesInput.addEventListener("input", () => {
      const wrappers = document.querySelectorAll(".page-scale-wrapper");

      let pageNum = parseInt(pagesInput.value, 10);

      if (isNaN(pageNum) || pageNum < 1 || pageNum > wrappers.length) {
        return;
      }

      wrappers[pageNum - 1]?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
    if (pagesInput) {
      pagesInput.addEventListener("keydown", (e) => {
        const maxPage = document.querySelectorAll(".page-scale-wrapper").length;

        let pageNum = parseInt(pagesInput.value, 10) || 1;

        if (e.key === "ArrowRight") {
          e.preventDefault();

          pageNum = Math.min(maxPage, pageNum + 1);

          pagesInput.value = pageNum;

          document
            .querySelectorAll(".page-scale-wrapper")
            [pageNum - 1]?.scrollIntoView({
              behavior: "smooth",
              block: "start",
            });
        }

        if (e.key === "ArrowLeft") {
          e.preventDefault();

          pageNum = Math.max(1, pageNum - 1);

          pagesInput.value = pageNum;

          document
            .querySelectorAll(".page-scale-wrapper")
            [pageNum - 1]?.scrollIntoView({
              behavior: "smooth",
              block: "start",
            });
        }
      });
    }
  }
  const loadingEl = document.getElementById("font-loading");
  if (loadingEl) {
    loadingEl.remove();
  }

  const pagesContainer = document.getElementById("pages-container");
  if (pagesContainer) {
    pagesContainer.classList.remove("opacity-0");
  }
}

initApp();

let resizeTimeout = null;

function setupSelectSteps() {
  for (const select of document.querySelectorAll(".reading-options select, .grid-setting-row select")) {
    const field = select.closest(".size-field") || select;
    const wrapper = document.createElement("div");
    wrapper.className = "step-field";
    field.before(wrapper);
    wrapper.append(field);
    const arrows = document.createElement("div");
    arrows.className = "step-arrows";
    wrapper.append(arrows);
    const font = select.id === "sourceFontFamily" || select.id === "trace-font-family";
    for (const delta of [1, -1]) {
      const button = document.createElement("button");
      button.type = "button";
      const action = font ? (delta > 0 ? "다음" : "이전") : (delta > 0 ? "늘리기" : "줄이기");
      button.setAttribute("aria-label", select.labels[0].textContent + " " + action);
      button.addEventListener("click", () => {
        if (select.disabled) return;
        for (let i = select.selectedIndex + delta; select.options[i]; i += delta) {
          const option = select.options[i];
          if (option.hidden || option.disabled) continue;
          select.selectedIndex = i;
          select.dispatchEvent(new Event("input", { bubbles: true }));
          select.dispatchEvent(new Event("change", { bubbles: true }));
          break;
        }
      });
      arrows.append(button);
    }
  }
}
