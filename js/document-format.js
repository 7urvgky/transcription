"use strict";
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
    previewZoomValue: [SETTINGS.workspace.zoomMin, SETTINGS.workspace.zoomMax], charYOffset: [-15, 15],
    squareGuideInset: [0.025, 0.25], charScale: [0.01, 1],
  };
  function validate(key, value) {
    // 이전 작업의 자동 글자 크기는 기본 고정 크기로 불러온다.
    if (key === "sourceFontSize" && value === "auto") return DEFAULT_APP_STATE.sourceFontSize;
    const original = DEFAULT_APP_STATE[key];
    if (original === null ? value !== null && typeof value !== "string"
      : typeof value !== typeof original) throw new Error(key);
    if (["studentName", "schoolName", "gradeInfo"].includes(key) &&
        studentText(value, SETTINGS.workspace.studentLimit) !== value) {
      throw new Error("학생 정보는 항목별 최대 " + SETTINGS.workspace.studentLimit + "자");
    }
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
