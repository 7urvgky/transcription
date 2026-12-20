"use strict";

// 원문 보기 엔진

const SourcePageEngine = {};

function getSourceColumnCount() {
  return AppState.sourceColumnCount === "auto"
    ? (AppState.orientation === "landscape" ? 2 : 1)
    : Number(AppState.sourceColumnCount);
}

function sourceColumns(content) {
  const columns = Array.from(content.querySelectorAll(".source-column"));
  return columns.length ? columns : [content];
}

function sourceParagraph(segment) {
  const p = document.createElement("p");
  p.dataset.offset = segment.offset;
  p.style.margin = "0";
  p.style.whiteSpace = "break-spaces";
  p.style.textIndent = segment.isContinued || !segment.text ? "0" : "1.5em";
  p.style.overflowWrap = "anywhere";
  p.textContent = segment.text || "\u00a0";
  return p;
}

let previousSource = null;
let previousNote = null;

function resetTextMeasurements() {
  previousSource = previousNote = null;
  traceMetrics.clear();
  // 글자가 같아도 이전 서체의 SVG 좌표를 재사용하지 않는다.
  for (const page of document.querySelectorAll("#pages-container > .page-scale-wrapper")) {
    delete page.dataset.layoutSignature;
  }
}

function unchangedParagraphs(cache, key, paragraphs) {
  if (cache?.key !== key) return 0;
  let i = 0;
  while (i < paragraphs.length && cache.paragraphs[i] === paragraphs[i]) i++;
  return i;
}

// 첫 장과 이후 장은 머리말 높이가 다르므로 실제 지면을 각각 측정한다.
SourcePageEngine.paginateSourceText = function (paragraphs) {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-200vw;top:0;visibility:hidden;pointer-events:none";
  host.setAttribute("aria-hidden", "true");
  document.body.appendChild(host);
  const landscape = AppState.orientation === "landscape";
  const pageClass = "a4-page print-page " + AppState.orientation + "-page";
  const header = buildHeaderHTML(getBlankPlaceholders());
  const templates = [];

  function measurePage(index, fontSize) {
    const sIdx = Math.min(index, 1);
    if (!templates[sIdx]) {
      const spec = { type: "source", sIdx, totalSourcePages: sIdx + 1,
        pageData: { fontSize } };
      const wrapper = buildSkeletonPage(spec, pageClass, header);
      wrapper.firstElementChild.style.width = landscape ? "297mm" : "210mm";
      wrapper.firstElementChild.style.height = landscape ? "210mm" : "297mm";
      host.appendChild(wrapper);
      templates[sIdx] = wrapper.querySelector(".p-inner-content");
    }
    const content = templates[sIdx];
    content.style.fontSize = fontSize;
    const columns = sourceColumns(content);
    columns.forEach(column => column.replaceChildren());
    // 양쪽 단에 같은 행간을 적용하고 소수 픽셀 반올림으로 인한 넘침을 막는다.
    const height = content.getBoundingClientRect().height;
    const nominal = parseFloat(getComputedStyle(content).fontSize) * 2.2;
    const rows = Math.max(1, Math.round(height / nominal));
    const lineHeight = AppState.sourceLineSpacing === "auto"
      ? Math.floor(height / rows * 64) / 64
      : Math.floor(parseFloat(getComputedStyle(content).fontSize) *
          parseInt(AppState.sourceLineSpacing, 10) / 100 * 64) / 64;
    content.style.lineHeight = lineHeight + "px";
    return { columns, lineHeight };

  }

  try {
    const fontSize = AppState.sourceFontSize;
    const pages = [];
    let columns, column, segments;
    function nextColumn() {
      if (columns && ++column < columns.length) return;
      const measured = measurePage(pages.length, fontSize);
      columns = measured.columns;
      column = 0;
      segments = [];
      pages.push({ fontSize, segments, lineHeight: measured.lineHeight });
    }
    const key = JSON.stringify([SETTINGS.layout, SETTINGS.sourcePage, AppState.orientation,
      fontSize, AppState.sourceFontFamily, AppState.sourceLineSpacing, AppState.sourceColumnCount,
      AppState.articleTitle, AppState.headerLeftText, header, studentInfoHidden(),
      AppState.hideInputTitle, AppState.customFooterSourceText, AppState.hidePageNumbers]);
    const first = unchangedParagraphs(previousSource, key, paragraphs);
    if (first && first === paragraphs.length && first === previousSource.paragraphs.length) {
      return previousSource.pages;
    }
    // 마지막으로 유지할 문단이 끝난 쪽과 단을 복원한다.
    const ends = first ? previousSource.ends.slice(0, first) : [];
    let offset = 0;
    if (first) {
      const end = ends.at(-1);
      offset = end.offset;
      for (let i = 0; i < end.page; i++) pages.push(previousSource.pages[i]);
      nextColumn();
      column = end.column;
      for (const part of previousSource.pages[end.page].segments.slice(0, end.count)) {
        segments.push(part);
        if (part.column === column) columns[column].appendChild(sourceParagraph(part));
      }
    } else nextColumn();
    for (const paragraph of paragraphs.slice(first)) {
      let text = displayQuotes(paragraph);
      let isContinued = false;
      while (true) {
        const target = columns[column];
        const segment = { text, isContinued, column, offset };
        const p = sourceParagraph(segment);
        target.appendChild(p);
        const bottom = target.getBoundingClientRect().bottom + 0.01;
        const fits = () => p.getBoundingClientRect().bottom <= bottom;
        if (fits()) {
          segments.push(segment);
          offset += text.length + 1;
          ends.push({offset, page: pages.length - 1, column, count: segments.length});
          break;
        }

        // 단을 넘는 문단은 들어가는 가장 긴 앞부분을 찾는다.
        const chars = splitCharacters(text);
        let low = 0, high = chars.length;
        while (low + 1 < high) {
          const mid = Math.floor((low + high) / 2);
          p.textContent = chars.slice(0, mid).join("");
          if (fits()) low = mid;
          else high = mid;
        }
        if (low) {
          const prefix = chars.slice(0, low).join("");
          // 문자 단위에서는 단과 페이지 경계에서도 공백까지 되돌아가지 않는다.
          const space = SETTINGS.sourcePage.lineBreakMode === "character"
            ? -1
            : prefix.lastIndexOf(" ");
          let end = prefix.length;
          if (space > 0 && chars[low] !== " ") {
            // 어절 전체를 넘겨도 마지막 줄이 비지 않는 경우만 어절을 유지한다.
            p.textContent = prefix;
            const fullHeight = p.offsetHeight;
            p.textContent = prefix.slice(0, space + 1);
            if (p.offsetHeight === fullHeight) end = space + 1;
          }
          segments.push({ ...segment, text: text.slice(0, end) });
          offset += end;
          text = text.slice(end);
          isContinued = true;
        } else if (!p.previousElementSibling && pages.length > 1) {
          throw new Error("원문 한 줄을 표시할 공간이 부족합니다.");
        }
        nextColumn();
      }
    }
    previousSource = {key, paragraphs, ends, pages};
    return pages;
  } finally {
    host.remove();
  }
};

SourcePageEngine.splitTextForLineNote = function (text, maxNonSpace) {
  const paragraphs = text.split(/\r\n?|\n/);
  const key = JSON.stringify([lineNoteMetrics(), maxNonSpace, AppState.traceFontFamily]);
  const first = unchangedParagraphs(previousNote, key, paragraphs);
  const ends = first ? previousNote.ends.slice(0, first) : [];
  const lines = first ? previousNote.lines.slice(0, ends.at(-1)) : [];
  const { widthMm, fontMm } = lineNoteMetrics();
  const probe = document.createElement("div");
  probe.className = "trace-text-node";
  probe.style.cssText = `position:fixed;visibility:hidden;white-space:pre;
    width:${widthMm - 4}mm;font-size:${fontMm}mm;left:-200vw;top:0`;
  document.body.appendChild(probe);
  const isPunctuation = c => /[.,!?'"“”‘’()\[\]{}<>~;:：；！？…·―—–]/.test(c);
  try {
    for (const paragraph of paragraphs.slice(first)) {
      if (!paragraph) {
        lines.push({ text: "", isFirstLine: false, isLastLineOfPara: true });
        ends.push(lines.length);
        continue;
      }
      const chars = splitCharacters(displayQuotes(paragraph));
      let start = 0;
      while (start < chars.length) {
        let end = start, count = 0;
        while (end < chars.length) {
          if (!/\s/.test(chars[end])) {
            if (count === maxNonSpace) break;
            count++;
          }
          end++;
        }
        while (end < chars.length && isPunctuation(chars[end])) end++;

        // 줄당 글자 수와 실제 폭을 모두 지킨다. 남은 글은 다음 줄에서 다시 계산한다.
        probe.style.textIndent = start === 0 ? "1.2em" : "0";
        const fits = stop => {
          probe.textContent = chars.slice(start, stop).join("");
          return probe.scrollWidth <= probe.clientWidth;
        };
        if (!fits(end)) {
          let low = start + 1, high = end;
          while (low + 1 < high) {
            const mid = Math.floor((low + high) / 2);
            if (fits(mid)) low = mid;
            else high = mid;
          }
          end = low;
        }
        lines.push({
          text: chars.slice(start, end).join(""),
          isFirstLine: start === 0,
          isLastLineOfPara: end === chars.length,
        });
        start = end;
      }
      ends.push(lines.length);
    }
    previousNote = {key, paragraphs, ends, lines};
    return lines;
  } finally {
    probe.remove();
  }
};
