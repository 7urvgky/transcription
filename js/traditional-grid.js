"use strict";

/**
 * ============================================================
 * Traditional Manuscript Grid
 * 전통 원고지 전용 렌더러
 *
 * 주의:
 * - 기존 createGridSvg()는 절대 수정하지 않는다.
 * - 기존 createGridBody()도 수정하지 않는다.
 * - 기존 문자 렌더링(renderGridPageContent)을 그대로 사용한다.
 * - 기존 일반 원고지와 완전히 독립된 지면 구조를 만든다.
 * ============================================================
 */
function calculateTraditionalGridRows(cols) {
  if (cols === "line") {
    return ManuscriptEngine.calculateOptimalRows(cols);
  }

  const colsNum = parseInt(cols, 10);

  if (!Number.isFinite(colsNum) || colsNum <= 0) {
    return 1;
  }

  const usableWidthMm = ManuscriptEngine.getUsableGridWidthMm();

  const cellWidthMm = usableWidthMm / colsNum;

  const rowGapMm = Number(SETTINGS.manuscript.traditionalRowGap) || 0;

  /*
   * 일반 원고지가 사용할 수 있는 실제 높이
   */
  const usableHeightMm = ManuscriptEngine.calculateGridAvailableHeightMm();

  /*
   * 전통 원고지:
   *
   * rows × cellHeight
   * +
   * (rows - 1) × rowGap
   *
   * 이 높이가 usableHeightMm을 넘지 않아야 한다.
   */
  let traditionalRows = Math.floor(
    (usableHeightMm + rowGapMm) / (cellWidthMm + rowGapMm),
  );

  traditionalRows = Math.max(1, traditionalRows);

  return traditionalRows;
}

/**
 * 현재 원고지 모드에서 사용할 행 수를 반환한다.
 *
 * traditionalGrid가 false이면 기존과 완전히 동일하다.
 */
function getActiveGridRows(cols) {
  if (typeof isPresetMode === "function" && isPresetMode()) {
    return getActiveManuscriptPreset().rows;
  }

  if (AppState.traditionalGrid && cols !== "line") {
    return calculateTraditionalGridRows(cols);
  }

  return ManuscriptEngine.calculateOptimalRows(cols);
}

function createTraditionalGridRow(colsNum, cellWidthMm, rowIndex, totalRows) {
  const row = document.createElement("div");

  row.className = "traditional-grid-row relative";

  row.style.width = "100%";

  row.style.height = `${cellWidthMm}mm`;

  row.style.flex = "0 0 auto";

  /*
   * 셀을 담는 실제 DOM
   */
  const gridBody = document.createElement("div");

  gridBody.className = "grid gap-0 w-full h-full relative";

  gridBody.style.gridTemplateColumns = `repeat(${colsNum}, minmax(0, 1fr))`;

  gridBody.style.gridTemplateRows = "1fr";

  /*
   * 실제 셀 생성
   */
  for (let c = 0; c < colsNum; c++) {
    const cell = document.createElement("div");

    /*
     * 기존 renderGridPageContent()가
     * 이 클래스를 찾아 문자 데이터를 넣는다.
     */
    cell.className =
      "grid-cell-guide flex items-center justify-center relative aspect-square";

    gridBody.appendChild(cell);
  }

  /*
   * 격자 및 가이드를 SVG로 그린다.
   *
   * SVG를 먼저 삽입해도 되지만,
   * 문자 DOM이 위에 있어야 하므로
   * gridBody를 먼저 삽입하고
   * SVG를 마지막에 넣되 pointer-events:none으로 처리한다.
   */
  row.appendChild(gridBody);

  const svgGrid = createTraditionalRowSvg(
    colsNum,
    rowIndex,
    totalRows,
    cellWidthMm,
  );

  row.appendChild(svgGrid);

  return row;
}

/**
 * ============================================================
 * 전통 원고지 글자 수 표시
 * ============================================================
 *
 * 기존 createCharCountLabels()는
 * 전체 원고지가 하나의 직사각형이라고 가정한다.
 *
 * 전통 원고지는 행 사이에 빈 공간이 있기 때문에
 * 별도의 위치 계산을 사용한다.
 */
function createTraditionalCharCountLabels(
  relativeContainer,
  spec,
  optRows,
  colsNum,
  cellsPerPage,
  cellWidthMm,
  rowGapMm,
) {
  const pageOffset = spec.pageIdx * cellsPerPage;

  for (let r = 0; r < optRows; r++) {
    const rowStartCell = pageOffset + r * colsNum;

    const rowEndCell = pageOffset + (r + 1) * colsNum;

    const currentMaxMultiplesCount = Math.floor(rowEndCell / 100);

    for (let k = 1; k <= currentMaxMultiplesCount; k++) {
      const targetBaseValue = 100 * k;

      if (targetBaseValue > rowStartCell && targetBaseValue <= rowEndCell) {
        const labelVal = rowEndCell;

        const label = document.createElement("div");

        label.className =
          "absolute text-[10px] custom-grid-text font-mono font-bold opacity-75 flex items-center justify-start pointer-events-none";

        label.style.right = "-32px";

        label.style.width = "25px";

        /*
         * 행 사이 간격을 포함한 실제 위치
         */
        const rowTopMm = r * (cellWidthMm + rowGapMm);

        label.style.top = `${rowTopMm}mm`;

        label.style.height = `${cellWidthMm}mm`;

        label.textContent = labelVal;

        relativeContainer.appendChild(label);

        break;
      }
    }
  }
}

/**
 * ============================================================
 * 전통 원고지 전체
 * ============================================================
 */
function createTraditionalGrid(spec, optRows, cellsPerPage) {
  const presetMetrics =
    typeof isPresetMode === "function" && isPresetMode()
      ? getPresetGridMetrics()
      : null;

  const colsNum = presetMetrics
    ? presetMetrics.cols
    : parseInt(AppState.gridCols, 10);

  const usableWidthMm = presetMetrics
    ? presetMetrics.widthMm
    : ManuscriptEngine.getUsableGridWidthMm();

  const cellWidthMm = presetMetrics
    ? presetMetrics.cellWidthMm
    : usableWidthMm / colsNum;

  const rowGapMm = presetMetrics
    ? presetMetrics.rowGapMm
    : SETTINGS.manuscript.traditionalRowGap;

  /*
   * 전체 전통 원고지 컨테이너
   */
  const relativeContainer = document.createElement("div");

  relativeContainer.className =
    "traditional-grid-container relative mx-auto block";

  relativeContainer.style.width = `${usableWidthMm}mm`;

  /*
   * 마지막 행에는 gap을 넣지 않는다.
   *
   * 전체 높이 =
   *
   * 행 높이 × 행 수
   * +
   * 행 사이 간격 × (행 수 - 1)
   */
  const totalHeightMm =
    cellWidthMm * optRows + rowGapMm * Math.max(0, optRows - 1);

  relativeContainer.style.height = `${totalHeightMm}mm`;

  relativeContainer.dataset.gridHeightMm = totalHeightMm;

  relativeContainer.dataset.gridRows = optRows;

  relativeContainer.style.display = "flex";

  relativeContainer.style.flexDirection = "column";

  relativeContainer.style.gap = `${rowGapMm}mm`;

  /*
   * 행 생성
   */
  for (let r = 0; r < optRows; r++) {
    const row = createTraditionalGridRow(colsNum, cellWidthMm, r, optRows);

    relativeContainer.appendChild(row);
  }
  /*
   * ============================================================
   * 전체 외곽선
   *
   * 행 단위의 격자와 별도로 전체 페이지를 감싼다.
   * 따라서 행 사이의 빈 공간에서도 좌우 외곽선이 이어진다.
   * ============================================================
   */
  const outerBorder = createTraditionalOuterBorder(
    colsNum,
    optRows,
    cellWidthMm,
    rowGapMm,
  );

  relativeContainer.appendChild(outerBorder);
  /*
   * 글자 수 표시
   */
  if (!AppState.hideCharCount) {
    createTraditionalCharCountLabels(
      relativeContainer,
      spec,
      optRows,
      colsNum,
      cellsPerPage,
      cellWidthMm,
      rowGapMm,
    );
  }

  return relativeContainer;
}

/**
 * ============================================================
 * 전통 원고지 여부를 데이터셋에 표시
 * ============================================================
 */
function isTraditionalGridEnabled() {
  return AppState.traditionalGrid === true && AppState.gridCols !== "line";
}
