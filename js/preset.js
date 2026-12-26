"use strict";

/*
 * 프리셋은 이 목록만 수정하면 추가·삭제할 수 있다.
 * 일반 원고지의 설정값은 presetRestoreState에 보관해 해제 시 되돌린다.
 */
const MANUSCRIPT_PRESETS = {
  none: { id: "none", name: "프리셋 해제" },
  "landscape-60": {
    id: "landscape-60",
    name: "가로 방향 6 × 10 = 60자",
    orientation: "landscape",
    rows: 6,
    cols: 10,
  },
  "portrait-130": {
    id: "portrait-130",
    name: "세로 방향 13 × 10 = 130자",
    orientation: "portrait",
    rows: 13,
    cols: 10,
  },
  "landscape-200": {
    id: "landscape-200",
    name: "가로 방향 10 × 20 = 200자",
    orientation: "landscape",
    rows: 10,
    cols: 20,
  },
  "portrait-400": {
    id: "portrait-400",
    name: "세로 방향 20 × 20 = 400자",
    orientation: "portrait",
    rows: 20,
    cols: 20,
  },
  "portrait-500": {
    id: "portrait-500",
    name: "세로 방향 25 × 20 = 500자",
    orientation: "portrait",
    rows: 25,
    cols: 20,
  },
  "portrait-700": {
    id: "portrait-700",
    name: "세로 방향 28 × 25 = 700자",
    orientation: "portrait",
    rows: 28,
    cols: 25,
  },
};

function getActiveManuscriptPreset() {
  return MANUSCRIPT_PRESETS[AppState.presetId] || MANUSCRIPT_PRESETS.none;
}

function isPresetMode() {
  return AppState.presetMode === true && AppState.presetId !== "none";
}

/* 프리셋 격자가 표식 및 학생 정보와 겹치지 않도록 셀 크기를 계산한다. */
function getPresetGridMetrics() {
  const preset = getActiveManuscriptPreset();
  const pageWidthMm = preset.orientation === "portrait" ? 210 : 297;
  const pageHeightMm = preset.orientation === "portrait" ? 297 : 210;
  const config = SETTINGS.manuscriptPreset;
  const { sideMarginMm, topReservedMm, bottomReservedMm } = config;
  // 프리셋은 격자를 중앙에 둔다. 위·아래 확보량의 합으로 사용 가능한 높이를 정한다.
  // 큰 글꼴이나 넓은 실선 간격을 지정해도 학생 정보와 표식의 공간을 확보한다.
  const gap = SETTINGS.manuscript.gridLineGap;
  const infoHeight = Math.max(29, config.studentInfoFontSizePx * 1.5 + 2) * 25.4 / 96;
  const labelHeight = Math.max(config.numberFontSizePx, config.footerFontSizePx) * 25.4 / 96;
  const reserved = Math.max(
    (topReservedMm + bottomReservedMm) / 2,
    config.studentInfoTopMm + infoHeight + gap + 0.5,
    gap + 2 + labelHeight + 5,
  );
  const rowGapMm = AppState.traditionalGrid
    ? Number(SETTINGS.manuscript.traditionalRowGap) || 0
    : 0;
  const widthBasedCellMm = (pageWidthMm - sideMarginMm * 2) / preset.cols;
  const heightBasedCellMm =
    (pageHeightMm -
      2 * reserved -
      rowGapMm * Math.max(0, preset.rows - 1)) /
    preset.rows;
  const cellWidthMm = Math.max(
    1,
    Math.min(widthBasedCellMm, heightBasedCellMm),
  );

  return {
    cols: preset.cols,
    rows: preset.rows,
    rowGapMm,
    cellWidthMm,
    widthMm: cellWidthMm * preset.cols,
  };
}

// 접힌 모서리와 본문 선은 종이 방향과 관계없이 위쪽을 향한다.
function presetPaperIcon(orientation) {
  const wide = orientation === "landscape";
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("class", "preset-paper-icon");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  const outline = wide
    ? "M4 5H17L22 10V17Q22 19 20 19H4Q2 19 2 17V7Q2 5 4 5Z"
    : "M7 2H14L19 7V20Q19 22 17 22H7Q5 22 5 20V4Q5 2 7 2Z";
  const fold = wide ? "M17 5V10H22" : "M14 2V7H19";
  const lines = wide ? "M6 10H13M6 14H17" : "M9 11H15M9 15H13";
  icon.innerHTML = `
    <g stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">
      <path d="${outline}" fill="currentColor" fill-opacity=".08"/>
      <path d="${fold}" fill="currentColor" fill-opacity=".22"/>
      <path d="${lines}" fill="none"/>
    </g>`;
  return icon;
}

function presetSizeLabel({ rows, cols }) {
  const label = document.createElement("span");
  const details = document.createElement("span");
  details.className = "preset-details";
  details.textContent = `(${rows}줄 × ${cols}칸)`;
  label.append(`${rows * cols}자 `, details);
  return label;
}

function syncPresetUI() {
  const active = isPresetMode();
  const button = document.getElementById("preset-menu-button");
  const gridSelect = document.getElementById("grid-cols-select");
  const traditionalGrid = document.getElementById("traditional-grid");
  const portraitButton = document.getElementById("btn-portrait");
  const landscapeButton = document.getElementById("btn-landscape");

  if (button) {
    const preset = getActiveManuscriptPreset();
    if (active) {
      button.replaceChildren(presetPaperIcon(preset.orientation), presetSizeLabel(preset));
    } else {
      button.textContent = "PRESET";
    }
    button.setAttribute("aria-label", active ? preset.name : "프리셋 선택");
    button.classList.toggle("preset-active", active);
    button.classList.toggle("border-slate-300", !active);
    button.classList.toggle("bg-white", !active);
    button.classList.toggle("text-slate-600", !active);
  }
  document.querySelectorAll(".preset-option").forEach((option) => {
    const preset = MANUSCRIPT_PRESETS[option.dataset.presetId];
    if (preset.orientation && !option.querySelector(".preset-paper-icon")) {
      option.replaceChildren(presetPaperIcon(preset.orientation), presetSizeLabel(preset));
      option.setAttribute("aria-label", preset.name);
    }
    const selected = active && option.dataset.presetId === AppState.presetId;
    option.classList.toggle("bg-slate-100", selected);
    option.classList.toggle("font-black", selected);
    option.dataset.selected = selected ? "true" : "false";
    option.classList.toggle(
      "preset-clear-option",
      option.dataset.presetId === "none",
    );
  });
  if (gridSelect) {
    gridSelect.disabled = active;
    const arrows = gridSelect.closest(".step-field")?.querySelector(".step-arrows");
    if (arrows) arrows.inert = active;
  }
  if (traditionalGrid) traditionalGrid.disabled = false;
  if (portraitButton) portraitButton.disabled = active;
  if (landscapeButton) landscapeButton.disabled = active;
}

function applyManuscriptPreset(presetId) {
  const preset = MANUSCRIPT_PRESETS[presetId] || MANUSCRIPT_PRESETS.none;

  if (preset.id === "none") {
    disableManuscriptPreset();
    return;
  }

  if (!isPresetMode()) {
    AppState.presetRestoreState = {
      gridCols: AppState.gridCols,
      orientation: AppState.orientation,
      traditionalGrid: AppState.traditionalGrid,
      hideStudentInfo: AppState.hideStudentInfo,
      hideCharCount: AppState.hideCharCount,
      hideManuscriptHeader: AppState.hideManuscriptHeader,
      hidePageNumbers: AppState.hidePageNumbers,
      excludeFirstPage: AppState.excludeFirstPage,
    };
  }

  AppState.presetId = preset.id;
  AppState.presetMode = true;
  AppState.gridCols = String(preset.cols);
  AppState.traditionalGrid = true;
  AppState.hideStudentInfo = true;
  AppState.hideCharCount = true;
  AppState.hideManuscriptHeader = false;
  AppState.hidePageNumbers = false;
  AppState.excludeFirstPage = true;
  // 원문만 보고 있던 경우 프리셋을 적용하는 동안 따라 쓰기를 표시한다.
  if (!AppState.patternGuide && !AppState.patternEmpty) {
    AppState.presetRestoreState.sourceOnly = true;
    AppState.patternGuide = true;
    document.getElementById("pattern-guide").checked = true;
  }

  setOrientation(preset.orientation);
  document.getElementById("grid-cols-select").value = String(preset.cols);
  document.getElementById("traditional-grid").checked = true;
  document.getElementById("hide-student-info").checked = true;
  document.getElementById("hide-char-count").checked = true;
  document.getElementById("hide-manuscript-header").checked = false;
  document.getElementById("hide-page-numbers").checked = false;
  document.getElementById("exclude-first-page").checked = !AppState.excludeFirstPage;
  syncPresetUI();
  markStateChanged();
  renderPages();
}

function disableManuscriptPreset() {
  const restore = AppState.presetRestoreState;

  AppState.presetId = "none";
  AppState.presetMode = false;
  AppState.presetRestoreState = null;

  if (restore) {
    AppState.gridCols = restore.gridCols;
    AppState.traditionalGrid = restore.traditionalGrid;
    AppState.hideStudentInfo = restore.hideStudentInfo;
    AppState.hideCharCount = restore.hideCharCount;
    AppState.hideManuscriptHeader = restore.hideManuscriptHeader;
    AppState.hidePageNumbers = restore.hidePageNumbers;
    AppState.excludeFirstPage = restore.excludeFirstPage;
    if (restore.sourceOnly && !AppState.patternEmpty) AppState.patternGuide = false;
    if (AppState.excludeFirstPage && !AppState.patternEmpty && !AppState.patternGuide) {
      AppState.excludeFirstPage = false;
    }
    document.getElementById("pattern-guide").checked = AppState.patternGuide;
    setOrientation(restore.orientation);
  }

  document.getElementById("grid-cols-select").value = AppState.gridCols;
  document.getElementById("traditional-grid").checked =
    AppState.traditionalGrid;
  document.getElementById("hide-student-info").checked =
    AppState.hideStudentInfo;
  document.getElementById("hide-char-count").checked = AppState.hideCharCount;
  document.getElementById("hide-manuscript-header").checked =
    AppState.hideManuscriptHeader;
  document.getElementById("hide-page-numbers").checked =
    AppState.hidePageNumbers;
  document.getElementById("exclude-first-page").checked =
    !AppState.excludeFirstPage;
  syncPresetUI();
  markStateChanged();
  renderPages();
}

/* 일반 헤더·푸터를 만들지 않는 프리셋 전용 지면. */
function createPresetStudentInfo() {
  const info = document.createElement("div");
  info.className = "absolute flex items-center font-bold text-slate-700";
  info.style.top = `${SETTINGS.manuscriptPreset.studentInfoTopMm}mm`;
  info.style.left = SETTINGS.manuscriptPreset.studentInfoLeftMm + "mm";
  // 고정 폭을 두면 페이지 중간에서 학생 정보가 잘리므로,
  // 좌우 여백 사이의 모든 너비를 사용한다. 설정값은 최소 폭으로만 쓴다.
  info.style.right = SETTINGS.manuscriptPreset.sideMarginMm + "mm";
  info.style.minWidth = `${SETTINGS.manuscriptPreset.studentInfoWidthMm}mm`;
  info.style.maxWidth = `calc(100% - ${2 * SETTINGS.manuscriptPreset.sideMarginMm}mm)`;
  info.style.gap = `${SETTINGS.manuscriptPreset.studentInfoGapMm}mm`;
  info.style.fontSize = `${SETTINGS.manuscriptPreset.studentInfoFontSizePx}px`;
  const placeholders = getBlankPlaceholders();
  info.innerHTML = `
    <span class="school-placeholder shrink-0 whitespace-nowrap overflow-hidden text-ellipsis" contenteditable="true">${escapeHTML(placeholders.school)}</span>
    <span class="grade-placeholder shrink-0 whitespace-nowrap overflow-hidden text-ellipsis" contenteditable="true">${escapeHTML(placeholders.grade)}</span>
    <span class="preset-name-box whitespace-nowrap">이름 : <span class="name-placeholder preset-name-placeholder inline-block  align-bottom text-center  overflow-hidden text-ellipsis" contenteditable="true">${escapeHTML(AppState.studentName)}</span></span>
  `;
  return info;
}

function buildPresetGridPage(innerDiv, spec, optRows, cellsPerPage) {
  const preset = getActiveManuscriptPreset();

  if (!AppState.hideStudentInfo) {
    innerDiv.appendChild(createPresetStudentInfo());
  }

  const gridAnchor = document.createElement("div");
  gridAnchor.className = "absolute inset-0 flex items-center justify-center";
  gridAnchor.style.pointerEvents = "none";

  const metrics = getPresetGridMetrics();
  const gridStage = document.createElement("div");
  gridStage.className = "relative";
  gridStage.style.width = `${metrics.widthMm}mm`;
  gridStage.style.height = `${
    metrics.cellWidthMm * metrics.rows +
    metrics.rowGapMm * Math.max(0, metrics.rows - 1)
  }mm`;

  const grid = createTraditionalGrid(spec, optRows, cellsPerPage);
  grid.style.pointerEvents = "auto";
  gridStage.appendChild(grid);

  if (SETTINGS.manuscript.showHorizontalLines) {
    const lineWidth = `calc(100% + ${SETTINGS.manuscriptPreset.horizontalLineExtraWidthMm}mm)`;
    const createCenteredLine = (verticalPosition, value) => {
      const line = document.createElement("div");
      line.className = "absolute border-t custom-grid-border";
      line.style[verticalPosition] = value;
      line.style.width = lineWidth;
      line.style.left = "50%";
      line.style.transform = "translateX(-50%)";
      line.style.boxSizing = "border-box";
      return line;
    };
    gridStage.appendChild(
      createCenteredLine(
        "bottom",
        `calc(100% + ${SETTINGS.manuscript.gridLineGap}mm)`,
      ),
    );
    gridStage.appendChild(
      createCenteredLine(
        "top",
        `calc(100% + ${SETTINGS.manuscript.gridLineGap}mm)`,
      ),
    );
  }

  if (!AppState.hideManuscriptHeader) {
    const numberLabel = document.createElement("div");
    numberLabel.className = "absolute text-slate-600 leading-none";
    numberLabel.style.bottom = `calc(100% + ${SETTINGS.manuscript.gridLineGap + 2}mm)`;
    numberLabel.style.right = `${SETTINGS.manuscriptPreset.numberInsetFromRightMm}mm`;
    numberLabel.style.fontFamily = '"Noto Serif KR", serif';
    numberLabel.style.fontStyle = "italic";
    numberLabel.style.fontSize = `${SETTINGS.manuscriptPreset.numberFontSizePx}px`;
    numberLabel.style.color = "var(--grid-color)";
    numberLabel.innerHTML = `No. <span class="inline-block align-baseline border-b" style="width:${SETTINGS.manuscriptPreset.numberUnderlineWidthMm}mm; border-color:var(--grid-color)"></span>`;
    gridStage.appendChild(numberLabel);
  }

  if (!AppState.hidePageNumbers) {
    const sizeLabel = document.createElement("div");
    sizeLabel.className = "absolute text-slate-600 leading-none";
    sizeLabel.style.top = `calc(100% + ${SETTINGS.manuscript.gridLineGap + 2}mm)`;
    sizeLabel.style.left = `${SETTINGS.manuscriptPreset.footerInsetFromLeftMm}mm`;
    sizeLabel.style.fontFamily = '"Noto Serif KR", serif';
    sizeLabel.style.fontSize = `${SETTINGS.manuscriptPreset.footerFontSizePx}px`;
    sizeLabel.style.color = "var(--grid-color)";
    sizeLabel.textContent = `${preset.rows} × ${preset.cols}`;
    gridStage.appendChild(sizeLabel);
  }

  gridAnchor.appendChild(gridStage);
  innerDiv.appendChild(gridAnchor);
}

function bindPresetUI() {
  const menuButton = document.getElementById("preset-menu-button");
  const menu = document.getElementById("preset-menu");
  if (!menuButton || !menu) return;

  menuButton.addEventListener("click", () => menu.classList.toggle("hidden"));
  document.addEventListener("click", (event) => {
    if (
      !menu.classList.contains("hidden") &&
      !menu.contains(event.target) &&
      !menuButton.contains(event.target)
    ) {
      menu.classList.add("hidden");
    }
  });
  document.querySelectorAll(".preset-option").forEach((button) => {
    button.addEventListener("click", () => {
      applyManuscriptPreset(button.dataset.presetId);
      menu.classList.add("hidden");
    });
  });
  syncPresetUI();
}
