"use strict";

// 빈칸과 문단 채움 칸을 포함해 셀 경계까지 비교한다.
function gridPageKey(cells, mode) {
  return mode === "empty" ? "empty" : JSON.stringify(cells);
}

// 좌우 여백이 다른 전각 부호도 실제 획의 중심을 기준으로 칸 안에 맞춘다.
const traceMetrics = new Map();
const traceProbe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });

// WebKit은 기준선 위에만 있는 획의 descent를 음수 대신 0으로 보고할 수 있다.
// 이 경우에만 같은 글꼴로 그려 실제 획의 세로 중심을 측정한다.
function traceInkMiddle(text, metrics) {
  const middle = ((metrics.actualBoundingBoxAscent ?? 80) -
    (metrics.actualBoundingBoxDescent ?? 10)) / 2;
  if (metrics.actualBoundingBoxDescent !== 0 && metrics.actualBoundingBoxAscent !== 0) {
    return middle;
  }
  const side = 150, baseline = 110;
  traceProbe.clearRect(0, 0, side, side);
  traceProbe.fillText(text, side / 2, baseline);
  const pixels = traceProbe.getImageData(0, 0, side, side).data;
  let first = 3, last = pixels.length - 1;
  while (first <= last && pixels[first] < 64) first += 4;
  while (last >= first && pixels[last] < 64) last -= 4;
  if (first > last) return middle;
  const rowBytes = side * 4;
  return baseline - (Math.floor(first / rowBytes) + Math.floor(last / rowBytes) + 1) / 2;
}

function traceFit(text, size, limit, preferred = 1) {
  const family = AppState.traceFontFamily === "sans" ? "Sans" : "Serif";
  const key = family + text;
  if (!traceMetrics.has(key)) {
    traceProbe.font = `500 100px "Noto ${family} JP", "Noto ${family} KR"`;
    traceProbe.textAlign = "center";
    const m = traceProbe.measureText(text);
    const left = m.actualBoundingBoxLeft ?? m.width / 2;
    const right = m.actualBoundingBoxRight ?? m.width / 2;
    if (traceMetrics.size >= 1024) traceMetrics.clear();
    traceMetrics.set(key, { width: left + right, center: (right - left) / 2,
      middle: traceInkMiddle(text, m) });
  }
  const metric = traceMetrics.get(key);
  const scale = Math.min(preferred, limit / Math.max(1, metric.width * size / 100));
  return { scale, baseline: metric.middle * size / 100, offset: metric.center * size / 100 * scale };
}

function appendLayoutTexts(svgHtml, layout) {
  layout.chars.forEach((item, index) => {
    const previous = layout.chars[index - 1];
    const next = layout.chars[index + 1];
    const limit = Math.min(2 * item.x, 2 * (100 - item.x),
      previous ? item.x - previous.x : 100, next ? next.x - item.x : 100) - 3;
    const width = index === 0 && layout.type.startsWith("squeezed")
      ? (layout.chars.length === 3 ? 53 : 66) : limit;
    const { scale, offset, baseline } = traceFit(item.text, item.fontSize, width, item.scaleX);
    svgHtml += `<text x="0" y="${item.y + baseline}" text-anchor="middle"
      font-size="${item.fontSize}" class="fill-current text-slate-800"
      transform="translate(${item.x - offset}, 0) scale(${scale}, 1)">${escapeHTML(item.text)}</text>`;
  });
  return svgHtml;
}

function drawCellContent(cell, cellData, nextState, cellWidthMm) {
  // ============================================================
  // 특수 문장부호 여부 판정
  // ============================================================

  const isSpecialPunct = nextState.includes("_S_");

  const layout = ManuscriptEngine.getCellLayout(cellData);
  if (cellData.longDash) {
    cell.innerHTML = `<svg viewBox="0 0 200 100" aria-hidden="true"
      class="absolute pointer-events-none text-slate-800"
      style="width:200%;height:100%;left:0;top:0;z-index:10">
      <g class="trace-text-node"><path d="M8 50H192" stroke="currentColor"
        stroke-width="${5 * AppState.charScale}" /></g></svg>`;
    return;
  }

  // ============================================================
  // SVG 렌더링
  // ============================================================

  if (isSpecialPunct) {
    let svgHtml = `
      <svg viewBox="0 0 100 100"
           class="w-full h-full select-none absolute inset-0 pointer-events-none"
           style="z-index: 10;">
      <g class="trace-text-node">
    `;

    // ============================================================
    // layout 기반 렌더링
    // ============================================================

    if (cellData.ellipsis) {
      const y = cellData.char === "…" ? CENTER_Y : PERIOD_Y;
      for (const x of [24, 50, 76]) {
        svgHtml += `<circle class="fill-current text-slate-800" cx="${x}" cy="${y}" r="${6 * AppState.charScale}"/>`;
      }
    } else if (layout) {
      svgHtml = appendLayoutTexts(svgHtml, layout);
    }

    // ============================================================
    // 단일 문장부호 렌더링
    // ============================================================
    else {
      const char = escapeHTML(cellData.char);

      let x = SINGLE_NORMAL_X;
      const y = getPunctY(cellData.char);

      if (cellData.bracket) {
        x = cellData.bracket === "open" ? 70 : 30;
      }

      // 마침표, 쉼표
      if (isPeriodOrComma(markKey(cellData.char))) {
        x = SINGLE_PERIOD_X;
      }

      // 여는 따옴표
      else if (cellData.quote === "open") {
        x = SINGLE_OPEN_QUOTE_X;
      }

      // 닫는 따옴표
      else if (cellData.quote === "close") {
        x = SINGLE_CLOSE_QUOTE_X;
      }

      const size = (cellData.bracket ? 86 : 100) * AppState.charScale;
      const { scale, offset, baseline } = traceFit(cellData.char, size, 2 * Math.min(x, 100 - x) - 8);
      svgHtml += `
    <text x="0" transform="translate(${x - offset}, 0) scale(${scale}, 1)"
          y="${y + baseline}"
          text-anchor="middle"
          font-size="${size}"
          class="fill-current text-slate-800">
      ${char}
    </text>
  `;
    }

    // ============================================================
    // SVG 종료
    // ============================================================

    svgHtml += `</g></svg>`;

    cell.innerHTML = svgHtml;
  }

  // ============================================================
  // 일반 문자 렌더링
  // ============================================================
  else {


    const charSpan = document.createElement("span");

    charSpan.className =
      "text-slate-800 trace-text-node select-none absolute inset-0 flex items-center justify-center w-full h-full pointer-events-none cell-char-span";

    charSpan.style.lineHeight = "1";

    const charText = document.createElement("span");

    charText.textContent = cellData.char;

    charText.style.fontSize = `${cellWidthMm * AppState.charScale}mm`;

    /* 실제 문자만 위로 이동 */
    const scale = cellData.isAlphanumeric
      ? traceFit(cellData.char, 100 * AppState.charScale, 88).scale : 1;
    charText.style.transform = `translateY(-4%) scaleX(${scale})`;

    charSpan.appendChild(charText);

    cell.replaceChildren(charSpan);
  }
}

// 5. 원문 읽기 전용 렌더러
function renderSourcePageContent(wrapper, spec) {
  const { fontSize, segments, lineHeight } = spec.pageData;
  const key = JSON.stringify([fontSize, segments, lineHeight]);
  if (wrapper.dataset.stateKey === key) return;
  const content = wrapper.querySelector(".p-inner-content");
  content.style.fontSize = fontSize;
  content.style.lineHeight = lineHeight + "px";
  const columns = sourceColumns(content);
  columns.forEach(column => column.replaceChildren());
  for (const segment of segments) {
    columns[segment.column].appendChild(sourceParagraph(segment));
  }
  wrapper.dataset.stateKey = key;
}

// 6. 원고지 렌더러
function renderGridPageContent(wrapper, spec, cellsPerPage) {
  const pageCells = spec.rows;

  const pageContentHash = gridPageKey(pageCells, spec.currentMode);

  if (wrapper.dataset.pageContentState === pageContentHash) {
    return;
  }
  wrapper.dataset.pageContentState = pageContentHash;

  const cells = wrapper.querySelectorAll(".grid-cell-guide");
  const colsNum = parseInt(AppState.gridCols);

  const cellWidthMm = isPresetMode() ? getPresetGridMetrics().cellWidthMm
    : ManuscriptEngine.getUsableGridWidthMm(colsNum) / colsNum;
  for (let c = 0; c < cellsPerPage; c++) {
    const cellData = pageCells[c] || { char: "" };
    const cell = cells[c];
    if (!cell) continue;

    let nextState = "EMPTY";
    if (
      spec.currentMode === "guide" &&
      cellData.char &&
      cellData.char !== " "
    ) {
      const type = ManuscriptEngine.getCellType(cellData);
      const special = type !== "normal" || cellData.quote || cellData.bracket ||
        cellData.ellipsis || isGridMark(cellData.char);
      nextState = cellData.char + (special ? "_S_" : "_N_") +
        (cellData.squeezedPunct || "") + "_" + (cellData.quote || type);
    }

    if (cell.dataset.charState === nextState) continue;

    if (nextState === "EMPTY") {
      cell.innerHTML = "";
    } else {
      drawCellContent(cell, cellData, nextState, cellWidthMm);
    }
    cell.dataset.charState = nextState;
  }
}

// 7. 줄 노트 전용 렌더러
function renderLinePageContent(wrapper, spec, optRows) {
  const pageContentHash = spec.currentMode + JSON.stringify(spec.rows);

  if (wrapper.dataset.pageContentState === pageContentHash) {
    return;
  }
  wrapper.dataset.pageContentState = pageContentHash;

  const rowDivs = wrapper.querySelectorAll(".manuscript-grid-border > .manuscript-grid-border");

  for (let r = 0; r < optRows; r++) {
    const lineObj = spec.rows[r] || {
      text: "",
      isFirstLine: false,
      isLastLineOfPara: true,
    };
    const lineText = lineObj.text;
    const rowDiv = rowDivs[r];
    if (!rowDiv) continue;

    let nextState = "EMPTY";
    if (spec.currentMode === "guide" && lineText) {
      nextState =
        lineText + "_" + lineObj.isFirstLine + "_" + lineObj.isLastLineOfPara;
    }

    if (rowDiv.dataset.lineState === nextState) continue;

    if (nextState === "EMPTY") {
      rowDiv.replaceChildren();
    } else {
      const textSpan = document.createElement("div");
      textSpan.textContent = lineText;
      textSpan.className =
        "trace-text-node text-slate-800 font-medium select-none absolute left-[2mm] right-[2mm] bottom-[1.8mm] leading-none pb-0 whitespace-pre line-note-text-span";
      textSpan.style.textAlign = "justify";
      textSpan.style.textJustify = "inter-character";

      if (lineObj.isLastLineOfPara) {
        textSpan.style.textAlignLast = "left";
      } else {
        textSpan.style.textAlignLast = "justify";
      }

      textSpan.style.textIndent = lineObj.isFirstLine ? "1.2em" : "0";

      textSpan.style.fontSize = `${lineNoteMetrics().fontMm}mm`;
      rowDiv.replaceChildren(textSpan);
    }
    rowDiv.dataset.lineState = nextState;
  }
}

// 4. 지면 데이터 동기화 분기 제어부
function renderPageContents(pageSpecs, currentLayoutSignature) {
  const container = document.getElementById("pages-container");
  const wrappers = Array.from(
    container.querySelectorAll(".page-scale-wrapper"),
  );
  const pageClass =
    AppState.orientation === "portrait"
      ? "a4-page print-page portrait-page"
      : "a4-page print-page landscape-page";
  const placeholders = getBlankPlaceholders();
  const headerHTML = buildHeaderHTML(placeholders);
  const optRows = getActiveGridRows(AppState.gridCols);
  const isLineNote = AppState.gridCols === "line";
  const cellsPerPage = isLineNote
    ? optRows
    : parseInt(AppState.gridCols) * optRows;

  for (let i = 0; i < pageSpecs.length; i++) {
    const spec = pageSpecs[i];
    const wrapper = wrappers[i];
    const sourceFrameState =
      spec.type === "source"
        ? `${spec.sIdx}_${spec.totalSourcePages}`
        : `${spec.pageIdx}_${spec.totalGridPages}`;

    // 레이아웃 비틀림 감지 시 해당 단일 지면만 뼈대 복원
    if (
      wrapper.dataset.pageType !== spec.type ||
      wrapper.dataset.pageMode !== (spec.currentMode || "none") ||
      wrapper.dataset.layoutSignature !== currentLayoutSignature ||
      wrapper.dataset.sourceFrameState !== sourceFrameState
    ) {
      const rebuiltWrapper =
        spec.type === "line"
          ? buildLineNoteSkeletonPage(spec, pageClass, headerHTML, optRows)
          : buildSkeletonPage(
              spec,
              pageClass,
              headerHTML,
              optRows,
              cellsPerPage,
            );
      wrapper.innerHTML = rebuiltWrapper.innerHTML;
      wrapper.dataset.pageType = spec.type;
      wrapper.dataset.pageMode = spec.currentMode || "none";
      wrapper.dataset.layoutSignature = currentLayoutSignature;
      wrapper.dataset.sourceFrameState = sourceFrameState;
      delete wrapper.dataset.stateKey;
      delete wrapper.dataset.pageContentState;
    }

    // 각 서브 전용 렌더러에게 세부 그리기 작업 양도
    if (spec.type === "source") {
      renderSourcePageContent(wrapper, spec);
    } else if (spec.type === "grid") {
      renderGridPageContent(wrapper, spec, cellsPerPage);
    } else if (spec.type === "line") {
      renderLinePageContent(wrapper, spec, optRows);
    }
  }
}

// 3. 고성능 Flyweight 엘리먼트 풀 유지보수기
function adjustDOMWrappersPool(container, pageSpecs, currentLayoutSignature) {
  const existingWrappers = Array.from(
    container.querySelectorAll(".page-scale-wrapper"),
  );

  // 넘치는 기존 래퍼 엘리먼트 메모리 해제
  while (existingWrappers.length > pageSpecs.length) {
    const popped = existingWrappers.pop();
    container.removeChild(popped);
  }

  const pageClass =
    AppState.orientation === "portrait"
      ? "a4-page print-page portrait-page"
      : "a4-page print-page landscape-page";
  const placeholders = getBlankPlaceholders();
  const headerHTML = buildHeaderHTML(placeholders);
  const optRows = getActiveGridRows(AppState.gridCols);
  const isLineNote = AppState.gridCols === "line";
  const cellsPerPage = isLineNote
    ? optRows
    : parseInt(AppState.gridCols) * optRows;

  // 부족한 분량만 최소 가상 객체 주입
  while (existingWrappers.length < pageSpecs.length) {
    const newSpec = pageSpecs[existingWrappers.length];
    const newWrapper =
      newSpec.type === "line"
        ? buildLineNoteSkeletonPage(newSpec, pageClass, headerHTML, optRows)
        : buildSkeletonPage(
            newSpec,
            pageClass,
            headerHTML,
            optRows,
            cellsPerPage,
          );
    container.appendChild(newWrapper);
    existingWrappers.push(newWrapper);
  }
}

// 2. 페이지 스펙 모델링 생성부
function buildPageSpecs() {
  const pageSpecs = [];

  // A4 원문 읽기 지면
  if (!AppState.excludeFirstPage) {
    const paragraphs = AppState.sourceText.split(/\r\n?|\n/);
    const sourcePages = SourcePageEngine.paginateSourceText(paragraphs);
    sourcePages.forEach((pageData, sIdx) => {
      pageSpecs.push({
        type: "source",
        sIdx: sIdx,
        totalSourcePages: sourcePages.length,
        pageData: pageData,
      });
    });
  }

  // 원고지 및 줄노트 지면 계산
  const optRows = getActiveGridRows(AppState.gridCols);
  const isLineNote = AppState.gridCols === "line";
  const cols = isLineNote ? 1 : Number(AppState.gridCols);
  const data = isLineNote
    ? SourcePageEngine.splitTextForLineNote(AppState.sourceText, lineNoteMetrics().limit)
    : ManuscriptEngine.parseTextToManuscriptCells(AppState.sourceText, cols);

  const renderingModes = [];
  if (AppState.patternGuide) renderingModes.push("guide");
  if (AppState.patternEmpty) renderingModes.push("empty");
  if (!renderingModes.length && !pageSpecs.length) renderingModes.push("empty");

  renderingModes.forEach((currentMode) => {
    // 본보기와 연습 줄을 한 쌍으로 배치한다. 홀수 행의 마지막 줄은 사용하지 않는다.
    const paired = currentMode === "guide" && AppState.practiceRows && optRows >= 2;
    const perPage = cols * (paired ? Math.floor(optRows / 2) : optRows);
    const totalGridPages = Math.ceil(data.length / perPage) || 1;
    for (let pageIdx = 0; pageIdx < totalGridPages; pageIdx++) {
      const rows = [];
      if (currentMode === "guide") {
        const start = pageIdx * perPage;
        const end = Math.min(start + perPage, data.length);
        for (let i = start; i < end; i += cols) {
          rows.push(...data.slice(i, i + cols));
          if (paired) rows.length += cols;
        }
      }
      pageSpecs.push({
        type: isLineNote ? "line" : "grid",
        pageIdx,
        totalGridPages,
        rows,
        currentMode: currentMode,
      });
    }
  });

  return pageSpecs;
}

// 1. renderPages() 전체 조판 엔진 책임 분배 실행계획부
function renderPages() {
  rememberPreviewPosition();
  syncPracticeOptions();
  syncStudentVisibility();
  const container = document.getElementById("pages-container");
  const computedGridRows = getActiveGridRows(AppState.gridCols);
  const currentLayoutSignature = [
    AppState.orientation,
    AppState.gridCols,
    AppState.traditionalGrid,
    AppState.presetMode,
    AppState.presetId,
    AppState.traceFontFamily,
    AppState.charScale,
    AppState.sourceFontSize,
    AppState.sourceFontFamily,
    AppState.sourceLineSpacing,
    AppState.sourceColumnCount,
    AppState.sourceColumnDivider,
    computedGridRows,

    AppState.hideInputTitle,
    studentInfoHidden(),

    AppState.hideManuscriptHeader,
    AppState.hideCharCount,
    AppState.hidePageNumbers,
    AppState.excludeFirstPage,
    AppState.hideStudentInfo,
    AppState.crossGuide,

    AppState.leftTriangleGuide,
    AppState.leftTriangleGuideColor,
    AppState.leftTriangleGuideOpacity,

    AppState.topTriangleGuide,
    AppState.topTriangleGuideColor,
    AppState.topTriangleGuideOpacity,

    AppState.diamondGuide,
    AppState.diamondGuideColor,
    AppState.diamondGuideOpacity,

    AppState.squareGuide,
    AppState.squareGuideColor,
    AppState.squareGuideOpacity,
    AppState.squareGuideInset,

    AppState.currentGridColor,
    AppState.gridOpacity,

    AppState.crossGuideColor,
    AppState.crossGuideOpacity,

    AppState.patternGuide,
    AppState.patternEmpty,
  ].join("_");

  // 단계 A: 페이지 메타 스펙 빌드 (구조 연산 전담)
  const pageSpecs = buildPageSpecs();

  // 단계 B: DOM 페이지 래퍼 보존 및 조율 (엘리먼트 풀 재사용 기법)
  adjustDOMWrappersPool(container, pageSpecs, currentLayoutSignature);

  // 단계 C: 각 지면 서브 렌더러 분기 및 가상 렌더링 (데이터 바인딩 전담)
  renderPageContents(pageSpecs, currentLayoutSignature);

  // 단계 D: 실시간 메타 데이터 동기화 및 부속 상태 갱신
  updateHeaderAndTitle();

  const totalPages = container.querySelectorAll(".page-scale-wrapper").length;
  updatePageBadge(1, totalPages);

  cachePageDimensions();
  adjustPreviewScale();

  setupIntersectionObserver();
  debouncedSave();
}
