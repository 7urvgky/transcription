"use strict";
function markStateChanged() {
  debouncedSave();
}

const studentVisibility = {
  "hide-school": "hideSchoolName",
  "hide-grade": "hideGradeInfo",
  "hide-name": "hideStudentName",
};

function syncStudentVisibility() {
  for (const [id, key] of Object.entries(studentVisibility)) {
    document.getElementById(id).checked = AppState[key];
    document.documentElement.classList.toggle(id, AppState[key]);
  }
}

function bindUIEvents() {
  for (const [id, key] of Object.entries(studentVisibility)) {
    document.getElementById(id).addEventListener("change", event => {
      const wasHidden = studentInfoHidden();
      AppState[key] = event.target.checked;
      syncStudentVisibility();
      if (wasHidden !== studentInfoHidden()) renderPages();
      markStateChanged();
    });
  }

  // 이벤트 리스너 바인딩
  document.getElementById("source-text").addEventListener("input", (e) => {
    AppState.sourceText = e.target.value;
    const count = splitCharacters(AppState.sourceText).length;
    document.getElementById("char-counter").textContent = `${count}자 입력됨`;

    if (count > SETTINGS.workspace.warningLength && !window.hasShownLengthWarning) {
      window.hasShownLengthWarning = true;
      showCustomAlert(
        "대용량 텍스트 안내",
        `원문이 ${SETTINGS.workspace.warningLength.toLocaleString("ko-KR")}자를 초과했습니다. 미리보기가 느려지면 원문을 나누어 제작하세요.`,
      );
    } else if (count <= SETTINGS.workspace.warningLength) {
      window.hasShownLengthWarning = false;
    }

    debouncedRender();
    markStateChanged();
  });

  document
    .getElementById("hide-input-title")
    .addEventListener("change", (e) => {
      AppState.hideInputTitle = e.target.checked;

      markStateChanged();
      renderPages();
      // WebKit이 숨은 측정 지면의 제목 높이를 한 프레임 늦게 갱신하는
      // 경우에도 행 수를 즉시 다시 계산하도록 한 번 더 조판한다.
      requestAnimationFrame(renderPages);
    });

  document.getElementById("input-title").addEventListener("input", (e) => {
    AppState.articleTitle = e.target.value;
    document.title = AppState.articleTitle
      ? AppState.articleTitle
      : "필사 용지 만들기";
    updateHeaderAndTitle();
    debouncedRender();
    markStateChanged();
  });

  document
    .getElementById("grid-cols-select")
    .addEventListener("change", (e) => {
      AppState.gridCols = e.target.value;
      markStateChanged();
      renderPages();
    });

  document
    .getElementById("hide-student-info")
    .addEventListener("change", (e) => {
      AppState.hideStudentInfo = e.target.checked;
      markStateChanged();
      renderPages();
    });

  ["input-school", "input-grade", "input-name"].forEach((id) => {
    document.getElementById(id).addEventListener("input", (e) => {
      if (e.target.value.length > SETTINGS.workspace.studentLimit) {
        if (e.isComposing) return;
        e.target.value = limitStudentField(e.target.value, e.target);
      }
      const val = e.target.value;

      if (id === "input-school") AppState.schoolName = val;
      if (id === "input-grade") AppState.gradeInfo = val;
      if (id === "input-name") AppState.studentName = val;

      updateHeaderAndTitle();

      markStateChanged();
    });
  });

  const outputs = ["exclude-first-page", "pattern-guide", "pattern-empty"]
    .map(id => document.getElementById(id));
  for (const checkbox of outputs) {
    checkbox.addEventListener("change", () => {
      if (!outputs.some(el => el.checked)) {
        checkbox.checked = true;
        showCustomAlert("출력 설정", "출력할 페이지를 한 가지 이상 선택해 주세요.");
        return;
      }
      AppState.excludeFirstPage = !outputs[0].checked;
      AppState.patternGuide = outputs[1].checked;
      AppState.patternEmpty = outputs[2].checked;
      renderPages();
    });
  }
  document
    .getElementById("hide-manuscript-header")
    .addEventListener("change", (e) => {
      AppState.hideManuscriptHeader = e.target.checked;
      markStateChanged();
      renderPages();
    });
  document.getElementById("hide-char-count").addEventListener("change", (e) => {
    AppState.hideCharCount = e.target.checked;
    markStateChanged();
    renderPages();
  });
  document
    .getElementById("hide-page-numbers")
    .addEventListener("change", (e) => {
      AppState.hidePageNumbers = e.target.checked;
      markStateChanged();
      renderPages();
    });
  document
    .getElementById("traditional-grid")
    .addEventListener("change", (e) => {
      AppState.traditionalGrid = e.target.checked;
      markStateChanged();
      renderPages();
    });
  document.getElementById("cross-guides").addEventListener("change", (e) => {
    AppState.crossGuide = e.target.checked;
    updateGridGuides();
    markStateChanged();
  });
  document
    .getElementById("source-column-divider")
    .addEventListener("change", (e) => {
      AppState.sourceColumnDivider = e.target.checked;
      markStateChanged();
      renderPages();
    });
  document.getElementById("zoom-input-field").addEventListener("input", (e) => {
    let num = parseInt(e.target.value);
    if (!isNaN(num)) {
      num = clampZoom(num);
      AppState.previewZoomValue = num;
      AppState.previewZoomMode = "manual";
      markStateChanged();
      updateZoomModeUI();
      adjustPreviewScale();
    }
  });
}

function bindWindowEvents() {
  // 헤더가 보이는 동안에도 메뉴 맨 아래까지 스크롤할 수 있게 한다.
  const header = document.querySelector("header");
  const sidebar = document.querySelector("aside");
  const desktop = window.matchMedia("(min-width: 1024px)");
  let visibleHeight = -1;
  function syncSidebarHeight() {
    const height = desktop.matches
      ? Math.max(0, header.getBoundingClientRect().bottom)
      : 0;
    if (height === visibleHeight) return;
    visibleHeight = height;
    sidebar.style.setProperty("--visible-header-height", height + "px");
  }
  syncSidebarHeight();
  window.addEventListener("scroll", syncSidebarHeight, { passive: true });
  window.addEventListener("resize", syncSidebarHeight);
  new ResizeObserver(syncSidebarHeight).observe(header);

  // Ctrl+P / Cmd+P 바인딩
  window.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "p") {
      e.preventDefault();
      printDocument();
    }
  });

  window.addEventListener("resize", () => {
    if (resizeTimeout) {
      window.cancelAnimationFrame(resizeTimeout);
    }
    resizeTimeout = window.requestAnimationFrame(() => {
      adjustPreviewScale();
    });
  });

  window.addEventListener("load", () => {
    cachePageDimensions();
    adjustPreviewScale();
  });
}

function initializeControllers() {
  bindUIEvents();
  bindPresetUI();
  bindDocumentEvents();
  bindWindowEvents();
}
