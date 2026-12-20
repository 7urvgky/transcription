"use strict";

// =====================================================
// Source Page
// 원문 읽기 페이지
// =====================================================

function createSourceHeader(innerDiv, spec, headerHTML, titleText) {
  if (spec.sIdx === 0) {
    const pageOneHeader = document.createElement("div");
    pageOneHeader.className =
      "pb-1 text-sm font-semibold custom-grid-text w-full shrink-0";

    pageOneHeader.style.marginBottom = `${SETTINGS.sourcePage.sourceHeaderBottom}mm`;
    pageOneHeader.innerHTML = headerHTML;
    innerDiv.appendChild(pageOneHeader);

    const pageOneTitle = document.createElement("div");
    pageOneTitle.className = "w-full text-left shrink-0";

    pageOneTitle.style.marginTop = `${SETTINGS.sourcePage.sourceTitleTop}mm`;

    pageOneTitle.style.marginBottom = `${SETTINGS.sourcePage.sourceTitleBottom}mm`;
    if (!AppState.hideInputTitle) {
      pageOneTitle.innerHTML = `
    <h2 class="title-placeholder font-serif-fixed text-2xl font-bold tracking-wide text-slate-800 pb-1 leading-tight max-w-[95%] break-keep whitespace-normal" contenteditable="true" style="word-break: keep-all;">
      ${escapeHTML(titleText)}
    </h2>
  `;

      innerDiv.appendChild(pageOneTitle);
    }
  } else {
    const pageOneHeader = document.createElement("div");
    pageOneHeader.className =
      "pb-2 border-b border-dashed custom-grid-border grid grid-cols-3 items-center text-xs custom-grid-text opacity-80 font-serif-fixed shrink-0 w-full mb-4";
    pageOneHeader.innerHTML = `
              <span class="mini-header-left text-left tracking-wider opacity-90 text-[11px] font-medium" contenteditable="true">${escapeHTML(AppState.headerLeftText)}</span>
              <span class="mini-header-center text-center font-bold tracking-widest text-slate-800 text-[13px] px-2 break-keep whitespace-normal leading-tight" contenteditable="true" style="word-break: keep-all;">${escapeHTML(titleText)}</span>
              <span class="text-right"></span>
            `;
    innerDiv.appendChild(pageOneHeader);
  }
}

function createSourceFooter(innerDiv, spec) {
  if (AppState.hidePageNumbers) {
    return;
  }

  const pageOneFooter = document.createElement("div");
  pageOneFooter.style.flexShrink = "0";
  pageOneFooter.className =
    "w-full flex justify-between items-center text-xs text-slate-400 font-bold shrink-0";

  /*
   * 페이지 바닥에서 footer까지의 거리.
   *
   * footerBottom = 0
   * → footer 자체가 페이지 하단에 최대한 가깝게 배치
   *
   * 숫자를 크게 할수록 위로 올라간다.
   */
  pageOneFooter.style.marginBottom = `${SETTINGS.sourcePage.sourceFooterBottom}mm`;

  const displaySourceFooter =
    AppState.customFooterSourceText !== null
      ? AppState.customFooterSourceText
      : SETTINGS.footer.source;

  pageOneFooter.innerHTML = `
    <span class="tracking-wide text-slate-400">
      <span
        class="footer-label-source"
        contenteditable="true"
      >
        ${escapeHTML(displaySourceFooter)}
      </span>
    </span>

    <span class="bg-emerald-50 text-emerald-800 px-3.5 py-1 rounded-full border border-emerald-100">
      ${spec.sIdx + 1} / ${spec.totalSourcePages}
    </span>
  `;

  innerDiv.appendChild(pageOneFooter);
}

function createSourceBody(innerDiv, spec) {
  // 미리보기 폭이 좁아도 조판 폭은 A4로 유지하고 확대율만 적용한다.
  innerDiv.parentElement.style.flexShrink = "0";
  const pageOneBody = document.createElement("div");
  pageOneBody.className = "w-full flex flex-col justify-start items-center";

  // 머리말과 꼬리말을 제외한 실제 남은 높이를 모두 사용한다.
  pageOneBody.style.flex = "1 1 0%";
  pageOneBody.style.minHeight = "0";
  if (!AppState.hidePageNumbers) {
    pageOneBody.style.marginBottom = `${SETTINGS.sourcePage.sourceBodyBottom}mm`;
  }

  const frameDiv = document.createElement("div");
  let borderClasses =
    "border-2 border-solid custom-grid-border bg-white flex flex-col justify-stretch p-6 w-full h-auto";
  if (spec.totalSourcePages > 1) {
    if (spec.sIdx === 0)
      borderClasses += " border-b-0 rounded-t-xl rounded-b-none";
    else if (spec.sIdx === spec.totalSourcePages - 1)
      borderClasses += " border-t-0 rounded-b-xl rounded-t-none";
    else borderClasses += " border-t-0 border-b-0 rounded-none";
  } else {
    borderClasses += " rounded-xl";
  }
  frameDiv.className = borderClasses;

  const pInnerContent = document.createElement("div");
  pInnerContent.className =
    "font-serif-fixed text-slate-800 leading-[2.2] font-medium w-full text-justify p-inner-content outline-none";
  pInnerContent.classList.toggle("source-sans", AppState.sourceFontFamily === "sans");
  pInnerContent.style.textJustify = "inter-character";
  pInnerContent.style.wordBreak =
    SETTINGS.sourcePage.lineBreakMode === "character" ? "break-all" : "keep-all";
  pInnerContent.style.fontSize = spec.pageData.fontSize;


  // 측정할 때와 출력할 때 같은 여백과 행간을 사용한다.
  Object.assign(frameDiv.style, {
    height: "100%", minHeight: "0", padding: `1.5rem 1.5rem ${SETTINGS.sourcePage.sourceContentBottom}mm`,
    boxSizing: "border-box", width: "100%",
  });
  Object.assign(pInnerContent.style, {
    height: "100%", minHeight: "0", lineHeight: "2.2", fontWeight: "500",
  });

  const columnCount = getSourceColumnCount();
  if (columnCount > 1) {
    // Safari 인쇄에서도 단이 지면 안에 유지되도록 각각의 열을 직접 만든다.
    pInnerContent.classList.add("source-columns");
    pInnerContent.style.display = "flex";
    pInnerContent.style.gap = `${SETTINGS.sourcePage.landscapeColumnGap}mm`;

    // 각 열 사이의 여백 중앙에 인쇄용 벡터 점선을 놓는다.
    if (AppState.sourceColumnDivider) {
      const config = SETTINGS.sourcePage;
      const ns = "http://www.w3.org/2000/svg";
      for (let i = 1; i < columnCount; i++) {
        const svg = document.createElementNS(ns, "svg");
        svg.setAttribute("class", "source-column-divider");
        svg.setAttribute("aria-hidden", "true");
        const fraction = i / columnCount;
        svg.style.width = config.landscapeColumnGap + "mm";
        svg.style.left = `calc(${fraction * 100}% - ${(1 - fraction) * config.landscapeColumnGap}mm)`;
        const line = document.createElementNS(ns, "line");
        line.setAttribute("x1", "50%");
        line.setAttribute("x2", "50%");
        line.setAttribute("y2", "100%");
        line.setAttribute("stroke", "currentColor");
        line.setAttribute("stroke-width", `${config.landscapeColumnDividerWidthMm}mm`);
        line.setAttribute("stroke-dasharray",
          `${config.landscapeColumnDividerDashMm}mm ${config.landscapeColumnDividerGapMm}mm`);
        svg.appendChild(line);
        pInnerContent.appendChild(svg);
      }
    }

    for (let columnIndex = 0; columnIndex < columnCount; columnIndex++) {
      const column = document.createElement("div");
      column.className = "source-column min-w-0 flex-1";
      column.style.flex = "1 1 0";
      column.style.minWidth = "0";
      pInnerContent.appendChild(column);
    }
  }

  frameDiv.appendChild(pInnerContent);
  pageOneBody.appendChild(frameDiv);
  innerDiv.appendChild(pageOneBody);
}
