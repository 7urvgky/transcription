"use strict";

// 실제 인쇄 글꼴과 A4 폭으로 머리말, 실선, 꼬리말 높이를 측정한다.
// 보이는 쪽과 숨긴 쪽의 줄 수가 같도록 두 종류의 꼬리말을 항상 측정한다.
ManuscriptEngine.calculateGridAvailableHeightMm = function (lineNote = false) {
  const portrait = AppState.orientation === "portrait";
  const height = portrait ? A4_PAGE_HEIGHT_PORTRAIT : A4_PAGE_HEIGHT_LANDSCAPE;
  const width = portrait ? A4_PAGE_WIDTH_PORTRAIT : A4_PAGE_WIDTH_LANDSCAPE;
  const { pageTopPadding: top, pageBottomPadding: bottom, pageSidePadding: side } = SETTINGS.layout;
  const { gridLineGap, footerBottom } = SETTINGS.manuscript;
  const centered = useCenteredManuscript();
  const page = document.createElement("div");
  page.className = "a4-page print-page " + AppState.orientation + "-page";
  page.style.cssText = `position:absolute;left:-100000px;top:0;visibility:hidden;
    pointer-events:none;width:${width}mm;height:${height}mm;margin:0;padding:0`;
  const inner = document.createElement("div");
  inner.className = "print-page-inner";
  inner.style.padding = `${top}mm ${side}mm ${bottom}mm`;
  page.appendChild(inner);
  document.body.appendChild(page);
  try {
    const header = buildHeaderHTML(getBlankPlaceholders());
    if (lineNote) {
      if (!centered) inner.append(createPageHeading("line", header, AppState.articleTitle));
    } else {
      inner.append(...createGridPageHeader(header, AppState.articleTitle));
      inner.append(createHorizontalLine(gridLineGap));
    }
    // display:none 실선의 좌표는 0이므로 별도의 높이 없는 기준점을 사용한다.
    const end = document.createElement("div");
    if (lineNote && !centered) end.style.marginTop = SETTINGS.linenote.notetopmargin + "mm";
    inner.append(end);
    const makeFooter = lineNote ? createLineNoteFooter : createGridFooter;
    const footers = ["guide", "empty"].map(currentMode => {
      const footer = makeFooter({pageIdx: 0, totalGridPages: 1, currentMode});
      inner.append(footer);
      return footer;
    });
    const mm = 25.4 / 96;
    const used = (end.getBoundingClientRect().top - inner.getBoundingClientRect().top) * mm;
    const footerHeight = Math.max(...footers.map(el => el.getBoundingClientRect().height)) * mm;
    // 실선과 꼬리말이 반올림 오차로 닿지 않도록 한다. 줄 노트의 마지막 선은 행 바깥으로 나온다.
    const footerSpace = footerBottom + footerHeight + (lineNote ? 0.8 : 0.2);
    if (centered) {
      const rules = lineNote ? 0 : Math.max(0, used - top);
      const margins = Math.max(top + bottom + footerHeight, 2 * footerSpace);
      return Math.max(0, height - margins - rules);
    }
    return Math.max(0, height - used - Math.max(bottom + footerHeight, footerSpace));
  } finally {
    page.remove();
  }
};

ManuscriptEngine.calculateOptimalRows = function (cols) {
  if (cols === "line") {
    const portrait = AppState.orientation === "portrait";
    const centered = useCenteredManuscript();
    // 제목만 표시할 때 생기는 공간은 연습 줄로 쓰고, 긴 제목은 실제 높이만큼 확보한다.
    const limit = centered ? (portrait ? 24 : 16)
      : (portrait ? 21 : 13) + (studentInfoHidden() ? 2 : 0);
    const available = ManuscriptEngine.calculateGridAvailableHeightMm(true);
    return Math.max(1, Math.min(limit, Math.floor(available / 10)));
  }

  const colsNum = parseInt(cols, 10);

  if (!Number.isFinite(colsNum) || colsNum <= 0) {
    return 1;
  }

  const usableWidthMm = ManuscriptEngine.getUsableGridWidthMm();

  const cellWidthMm = usableWidthMm / colsNum;

  const usableHeightMm = ManuscriptEngine.calculateGridAvailableHeightMm();

  const rows = Math.floor(usableHeightMm / cellWidthMm);

  return Math.max(1, rows);
};
