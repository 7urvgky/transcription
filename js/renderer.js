"use strict";

// 빈칸과 문단 채움 칸을 포함해 셀 경계까지 비교한다.
function gridPageKey(cells, mode) {
  return mode === "empty" ? "empty" : JSON.stringify(cells);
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
    : ManuscriptEngine.getUsableGridWidthMm() / colsNum;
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
function renderPageContents(pageSpecs, currentLayoutSignature, optRows) {
  const container = document.getElementById("pages-container");
  const wrappers = Array.from(
    container.querySelectorAll(".page-scale-wrapper"),
  );
  const pageClass =
    AppState.orientation === "portrait"
      ? "a4-page print-page portrait-page"
      : "a4-page print-page landscape-page";

  const isLineNote = AppState.gridCols === "line";
  const cellsPerPage = isLineNote
    ? optRows
    : parseInt(AppState.gridCols) * optRows;

  pageObserverForRendering?.disconnect();
  pendingPages.clear();
  // 원문은 스크롤 위치 추적에 쓰인다. 무거운 연습지 격자만 화면에 가까워질 때 만든다.
  const lazy = pageSpecs.length > 12 && !matchMedia("print").matches &&
    typeof IntersectionObserver === "function";
  const observer = lazy ? new IntersectionObserver(entries => {
    if (observer !== pageObserverForRendering) return;
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      materializePage(entry.target);
      observer.unobserve(entry.target);
    }
  }, {rootMargin:"150% 0px"}) : null;
  pageObserverForRendering = observer;

  function build(spec) {
    const headerHTML = buildHeaderHTML(getBlankPlaceholders());
    return spec.type === "line"
      ? buildLineNoteSkeletonPage(spec, pageClass, headerHTML, optRows)
      : buildSkeletonPage(spec, pageClass, headerHTML, optRows, cellsPerPage);
  }
  for (let i = 0; i < pageSpecs.length; i++) {
    const spec = pageSpecs[i];
    let wrapper = wrappers[i];
    const defer = lazy && i > 1 && spec.type !== "source" &&
      (!wrapper || wrapper.getBoundingClientRect().top > innerHeight * 2.5 ||
       wrapper.getBoundingClientRect().bottom < -innerHeight * 1.5);
    if (!wrapper) {
      wrapper = createPageShell(pageClass, spec).wrapper;
      container.appendChild(wrapper);
    }
    function draw(target) {
      if (spec.type === "source") renderSourcePageContent(target, spec);
      else if (spec.type === "grid") renderGridPageContent(target, spec, cellsPerPage);
      else renderLinePageContent(target, spec, optRows);
    }
    if (defer) {
      wrapper.dataset.pageType = spec.type;
      wrapper.dataset.pageMode = spec.currentMode || "none";
      delete wrapper.dataset.layoutSignature;
      const shell = wrapper.firstElementChild;
      shell.className = pageClass + " relative";
      shell.replaceChildren();
      pendingPages.set(wrapper, () => {
        const ready = build(spec);
        draw(ready);
        return ready.firstElementChild;
      });
      observer.observe(wrapper);
      continue;
    }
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
      const ready = build(spec).firstElementChild;
      ready.style.transform = wrapper.firstElementChild.style.transform;
      ready.style.transformOrigin = wrapper.firstElementChild.style.transformOrigin;
      wrapper.replaceChildren(ready);
      wrapper.dataset.pageType = spec.type;
      wrapper.dataset.pageMode = spec.currentMode || "none";
      wrapper.dataset.layoutSignature = currentLayoutSignature;
      wrapper.dataset.sourceFrameState = sourceFrameState;
      delete wrapper.dataset.stateKey;
      delete wrapper.dataset.pageContentState;
    }

    draw(wrapper);
  }
  for (let i = pageSpecs.length; i < wrappers.length; i++) wrappers[i].remove();
}

let pageObserverForRendering;
const pendingPages = new Map();

function materializePage(wrapper) {
  const build = pendingPages.get(wrapper);
  if (!build) return;
  const page = build();
  const old = wrapper.firstElementChild;
  page.style.transform = old.style.transform;
  page.style.transformOrigin = old.style.transformOrigin;
  wrapper.replaceChildren(page);
  pendingPages.delete(wrapper);
}

function thumbnailPaper(wrapper) {
  const build = pendingPages.get(wrapper);
  return build ? build() : wrapper.firstElementChild.cloneNode(true);
}

function renderPendingPages() {
  pageObserverForRendering?.disconnect();
  for (const wrapper of pendingPages.keys()) materializePage(wrapper);
}

let measuredTraceFamily;
function renderPages() {
  if (measuredTraceFamily !== AppState.traceFontFamily) {
    traceMetrics.clear();
    measuredTraceFamily = AppState.traceFontFamily;
  }
  rememberPreviewPosition();
  syncPracticeOptions();
  syncStudentVisibility();
  const container = document.getElementById("pages-container");
  const computedGridRows = AppState.patternGuide || AppState.patternEmpty || AppState.excludeFirstPage
    ? getActiveGridRows(AppState.gridCols) : 0;
  const currentLayoutSignature = JSON.stringify([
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

    AppState.customFooterGuideText ?? null,
    AppState.customFooterEmptyText ?? null,
    AppState.customFooterSourceText ?? null,
    AppState.headerLeftText.trim().length > 0,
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
  ]);

  const pageSpecs = buildPageSpecs(computedGridRows);

  renderPageContents(pageSpecs, currentLayoutSignature, computedGridRows);

  updateHeaderAndTitle();

  const totalPages = container.querySelectorAll(".page-scale-wrapper").length;
  updatePageBadge(1, totalPages);

  cachePageDimensions();
  adjustPreviewScale();

  setupIntersectionObserver();
  debouncedSave();
}
