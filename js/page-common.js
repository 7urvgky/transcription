"use strict";

// =====================================================
// Common Page Helpers
// =====================================================

function studentInfoHidden() {
  return AppState.hideStudentInfo ||
    (AppState.hideSchoolName && AppState.hideGradeInfo && AppState.hideStudentName);
}

function titleAndStudentHidden() {
  return AppState.hideInputTitle && studentInfoHidden();
}

function useCenteredManuscript() {
  return AppState.hideManuscriptHeader || titleAndStudentHidden();
}

// Page Builder Helpers
function createPageShell(pageClass, spec) {
  const wrapper = document.createElement("div");

  wrapper.className = "page-scale-wrapper mb-10";

  wrapper.dataset.pageType = spec.type;

  wrapper.dataset.pageMode = spec.currentMode || "none";

  const pageDiv = document.createElement("div");

  pageDiv.className = `${pageClass} relative`;

  const innerDiv = document.createElement("div");

  innerDiv.style.padding = `${SETTINGS.layout.pageTopPadding}mm
   ${SETTINGS.layout.pageSidePadding}mm
   ${SETTINGS.layout.pageBottomPadding}mm
   ${SETTINGS.layout.pageSidePadding}mm`;

  innerDiv.className = "print-page-inner flex flex-col min-h-0";

  // 헤더가 없는 원고지와 줄 노트는 꼬리말 표시 여부와 무관하게 종이 중앙에 둔다.
  if (useCenteredManuscript() && spec.type !== "source" && !isPresetMode()) {
    innerDiv.style.paddingBlock = "0";
    innerDiv.style.justifyContent = "center";
  }

  pageDiv.appendChild(innerDiv);

  wrapper.appendChild(pageDiv);

  return {
    wrapper,
    pageDiv,
    innerDiv,
  };
}

function styleBottomLine(singleBottomLine) {
  const usableWidthMm = ManuscriptEngine.getUsableGridWidthMm();

  const extraWidth = SETTINGS.manuscript.horizontalLineExtraWidth;

  singleBottomLine.style.width = `${usableWidthMm + extraWidth}mm`;

  singleBottomLine.style.position = "relative";

  singleBottomLine.style.left = `${-extraWidth / 2}mm`;

  singleBottomLine.style.marginLeft = "auto";

  singleBottomLine.style.marginRight = "auto";
}

function createTitleLine() {
  const usableWidthMm = ManuscriptEngine.getUsableGridWidthMm();

  const extraWidth = SETTINGS.manuscript.horizontalLineExtraWidth;

  const titleLine = document.createElement("div");

  titleLine.className = "custom-grid-border";

  titleLine.style.borderTop = "1px solid currentColor";

  titleLine.style.width = `${usableWidthMm + extraWidth}mm`;

  titleLine.style.marginTop = `${SETTINGS.manuscript.titleLineGap}mm`;

  titleLine.style.position = "relative";

  titleLine.style.left = `${-extraWidth / 2}mm`;

  if (!SETTINGS.manuscript.showHorizontalLines) {
    titleLine.style.display = "none";
    titleLine.style.marginTop = "0";
  }

  return titleLine;
}

// 원문 첫 쪽, 원고지, 줄 노트가 같은 머리말 배치 규칙을 사용한다.
function createPageHeading(kind, headerHTML, titleText) {
  const heading = document.createElement("div");
  heading.className = "w-full shrink-0 flex flex-col";
  const source = kind === "source";
  const paper = SETTINGS.manuscript;
  const reading = SETTINGS.sourcePage;
  const gap = source ? reading.sourceHeaderBottom + reading.sourceTitleTop
    : paper.gridHeaderBottom + (kind === "line" ? SETTINGS.linenote.notetitletopmargin : paper.titleTopGap);
  const title = document.createElement("div");
  title.className = "text-left";
  const font = source ? "text-2xl pb-1" : "text-xl";
  title.innerHTML = `<h2 class="title-placeholder font-serif-fixed ${font} font-bold tracking-wide text-slate-800 leading-tight max-w-[95%] break-keep whitespace-normal"
    contenteditable="true" style="word-break: keep-all;">${escapeHTML(titleText)}</h2>`;

  if (studentInfoHidden()) {
    // 제목만 있을 때는 빈 학생 정보 줄을 만들지 않는다.
    title.style.marginBlock = "2mm";
    heading.append(title);
  } else {
    const student = document.createElement("div");
    student.className = "pb-1 text-sm font-semibold custom-grid-text w-full shrink-0";
    student.innerHTML = headerHTML;
    if (AppState.hideInputTitle) {
      // 제목 높이는 보존하되 빈 공간을 학생 정보 위로 옮긴다.
      title.style.visibility = "hidden";
      const below = kind === "line" ? 0 : Math.min(gap, 3);
      heading.style.paddingTop = (gap - below) + "mm";
      student.style.marginBottom = below + "mm";
      heading.append(title, student);
    } else {
      title.style.marginTop = gap + "mm";
      heading.append(student, title);
    }
  }
  if (kind === "grid") heading.append(createTitleLine());
  heading.style.marginBottom = (source ? reading.sourceTitleBottom : paper.gridLineGap) + "mm";
  return heading;
}

function createHorizontalLine(marginTopMm = 0, marginBottomMm = 0) {
  const line = document.createElement("div");

  line.className = "w-full border-t border-solid custom-grid-border shrink-0";

  if (marginTopMm > 0) {
    line.style.marginTop = `${marginTopMm}mm`;
  }

  if (marginBottomMm > 0) {
    line.style.marginBottom = `${marginBottomMm}mm`;
  }

  styleBottomLine(line);

  if (!SETTINGS.manuscript.showHorizontalLines) {
    line.style.display = "none";
    line.style.marginTop = "0";
    line.style.marginBottom = "0";
  }

  return line;
}

// 헤더; 학교, 학생 정보 등
function getBlankPlaceholders() {
  return {
    school:
      AppState.schoolName === " " || AppState.schoolName.trim()
        ? AppState.schoolName
        : SETTINGS.defaults.emptySchoolPlaceholder,

    grade:
      AppState.gradeInfo === " " || AppState.gradeInfo.trim()
        ? AppState.gradeInfo
        : SETTINGS.defaults.emptyGradePlaceholder,
  };
}

function buildHeaderHTML(placeholders) {
  if (AppState.hideStudentInfo) {
    return "";
  }
  return `
          <div class="flex items-center justify-between w-full text-slate-800 text-sm font-bold">
            <div class="flex items-center space-x-6">
              <span class="school-placeholder whitespace-nowrap" contenteditable="true">${escapeHTML(placeholders.school)}</span>
              <span class="grade-placeholder whitespace-nowrap" contenteditable="true">${escapeHTML(placeholders.grade)}</span>
            </div>
            <div class="flex items-center border-2 custom-grid-border rounded-lg px-4 py-1.5 bg-slate-50/50 student-name-box">
              <span class="text-sm font-extrabold text-slate-700 shrink-0 mr-3">이름 :</span>
              <div class="name-placeholder-container flex-1 flex justify-center items-center min-w-[100px]">
                ${
                  AppState.studentName.trim()
                    ? `<span class="name-placeholder text-slate-900 text-base font-extrabold flex-1 text-center " contenteditable="true">${escapeHTML(AppState.studentName)}</span>`
                    : `<span class="name-placeholder text-slate-400 text-base font-medium flex-1 text-center tracking-normal" contenteditable="true"></span>`
                }
              </div>
            </div>
          </div>
        `;
}

function updateHeaderAndTitle() {
  const placeholders = getBlankPlaceholders();

  document
    .querySelectorAll(".school-placeholder")
    .forEach((el) => (el.textContent = placeholders.school));
  document
    .querySelectorAll(".grade-placeholder")
    .forEach((el) => (el.textContent = placeholders.grade));

  // 프리셋은 일반 머리말과 달리 이름 칸의 서식을 그대로 유지한다.
  syncMetadata("preset-name-placeholder", AppState.studentName, null);

  document.querySelectorAll(".name-placeholder-container").forEach((el) => {
    if (AppState.studentName.trim()) {
      el.innerHTML = `<span class="name-placeholder text-slate-900 text-base font-extrabold flex-1 text-center " contenteditable="true">${escapeHTML(AppState.studentName)}</span>`;
    } else {
      el.innerHTML = `<span class="name-placeholder text-slate-400 text-base font-medium flex-1 text-center tracking-normal" contenteditable="true"></span>`;
    }
  });

  document.querySelectorAll(".title-placeholder, .mini-header-center").forEach((el) => {
    el.textContent = AppState.articleTitle || "";
    // 여러 줄 제목도 표시할 때와 같은 높이를 유지한다.
    el.style.visibility = AppState.hideInputTitle ? "hidden" : "";
  });
}

function syncMetadata(className, value, activeElement) {
  document.querySelectorAll("." + className).forEach((el) => {
    if (el !== activeElement) {
      el.textContent = value;
    }
  });
}

function fillPracticeFooter(footerDiv, spec, suffix) {
  const guide = spec.currentMode === "guide";
  const custom = guide ? AppState.customFooterGuideText : AppState.customFooterEmptyText;
  const label = custom ?? ((guide ? SETTINGS.footer.guide : SETTINGS.footer.empty) + "　·　" + suffix);
  const name = guide ? "footer-label-guide" : "footer-label-empty";
  fillPageFooter(footerDiv, name, label, spec.pageIdx + 1, spec.totalGridPages);
}

function fillPageFooter(footer, name, label, current, total) {
  footer.classList.add("sheet-footer");
  footer.innerHTML = `
    <span class="page-caption"><span class="${name}" contenteditable="true">${escapeHTML(label)}</span></span>
    <span class="sheet-number"><b>${current}</b><span>/</span>${total}</span>
  `;
}

function hasClippedCaption() {
  const labels = document.querySelectorAll("#pages-container .title-placeholder, #pages-container .mini-header-center, #pages-container .mini-header-left, #pages-container .page-caption");
  return Array.from(labels).some(el => getComputedStyle(el).visibility === "visible" &&
    (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1));
}
