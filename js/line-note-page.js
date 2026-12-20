"use strict";
// =====================================================
// Line Note 줄 노트 전용 렌더러
// =====================================================
function lineNoteMetrics() {
  const widthMm = ManuscriptEngine.getUsableGridWidthMm() - 2 * SETTINGS.linenote.sideInsetMm;
  return AppState.orientation === "portrait"
    ? { widthMm, fontMm: 5.2, limit: 25 }
    : { widthMm, fontMm: 6.2, limit: 33 };
}

function createLineNote(optRows) {
  const usableWidthMm = lineNoteMetrics().widthMm;

  const relativeContainer = document.createElement("div");

  relativeContainer.className = "relative mx-auto";

  relativeContainer.style.width = `${usableWidthMm}mm`;

  relativeContainer.style.height = `${optRows * 10}mm`;

  const noteContainer = document.createElement("div");

  noteContainer.className =
    "w-full h-full border-t-2 manuscript-grid-border flex flex-col justify-start relative";

  for (let r = 0; r < optRows; r++) {
    const rowDiv = document.createElement("div");

    const isLastRow = r === optRows - 1;

    const borderThicknessClass = isLastRow ? "border-b-[3px]" : "border-b";

    rowDiv.className = `${borderThicknessClass} manuscript-grid-border w-full shrink-0 relative`;

    rowDiv.style.height = "10mm";

    noteContainer.appendChild(rowDiv);
  }

  relativeContainer.appendChild(noteContainer);

  return relativeContainer;
}

function createLineNoteFooter(spec) {
  const footerDiv = document.createElement("div");

  /*
   * ==========================================================
   * 원고지와 동일하게 페이지 바닥 기준으로 footer 배치
   * ==========================================================
   */
  footerDiv.className =
    "absolute left-0 w-full flex justify-between items-center text-xs text-slate-400 font-bold";

  footerDiv.style.bottom = `${SETTINGS.manuscript.footerBottom}mm`;

  /*
   * 원고지와 동일한 좌우 여백
   */
  footerDiv.style.paddingLeft = `${SETTINGS.layout.pageSidePadding}mm`;
  footerDiv.style.paddingRight = `${SETTINGS.layout.pageSidePadding}mm`;

  let currentFooterLabel = "";
  let currentFooterClass = "";

  if (spec.currentMode === "guide") {
    currentFooterLabel =
      AppState.customFooterGuideText !== null
        ? AppState.customFooterGuideText
        : SETTINGS.footer.guide + " - 줄 노트";

    currentFooterClass = "footer-label-guide";
  } else {
    currentFooterLabel =
      AppState.customFooterEmptyText !== null
        ? AppState.customFooterEmptyText
        : SETTINGS.footer.empty + " - 줄 노트";

    currentFooterClass = "footer-label-empty";
  }

  // 실제로 숨긴 쪽도 높이 계산용 꼬리말은 같은 내용으로 만든다.
  footerDiv.innerHTML = `
    <span class="tracking-wide text-slate-400">
      <span class="${currentFooterClass}" contenteditable="true">
        ${escapeHTML(currentFooterLabel)}
      </span>
    </span>

    <span class="bg-slate-100 text-slate-600 px-3 py-1 rounded-full">
      - ${spec.pageIdx + 1} / ${spec.totalGridPages} -
    </span>
  `;

  return footerDiv;
}

function buildLineNotePage(innerDiv, spec, headerHTML, titleText, optRows) {
  if (!useCenteredManuscript()) {
    innerDiv.appendChild(createPageHeading("line", headerHTML, titleText));
  }

  const gridWrapper = document.createElement("div");

  gridWrapper.className = "w-full flex items-center justify-center shrink-0";
  
  
  if (useCenteredManuscript()) {
    gridWrapper.style.marginTop = "0";
  } else {
    gridWrapper.style.marginTop = `${SETTINGS.linenote.notetopmargin}mm`; // 줄 노트 위 여백
  }

  innerDiv.appendChild(gridWrapper);

  gridWrapper.appendChild(createLineNote(optRows));

  // 푸터
  if (!AppState.hidePageNumbers) {
    const footer = createLineNoteFooter(spec);
    innerDiv.appendChild(footer);
  }
}

function buildLineNoteSkeletonPage(spec, pageClass, headerHTML, optRows) {
  const titleText = AppState.articleTitle;

  const { wrapper, innerDiv } = createPageShell(pageClass, spec);

  buildLineNotePage(innerDiv, spec, headerHTML, titleText, optRows);

  return wrapper;
}
