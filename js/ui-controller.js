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

    if (count > 3000 && !window.hasShownLengthWarning) {
      window.hasShownLengthWarning = true;
      showCustomAlert(
        "대용량 텍스트 안내",
        "원문이 3,000자를 초과했습니다. 원고지 페이지가 과도하게 늘어나면 실시간 렌더링이 다소 느려질 수 있으므로, 3,000자 이내로 나누어 제작하시는 것을 추천합니다.",
      );
    } else if (count <= 3000) {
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
      if (e.target.value.length > e.target.maxLength) {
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
      num = Math.max(30, Math.min(200, num));
      AppState.previewZoomValue = num;
      AppState.previewZoomMode = "manual";
      markStateChanged();
      updateZoomModeUI();
      adjustPreviewScale();
    }
  });
}

function studentFieldInput(target) {
  for (const field of ["school", "grade", "name"]) {
    if (target.classList.contains(field + "-placeholder")) {
      return document.getElementById("input-" + field);
    }
  }
  return null;
}

function limitStudentField(text, input) {
  return text.slice(0, input.maxLength).replace(/[\uD800-\uDBFF]$/, "");
}

function bindDocumentEvents() {
  // 한글 조합 중에는 편집 중인 DOM을 교체하지 않는다.
  document.addEventListener("compositionend", (e) => {
    if (e.target.matches("#input-school, #input-grade, #input-name") || studentFieldInput(e.target)) {
      e.target.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });

  // 엔터키 줄바꿈 무효화
  document.addEventListener("keydown", (e) => {
    const target = e.target;
    if (target.hasAttribute("contenteditable")) {
      const isSingleLineField =
        target.classList.contains("school-placeholder") ||
        target.classList.contains("grade-placeholder") ||
        target.classList.contains("name-placeholder") ||
        target.classList.contains("title-placeholder") ||
        target.classList.contains("mini-header-left") ||
        target.classList.contains("mini-header-center") ||
        target.classList.contains("footer-label-source") ||
        target.classList.contains("footer-label-guide") ||
        target.classList.contains("footer-label-empty");

      if (isSingleLineField && e.key === "Enter") {
        e.preventDefault();
        target.blur();
      }
    }
  });

  // 지면 실시간 편집 내용 싱크
  document.addEventListener("input", (e) => {
    const target = e.target;
    if (!target.hasAttribute("contenteditable")) return;

    if (target.innerHTML === "<br>") {
      target.innerHTML = "";
    }

    let txt = target.textContent;
    const input = studentFieldInput(target);
    if (input) {
      if (txt.length > input.maxLength) {
        if (e.isComposing) return;
        txt = limitStudentField(txt, input);
        target.textContent = txt;
        window.getSelection()?.collapse(target, target.childNodes.length);
      }
    }

    if (target.classList.contains("school-placeholder")) {
      AppState.schoolName = txt === "" ? " " : txt;
      document.getElementById("input-school").value =
        AppState.schoolName === " " ? "" : AppState.schoolName;
      syncMetadata("school-placeholder", AppState.schoolName, target);
    } else if (target.classList.contains("grade-placeholder")) {
      AppState.gradeInfo = txt === "" ? " " : txt;
      document.getElementById("input-grade").value =
        AppState.gradeInfo === " " ? "" : AppState.gradeInfo;
      syncMetadata("grade-placeholder", AppState.gradeInfo, target);
    } else if (target.classList.contains("name-placeholder")) {
      AppState.studentName = txt;
      document.getElementById("input-name").value = AppState.studentName;
      syncMetadata("name-placeholder", AppState.studentName, target);
    } else if (target.classList.contains("title-placeholder")) {
      AppState.articleTitle = txt;
      document.getElementById("input-title").value = AppState.articleTitle;
      syncMetadata("title-placeholder", AppState.articleTitle, target);
      document.title = AppState.articleTitle
        ? AppState.articleTitle
        : "필사 용지 만들기";
      syncMetadata("mini-header-center", AppState.articleTitle, null);
    } else if (target.classList.contains("mini-header-left")) {
      AppState.headerLeftText = txt;
      syncMetadata("mini-header-left", AppState.headerLeftText, target);
    } else if (target.classList.contains("mini-header-center")) {
      AppState.articleTitle = txt;
      document.getElementById("input-title").value = AppState.articleTitle;
      syncMetadata("mini-header-center", AppState.articleTitle, target);
      syncMetadata("title-placeholder", AppState.articleTitle, null);
      document.title = AppState.articleTitle
        ? AppState.articleTitle
        : "필사 용지 만들기";
    } else if (target.classList.contains("footer-label-source")) {
      AppState.customFooterSourceText = txt === "" ? null : txt;
      syncMetadata("footer-label-source", txt, target);
    } else if (target.classList.contains("footer-label-guide")) {
      AppState.customFooterGuideText = txt === "" ? null : txt;
      syncMetadata("footer-label-guide", txt, target);
    } else if (target.classList.contains("footer-label-empty")) {
      AppState.customFooterEmptyText = txt === "" ? null : txt;
      syncMetadata("footer-label-empty", txt, target);
    }

    debouncedSave();
  });

  // 클립보드 붙여넣기 퓨어텍스트 치환 안전 가드
  document.addEventListener("paste", (e) => {
    const target = e.target;
    const isTargetEditable =
      target.hasAttribute("contenteditable") || target.id === "source-text";
    if (!isTargetEditable) return;

    e.preventDefault();
    let text = (e.clipboardData || window.clipboardData).getData("text/plain");
    text = text.replace(/\r\n?/g, "\n");

    if (target.id === "source-text") {
      text = text.replace(/\n{3,}/g, "\n\n");
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const currentVal = target.value;
      // 본문 끝에 붙일 때만 복사 과정에서 딸려 온 마지막 빈 줄을 정리한다.
      if (end === currentVal.length && text.trim()) {
        text = text.replace(/\n\s*$/u, "");
      }
      target.value =
        currentVal.substring(0, start) + text + currentVal.substring(end);
      target.selectionStart = target.selectionEnd = start + text.length;
      target.dispatchEvent(new Event("input", { bubbles: true }));
    } else {
      text = text.replace(/\n/g, " ");

      const selection = window.getSelection();
      if (selection.rangeCount) {
        const range = selection.getRangeAt(0);
        const input = studentFieldInput(target);
        if (input) {
          const remaining = input.maxLength - target.textContent.length + range.toString().length;
          text = text.slice(0, Math.max(0, remaining)).replace(/[\uD800-\uDBFF]$/, "");
          if (!text) return;
        }
        range.deleteContents();
        const textNode = document.createTextNode(text);
        range.insertNode(textNode);

        range.setStartAfter(textNode);
        range.setEndAfter(textNode);
        selection.removeAllRanges();
        selection.addRange(range);
      } else if (document.queryCommandSupported("insertText")) {
        document.execCommand("insertText", false, text);
      }
      target.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });

  document.addEventListener(
    "blur",
    (e) => {
      const target = e.target;
      if (!target.hasAttribute("contenteditable")) return;

      if (target.textContent.trim() === "") {
        target.innerHTML = "";
      }

      if (
        target.classList.contains("title-placeholder") ||
        target.classList.contains("mini-header-center") ||
        target.classList.contains("mini-header-left")
      ) {
        updateHeaderAndTitle();
        debouncedRender();
      }
    },
    true,
  );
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
