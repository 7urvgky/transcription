// 임시 저장 시각 UI 업데이트
function updateAutoSaveStatus() {
  const el = document.getElementById("auto-save-status");
  if (!el) return;
  if (!AppState.lastSavedTime) {
    el.textContent = "";
    return;
  }
  const d = new Date(AppState.lastSavedTime);
  if (isNaN(d.getTime())) {
    el.textContent = "";
    return;
  }
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const date = String(d.getDate()).padStart(2, "0");
  const hours = String(d.getHours()).padStart(2, "0");
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const seconds = String(d.getSeconds()).padStart(2, "0");

  el.style.whiteSpace = "pre-line";
  el.textContent =
    `${year}. ${month}. ${date}. ${hours}:${minutes}:${seconds} 로컬에 임시 저장 되었습니다.\n` +
    `(인터넷에는 어떠한 입력 데이터도 송신 되지 않습니다.)`;
}

// 부동소수점 숫자 비교
// JavaScript 계산 과정에서 발생하는 미세한 오차를 허용한다.
function isSameNumber(a, b) {
  return Math.abs(Number(a) - Number(b)) < 0.000001;
}

// SVG 격자는 생성 시점의 computed color를 선 속성으로 저장한다.
// 불러오기 직후 다음 프레임에서 뼈대를 비워 새 색으로 다시 생성한다.
function refreshRenderedGridColors() {
  requestAnimationFrame(() => {
    document.querySelectorAll(".page-scale-wrapper").forEach((wrapper) => {
      delete wrapper.dataset.layoutSignature;
      delete wrapper.dataset.pageContentState;
    });
    renderPages();
  });
}

// 기본 상태 확인
function isDefaultState() {
  return (
    AppState.sourceText === DEFAULT_APP_STATE.sourceText &&
    AppState.articleTitle === DEFAULT_APP_STATE.articleTitle &&
    AppState.hideInputTitle === DEFAULT_APP_STATE.hideInputTitle &&
    AppState.gridCols === DEFAULT_APP_STATE.gridCols &&
    AppState.hideStudentInfo === DEFAULT_APP_STATE.hideStudentInfo &&
    AppState.hideSchoolName === DEFAULT_APP_STATE.hideSchoolName &&
    AppState.hideGradeInfo === DEFAULT_APP_STATE.hideGradeInfo &&
    AppState.hideStudentName === DEFAULT_APP_STATE.hideStudentName &&
    AppState.schoolName === DEFAULT_APP_STATE.schoolName &&
    AppState.gradeInfo === DEFAULT_APP_STATE.gradeInfo &&
    AppState.studentName === DEFAULT_APP_STATE.studentName &&
    AppState.excludeFirstPage === DEFAULT_APP_STATE.excludeFirstPage &&
    AppState.hideManuscriptHeader === DEFAULT_APP_STATE.hideManuscriptHeader &&
    AppState.hideCharCount === DEFAULT_APP_STATE.hideCharCount &&
    AppState.hidePageNumbers === DEFAULT_APP_STATE.hidePageNumbers &&
    AppState.traditionalGrid === DEFAULT_APP_STATE.traditionalGrid &&
    AppState.sourceFontSize === DEFAULT_APP_STATE.sourceFontSize &&
    AppState.sourceFontFamily === DEFAULT_APP_STATE.sourceFontFamily &&
    AppState.sourceLineSpacing === DEFAULT_APP_STATE.sourceLineSpacing &&
    AppState.sourceColumnCount === DEFAULT_APP_STATE.sourceColumnCount &&
    AppState.sourceColumnDivider === DEFAULT_APP_STATE.sourceColumnDivider &&
    AppState.presetId === DEFAULT_APP_STATE.presetId &&
    AppState.presetMode === DEFAULT_APP_STATE.presetMode &&
    AppState.traceFontFamily === DEFAULT_APP_STATE.traceFontFamily &&
    AppState.orientation === DEFAULT_APP_STATE.orientation &&
    AppState.headerLeftText === DEFAULT_APP_STATE.headerLeftText &&
    AppState.customFooterSourceText ===
      DEFAULT_APP_STATE.customFooterSourceText &&
    AppState.customFooterGuideText ===
      DEFAULT_APP_STATE.customFooterGuideText &&
    AppState.customFooterEmptyText ===
      DEFAULT_APP_STATE.customFooterEmptyText &&
    AppState.currentGridColor === DEFAULT_APP_STATE.currentGridColor &&
    isSameNumber(AppState.gridOpacity, DEFAULT_APP_STATE.gridOpacity) &&
    AppState.previewZoomMode === DEFAULT_APP_STATE.previewZoomMode &&
    AppState.previewZoomValue === DEFAULT_APP_STATE.previewZoomValue &&
    AppState.crossGuide === DEFAULT_APP_STATE.crossGuide &&
    AppState.crossGuideColor === DEFAULT_APP_STATE.crossGuideColor &&
    isSameNumber(
      AppState.crossGuideOpacity,
      DEFAULT_APP_STATE.crossGuideOpacity,
    ) &&
    AppState.leftTriangleGuide === DEFAULT_APP_STATE.leftTriangleGuide &&
    AppState.leftTriangleGuideColor ===
      DEFAULT_APP_STATE.leftTriangleGuideColor &&
    isSameNumber(
      AppState.leftTriangleGuideOpacity,
      DEFAULT_APP_STATE.leftTriangleGuideOpacity,
    ) &&
    AppState.topTriangleGuide === DEFAULT_APP_STATE.topTriangleGuide &&
    AppState.topTriangleGuideColor ===
      DEFAULT_APP_STATE.topTriangleGuideColor &&
    isSameNumber(
      AppState.topTriangleGuideOpacity,
      DEFAULT_APP_STATE.topTriangleGuideOpacity,
    ) &&
    AppState.diamondGuide === DEFAULT_APP_STATE.diamondGuide &&
    AppState.diamondGuideColor === DEFAULT_APP_STATE.diamondGuideColor &&
    isSameNumber(
      AppState.diamondGuideOpacity,
      DEFAULT_APP_STATE.diamondGuideOpacity,
    ) &&
    AppState.squareGuide === DEFAULT_APP_STATE.squareGuide &&
    AppState.squareGuideColor === DEFAULT_APP_STATE.squareGuideColor &&
    isSameNumber(
      AppState.squareGuideOpacity,
      DEFAULT_APP_STATE.squareGuideOpacity,
    ) &&
    isSameNumber(
      AppState.squareGuideInset,
      DEFAULT_APP_STATE.squareGuideInset,
    ) &&
    isSameNumber(AppState.traceOpacity, DEFAULT_APP_STATE.traceOpacity) &&
    AppState.practiceRows === DEFAULT_APP_STATE.practiceRows &&
    isSameNumber(AppState.charScale, DEFAULT_APP_STATE.charScale) &&
    isSameNumber(AppState.charYOffset, DEFAULT_APP_STATE.charYOffset) &&
    AppState.patternGuide === DEFAULT_APP_STATE.patternGuide &&
    AppState.patternEmpty === DEFAULT_APP_STATE.patternEmpty
  );
}

// 로컬 스토리지 상태 보존
function saveToLocalStorage() {
  if (isDefaultState()) {
    localStorage.removeItem("manuscriptPaperData");
    AppState.lastSavedTime = null;
    updateAutoSaveStatus();
    return;
  }

  AppState.lastSavedTime = new Date().toISOString();

  try {
    let recentId;
    try {
      recentId = PaperWorkspace.remember();
    } finally {
      localStorage.setItem("manuscriptPaperData", JSON.stringify({ ...AppState, recentId }));
    }
  } catch {
    document.getElementById("auto-save-status").textContent =
      "저장 공간이 부족합니다. 저장하기 버튼으로 파일을 보관하세요.";
    return;
  }

  updateAutoSaveStatus();
}

// 검증이 끝나기 전에는 편집 중인 상태를 변경하지 않는다.
function readPaperSettings(data) {
  if (!data || typeof data.sourceText !== "string") throw new Error("원문");
  const options = {
    ...SETTINGS.sourcePage.readingOptions,
    orientation: ["portrait", "landscape"],
    gridCols: ["10", "12", "14", "16", "18", "20", "22", "24", "25", "line"],
    traceFontFamily: ["serif", "sans"],
    previewZoomMode: ["page", "width", "manual"],
    presetId: Object.keys(MANUSCRIPT_PRESETS),
  };
  const ranges = {
    previewZoomValue: [30, 200], charYOffset: [-15, 15],
    squareGuideInset: [0.025, 0.25], charScale: [0.01, 1],
  };
  function validate(key, value) {
    // 이전 작업의 자동 글자 크기는 기본 고정 크기로 불러온다.
    if (key === "sourceFontSize" && value === "auto") return DEFAULT_APP_STATE.sourceFontSize;
    const original = DEFAULT_APP_STATE[key];
    if (original === null ? value !== null && typeof value !== "string"
      : typeof value !== typeof original) throw new Error(key);
    if (options[key] && !options[key].includes(value)) throw new Error(key);
    if (key.endsWith("Color") && !/^#[0-9a-f]{6}$/i.test(value)) throw new Error(key);
    if (typeof value === "number") {
      const [min, max] = key.endsWith("Opacity") ? [0, 1] : ranges[key];
      if (!Number.isFinite(value) || value < min || value > max) throw new Error(key);
    }
    return value;
  }

  const next = { ...DEFAULT_APP_STATE };
  for (const key of Object.keys(next)) {
    if (key !== "presetRestoreState" && Object.hasOwn(data, key)) {
      next[key] = validate(key, data[key]);
    }
  }
  if (next.presetMode !== (next.presetId !== "none")) throw new Error("프리셋");
  if (next.presetMode) {
    const preset = MANUSCRIPT_PRESETS[next.presetId];
    if (next.orientation !== preset.orientation || next.gridCols !== String(preset.cols)) {
      throw new Error("프리셋 용지");
    }
    const restore = data.presetRestoreState;
    if (!restore || typeof restore !== "object") throw new Error("프리셋 복원");
    next.presetRestoreState = {};
    for (const key of ["gridCols", "orientation", "traditionalGrid", "hideStudentInfo",
      "hideCharCount", "hideManuscriptHeader", "hidePageNumbers", "excludeFirstPage"]) {
      next.presetRestoreState[key] = validate(key, restore[key]);
    }
    if (restore.gridCols === "25") throw new Error("프리셋 복원");
    if (restore.sourceOnly === true) next.presetRestoreState.sourceOnly = true;
  } else if (next.gridCols === "25") {
    throw new Error("원고지 칸 수");
  }
  // 이전 버전에서 세 항목을 모두 해제했을 때의 출력 결과를 유지한다.
  if (next.excludeFirstPage && !next.patternGuide && !next.patternEmpty) next.patternEmpty = true;
  return next;
}

// 로컬 스토리지 안전 수신 및 수화(Hydration)
function loadFromLocalStorage() {
  const saved = localStorage.getItem("manuscriptPaperData");
  if (!saved) return;
  try {
    const data = JSON.parse(saved);
    // 이전 버전에서는 비활성화된 점선 옵션이 false로 자동 저장됐다.
    if (!data.sourceDividerVersion) delete data.sourceColumnDivider;
    Object.assign(AppState, readPaperSettings(data));
    if (typeof data.lastSavedTime === "string") AppState.lastSavedTime = data.lastSavedTime;
  } catch (err) {
    console.error("로컬 스토리지 파싱 에러:", err);
  }
}

// 설정 JSON 파일 추출
async function exportSettings() {
  const json = JSON.stringify(AppState, null, 2);

  if (window.showSaveFilePicker) {
    try {
      const fileHandle = await window.showSaveFilePicker({
        suggestedName: "필사용지설정.json",
        types: [
          {
            description: "JSON 파일",
            accept: { "application/json": [".json"] },
          },
        ],
      });
      const writable = await fileHandle.createWritable();
      await writable.write(json);
      await writable.close();
    } catch (err) {
      console.log("저장 취소");
    }
    return;
  }

  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "필사용지설정.json";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// 설정 데이터 병합 수화
function importSettings(event) {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = "";

  const reader = new FileReader();
  reader.onload = function (e) {
    let data;
    try {
      data = JSON.parse(e.target.result);
    } catch (error) {
      showCustomAlert("가져오기 실패", "올바른 설정 파일(JSON)이 아닙니다.");
      return;
    }

    try {
      const next = readPaperSettings(data);
      for (const key of ["studentName", "schoolName", "gradeInfo"]) {
        if (next[key].length > 10) throw new Error("학생 정보는 항목별 최대 10자");
      }
      PaperWorkspace.startDocument(next);
    } catch (error) {
      showCustomAlert("가져오기 실패", `설정값을 확인해 주세요. (${error.message})`);
      return;
    }

  };
  reader.onerror = () => showCustomAlert("가져오기 실패", "설정 파일을 읽지 못했습니다.");
  reader.readAsText(file);
}

// 파일과 브라우저 보관함에 공통 적용한다.
function applyPaperSettings(next) {
  previewPosition = null;
  Object.assign(AppState, next);
  document.getElementById("pages-container").replaceChildren();
  applyLoadedDataToUI();

  updatePageStyleSheet();
  setOrientation(AppState.orientation);

  const presetGridColors = [
    "#000000",
    "#69afa0",
    "#ff0000",
    "#2563eb",
    "#991b1b",
  ];
  const presetGuideColors = [
    "#000000",
    "#69afa0",
    "#ff0000",
    "#2563eb",
    "#991b1b",
  ];

  setGridColor(
    AppState.currentGridColor,
    !presetGridColors.includes(AppState.currentGridColor),
    false,
  );
  setGuideColor(
    AppState.crossGuideColor,
    !presetGuideColors.includes(AppState.crossGuideColor),
    false,
  );

  setleftTriangleGuideColor(AppState.leftTriangleGuideColor, false);
  setTopTriangleGuideColor(AppState.topTriangleGuideColor, false);
  setDiamondGuideColor(AppState.diamondGuideColor, false);
  setSquareGuideColor(AppState.squareGuideColor, false);
  updateGridOpacity(AppState.gridOpacity * 100);
  updateGuideOpacity(AppState.crossGuideOpacity * 100);
  updateCharYOffset(AppState.charYOffset);

  saveToLocalStorage();
  renderPages();
  refreshRenderedGridColors();
}
